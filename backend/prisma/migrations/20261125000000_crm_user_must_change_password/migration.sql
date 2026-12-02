-- Admin staff management (crm.yaml 0.4.0): force a password change after an admin
-- creates an account or resets its password. Add-only with a default, so existing
-- rows and the previous code keep working (safe rollback).
ALTER TABLE "crm_users" ADD COLUMN "must_change_password" BOOLEAN NOT NULL DEFAULT false;
