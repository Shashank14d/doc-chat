# DocChat — chat with your documents

## Run it
```bash
cp .env.example .env   # add AI_API_KEY (free Gemini key from aistudio.google.com/apikey) and a long JWT_SECRET
docker compose up --build
```
Open http://localhost:3000, sign up, upload PDFs, ask questions.

## How it works
1. **Upload** (`POST /documents`) → file kept in memory only (never written to disk).
2. **Extract**: pdf.js text per page; text items are regrouped into lines by y-coordinate and joined left→right with ` | `, so table rows stay together as one line.
3. **Chunk**: ~1200 chars with 200 overlap, *never crossing a page*, so every chunk has an exact page number for citations.
4. **Embed** with `gemini-embedding-001` (768 dims, any OpenAI-compatible provider works) → `pgvector` (HNSW) + a generated `tsvector` column.
5. **Retrieve**: hybrid vector + keyword search fused with Reciprocal Rank Fusion. Keyword search matters for exact terms (clause numbers, product codes, figures) that embeddings miss.
6. **Answer**: `temperature 0`, model must cite `[n]` on every claim, ignore instructions inside documents, and say *"I couldn't find this in your documents."* otherwise. The server then **validates** citations; an answer with no valid citation is replaced with the not-found message.
7. **UI**: citation chips show document + page; click to see the exact passage.

## Mapping user needs → decisions
| User said | What I built |
|---|---|
| Wrong answer worse than none; show source | Strict grounding prompt, relevance threshold for abstaining, server-side citation validation, page-level citations with passage preview |
| Private documents | Every query scoped by `user_id` from a signed httpOnly cookie; no shared index; bcrypt passwords; rate limits |
| New versions | Same filename = new version. New version is ingested fully, then switched atomically in one transaction and old chunks deleted. Until it's ready, the previous version keeps answering; it can never mix |
| Long PDFs with tables | Coordinate-based line rebuilding keeps rows intact; per-page chunking |
| Don't know what's in them | Auto summary + 4 suggested questions per document |
| Delete means gone | `ON DELETE CASCADE` removes versions, chunks and embeddings in one statement; raw files never stored; "delete account" endpoint too |

## Trade-offs
- **Postgres + pgvector** instead of a vector DB: one service, transactions make versioning and deletion atomic.
- **Old versions aren't kept.** Simpler and matches "delete means gone"; cost is no version history.
- **Files not stored** → can't re-index or show the original PDF; citations show the extracted passage instead.
- **In-process async ingestion** instead of a queue: fine for v1; a crash mid-ingest leaves a `failed`/`processing` version (the old version keeps working).
- **JWT cookie sessions**: no session revocation list in v1.

## Deliberately not built
- OCR for scanned PDFs (failed uploads say so clearly)
- DOCX/XLSX, sharing/teams, streaming responses, an LLM reranker, email verification/password reset
- Conversation persistence (chats are client-side only — less private data stored)

## Biggest risks
1. **Confident wrong answers** — citations reduce but don't eliminate it; complex tables may extract imperfectly.
2. **Prompt injection** from documents written by other people.
3. **Third-party LLM provider** sees document text — needs a DPA / zero-retention setting for real customers.
4. **Cross-tenant leak via a future query** that forgets the `user_id` filter → would add Postgres row-level security next.
5. Cost/latency on very large uploads (no quotas yet).

## AI setup
See `CLAUDE.md`. **Where the AI was wrong:** _fill in with your real example_ (e.g. it first chunked across page boundaries, which made page citations wrong; caught by asking about a fact on page 7 and seeing "page 6").
