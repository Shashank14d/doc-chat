import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

/** Extract text per page, rebuilding lines from item coordinates so table rows stay on one line. */
export async function extractPages(buf: Buffer): Promise<string[]> {
  const doc = await getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
  const pages: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const rows = new Map<number, { x: number; s: string }[]>();
    for (const it of tc.items as any[]) {
      if (!it.str?.trim()) continue;
      const y = Math.round(it.transform[5] / 3) * 3; // bucket by baseline
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y)!.push({ x: it.transform[4], s: it.str });
    }
    const lines = [...rows.entries()].sort((a, b) => b[0] - a[0])
      .map(([, cells]) => cells.sort((a, b) => a.x - b.x).map(c => c.s.trim()).join(" | "));
    pages.push(lines.join("\n"));
  }
  return pages;
}

/** Chunk within a page (~1200 chars, 200 overlap) on line boundaries, so every chunk maps to exactly one page. */
export function chunkPages(pages: string[], size = 1200, overlap = 200) {
  const out: { page: number; content: string }[] = [];
  pages.forEach((text, i) => {
    const lines = text.split("\n"); let buf = "";
    for (const line of lines) {
      if (buf.length + line.length > size && buf) {
        out.push({ page: i + 1, content: buf.trim() });
        buf = buf.slice(-overlap);
      }
      buf += line + "\n";
    }
    if (buf.trim().length > 20) out.push({ page: i + 1, content: buf.trim() });
  });
  return out;
}
