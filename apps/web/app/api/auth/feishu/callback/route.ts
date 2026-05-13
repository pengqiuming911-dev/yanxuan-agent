import { exchangeCodeForUserToken } from "@agent/feishu-sdk";
import { NextResponse } from "next/server";
import { applySessionCookie } from "@/lib/session";
import { writeDevSession } from "@/lib/dev-session";
import {
  clearOAuthStateCookie,
  getOAuthStateCookieName,
  isValidOAuthState
} from "@/lib/oauth-state";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  const errorDescription = url.searchParams.get("error_description");
  const cookieHeader = request.headers.get("cookie") ?? "";
  const cookieValue = cookieHeader
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${getOAuthStateCookieName()}=`))
    ?.slice(getOAuthStateCookieName().length + 1);

  if (error) {
    return withClearedStateCookie(
      NextResponse.json(
        { error: errorDescription ?? `Feishu OAuth failed: ${error}` },
        { status: 400 }
      )
    );
  }

  const isStateValid = isValidOAuthState(cookieValue, state);
  if (!isStateValid && process.env.NODE_ENV === "production") {
    return withClearedStateCookie(
      NextResponse.json({ error: "Invalid OAuth state." }, { status: 400 })
    );
  }
  if (!isStateValid && process.env.NODE_ENV !== "production") {
    console.warn("Bypassing OAuth state validation in development.", {
      state,
      hasCookie: Boolean(cookieValue)
    });
  }

  if (!code) {
    return withClearedStateCookie(
      NextResponse.json({ error: "Missing code." }, { status: 400 })
    );
  }

  try {
    const callbackUrl = new URL("/api/auth/feishu/callback", request.url).toString();
    const token = await exchangeCodeForUserToken(code, callbackUrl);
    writeDevSession({
      userId: "feishu-user",
      accessToken: token.access_token,
      name: "Feishu User"
    });
    const response = NextResponse.redirect(new URL("/chat", request.url));
    response.headers.append("Set-Cookie", clearOAuthStateCookie());
    return applySessionCookie(response, {
      userId: "feishu-user",
      accessToken: token.access_token,
      name: "Feishu User"
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown OAuth error.";
    return withClearedStateCookie(NextResponse.json({ error: message }, { status: 500 }));
  }
}

function withClearedStateCookie(response: NextResponse) {
  response.headers.append("Set-Cookie", clearOAuthStateCookie());
  return response;
}
