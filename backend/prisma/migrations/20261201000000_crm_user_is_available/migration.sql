-- Zonal manager workflow (crm.yaml 0.5.6): whether a sales rep can take new leads right now.
-- Add-only with a default, so existing rows and the previous code keep working (safe rollback).
ALTER TABLE "crm_users" ADD COLUMN "is_available" BOOLEAN NOT NULL DEFAULT true;
