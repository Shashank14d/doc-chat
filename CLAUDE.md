# CLAUDE.md
Project: chat-with-your-documents (RAG). TypeScript everywhere. Next.js+Tailwind in apps/web, Express in apps/api, Postgres+pgvector.
Non-negotiables:
- Every SQL query touching documents/chunks MUST filter by user_id from the session, never from the request body.
- Retrieval MUST join on documents.current_version_id — never return chunks from old versions.
- Answers MUST cite sources; if no citation survives validation, return the "couldn't find" message.
- Deletion = DB cascade; never persist raw uploads to disk.
- No secrets in code; read from env. Keep .env out of git.
Style: small modules, zod validation at every API boundary, no new deps without reason.
