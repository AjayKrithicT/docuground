# DocuGround — Engineering Constitution & Architecture Specification

## 1. Product Overview
**DocuGround** is a multi-tenant AI-powered document intelligence platform that lets users upload, explore, and interact with their documents through reliable, context-aware conversations backed by verifiable source citations.

## 2. Authoritative Specification Files
Before implementing any database query, API handler, ingestion worker, or UI component, consult the canonical specifications committed in this repository:
- **Database Schema & Audit Columns:** `db/init/001_init.sql` and `docs/erd.puml`
- **REST API Contracts & DTOs:** `docs/openapi.yaml`
- **Runtime Sequence Flows:** `docs/sequences.puml`
- **Local Container Orchestration:** `docker-compose.yml` and `.env.example`

## 3. Mandatory Technology Stack
- **Language:** TypeScript (`strict: true`) across frontend and backend.
- **Frontend:** Next.js (App Router) + Tailwind CSS (`frontend/`).
- **Backend:** Node.js + Express (`backend/`).
- **Database:** PostgreSQL 16 + `pgvector` + native `tsvector` (`db/init/001_init.sql`), accessed via parameterized raw SQL (`pg` driver—no ORMs).
- **AI Provider:** Google AI Studio via official `@google/genai` SDK (`gemini-embedding-001` at `768` dimensions with L2 normalization; `gemini-3.8-flash` primary generation with `gemini-3.5-flash-lite` fallback) abstracted behind `EmbeddingProvider` and `LLMProvider` interfaces.
- **Runtime & Deployment:** Single-command local startup via `docker compose up --build`; free-tier production deployment across Vercel (`frontend`), Render (`backend`), and Neon (`db`).

## 4. Six Core System Invariants
1. **Strict Multi-Tenant Isolation:** Every database query, hybrid retrieval query, document mutation, and chat operation enforces `WHERE user_id = $1` at the SQL predicate level. Application-layer post-filtering is disallowed.
2. **Table-Aware PDF Parsing:** Multi-page PDFs are parsed in pure TypeScript using coordinate-based layout clustering (`unpdf` + `pdfjs-dist/legacy/build/pdf.mjs`) to reconstruct tabular regions into GitHub-Flavored Markdown tables with exact page numbers. Large tables split on row boundaries repeat their header row and separator on every continuation chunk.
3. **Atomic Document Versioning:** Uploading a newer version (via matching normalized filename or `POST /api/documents/:id/versions`) keeps `v1` active until `v2` parses and embeds completely. A single database transaction marks `v2` as `READY`, updates `documents.active_version_id = v2.id`, flips `v1` `is_active = FALSE`, and deletes superseded `v1` chunks.
4. **Cascading Hard Deletion:** Deleting a document (`DELETE /api/documents/:id`) executes a single transaction deleting the `documents` row, cascading to `document_versions` and `document_chunks` (vectors and `tsvector` indexes).
5. **Grounded Answers & Explicit Abstention:** Retrieval combines pre-filtered dense cosine search and lexical `tsvector` search via Reciprocal Rank Fusion (RRF). Queries below the relevance floor abstain immediately without invoking generation. LLM responses use structured JSON (`responseSchema`), validated with Zod, and every cited `chunkId` is verified against the exact retrieved context set.
6. **Indirect Prompt Injection Defense:** Retrieved chunks are wrapped in escaped XML data delimiters (`<untrusted_document_context>`) inside user messages, separated from `systemInstruction`, executed with no function-calling tools, and rendered on the frontend with sanitized Markdown (`rehype-sanitize`, no `dangerouslySetInnerHTML`).

## 5. Audit Column Standard
All database tables (`users`, `documents`, `document_versions`, `document_chunks`, `chat_messages`) carry five audit columns (`created_by`, `created_at`, `modified_by`, `modified_at`, `is_active`). Repositories must populate `created_by` on `INSERT` and `modified_by` on `UPDATE` using the authenticated `userId` (while `trg_*_modified_at` triggers maintain `modified_at`).

## 6. Milestone Execution Plan
Build sequentially on feature branches created from `main`. Stop at the end of each branch for human review before merging:
1. `feat/01-scaffold-db` — Monorepo skeleton, Postgres connection pool, health endpoint, and Next.js shell verified with `docker compose up --build`.
2. `feat/02-auth-tenant-isolation` — Auth endpoints (`/register`, `/login`, `/logout`, `/me`), `HttpOnly` JWT cookie, `requireAuth`, Next.js `/api/[...path]` proxy, and tenant-isolation integration tests.
3. `feat/03-pdf-table-versioning` — Coordinate PDF table extractor, header-repeating chunker, batched L2-normalized `gemini-embedding-001` provider, atomic `v1 -> v2` cutover, and cascading hard delete.
4. `feat/04-rag-grounding-security` — SQL RRF hybrid search, similarity cutoff gate, structured JSON generation, citation `chunkId` verification, and prompt-injection sanitization tests.
5. `feat/05-frontend-workspace` — Auth views, document sidebar (upload, upload new version, document scope filter, hard delete), chat interface with clickable citations and source excerpt inspector.
6. `docs/06-deploy-readme` — Production deployment verification (Vercel + Render + Neon), finalized `README.md`, and AI setup / AI-mistake retrospective.