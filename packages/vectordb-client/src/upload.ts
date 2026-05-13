import type { KnowledgeDocument } from "@agent/shared-types";
import { vectorRequest } from "./client";

export async function uploadDocument(document: KnowledgeDocument) {
  const knowledgeBase =
    process.env.VECTOR_DB_KNOWLEDGE_BASE ?? "feishu-knowledge";

  return vectorRequest(`/knowledge-bases/${knowledgeBase}/documents`, {
    method: "POST",
    body: JSON.stringify({
      id: document.id,
      kind: document.kind,
      title: document.title,
      content: document.content,
      url: document.url,
      updatedAt: document.updatedAt,
      metadata: document.metadata
    })
  });
}
