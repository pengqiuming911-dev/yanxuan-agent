"use client";

import { useState } from "react";
import type { ChatTurn, Citation } from "@agent/shared-types";

interface AssistantResponse {
  answer: string;
  citations: Citation[];
}

export function ChatShell() {
  const [history, setHistory] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [citations, setCitations] = useState<Citation[]>([]);

  async function submit() {
    const message = input.trim();
    if (!message || pending) return;

    const nextHistory: ChatTurn[] = [...history, { role: "user", content: message }];
    setHistory(nextHistory);
    setInput("");
    setPending(true);
    setCitations([]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          history,
          userId: "current-user"
        })
      });

      if (!response.ok) {
        throw new Error("Chat request failed.");
      }

      const payload = (await response.json()) as AssistantResponse;
      setHistory([...nextHistory, { role: "assistant", content: payload.answer }]);
      setCitations(payload.citations);
    } catch (error) {
      const content = error instanceof Error ? error.message : "Unknown error.";
      setHistory([...nextHistory, { role: "assistant", content }]);
    } finally {
      setPending(false);
    }
  }

  const latestAssistantIndex = [...history].reverse().findIndex((turn) => turn.role === "assistant");
  const latestAssistantPosition =
    latestAssistantIndex === -1 ? -1 : history.length - 1 - latestAssistantIndex;

  return (
    <div className="chat-workspace">
      <section className="chat-canvas">
        {history.length === 0 ? (
          <div className="chat-welcome">
            <p className="chat-welcome-kicker">Knowledge Assistant</p>
            <h2>你好，有什么和九月知识库相关的问题需要我处理？</h2>
            <p>我会基于你当前账号有权限访问的资料生成答案，并尽量附上命中的文档来源和片段。</p>
            <div className="chat-welcome-suggestions">
              <button
                type="button"
                className="chat-suggestion"
                onClick={() => setInput("可以帮我查询一下七月攻坚吗")}
              >
                查询七月攻坚
              </button>
              <button
                type="button"
                className="chat-suggestion"
                onClick={() => setInput("回款明细里有哪些待支付项目")}
              >
                查看待支付项目
              </button>
              <button
                type="button"
                className="chat-suggestion"
                onClick={() => setInput("帮我总结最近同步失败的原因")}
              >
                总结同步异常
              </button>
            </div>
          </div>
        ) : (
          <div className="chat-stream">
            {history.map((turn, index) => {
              const isLatestAssistant = turn.role === "assistant" && index === latestAssistantPosition;

              return (
                <article key={`${turn.role}-${index}`} className={`chat-turn ${turn.role}`}>
                  {turn.role === "user" ? (
                    <div className="chat-user-pill">{turn.content}</div>
                  ) : (
                    <div className="chat-answer-block">
                      <div className="chat-answer-body">{turn.content}</div>
                      <div className="chat-answer-meta">
                        AI 基于你有权限的资料生成，数据保密仅你可见
                      </div>
                      <div className="chat-answer-actions">
                        <button type="button">分享</button>
                        <button type="button">复制</button>
                        <button type="button">重试</button>
                        <button type="button">更多</button>
                      </div>
                      {isLatestAssistant ? (
                        citations.length > 0 ? (
                          <div className="chat-inline-sources">
                            <div className="chat-inline-sources-title">参考来源</div>
                            <div className="chat-inline-sources-list">
                              {citations.map((citation) => (
                                <a
                                  key={citation.id}
                                  href={citation.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="chat-inline-source"
                                >
                                  <strong>{citation.title}</strong>
                                  <span>{citation.snippet}</span>
                                </a>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="chat-inline-empty">
                            当前回答没有命中可展示的引用片段，可能是知识库暂无相关内容。
                          </div>
                        )
                      ) : null}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="chat-dock">
        <div className="chat-dock-shell">
          <textarea
            rows={3}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void submit();
              }
            }}
            placeholder="输入问题，例如：可以帮我查询一下七月攻坚吗"
            className="chat-dock-input"
          />
          <div className="chat-dock-bar">
            <div className="chat-dock-tools">
              <button type="button" className="chat-round-button" aria-label="添加">
                +
              </button>
              <button type="button" className="chat-mode-button">
                联网搜索
              </button>
            </div>
            <div className="chat-dock-actions">
              <button type="button" className="chat-round-button muted" aria-label="更多">
                ...
              </button>
              <button type="button" className="chat-send-button" onClick={submit} disabled={pending}>
                {pending ? "..." : "->"}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
