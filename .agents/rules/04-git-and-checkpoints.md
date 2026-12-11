---
description: Branch-per-milestone workflow and incremental commit checkpoints
---

# Git Branching & Commit Checkpoint Protocol

1. **No Direct Feature Commits to `main`:** Create the designated milestone branch (`feat/01-scaffold-db`, `feat/02-auth-tenant-isolation`, `feat/03-pdf-table-versioning`, `feat/04-rag-grounding-security`, `feat/05-frontend-workspace`, `docs/06-deploy-readme`) from `main` before writing code.
2. **Granular Checkpoint Commits:** Break every milestone branch into `2–4` logical commits using Conventional Commits (`feat(db): ...`, `feat(parser): ...`, `feat(rag): ...`, `test(security): ...`). Avoid bundling an entire milestone into a single commit.
3. **Mandatory Pre-Commit Verification:** Before every `git commit`:
   - Run `npm run typecheck` in affected workspaces (`backend` and/or `frontend`).
   - Run unit/integration tests covering the modified layer.
   - Run `git diff --staged` to confirm `.env`, `data/`, and API keys are absent.
4. **Milestone Stop Gate:** When a milestone branch's acceptance criteria are met, stop execution, present a concise summary of commits and verification results, and wait for explicit user approval before merging into `main`.