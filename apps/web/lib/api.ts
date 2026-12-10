export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
export async function api<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(API + path, { credentials: "include", ...init,
    headers: init.body instanceof FormData ? init.headers : { "Content-Type": "application/json", ...init.headers } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || r.statusText), { status: r.status });
  return j;
}
