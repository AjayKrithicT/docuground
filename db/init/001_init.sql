CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- Shared trigger function to update modified_at automatically on row updates
CREATE OR REPLACE FUNCTION set_modified_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.modified_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  modified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TRIGGER trg_users_modified_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION set_modified_at();

-- 2. Logical Documents
CREATE TABLE IF NOT EXISTS documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  logical_key TEXT NOT NULL,
  active_version_id UUID NULL,
  created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  modified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (user_id, logical_key)
);

CREATE TRIGGER trg_documents_modified_at
  BEFORE UPDATE ON documents
  FOR EACH ROW EXECUTE FUNCTION set_modified_at();

-- 3. Immutable Document Versions
CREATE TABLE IF NOT EXISTS document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  original_filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL,
  content_sha256 TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PROCESSING', 'READY', 'FAILED')),
  error_message TEXT NULL,
  page_count INT NULL,
  processed_at TIMESTAMPTZ NULL,
  created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  modified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (document_id, version_number)
);

CREATE TRIGGER trg_document_versions_modified_at
  BEFORE UPDATE ON document_versions
  FOR EACH ROW EXECUTE FUNCTION set_modified_at();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_documents_active_version'
  ) THEN
    ALTER TABLE documents
      ADD CONSTRAINT fk_documents_active_version
      FOREIGN KEY (active_version_id) REFERENCES document_versions(id) ON DELETE SET NULL;
  END IF;
END $$;

-- 4. Indexed Document Chunks (Hybrid Vector + Lexical)
CREATE TABLE IF NOT EXISTS document_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  version_id UUID NOT NULL REFERENCES document_versions(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chunk_index INT NOT NULL,
  page_number INT NOT NULL,
  section_heading TEXT NULL,
  chunk_type TEXT NOT NULL CHECK (chunk_type IN ('TEXT', 'TABLE')),
  content TEXT NOT NULL,
  token_count INT NOT NULL,
  embedding vector(768) NOT NULL,
  search_tsv tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  modified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (version_id, chunk_index)
);

CREATE TRIGGER trg_document_chunks_modified_at
  BEFORE UPDATE ON document_chunks
  FOR EACH ROW EXECUTE FUNCTION set_modified_at();

CREATE INDEX IF NOT EXISTS idx_documents_user_active
  ON documents (user_id, active_version_id) WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_chunks_user_version
  ON document_chunks (user_id, version_id) WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_chunks_tsv_gin
  ON document_chunks USING GIN (search_tsv);

CREATE INDEX IF NOT EXISTS idx_chunks_embedding_hnsw
  ON document_chunks USING hnsw (embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- 5. Chat Messages & Verified Citations
CREATE TABLE IF NOT EXISTS chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  citations JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  modified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TRIGGER trg_chat_messages_modified_at
  BEFORE UPDATE ON chat_messages
  FOR EACH ROW EXECUTE FUNCTION set_modified_at();

CREATE INDEX IF NOT EXISTS idx_chat_messages_user_created
  ON chat_messages (user_id, created_at ASC) WHERE is_active = TRUE;