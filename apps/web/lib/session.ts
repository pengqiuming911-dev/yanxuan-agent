import { createHmac, timingSafeEqual } from "node:crypto";
import type { UserSession } from "@agent/shared-types";
import { cookies } from "next/headers";
import { readDevSession } from "@/lib/dev-session";

const SESSION_COOKIE = "feishu_user_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

interface StoredSession {
  userId: string;
  accessToken: string;
  name?: string;
  avatarUrl?: string;
}

function getSessionSecret() {
  return process.env.FEISHU_SESSION_SECRET ?? process.env.FEISHU_APP_SECRET ?? "dev-session-secret";
}

function encodePayload(session: StoredSession) {
  return Buffer.from(JSON.stringify(session), "utf8").toString("base64url");
}

function decodePayload(value: string) {
  return JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as StoredSession;
}

function sign(payload: string) {
  return createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
}

function serializeSession(session: StoredSession) {
  const payload = encodePayload(session);
  return `${payload}.${sign(payload)}`;
}

function parseSessionCookie(raw: string | undefined): UserSession | null {
  if (!raw) return null;
  const [payload, signature] = raw.split(".");
  if (!payload || !signature) return null;

  const expected = sign(payload);
  const left = Buffer.from(signature);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return null;
  }

  try {
    return decodePayload(payload);
  } catch {
    return null;
  }
}

export async function getCurrentSession() {
  const cookieStore = await cookies();
  const cookieValue = cookieStore.get(SESSION_COOKIE)?.value;
  const fromCookie = parseSessionCookie(cookieValue);
  if (fromCookie) {
    return fromCookie;
  }

  const fromDevFile = readDevSession();
  if (fromDevFile) {
    return fromDevFile;
  }

  const fallbackToken = process.env.FEISHU_USER_ACCESS_TOKEN;
  if (!fallbackToken) {
    return null;
  }

  return {
    userId: "local-dev-user",
    accessToken: fallbackToken,
    name: "Local Dev User"
  };
}

export async function requireCurrentSession() {
  const session = await getCurrentSession();
  if (!session) {
    throw new Error("You must sign in with Feishu before using chat or sync.");
  }
  return session;
}

export function applySessionCookie(
  response: Response | import("next/server").NextResponse,
  session: StoredSession
) {
  response.headers.append(
    "Set-Cookie",
    [
      `${SESSION_COOKIE}=${serializeSession(session)}`,
      "Path=/",
      "HttpOnly",
      "SameSite=Lax",
      process.env.NODE_ENV === "production" ? "Secure" : "",
      `Max-Age=${SESSION_TTL_SECONDS}`
    ]
      .filter(Boolean)
      .join("; ")
  );
  return response;
}

export function clearSessionCookie(response: Response | import("next/server").NextResponse) {
  response.headers.append(
    "Set-Cookie",
    `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`
  );
  return response;
}
