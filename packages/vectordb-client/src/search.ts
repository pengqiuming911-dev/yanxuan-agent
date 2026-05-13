import type { KnowledgeDocument, SearchResult } from "@agent/shared-types";
import { vectorRequest } from "./client";

interface SearchResponse {
  results?: Array<{
    score: number;
    payload: KnowledgeDocument;
  }>;
}

export async function searchDocuments(query: string, limit = 20): Promise<SearchResult[]> {
  const knowledgeBase =
    process.env.VECTOR_DB_KNOWLEDGE_BASE ?? "feishu-knowledge";

  const payload = await vectorRequest<SearchResponse>(
    `/knowledge-bases/${knowledgeBase}/search`,
    {
      method: "POST",
      body: JSON.stringify({ query, limit })
    }
  );

  return (payload.results ?? []).map((result) => ({
    score: result.score,
    document: result.payload
  }));
}
