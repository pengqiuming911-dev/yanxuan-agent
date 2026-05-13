import {
  fetchKnowledgeDocument,
  listFolderTargets
} from "@agent/feishu-sdk";
import { uploadDocument } from "@agent/vectordb-client";
import { NextResponse } from "next/server";
import { requireCurrentSession } from "@/lib/session";
import {
  markTargetSynced,
  readSyncManifest,
  shouldSkipSync,
  writeSyncManifest
} from "@/lib/sync-manifest";
import {
  createRunningStatus,
  readSyncStatus,
  writeSyncStatus,
  type SyncFolderDetail
} from "@/lib/sync-status";

function loadFolderInputs() {
  return (process.env.SYNC_ROOT_FOLDERS ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export async function POST() {
  try {
    const session = await requireCurrentSession();
    const folders = loadFolderInputs();

    if (!folders.length) {
      return NextResponse.json({ error: "SYNC_ROOT_FOLDERS is empty." }, { status: 400 });
    }

    const currentStatus = readSyncStatus();
    if (currentStatus.state === "running") {
      return NextResponse.json({
        ok: true,
        started: false,
        status: currentStatus
      });
    }

    const status = createRunningStatus(folders.length);
    writeSyncStatus(status);

    void runConfiguredSync(folders, session.accessToken);

    return NextResponse.json({
      ok: true,
      started: true,
      status
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown sync error.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

async function runConfiguredSync(folders: string[], accessToken: string) {
  const status = createRunningStatus(folders.length);
  const manifest = readSyncManifest();
  writeSyncStatus(status);

  for (const folder of folders) {
    status.currentFolder = folder;
    writeSyncStatus(status);

    try {
      const targets = await listFolderTargets(folder, accessToken);
      const syncable = targets.filter(
        (target) => target.kind === "doc" || target.kind === "sheet"
      );

      let syncedForFolder = 0;
      let skippedForFolder = 0;
      let failedForFolder = 0;
      const warnings: string[] = [];

      for (const target of syncable) {
        if (shouldSkipSync(manifest, target)) {
          skippedForFolder += 1;
          status.skippedDocuments += 1;
          writeSyncStatus(status);
          continue;
        }

        try {
          const document = await fetchKnowledgeDocument(target, accessToken);
          await uploadDocument(document);
          markTargetSynced(manifest, target);
          writeSyncManifest(manifest);
          syncedForFolder += 1;
          status.syncedDocuments += 1;
          writeSyncStatus(status);
        } catch (error) {
          failedForFolder += 1;
          warnings.push(
            `${target.kind}:${target.token} - ${
              error instanceof Error ? error.message : String(error)
            }`
          );
          writeSyncStatus(status);
        }
      }

      status.details.push({
        folder,
        ok: failedForFolder === 0,
        discovered: syncable.length,
        synced: syncedForFolder,
        skipped: skippedForFolder,
        failed: failedForFolder,
        error:
          failedForFolder > 0
            ? `${failedForFolder} item(s) failed during sync.`
            : undefined,
        warnings: warnings.length ? warnings : undefined
      } satisfies SyncFolderDetail);
    } catch (error) {
      status.details.push({
        folder,
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      } satisfies SyncFolderDetail);
    }

    status.completedFolders += 1;
    writeSyncStatus(status);
  }

  status.currentFolder = null;
  status.finishedAt = new Date().toISOString();
  status.state = status.details.every((item) => item.ok) ? "completed" : "failed";
  if (status.state === "failed") {
    status.error = "Some folders failed during sync.";
  }
  writeSyncStatus(status);
}
