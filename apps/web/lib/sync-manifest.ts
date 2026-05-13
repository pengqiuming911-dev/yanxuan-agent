import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { SyncTarget } from "@agent/shared-types";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, "../../..");
const dataDir = path.join(repoRoot, ".data", "web");
const manifestFile = path.join(dataDir, "sync-manifest.json");

interface SyncManifestEntry {
  token: string;
  kind: SyncTarget["kind"];
  updatedAt?: string;
  title?: string;
  url?: string;
  syncedAt: string;
}

interface SyncManifestPayload {
  entries: Record<string, SyncManifestEntry>;
}

const emptyManifest: SyncManifestPayload = {
  entries: {}
};

export function readSyncManifest(): SyncManifestPayload {
  if (!fs.existsSync(manifestFile)) {
    return emptyManifest;
  }

  try {
    return JSON.parse(fs.readFileSync(manifestFile, "utf8")) as SyncManifestPayload;
  } catch {
    return emptyManifest;
  }
}

export function writeSyncManifest(manifest: SyncManifestPayload) {
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), "utf8");
}

export function shouldSkipSync(manifest: SyncManifestPayload, target: SyncTarget) {
  if (!target.updatedAt) {
    return false;
  }

  const entry = manifest.entries[toManifestKey(target)];
  return entry?.updatedAt === target.updatedAt;
}

export function markTargetSynced(manifest: SyncManifestPayload, target: SyncTarget) {
  manifest.entries[toManifestKey(target)] = {
    token: target.token,
    kind: target.kind,
    updatedAt: target.updatedAt,
    title: target.title,
    url: target.url,
    syncedAt: new Date().toISOString()
  };
}

function toManifestKey(target: SyncTarget) {
  return `${target.kind}:${target.token}`;
}
