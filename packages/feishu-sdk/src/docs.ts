import type { KnowledgeDocument } from "@agent/shared-types";
import { getTenantAccessToken } from "./auth";

const FEISHU_OPEN_BASE_URL =
  process.env.FEISHU_OPEN_BASE_URL ?? "https://open.feishu.cn";

interface FeishuDocResponse {
  data?: {
    content?: string;
    title?: string;
  };
}

export async function fetchDocumentByToken(
  token: string,
  accessToken?: string,
  options?: {
    title?: string;
    url?: string;
    updatedAt?: string;
  }
): Promise<KnowledgeDocument> {
  const resolvedToken = accessToken ?? (await getTenantAccessToken());
  const response = await fetch(
    `${FEISHU_OPEN_BASE_URL}/open-apis/docx/v1/documents/${token}/raw_content`,
    {
      headers: {
        Authorization: `Bearer ${resolvedToken}`
      }
    }
  );

  if (!response.ok) {
    throw new Error(`Unable to fetch Feishu document ${token}: ${response.status}`);
  }

  const payload = (await response.json()) as FeishuDocResponse;
  const content = payload.data?.content?.trim() ?? "";

  return {
    id: token,
    kind: "doc",
    title: payload.data?.title ?? options?.title ?? `Feishu Document ${token}`,
    content,
    url: options?.url ?? `https://feishu.cn/docx/${token}`,
    updatedAt: options?.updatedAt ?? new Date().toISOString(),
    metadata: {
      feishuDocId: token,
      source: "feishu-docx"
    }
  };
}
