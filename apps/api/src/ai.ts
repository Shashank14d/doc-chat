import OpenAI from "openai";
// Works with any OpenAI-compatible provider. Default: Google Gemini (free tier).
export const openai = new OpenAI({
  apiKey: process.env.AI_API_KEY,
  baseURL: process.env.AI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai/",
});
export const CHAT_MODEL = process.env.CHAT_MODEL || "gemini-2.5-flash";
const EMBED_MODEL = process.env.EMBED_MODEL || "gemini-embedding-001";
const DIM = 768; // must match vector(768) in schema.sql
export async function embed(texts: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < texts.length; i += 50) {
    const r = await openai.embeddings.create({ model: EMBED_MODEL, input: texts.slice(i, i + 50), dimensions: DIM });
    out.push(...r.data.map(d => d.embedding));
  }
  return out;
}
export const toVec = (v: number[]) => `[${v.join(",")}]`;
