import "./load-env";
import {
  extractFolderToken,
  fetchKnowledgeDocument,
  listFolderTargets
} from "@agent/feishu-sdk";
import type { SyncTarget } from "@agent/shared-types";
import { uploadDocument } from "@agent/vectordb-client";

function loadTargets(): SyncTarget[] {
  const raw = process.env.SYNC_ROOT_TOKENS ?? "";
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const [kind, token] = item.split(":");
      return {
        kind: (kind === "sheet" ? "sheet" : kind === "folder" ? "folder" : "doc") as SyncTarget["kind"],
        token
      };
    });
}

function loadFolderInputs() {
  const raw = process.env.SYNC_ROOT_FOLDERS ?? "";
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .map(extractFolderToken)
    .filter(Boolean);
}

async function main() {
  const accessToken = process.env.FEISHU_USER_ACCESS_TOKEN;
  if (!accessToken) {
    throw new Error("FEISHU_USER_ACCESS_TOKEN is required for user-scoped sync.");
  }

  const directTargets = loadTargets();
  const folderInputs = loadFolderInputs();
  const folderTargets = (
    await Promise.all(
      folderInputs.map(async (folder) => {
        try {
          return await listFolderTargets(folder, accessToken);
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          console.warn(`skip folder ${folder}: ${message}`);
          return [];
        }
      })
    )
  ).flat();
  const targets = dedupeTargets([...directTargets, ...folderTargets]).filter(
    (target) => target.kind === "doc" || target.kind === "sheet"
  );

  if (!targets.length) {
    throw new Error(
      "No accessible sync targets were found. Check Feishu app scopes and whether the folders have been granted to the app."
    );
  }

  for (const target of targets) {
    try {
      const document = await syncTargetWithToken(target, accessToken);
      console.log(`synced ${document.kind}:${document.id} ${document.title}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`skip target ${target.kind}:${target.token}: ${message}`);
    }
  }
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

async function syncTargetWithToken(target: SyncTarget, accessToken: string) {
  const document = await fetchKnowledgeDocument(target, accessToken);
  await uploadDocument(document);
  return document;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
