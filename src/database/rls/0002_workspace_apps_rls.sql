-- Enable Row-Level Security on the workspace_apps table (parser module).
-- Apply with: psql $DATABASE_URL -f src/database/rls/0002_workspace_apps_rls.sql
--
-- This SQL runs OUTSIDE Drizzle migrations (DDL, not schema).
-- Run once per environment after the corresponding Drizzle migration.

-- ─── workspace_apps ───────────────────────────────────────────────────────────

ALTER TABLE workspace_apps ENABLE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON workspace_apps
  USING (organization_id::text = current_setting('app.current_tenant', true));
