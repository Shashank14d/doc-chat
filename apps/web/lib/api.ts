export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
export async function api<T = any>(path: string, init: RequestInit = {}): Promise<T> {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  const headers: Record<string, string> = { ...(init.headers as Record<string, string>) };
  if (!(init.body instanceof FormData)) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = "Bearer " + token;
  const r = await fetch(API + path, { credentials: "include", ...init, headers });
  const j = await r.json().catch(() => ({}));
  if (j.token) localStorage.setItem("token", j.token);
  if (path === "/auth/logout" || r.status === 401) localStorage.removeItem("token");
  if (!r.ok) throw Object.assign(new Error(j.error || r.statusText), { status: r.status });
  return j;
}
