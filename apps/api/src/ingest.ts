import { pool, q } from "./db.js";
import { embed, toVec, openai, CHAT_MODEL } from "./ai.js";
import { extractPages, chunkPages } from "./pdf.js";

export async function ingest(userId: string, documentId: string, versionId: string, buf: Buffer, mime: string) {
  try {
    const pages = mime === "application/pdf" ? await extractPages(buf) : [buf.toString("utf8")];
    const chunks = chunkPages(pages);
    if (!chunks.length) throw new Error("No extractable text (scanned PDF? OCR is not supported)");
    const vecs = await embed(chunks.map(c => c.content));
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      for (let i = 0; i < chunks.length; i++)
        await client.query("INSERT INTO chunks(user_id,document_id,version_id,page,content,embedding) VALUES($1,$2,$3,$4,$5,$6)",
          [userId, documentId, versionId, chunks[i].page, chunks[i].content, toVec(vecs[i])]);
      await client.query("UPDATE document_versions SET status='ready', page_count=$2 WHERE id=$1", [versionId, pages.length]);
      // Atomically switch to the new version, then drop old versions' chunks so stale answers are impossible.
      await client.query("UPDATE documents SET current_version_id=$2 WHERE id=$1", [documentId, versionId]);
      await client.query("DELETE FROM document_versions WHERE document_id=$1 AND id<>$2", [documentId, versionId]);
      await client.query("COMMIT");
    } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
    await summarize(documentId, chunks.slice(0, 12).map(c => c.content).join("\n\n"));
  } catch (e: any) {
    await q("UPDATE document_versions SET status='failed', error=$2 WHERE id=$1", [versionId, String(e.message).slice(0, 500)]);
  }
}

async function summarize(documentId: string, text: string) {
  try {
    const r = await openai.chat.completions.create({ model: CHAT_MODEL, response_format: { type: "json_object" },
      messages: [{ role: "system", content: 'Return JSON {"summary": string (3 sentences), "questions": string[] (4 questions this document can answer)}. Use only the text given.' },
                 { role: "user", content: text.slice(0, 12000) }] });
    const j = JSON.parse(r.choices[0].message.content || "{}");
    await q("UPDATE documents SET summary=$2, suggested_questions=$3 WHERE id=$1", [documentId, j.summary ?? null, JSON.stringify(j.questions ?? [])]);
  } catch { /* summary is a nice-to-have */ }
}
