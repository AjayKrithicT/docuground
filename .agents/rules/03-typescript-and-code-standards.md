---
description: TypeScript strictness, folder organization, audit columns, and runtime validation standards
---

# TypeScript & Code Standards

1. **Strict Type Safety:** Enable `"strict": true`, `"noUncheckedIndexedAccess": true`, and `"noImplicitReturns": true` in both `backend/tsconfig.json` and `frontend/tsconfig.json`. Disallow `any` and `@ts-ignore`; use `unknown` with Zod type guards.
2. **Dedicated Types, Interfaces & Constants:**
   - Place domain DTOs and database row types (including `createdBy`, `createdAt`, `modifiedBy`, `modifiedAt`, `isActive`) in `types/`, provider/service contracts in `interfaces/`, and error codes, config defaults, and UI copy strings in `constants/`.
   - Keep individual source files under `500` lines by decomposing parsers, chunkers, and UI panels into focused modules.
3. **Boundary Validation:** Validate `process.env` at startup and validate every Express `req.body`, `req.params`, and `req.query` via Zod middleware before controller execution.
4. **Secret & Error Hygiene:** Do not log raw JWTs, password hashes, `GEMINI_API_KEY`, or full document contents. Return sanitized error envelopes (`{ error: { code, message } }`) without stack traces in production.