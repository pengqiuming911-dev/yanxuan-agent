import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

const OAUTH_STATE_COOKIE = "feishu_oauth_state";
const OAUTH_STATE_TTL_SECONDS = 60 * 10;

function getStateSecret() {
  return process.env.FEISHU_SESSION_SECRET ?? process.env.FEISHU_APP_SECRET ?? "dev-session-secret";
}

function sign(value: string) {
  return createHmac("sha256", getStateSecret()).update(value).digest("base64url");
}

export function createOAuthState() {
  const value = randomUUID();
  return { value, cookieValue: `${value}.${sign(value)}` };
}

export function isValidOAuthState(raw: string | undefined, expected: string | null) {
  if (!raw || !expected) {
    return false;
  }

  const [value, signature] = raw.split(".");
  if (!value || !signature || value !== expected) {
    return false;
  }

  const left = Buffer.from(signature);
  const right = Buffer.from(sign(value));
  return left.length === right.length && timingSafeEqual(left, right);
}

export function buildOAuthStateCookie(cookieValue: string) {
  return [
    `${OAUTH_STATE_COOKIE}=${cookieValue}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    process.env.NODE_ENV === "production" ? "Secure" : "",
    `Max-Age=${OAUTH_STATE_TTL_SECONDS}`
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearOAuthStateCookie() {
  return `${OAUTH_STATE_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export function getOAuthStateCookieName() {
  return OAUTH_STATE_COOKIE;
}
