import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, "../../..");
const dataDir = path.join(repoRoot, ".data", "web");
const statusFile = path.join(dataDir, "sync-status.json");

export interface SyncFolderDetail {
  folder: string;
  ok: boolean;
  discovered?: number;
  synced?: number;
  skipped?: number;
  failed?: number;
  error?: string;
  warnings?: string[];
}

export interface SyncStatusPayload {
  state: "idle" | "running" | "completed" | "failed";
  startedAt?: string;
  finishedAt?: string;
  currentFolder?: string | null;
  totalFolders: number;
  completedFolders: number;
  syncedDocuments: number;
  skippedDocuments: number;
  error?: string;
  details: SyncFolderDetail[];
}

const defaultStatus: SyncStatusPayload = {
  state: "idle",
  totalFolders: 0,
  completedFolders: 0,
  syncedDocuments: 0,
  skippedDocuments: 0,
  details: []
};

export function readSyncStatus(): SyncStatusPayload {
  if (!fs.existsSync(statusFile)) {
    return defaultStatus;
  }

  try {
    return JSON.parse(fs.readFileSync(statusFile, "utf8")) as SyncStatusPayload;
  } catch {
    return defaultStatus;
  }
}

export function writeSyncStatus(status: SyncStatusPayload) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(statusFile, JSON.stringify(status, null, 2), "utf8");
}

export function createRunningStatus(totalFolders: number): SyncStatusPayload {
  return {
    state: "running",
    startedAt: new Date().toISOString(),
    currentFolder: null,
    totalFolders,
    completedFolders: 0,
    syncedDocuments: 0,
    skippedDocuments: 0,
    details: []
  };
}
