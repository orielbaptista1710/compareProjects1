-- Activity log: what changed, for display. Nullable and add-only: older rows stay NULL
-- and the previous code simply ignores the column, so a rollback is safe.
ALTER TABLE "audit_logs" ADD COLUMN "details" JSONB;
