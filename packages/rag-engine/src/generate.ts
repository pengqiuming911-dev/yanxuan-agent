import type { ChatAnswer, ChatTurn, Citation } from "@agent/shared-types";
import { retrieveAccessibleDocuments } from "./retrieve";

function buildPrompt(message: string, history: ChatTurn[], context: string) {
  const recentHistory = history
    .slice(-8)
    .map((turn) => `${turn.role}: ${turn.content}`)
    .join("\n");

  return [
    "你是企业内部知识库问答助手。",
    "只根据提供的知识库内容回答；如果证据不足，明确说明不知道。",
    "回答后给出简洁结论，并保留可追溯语气。",
    "",
    "对话历史：",
    recentHistory || "无",
    "",
    "知识库上下文：",
    context || "无",
    "",
    `用户问题：${message}`
  ].join("\n");
}

function createCitations(contexts: Awaited<ReturnType<typeof retrieveAccessibleDocuments>>): Citation[] {
  return contexts.map(({ document }) => ({
    id: document.id,
    title: document.title,
    url: document.url,
    snippet: document.content.slice(0, 180)
  }));
}

async function callModel(prompt: string) {
  const apiUrl = process.env.MODEL_API_URL;
  const apiKey = process.env.MODEL_API_KEY;
  const model = process.env.MODEL_NAME ?? "deepseek-chat";

  if (!apiUrl || !apiKey) {
    throw new Error("MODEL_API_URL and MODEL_API_KEY are required.");
  }

  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }]
    })
  });

  if (!response.ok) {
    throw new Error(`Model request failed: ${response.status} ${response.statusText}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    output_text?: string;
  };

  const rawAnswer =
    payload.output_text ?? payload.choices?.[0]?.message?.content ?? "暂无回答。";

  return rawAnswer.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

export async function generateChatAnswer(input: {
  message: string;
  history: ChatTurn[];
  userAccessToken: string;
}): Promise<ChatAnswer> {
  const accessibleDocuments = await retrieveAccessibleDocuments(
    input.message,
    input.userAccessToken
  );

  const context = accessibleDocuments
    .map(({ document }, index) => `[${index + 1}] ${document.title}\n${document.content}`)
    .join("\n\n");

  const prompt = buildPrompt(input.message, input.history, context);
  const answer = await callModel(prompt);

  return {
    answer,
    citations: createCitations(accessibleDocuments)
  };
}
