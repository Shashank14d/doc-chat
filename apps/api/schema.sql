CREATE EXTENSION IF NOT EXISTS vector;
CREATE TABLE IF NOT EXISTS users(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE NOT NULL, password_hash text NOT NULL, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS documents(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, name text NOT NULL, current_version_id uuid, summary text, suggested_questions jsonb, created_at timestamptz DEFAULT now(), UNIQUE(user_id,name));
CREATE TABLE IF NOT EXISTS document_versions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE, version int NOT NULL, page_count int, status text NOT NULL DEFAULT 'processing', error text, created_at timestamptz DEFAULT now());
CREATE TABLE IF NOT EXISTS chunks(id bigserial PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, document_id uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE, version_id uuid NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE, page int NOT NULL, content text NOT NULL, embedding vector(768) NOT NULL, tsv tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED);
CREATE INDEX IF NOT EXISTS chunks_embedding_idx ON chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS chunks_tsv_idx ON chunks USING gin (tsv);
CREATE INDEX IF NOT EXISTS chunks_user_version_idx ON chunks (user_id, version_id);
