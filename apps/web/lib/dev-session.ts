import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(currentDir, "../../..");
const dataDir = path.join(repoRoot, ".data", "web");
const sessionFile = path.join(dataDir, "dev-session.json");

interface DevSessionPayload {
  userId: string;
  accessToken: string;
  name?: string;
  avatarUrl?: string;
}

export function writeDevSession(session: DevSessionPayload) {
  if (process.env.NODE_ENV === "production") {
    return;
  }

  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(sessionFile, JSON.stringify(session, null, 2), "utf8");
}

export function readDevSession(): DevSessionPayload | null {
  if (process.env.NODE_ENV === "production") {
    return null;
  }

  if (!fs.existsSync(sessionFile)) {
    return null;
  }

  try {
    return JSON.parse(fs.readFileSync(sessionFile, "utf8")) as DevSessionPayload;
  } catch {
    return null;
  }
}
