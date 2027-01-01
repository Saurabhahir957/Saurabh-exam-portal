# Backup & Recovery Guide

## Authorized Data Exports
Administrators can export:
- **Question Bank:** JSON and CSV exports from **Admin -> Question Bank**.
- **Results:** Formula-safe CSV exports and individual A4 PDF marksheets from **Admin -> Results & Reports**.
- **Database Backups:** On Supabase Free Tier, automated daily backups and Point-in-Time Recovery (PITR) are not included; use `pg_dump` via Supabase CLI or SQL exports for periodic offline backups. Never commit real student backups to GitHub.

## Migration Rollback
All migrations in `supabase/migrations/` are non-destructive (`ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`). If needed, new tables can be dropped without affecting the core 6 tables.
