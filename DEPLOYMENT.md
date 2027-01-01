# Deployment Guide (GitHub Pages + Supabase)

## Architecture
- **Frontend:** Static SPA hosted on GitHub Pages (`/Saurabh-exam-portal/` base path with `HashRouter` + `public/404.html` fallback).
- **Backend:** Supabase PostgreSQL, Auth, Storage, and Edge Functions (`ruwbpdinwehilieqpzdq`).

## Activation Steps
1. Complete all steps in [SUPABASE-HANDOVER.md](./SUPABASE-HANDOVER.md).
2. In GitHub Repository Settings -> Pages, set Source to **GitHub Actions**.
3. Configure repository secrets/variables:
   - Secret: `VITE_SUPABASE_ANON_KEY`
   - Variable: `VITE_SUPABASE_URL` = `https://ruwbpdinwehilieqpzdq.supabase.co`
   - Variable: `VITE_APP_MODE` = `supabase`
   - Variable: `ENABLE_PAGES_DEPLOY` = `true` (only after verifying live Supabase security & RLS).
4. Trigger the `CI & GitHub Pages Deployment` workflow.
