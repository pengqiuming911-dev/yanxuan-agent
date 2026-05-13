import type { KnowledgeDocument, SourceKind, SyncTarget } from "@agent/shared-types";
import { getTenantAccessToken } from "./auth";
import { fetchDocumentByToken } from "./docs";
import { fetchSheetByToken } from "./sheets";

const FEISHU_OPEN_BASE_URL =
  process.env.FEISHU_OPEN_BASE_URL ?? "https://open.feishu.cn";

interface DriveFileItem {
  token: string;
  name?: string;
  type?: string;
  url?: string;
  modified_time?: string;
  parent_token?: string;
  shortcut_info?: {
    target_token?: string;
    target_type?: string;
  };
}

interface DriveListResponse {
  data?: {
    files?: DriveFileItem[];
    has_more?: boolean;
    next_page_token?: string;
  };
  code?: number;
  msg?: string;
}

function normalizeKind(type?: string): SourceKind | undefined {
  switch (type) {
    case "doc":
    case "docx":
      return "doc";
    case "sheet":
    case "spreadsheet":
      return "sheet";
    case "wiki":
      return "wiki";
    case "folder":
      return "folder";
    default:
      return undefined;
  }
}

function normalizeFileTarget(file: DriveFileItem): SyncTarget | undefined {
  const shortcutTargetType = file.shortcut_info?.target_type;
  const shortcutTargetToken = file.shortcut_info?.target_token;

  if (shortcutTargetType && shortcutTargetToken) {
    const kind = normalizeKind(shortcutTargetType);
    if (!kind) return undefined;
    return {
      kind,
      token: shortcutTargetToken,
      title: file.name,
      url: file.url,
      updatedAt: file.modified_time
    };
  }

  const kind = normalizeKind(file.type);
  if (!kind) return undefined;
  return {
    kind,
    token: file.token,
    title: file.name,
    url: file.url,
    updatedAt: file.modified_time
  };
}

export function extractFolderToken(input: string) {
  const trimmed = input.trim();
  if (!trimmed) return "";

  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    return trimmed;
  }

  try {
    const url = new URL(trimmed);
    const match = url.pathname.match(/\/drive\/folder\/([^/?#]+)/);
    return match?.[1] ?? "";
  } catch {
    return "";
  }
}

export async function listFolderTargets(
  folderInput: string,
  accessToken?: string
): Promise<SyncTarget[]> {
  const folderToken = extractFolderToken(folderInput);
  if (!folderToken) {
    throw new Error(`Invalid Feishu folder input: ${folderInput}`);
  }

  const resolvedToken = accessToken ?? (await getTenantAccessToken());
  const discovered: SyncTarget[] = [];
  const visitedFolders = new Set<string>();
  const queue = [folderToken];

  while (queue.length) {
    const currentFolder = queue.shift();
    if (!currentFolder || visitedFolders.has(currentFolder)) continue;
    visitedFolders.add(currentFolder);

    let pageToken = "";
    let hasMore = true;

    while (hasMore) {
      const query = new URLSearchParams({
        folder_token: currentFolder,
        page_size: "50"
      });
      if (pageToken) {
        query.set("page_token", pageToken);
      }

      const response = await fetch(`${FEISHU_OPEN_BASE_URL}/open-apis/drive/v1/files?${query}`, {
        headers: {
          Authorization: `Bearer ${resolvedToken}`
        }
      });

      if (!response.ok) {
        const body = await response.text();
        throw new Error(
          `Unable to list Feishu folder ${currentFolder}: ${response.status} ${body}`
        );
      }

      const payload = (await response.json()) as DriveListResponse;
      const files = payload.data?.files ?? [];

      for (const file of files) {
        const target = normalizeFileTarget(file);
        if (!target) continue;

        if (target.kind === "folder") {
          queue.push(target.token);
          continue;
        }

        if (target.kind === "doc" || target.kind === "sheet") {
          discovered.push(target);
        }
      }

      hasMore = Boolean(payload.data?.has_more);
      pageToken = payload.data?.next_page_token ?? "";
    }
  }

  return dedupeTargets(discovered);
}

function dedupeTargets(targets: SyncTarget[]) {
  const seen = new Set<string>();
  return targets.filter((target) => {
    const key = `${target.kind}:${target.token}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function fetchKnowledgeDocument(
  target: SyncTarget,
  accessToken?: string
): Promise<KnowledgeDocument> {
  switch (target.kind) {
    case "doc":
      return fetchDocumentByToken(target.token, accessToken, {
        title: target.title,
        url: target.url,
        updatedAt: target.updatedAt
      });
    case "sheet":
      return fetchSheetByToken(target.token, accessToken, "A1:Z200", {
        title: target.title,
        url: target.url,
        updatedAt: target.updatedAt
      });
    default:
      throw new Error(`Unsupported sync target kind: ${target.kind}`);
  }
}
