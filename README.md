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

## AI Development Setup & Retrospective

### Constitution, Rules, Skills & Milestone Checkpoints

DocuGround was built using a spec-first, agent-assisted workflow anchored by repository-level guardrails:

- **Engineering Constitution ([`GEMINI.md`](GEMINI.md)):** Defined the six non-negotiable system invariants (SQL-level multi-tenant isolation, coordinate-based PDF table reconstruction, atomic `v1 -> v2` cutover, cascading hard deletion, two-stage groundedness with abstention, and indirect prompt-injection containment) plus the canonical audit column standard (`created_by`, `created_at`, `modified_by`, `modified_at`, `is_active`).
- **Scoped Guardrail Rules ([`.agents/rules/`](.agents/rules)):**
  - `01-architecture-and-stack.md` — Self-contained `frontend/` and `backend/` builds, same-origin proxy rules, ephemeral `UPLOAD_DIR` cleanup, and Google AI Studio free-tier batching/retry limits.
  - `02-tenant-and-ai-security.md` — Mandatory `userId` first parameter in repositories, active-version join invariants, XML delimiter escaping, and `rehype-sanitize` Markdown rendering.
  - `03-typescript-and-code-standards.md` — `"strict": true`, `"noUncheckedIndexedAccess": true`, `"noImplicitReturns": true`, `< 500`-line source files, and Zod boundary validation.
  - `04-git-and-checkpoints.md` — Branch-per-milestone workflow (`docs/00-architecture-specs` -> `feat/01-scaffold-db` -> `feat/02-auth-tenant-isolation` -> `feat/03-pdf-table-versioning` -> `feat/04-rag-grounding-security` -> `feat/05-frontend-workspace` -> `feat/06-ui-polish` -> `docs/07-deploy-readme`) with `2–3` atomic commits per branch, mandatory pre-commit `typecheck`/tests, and human review gates before merging into `main`.
- **Verification Skills ([`.agents/skills/`](.agents/skills)):** `db-migration` and `rag-verification` encoded repeatable Postgres schema checks and the six end-to-end RAG security scenarios.

### Concrete Technical Issues Caught & Resolved

1. **`unpdf` ESM Resolution Conflict Between `tsc` and `tsx` (`feat/03-pdf-table-versioning`):**
   - *Symptom:* `unpdf` v3.0.0 is published as ESM-only with a `package.json` `"exports"` map (`./dist/index.d.mts` and `./dist/index.mjs`) and no top-level `"main"`/`"types"` fields. Adding `"paths": { "unpdf": ["./node_modules/unpdf/dist/index.d.mts"] }` in `backend/tsconfig.json` satisfied `tsc` under `"moduleResolution": "node"`, but caused `tests/parser.test.ts` to fail at runtime under `tsx` with `TypeError: (0 , import_unpdf.definePDFJSModule) is not a function` because `tsx` resolves `tsconfig.json` `paths` at runtime and loaded the empty `.d.mts` declaration file.
   - *Resolution:* Removed `"paths"` from [`backend/tsconfig.json`](backend/tsconfig.json) and added an ambient module declaration in [`backend/src/types/unpdf.d.ts`](backend/src/types/unpdf.d.ts), keeping strict compile-time typing while letting both `tsx` and compiled Node CommonJS resolve `unpdf` through Node's native `"exports"` map.
2. **Isolating `tests/` Typechecking from Production `dist/` Layout & Parallel `UPLOAD_DIR` Races (`feat/02` & `feat/04`):**
   - *Catch:* Including `tests/**/*.ts` in `backend/tsconfig.json` would shift compiled production output from `dist/server.js` to `dist/src/server.js` (breaking `backend/Dockerfile`), and running `node --test` suites concurrently against a shared `UPLOAD_DIR` caused a cross-suite temp-file count race in `tests/documents.test.ts`.
   - *Resolution:* Added [`backend/tsconfig.typecheck.json`](backend/tsconfig.typecheck.json) (`"rootDir": "."`, `"noEmit": true`) so `npm run typecheck` checks both `src/` and `tests/` without altering `npm run build`, and added injectable `uploadDir` scoping via `AppDependencies` in [`backend/src/app.ts`](backend/src/app.ts) so integration suites isolate temporary uploads cleanly.
3. **Post-Truncation L2 Normalization for `768`-Dimensional Vectors (`feat/03-pdf-table-versioning`):**
   - *Catch:* Truncating `gemini-embedding-001` outputs via `outputDimensionality: 768` does not guarantee unit L2 norm, which skews `pgvector` cosine distance (`<=>`) and the `0.48` similarity floor.
   - *Resolution:* Implemented `l2Normalize` (`v / (norm(v) + 1e-12)`) in [`backend/src/providers/geminiEmbeddingProvider.ts`](backend/src/providers/geminiEmbeddingProvider.ts) with unit tests in [`backend/tests/parser.test.ts`](backend/tests/parser.test.ts) verifying unit norm and zero-vector safety.
