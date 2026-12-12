# DocuGround

**DocuGround** is a multi-tenant AI document intelligence platform built with Next.js, Express, PostgreSQL 16 (`pgvector` + `tsvector`), and Google Gemini. Users can upload PDF, Markdown, and plain-text documents, update documents atomically across versions, scope retrieval to specific files, and ask natural-language questions backed by verified, clickable page-level citations.

## Live Deployment

| Component | Platform | Endpoint / URL | Notes |
| --- | --- | --- | --- |
| **Backend API** | Render | `https://docuground-api.onrender.com/api/health` | Express + TypeScript service (`GET /api/health`) |
| **Web Application** | Vercel | `https://docuground.vercel.app` | Next.js App Router UI *(to be confirmed on Vercel deploy)* |
| **Database** | Neon | PostgreSQL 16 + `pgvector` | Managed Postgres with SSL auto-negotiation |

## Architecture & Data Flow

DocuGround keeps `frontend/` and `backend/` as self-contained TypeScript build units so Vercel and Render deploy independently without cross-workspace symlinks.

```text
Browser (Next.js App Router + Tailwind + Sonner)
  │  Same-origin relative fetch (/api/* + HttpOnly JWT cookie)
  ▼
Next.js Proxy (frontend/src/app/api/[...path]/route.ts)
  │  Streams multipart/form-data boundaries & forwards Cookie / Set-Cookie
  ▼
Express API (backend/src/app.ts)
  ├─ Auth (/api/auth/*) ───────► bcryptjs + HS256 JWT HttpOnly Cookie + users table
  ├─ Documents (/api/documents) ► Magic-byte check -> Temp UPLOAD_DIR -> finally unlink
  │                                 └─ Coordinate PDF Table Extractor (unpdf + pdfjs-dist)
  │                                 └─ Row-boundary Header-Repeating Chunker (TEXT / TABLE)
  │                                 └─ gemini-embedding-001 (batches of 16, 768-d, L2-norm)
  │                                 └─ Single-TX atomic v1 -> v2 cutover in PostgreSQL
  └─ Grounded Chat (/api/chat/*)
       ├─ Embed question (RETRIEVAL_QUERY, 768-d L2-normalized)
       ├─ SQL Hybrid RRF Search (Top-20 cosine <=> + Top-20 ts_rank_cd, k = 60 -> Top-6)
       ├─ Pre-LLM Relevance Floor (lexical = 0 AND maxCosine < 0.48 -> immediate abstention)
       ├─ XML Containment (<untrusted_document_context> + escaped closing tags)
       └─ Gemini Structured JSON (gemini-3.8-flash -> fallback gemini-3.5-flash-lite)
            └─ Zod validation + chunkId allowlist check + DB metadata hydration
                 └─ Sanitized Markdown + GFM Tables (rehype-sanitize) & Citation Inspector
```

### Canonical Specification Files

- **Database Schema & Audit Triggers:** [`db/init/001_init.sql`](db/init/001_init.sql) and [`docs/erd.puml`](docs/erd.puml)
- **REST API Contracts & DTOs:** [`docs/openapi.yaml`](docs/openapi.yaml)
- **Runtime Sequence Flows:** [`docs/sequences.puml`](docs/sequences.puml)
- **Engineering Constitution:** [`GEMINI.md`](GEMINI.md)

## Core Engineering Invariants

1. **Strict Multi-Tenant Isolation:** Every repository function in `backend/src/repositories/` accepts `userId: string` as its first parameter and enforces `user_id = $1` in SQL `SELECT`, `UPDATE`, and `DELETE` predicates. Cross-tenant document requests return `404 DOCUMENT_NOT_FOUND`.
2. **Table-Aware PDF Parsing & Header-Repeating Chunking:** [`pdfTableExtractor.ts`](backend/src/services/pdfTableExtractor.ts) clusters glyph X/Y coordinates into GitHub-Flavored Markdown tables with exact `pageNumber` metadata. [`documentChunker.ts`](backend/src/services/documentChunker.ts) splits oversized tables strictly on row boundaries and repeats the header and separator row on every continuation chunk.
3. **Atomic Document Versioning (`v1 -> v2`):** Uploading a matching normalized filename or calling `POST /api/documents/:documentId/versions` inserts the new version as `PROCESSING` while `v1` stays active. Once embedded, a single SQL transaction marks `v2` `READY`, updates `documents.active_version_id`, sets `is_active = FALSE` on prior versions, and deletes superseded `v1` chunks. If `v2` fails (e.g., scanned PDF), `v1` remains live.
4. **Cascading Hard Deletion:** `DELETE /api/documents/:documentId` runs a single transaction deleting the `documents` row (`WHERE user_id = $1 AND id = $2`), cascading across `document_versions` and `document_chunks` (vectors and `tsvector` indexes).
5. **Two-Stage Groundedness & Prompt-Injection Containment:** Queries below the relevance floor abstain before calling the LLM. Retrieved chunks are stripped of control characters, XML delimiter tags are escaped inside `<untrusted_document_context>`, generation runs with `temperature: 0` and `tools: undefined`, LLM citations are filtered against the exact retrieved `chunkId` set (downgrading to abstention if zero remain), and the frontend renders answers with `react-markdown`, `remark-gfm`, and `rehype-sanitize`.

## Local Setup Instructions

### Prerequisites

- Node.js `>= 22.13` (verified on `v24.18.0`) and npm
- Docker & Docker Compose (for containerized local Postgres/stack), **or** a Neon PostgreSQL 16 database with `pgvector` initialized from `db/init/001_init.sql`
- A Google AI Studio API key (`GEMINI_API_KEY`)

### Option A: Single-Command Docker Compose

1. Create your local environment file from the template:
   ```bash
   cp .env.example .env
   ```
2. Edit `.env` and set `JWT_SECRET` (64-character hex string) and `GEMINI_API_KEY`.
3. Build and start PostgreSQL 16 (`pgvector`), Express backend (`:4000`), and Next.js frontend (`:3000`):
   ```bash
   docker compose up --build
   ```
   `db/init/001_init.sql` is mounted into `/docker-entrypoint-initdb.d` and initializes all tables, HNSW/GIN indexes, and `modified_at` triggers automatically on first boot.

### Option B: Manual Host-Based Startup (Local or Neon `DATABASE_URL`)

1. Configure `.env` in the repository root (point `DATABASE_URL` to Neon or local PostgreSQL, and set `BACKEND_INTERNAL_URL=http://localhost:4000`). If using a fresh Neon database, execute `db/init/001_init.sql` once against it; `backend/src/db/pool.ts` automatically enables `ssl: { rejectUnauthorized: false }` when the DB host is not `localhost`, `db`, or `127.0.0.1`.
2. Start the backend API (`:4000`):
   ```bash
   cd backend
   npm install
   npm run typecheck
   npm test
   npm run dev
   ```
3. In a second terminal, start the Next.js frontend (`:3000`):
   ```bash
   cd frontend
   npm install
   npm run typecheck
   npm run dev
   ```
4. Open `http://localhost:3000` (or verify backend readiness at `http://localhost:4000/api/health`).

## Trade-Offs, Intentional Exclusions & Production Mitigations

- **Scanned / Image-Only PDF Exclusion:** PDFs averaging fewer than `30` non-whitespace characters per page are rejected synchronously with HTTP `422` (`SCANNED_PDF_UNSUPPORTED`) instead of running heavy OCR in the request path, preventing timeouts on free-tier PaaS containers and avoiding empty vector chunks.
- **Self-Contained Workspaces Over Monorepo Linkages:** `frontend/` and `backend/` duplicate small DTO interfaces rather than sharing a local package so Vercel (`frontend/`) and Render (`backend/`) build independently with zero workspace symlink issues.
- **Ephemeral Filesystem Compatibility:** Uploaded files are buffered to `UPLOAD_DIR` (`/tmp/docuground-uploads`) for parsing and deleted inside a `finally` block immediately after ingestion completes or fails, leaving no persistent disk state on stateless containers.
- **Free-Tier Rate Limits & Cold Starts:** All `@google/genai` embedding and generation calls use bounded retries (`maxRetries: 3`) with exponential backoff and jitter on HTTP `429`/`503`, and chat synthesis automatically falls back from `gemini-3.8-flash` to `gemini-3.5-flash-lite` on rate-limit exhaustion.
