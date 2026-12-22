export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string | null; retries?: number } = {}
): Promise<T> {
  const { token, headers, retries = 2, ...rest } = options;
  const method = (rest.method ?? "GET").toUpperCase();
  const canRetry = method === "GET";

  let lastErr: unknown;
  for (let attempt = 0; attempt <= (canRetry ? retries : 0); attempt++) {
    try {
      const res = await fetch(`${API_URL}${path}`, {
        ...rest,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(headers ?? {}),
        },
      });

      if (canRetry && res.status >= 502 && res.status <= 504 && attempt < retries) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new ApiError(
          res.status,
          data?.error?.code ?? "API_ERROR",
          data?.error?.message ?? `Request failed with status ${res.status}`
        );
      }
      return data as T;
    } catch (err) {
      lastErr = err;
      if (err instanceof ApiError) throw err;
      if (canRetry && attempt < retries) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}
