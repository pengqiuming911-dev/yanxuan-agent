export type SourceKind = "doc" | "sheet" | "wiki" | "folder";

export interface Citation {
  id: string;
  title: string;
  url: string;
  snippet: string;
}

export interface KnowledgeDocument {
  id: string;
  kind: SourceKind;
  title: string;
  content: string;
  url: string;
  updatedAt: string;
  metadata: Record<string, string | number | boolean | null>;
}

export interface SearchResult {
  document: KnowledgeDocument;
  score: number;
}

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  message: string;
  history: ChatTurn[];
  userId: string;
}

export interface ChatAnswer {
  answer: string;
  citations: Citation[];
}

export interface UserSession {
  userId: string;
  name?: string;
  avatarUrl?: string;
  accessToken: string;
}

export interface SyncTarget {
  token: string;
  kind: SourceKind;
  title?: string;
  url?: string;
  updatedAt?: string;
}
