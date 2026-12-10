import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import multer from "multer";
import bcrypt from "bcryptjs";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { q, pool } from "./db.js";
import { requireAuth, setSession, AuthedRequest, cookieOpts } from "./auth.js";
import { ingest } from "./ingest.js";
import { answer } from "./rag.js";
import { readFileSync } from "fs";
import path from "path";

const app = express();
app.set("trust proxy", 1);
app.get("/health", (_req, res) => res.json({ ok: true }));
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });
const uid = (req: express.Request) => (req as AuthedRequest).userId;
const authLimiter = rateLimit({ windowMs: 15 * 60e3, limit: 30 });

const Creds = z.object({ email: z.string().email().toLowerCase(), password: z.string().min(8).max(200) });
app.post("/auth/signup", authLimiter, async (req, res) => {
  const p = Creds.safeParse(req.body); if (!p.success) return res.status(400).json({ error: "Valid email and 8+ char password required" });
  try {
    const [u] = await q("INSERT INTO users(email,password_hash) VALUES($1,$2) RETURNING id", [p.data.email, await bcrypt.hash(p.data.password, 12)]);
    res.json({ ok: true, token: setSession(res, u.id) });
  } catch { res.status(409).json({ error: "Email already registered" }); }
});
app.post("/auth/login", authLimiter, async (req, res) => {
  const p = Creds.safeParse(req.body); if (!p.success) return res.status(400).json({ error: "Invalid credentials" });
  const [u] = await q("SELECT id,password_hash FROM users WHERE email=$1", [p.data.email]);
  if (!u || !(await bcrypt.compare(p.data.password, u.password_hash))) return res.status(401).json({ error: "Invalid credentials" });
  res.json({ ok: true, token: setSession(res, u.id) });
});
app.post("/auth/logout", (_req, res) => { res.clearCookie("session", cookieOpts); res.json({ ok: true }); });
app.get("/me", requireAuth, async (req, res) => { const [u] = await q("SELECT email FROM users WHERE id=$1", [uid(req)]); res.json(u); });

app.get("/documents", requireAuth, async (req, res) => {
  res.json(await q(`SELECT d.id,d.name,d.summary,d.suggested_questions,d.created_at,
      cur.version AS current_version, cur.page_count,
      (SELECT json_build_object('status',v.status,'error',v.error,'version',v.version) FROM document_versions v WHERE v.document_id=d.id ORDER BY v.version DESC LIMIT 1) AS latest
    FROM documents d LEFT JOIN document_versions cur ON cur.id=d.current_version_id WHERE d.user_id=$1 ORDER BY d.created_at DESC`, [uid(req)]));
});

app.post("/documents", requireAuth, upload.single("file"), async (req, res) => {
  const f = req.file; if (!f) return res.status(400).json({ error: "No file" });
  const okType = f.mimetype === "application/pdf" || f.mimetype.startsWith("text/");
  if (!okType) return res.status(415).json({ error: "PDF or text files only" });
  const name = f.originalname.slice(0, 200);
  // Same name = new version of the existing document.
  const [doc] = await q("INSERT INTO documents(user_id,name) VALUES($1,$2) ON CONFLICT(user_id,name) DO UPDATE SET name=EXCLUDED.name RETURNING id", [uid(req), name]);
  const [ver] = await q("INSERT INTO document_versions(document_id,version) VALUES($1,(SELECT COALESCE(MAX(version),0)+1 FROM document_versions WHERE document_id=$1)) RETURNING id,version", [doc.id]);
  ingest(uid(req), doc.id, ver.id, f.buffer, f.mimetype); // async; client polls /documents
  res.status(202).json({ id: doc.id, version: ver.version });
});

app.delete("/documents/:id", requireAuth, async (req, res) => {
  // Cascades remove versions + chunks + embeddings. Raw file is never persisted, so nothing else to clean.
  const r = await pool.query("DELETE FROM documents WHERE id=$1 AND user_id=$2", [req.params.id, uid(req)]);
  if (!r.rowCount) return res.status(404).json({ error: "Not found" });
  res.json({ ok: true });
});

app.delete("/me", requireAuth, async (req, res) => { await q("DELETE FROM users WHERE id=$1", [uid(req)]); res.clearCookie("session", cookieOpts); res.json({ ok: true }); });

const Ask = z.object({ question: z.string().min(1).max(2000), documentIds: z.array(z.string().uuid()).optional(),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) })).max(20).default([]) });
app.post("/chat", requireAuth, rateLimit({ windowMs: 60e3, limit: 30 }), async (req, res) => {
  const p = Ask.safeParse(req.body); if (!p.success) return res.status(400).json({ error: "Bad request" });
  try { res.json(await answer(uid(req), p.data.question, p.data.history, p.data.documentIds)); }
  catch (e) { console.error(e); res.status(500).json({ error: "Something went wrong answering that" }); }
});

process.on("unhandledRejection", (e: any) => console.error("Unhandled error:", e?.message || e));
process.on("uncaughtException", (e: any) => console.error("Uncaught error:", e?.message || e));
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err); res.status(500).json({ error: "Server error" });
});

const PORT = Number(process.env.PORT) || 4000;
// Create tables automatically on startup (safe to run every time).
const schema = readFileSync(path.join(process.cwd(), "schema.sql"), "utf8");
pool.query(schema)
  .then(() => { console.log("Database ready"); app.listen(PORT, () => console.log("API on :" + PORT)); })
  .catch(e => { console.error("Database setup failed:", e.message); process.exit(1); });
