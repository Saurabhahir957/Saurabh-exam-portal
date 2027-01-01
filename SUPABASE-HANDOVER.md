# SUPABASE HANDOVER & FINAL BACKEND CONFIGURATION GUIDE

**Project:** SAURABH EXAM PORTAL  
**Supabase Project ID:** `ruwbpdinwehilieqpzdq`  
**Supabase Project URL:** `https://ruwbpdinwehilieqpzdq.supabase.co`

This document provides the exact steps required to complete live Supabase backend configuration using ChatGPT's connected Supabase tools or the Supabase Dashboard/CLI.

---

## 1. SQL Migration Execution Order (Non-Destructive)

Execute the migrations in `supabase/migrations/` in exact numerical order against project `ruwbpdinwehilieqpzdq`:

1. `supabase/migrations/202701010001_extend_core_schema.sql`
   - Extends existing `exams`, `questions`, `answer_keys`, `attempts`, `responses`, `results` non-destructively.
   - Safely updates `questions_kind_check` and migrates `attempts` unique constraint to `(exam_id, student_id, attempt_number)`.
   - Adds `profiles`, `exam_versions`, `construction_submissions`, `integrity_events`, `evaluation_records`, `audit_logs`, `api_rate_limits`.
2. `supabase/migrations/202701010002_rls_and_grants.sql`
   - Installs `public.is_admin()`, `public.handle_new_user()` (always assigns `'student'` role), and `public.prevent_role_self_escalation()`.
   - Enables RLS, revokes `anon` table access, grants scoped `authenticated` access, and enforces restrictive policies (including Admin-only `answer_keys`).
3. `supabase/migrations/202701010003_storage_and_rpc.sql`
   - Creates private storage buckets `question-assets` and `construction-uploads` with RLS policies.
   - Installs `public.join_exam_by_code(p_exam_code)` and `public.submit_and_evaluate_attempt(p_attempt_id, p_auto_submitted)`.

---

## 2. Seed the Initial 40-Mark SSC Geometry Examination

After running migrations, insert the seed examination from `src/seeds/ssc-geometry-40m.ts` (or use `admin-exam-api` once deployed):
- Exam Code: `SSC-GEOM-40`
- Title: `Maharashtra State Board SSC — Mathematics Part II (Geometry) Assessment`
- Duration: `45` minutes, Total Marks: `40`, Passing Marks: `14`
- Insert all 15 questions into `public.questions` and their answer keys into `public.answer_keys`.

---

## 3. Deploy Supabase Edge Functions

Deploy both Edge Functions located in `supabase/functions/`:

```bash
supabase functions deploy admin-exam-api --project-ref ruwbpdinwehilieqpzdq
supabase functions deploy evaluate-attempt --project-ref ruwbpdinwehilieqpzdq
```

Set Edge Function secrets in Supabase Dashboard -> Edge Functions -> Secrets:
- `ADMIN_API_SECRET`: Strong random 32+ character secret for external/ChatGPT API calls (`x-admin-api-key` header).
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (automatically provided by Supabase runtime).

---

## 4. Authentication & Redirect URLs

In Supabase Dashboard -> Authentication -> URL Configuration:
- **Site URL:** `https://saurabhahir957.github.io/Saurabh-exam-portal/`
- **Redirect URLs:**
  - `https://saurabhahir957.github.io/Saurabh-exam-portal/**`
  - `http://localhost:5173/**`
- Enable **Email/Password** provider under Authentication -> Providers.

---

## 5. First Administrator Bootstrap Instructions

Never hardcode an administrator password in source code or permit self-assignment of `admin` role during signup.

To promote the first administrator:
1. Register the owner's email normally via the Student Registration page or Supabase Auth Dashboard -> Users -> Invite/Create User.
2. Run this SQL in Supabase SQL Editor:
   ```sql
   UPDATE public.profiles
   SET role = 'admin', status = 'active'
   WHERE email = 'owner-email@example.com';
   ```
3. Verify `SELECT id, email, role, status FROM public.profiles WHERE role = 'admin';`

---

## 6. Storage Configuration Verification

Confirm under Supabase Storage:
- `question-assets` (Private, 5 MB limit, PNG/JPEG/WEBP/SVG)
- `construction-uploads` (Private, 5 MB limit, PNG/JPEG/WEBP)

---

## 7. Frontend & GitHub Actions Environment Variables

In GitHub Repository -> Settings -> Secrets and variables -> Actions:
- **Repository Secret:** `VITE_SUPABASE_ANON_KEY` = Supabase publishable/anon key (NEVER service_role key).
- **Repository Variables:**
  - `VITE_APP_MODE` = `supabase`
  - `VITE_SUPABASE_URL` = `https://ruwbpdinwehilieqpzdq.supabase.co`
  - `ENABLE_PAGES_DEPLOY` = `true` (set ONLY after verifying live Supabase auth, RLS, and Edge Functions).

---

## 8. Live Integration Verification Checklist

1. Register a test student account -> verify `profiles.role = 'student'` and `answer_keys` returns 0 rows / 403 for the student.
2. Attempt `UPDATE public.profiles SET role = 'admin'` as student -> verify trigger rejects with `Unauthorized`.
3. Sign in as promoted administrator -> create/publish an exam, import JSON questions.
4. Join `SSC-GEOM-40` as student -> verify timer persists on refresh, submit, verify automatic objective grading + `pending_evaluation` status.
5. Grade construction question in Manual Evaluation -> publish result -> verify student can view & download PDF.
6. Test `admin-exam-api` with `x-admin-api-key` and `docs/openapi.yaml` in ChatGPT Actions.

---

## 9. Enterprise Upgrade Migration (`202701010004_enterprise_upgrade.sql`) & AI Grading

Execute **4th** in order:
- `supabase/migrations/202701010004_enterprise_upgrade.sql`
  - Adds `owner_admin` / `staff` roles, `exam_invitations`, `exam_sessions`, `evaluation_jobs`, `rechecking_requests`, `result_revisions`, `certificates`, `notifications`, `app_settings`, and `public.get_certificate_verification(p_code)`.

Deploy the 3rd Edge Function:
```bash
supabase functions deploy ai-assist-grade --project-ref ruwbpdinwehilieqpzdq
```
Optional AI Provider Secrets (only if Owner explicitly enables external AI-assisted grading):
- `AI_PROVIDER_API_KEY`
- `AI_PROVIDER_MODEL` (default: `gpt-4o-mini`)
