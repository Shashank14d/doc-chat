"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [err, setErr] = useState("");
  const router = useRouter();
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    try { await api(`/auth/${mode}`, { method: "POST", body: JSON.stringify({ email, password }) }); router.push("/app"); }
    catch (e: any) { setErr(e.message); }
  }
  return <main className="max-w-sm mx-auto mt-24 p-6 bg-white rounded-xl shadow">
    <h1 className="text-2xl font-semibold mb-4">{mode === "login" ? "Sign in" : "Create account"}</h1>
    <form onSubmit={submit} className="space-y-3">
      <input className="w-full border rounded p-2" type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} required />
      <input className="w-full border rounded p-2" type="password" placeholder="Password (8+ chars)" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} />
      {err && <p className="text-red-600 text-sm">{err}</p>}
      <button className="w-full bg-indigo-600 text-white rounded p-2">{mode === "login" ? "Sign in" : "Sign up"}</button>
    </form>
    <p className="text-sm mt-4">{mode === "login" ? <>No account? <Link className="text-indigo-600" href="/signup">Sign up</Link></> : <>Have an account? <Link className="text-indigo-600" href="/login">Sign in</Link></>}</p>
  </main>;
}
