---
description: Core architectural boundaries, free-tier resilience, and stateless container rules
---

# Architecture & Stack Rules

1. **No Cross-Workspace Imports:** `frontend/` and `backend/` must remain self-contained build units so Vercel (`frontend`) and Render (`backend`) build independently without workspace symlink issues.
2. **Same-Origin API Proxy:** All browser requests in `frontend/` call relative `/api/*` paths. Next.js Route Handler `frontend/src/app/api/[...path]/route.ts` forwards headers (including `Cookie`), query params, and request bodies (including `multipart/form-data` streams) to `BACKEND_INTERNAL_URL`.
3. **Ephemeral Filesystem Compatibility:** Uploaded files during synchronous ingestion must be written to a temporary directory (`UPLOAD_DIR` or `/tmp/docuground-uploads`) and removed inside a `finally` block right after database commit so PaaS container restarts leave no orphaned state.
4. **Google AI Studio Free-Tier Guards:**
   - Batch `gemini-embedding-001` requests in groups of `16` chunks using `taskType: 'RETRIEVAL_DOCUMENT'` and `outputDimensionality: 768`.
   - L2-normalize every 768-dimensional embedding vector in TypeScript (`v / (norm(v) + 1e-12)`) before persisting to `pgvector`.
   - Wrap all `@google/genai` calls in bounded retries (`maxRetries: 3`) with exponential backoff + jitter on HTTP `429` and `503`, falling back from `gemini-3.8-flash` to `gemini-3.5-flash-lite` on rate-limit exhaustion.
5. **Scanned PDF Guardrail:** If a PDF yields fewer than `30` non-whitespace characters per page on average, reject the upload with HTTP `422` (`SCANNED_PDF_UNSUPPORTED`) rather than indexing empty chunks.