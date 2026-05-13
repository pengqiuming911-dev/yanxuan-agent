export async function vectorRequest<T>(path: string, init?: RequestInit) {
  const vectorDbBaseUrl = process.env.VECTOR_DB_BASE_URL;
  const vectorDbApiKey = process.env.VECTOR_DB_API_KEY;

  if (!vectorDbBaseUrl) {
    throw new Error("VECTOR_DB_BASE_URL is required.");
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string> | undefined)
  };
  if (vectorDbApiKey) {
    headers.Authorization = `Bearer ${vectorDbApiKey}`;
  }

  const response = await fetch(`${vectorDbBaseUrl}${path}`, {
    ...init,
    headers
  });

  if (!response.ok) {
    throw new Error(`VectorDB request failed: ${response.status} ${response.statusText}`);
  }

  return (await response.json()) as T;
}
