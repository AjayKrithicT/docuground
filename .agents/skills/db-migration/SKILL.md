---
name: db-migration
description: Initialize, reset, or verify the PostgreSQL 16 + pgvector schema and audit triggers for DocuGround in local Docker or Neon production.
---

# Database Migration & Verification Procedure

1. **Verify Environment Target:** Inspect `DATABASE_URL` in `.env` to confirm whether targeting local Docker (`localhost:5432/docuground`) or Neon cloud Postgres.
2. **Local Docker Fresh Reset (when `db/init/001_init.sql` changes):**
   ```powershell
   docker compose down -v
   docker compose up -d db