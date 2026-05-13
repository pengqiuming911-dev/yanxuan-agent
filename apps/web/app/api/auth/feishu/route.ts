import { NextResponse } from "next/server";
import { getFeishuOAuthUrl } from "@agent/feishu-sdk";
import { buildOAuthStateCookie, createOAuthState } from "@/lib/oauth-state";

export async function GET(request: Request) {
  const callbackUrl = new URL("/api/auth/feishu/callback", request.url).toString();
  const { value, cookieValue } = createOAuthState();
  const response = NextResponse.redirect(getFeishuOAuthUrl(value, callbackUrl));

  response.headers.append("Set-Cookie", buildOAuthStateCookie(cookieValue));
  return response;
}
