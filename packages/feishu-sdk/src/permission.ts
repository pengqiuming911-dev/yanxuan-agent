const FEISHU_OPEN_BASE_URL =
  process.env.FEISHU_OPEN_BASE_URL ?? "https://open.feishu.cn";

const permissionCache = new Map<string, { value: boolean; expiresAt: number }>();

export async function checkDocumentPermission(userAccessToken: string, documentId: string) {
  const cacheKey = `${userAccessToken.slice(0, 12)}:${documentId}`;
  const cached = permissionCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const response = await fetch(
    `${FEISHU_OPEN_BASE_URL}/open-apis/drive/v1/permissions/${documentId}/public`,
    {
      headers: {
        Authorization: `Bearer ${userAccessToken}`
      }
    }
  );

  const allowed = response.ok;
  permissionCache.set(cacheKey, {
    value: allowed,
    expiresAt: Date.now() + 10 * 60_000
  });

  return allowed;
}
