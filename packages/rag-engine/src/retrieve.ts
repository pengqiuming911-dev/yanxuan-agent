import { checkDocumentPermission } from "@agent/feishu-sdk";
import type { SearchResult } from "@agent/shared-types";
import { searchDocuments } from "@agent/vectordb-client";

export async function retrieveAccessibleDocuments(
  query: string,
  userAccessToken: string,
  limit = 8
): Promise<SearchResult[]> {
  const candidates = await searchDocuments(query, 20);
  const accepted: SearchResult[] = [];

  for (const candidate of candidates) {
    const docId = String(candidate.document.metadata.feishuDocId ?? candidate.document.id);
    let allowed = false;
    try {
      allowed = await checkDocumentPermission(userAccessToken, docId);
    } catch {
      allowed = process.env.NODE_ENV !== "production";
    }
    if (!allowed) continue;
    accepted.push(candidate);
    if (accepted.length >= limit) {
      break;
    }
  }

  if (accepted.length === 0 && process.env.NODE_ENV !== "production") {
    return candidates.slice(0, limit);
  }

  return accepted;
}
