"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

type Doc = { id: string; name: string; summary?: string; suggested_questions?: string[]; current_version?: number; page_count?: number; latest?: { status: string; error?: string; version: number } };
type Cit = { n: number; name: string; page: number; snippet: string };
type Msg = { role: "user" | "assistant"; content: string; citations?: Cit[] };

export default function AppPage() {
  const router = useRouter();
  const [me, setMe] = useState<string>(); const [docs, setDocs] = useState<Doc[]>([]);
  const [selected, setSelected] = useState<string[]>([]); const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState(""); const [busy, setBusy] = useState(false); const [openCit, setOpenCit] = useState<Cit | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () => api<Doc[]>("/documents").then(setDocs);
  useEffect(() => { api("/me").then(u => setMe(u.email)).catch(() => router.push("/login")); load(); }, []);
  useEffect(() => { // poll while anything is processing
    if (!docs.some(d => d.latest?.status === "processing")) return;
    const t = setTimeout(load, 2000); return () => clearTimeout(t);
  }, [docs]);

  async function uploadFiles(files: FileList | null) {
    for (const f of Array.from(files || [])) { const fd = new FormData(); fd.append("file", f); await api("/documents", { method: "POST", body: fd }).catch(e => alert(e.message)); }
    if (fileRef.current) fileRef.current.value = ""; load();
  }
  async function del(d: Doc) {
    if (!confirm(`Permanently delete "${d.name}" and everything extracted from it?`)) return;
    await api(`/documents/${d.id}`, { method: "DELETE" }); setSelected(s => s.filter(x => x !== d.id)); load();
  }
  async function ask(question: string) {
    if (!question.trim() || busy) return;
    const history = msgs.map(({ role, content }) => ({ role, content }));
    setMsgs(m => [...m, { role: "user", content: question }]); setInput(""); setBusy(true);
    try { const r = await api("/chat", { method: "POST", body: JSON.stringify({ question, history, documentIds: selected.length ? selected : undefined }) });
      setMsgs(m => [...m, { role: "assistant", content: r.answer, citations: r.citations }]); }
    catch (e: any) { setMsgs(m => [...m, { role: "assistant", content: "Error: " + e.message }]); }
    setBusy(false);
  }
  const logout = async () => { await api("/auth/logout", { method: "POST" }); router.push("/login"); };

  return <div className="flex h-screen">
    <aside className="w-80 border-r bg-white p-4 overflow-y-auto">
      <div className="flex justify-between items-center mb-4"><span className="text-sm text-slate-500 truncate">{me}</span><button onClick={logout} className="text-sm text-indigo-600">Sign out</button></div>
      <label className="block border-2 border-dashed rounded-lg p-4 text-center cursor-pointer hover:bg-slate-50">
        <span className="text-sm">Upload PDF / text<br /><span className="text-xs text-slate-500">Same filename = new version</span></span>
        <input ref={fileRef} type="file" multiple accept=".pdf,.txt,.md" hidden onChange={e => uploadFiles(e.target.files)} />
      </label>
      <p className="text-xs text-slate-500 mt-4 mb-2">{selected.length ? `Asking ${selected.length} selected` : "Asking all documents"}</p>
      <ul className="space-y-2">{docs.map(d => <li key={d.id} className="border rounded p-2 text-sm">
        <div className="flex gap-2 items-start">
          <input type="checkbox" className="mt-1" checked={selected.includes(d.id)} onChange={e => setSelected(s => e.target.checked ? [...s, d.id] : s.filter(x => x !== d.id))} />
          <div className="flex-1 min-w-0"><div className="font-medium truncate" title={d.name}>{d.name}</div>
            <div className="text-xs text-slate-500">{d.current_version ? `v${d.current_version} · ${d.page_count} pages` : ""}
              {d.latest?.status === "processing" && <span className="text-amber-600"> · processing v{d.latest.version}…</span>}
              {d.latest?.status === "failed" && <span className="text-red-600"> · v{d.latest.version} failed: {d.latest.error}</span>}</div></div>
          <button onClick={() => del(d)} className="text-red-500 text-xs">Delete</button>
        </div>
        {d.summary && <details className="mt-1"><summary className="text-xs text-indigo-600 cursor-pointer">What's in it?</summary>
          <p className="text-xs mt-1">{d.summary}</p>
          {d.suggested_questions?.map(qn => <button key={qn} onClick={() => ask(qn)} className="block text-left text-xs text-indigo-700 hover:underline mt-1">→ {qn}</button>)}</details>}
      </li>)}</ul>
    </aside>
    <main className="flex-1 flex flex-col">
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {!msgs.length && <p className="text-slate-500 text-center mt-20">Upload documents, then ask a question. Every answer links to the page it came from.</p>}
        {msgs.map((m, i) => <div key={i} className={m.role === "user" ? "text-right" : ""}>
          <div className={`inline-block max-w-2xl rounded-lg px-4 py-2 text-left whitespace-pre-wrap ${m.role === "user" ? "bg-indigo-600 text-white" : "bg-white border"}`}>{m.content}
            {!!m.citations?.length && <div className="mt-2 flex flex-wrap gap-1">{m.citations.map(c =>
              <button key={c.n} onClick={() => setOpenCit(c)} className="text-xs bg-slate-100 rounded px-2 py-0.5 hover:bg-slate-200">[{c.n}] {c.name} · p.{c.page}</button>)}</div>}
          </div></div>)}
        {busy && <p className="text-slate-400">Searching your documents…</p>}
      </div>
      <form onSubmit={e => { e.preventDefault(); ask(input); }} className="border-t p-4 flex gap-2 bg-white">
        <input className="flex-1 border rounded p-2" value={input} onChange={e => setInput(e.target.value)} placeholder="Ask a question about your documents" />
        <button disabled={busy} className="bg-indigo-600 text-white rounded px-4 disabled:opacity-50">Ask</button>
      </form>
    </main>
    {openCit && <div className="fixed inset-0 bg-black/40 flex items-center justify-center" onClick={() => setOpenCit(null)}>
      <div className="bg-white rounded-lg p-6 max-w-xl" onClick={e => e.stopPropagation()}>
        <h3 className="font-semibold mb-2">[{openCit.n}] {openCit.name} — page {openCit.page}</h3>
        <pre className="text-sm whitespace-pre-wrap bg-slate-50 p-3 rounded max-h-96 overflow-auto">{openCit.snippet}…</pre>
        <button onClick={() => setOpenCit(null)} className="mt-3 text-indigo-600">Close</button></div></div>}
  </div>;
}
