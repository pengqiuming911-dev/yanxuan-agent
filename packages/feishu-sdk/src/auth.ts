const FEISHU_OPEN_BASE_URL =
  process.env.FEISHU_OPEN_BASE_URL ?? "https://open.feishu.cn";
const FEISHU_AUTH_BASE_URL =
  process.env.FEISHU_AUTH_BASE_URL ?? "https://accounts.feishu.cn";

interface TenantTokenResponse {
  tenant_access_token: string;
  expire: number;
  code?: number;
  msg?: string;
}

interface UserTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  code?: number;
  msg?: string;
}

let tenantTokenCache:
  | {
      token: string;
      expiresAt: number;
    }
  | undefined;

async function postJson<T>(path: string, body: Record<string, unknown>) {
  const response = await fetch(`${FEISHU_OPEN_BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(
      `Feishu request failed: ${response.status} ${response.statusText}${errorBody ? ` - ${errorBody}` : ""}`
    );
  }

  return (await response.json()) as T;
}

export function getFeishuOAuthUrl(state: string, redirectUri = process.env.FEISHU_REDIRECT_URI) {
  const appId = process.env.FEISHU_APP_ID;

  if (!appId || !redirectUri) {
    throw new Error("FEISHU_APP_ID and FEISHU_REDIRECT_URI are required.");
  }

  const params = new URLSearchParams({
    app_id: appId,
    redirect_uri: redirectUri,
    response_type: "code",
    state
  });

  return `${FEISHU_AUTH_BASE_URL}/open-apis/authen/v1/authorize?${params.toString()}`;
}

export async function getTenantAccessToken(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && tenantTokenCache && tenantTokenCache.expiresAt > now + 60_000) {
    return tenantTokenCache.token;
  }

  const appId = process.env.FEISHU_APP_ID;
  const appSecret = process.env.FEISHU_APP_SECRET;
  if (!appId || !appSecret) {
    throw new Error("FEISHU_APP_ID and FEISHU_APP_SECRET are required.");
  }

  const data = await postJson<TenantTokenResponse>(
    "/open-apis/auth/v3/tenant_access_token/internal",
    { app_id: appId, app_secret: appSecret }
  );

  if (!data.tenant_access_token) {
    throw new Error(`Unable to get tenant access token: ${data.msg ?? "unknown error"}`);
  }

  tenantTokenCache = {
    token: data.tenant_access_token,
    expiresAt: now + data.expire * 1000
  };

  return data.tenant_access_token;
}

export async function exchangeCodeForUserToken(
  code: string,
  redirectUri = process.env.FEISHU_REDIRECT_URI
) {
  const appId = process.env.FEISHU_APP_ID;
  const appSecret = process.env.FEISHU_APP_SECRET;
  if (!appId || !appSecret) {
    throw new Error("FEISHU_APP_ID and FEISHU_APP_SECRET are required.");
  }

  const payload: Record<string, string> = {
    grant_type: "authorization_code",
    code,
    client_id: appId,
    client_secret: appSecret
  };
  if (redirectUri) {
    payload.redirect_uri = redirectUri;
  }

  const data = await postJson<UserTokenResponse>("/open-apis/authen/v2/oauth/token", payload);

  if (!data.access_token) {
    throw new Error(`Unable to exchange user token: ${data.msg ?? "unknown error"}`);
  }

  return data;
}
