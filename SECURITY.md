# Security Architecture & Review Summary

## Implemented Controls
1. **Row Level Security (RLS):** Enabled on all 13 public tables (`supabase/migrations/202701010002_rls_and_grants.sql`). Direct `anon` access is revoked.
2. **Answer Key Protection:** `public.answer_keys` has an admin-only RLS policy; students can never query answer keys.
3. **Role-Escalation Prevention:** `handle_new_user()` always assigns `role = 'student'`. `prevent_role_self_escalation()` blocks non-admins from changing `role` or `status`.
4. **Server-Authoritative Timing & Evaluation:** `join_exam_by_code` computes `server_deadline_at` on the server; `submit_and_evaluate_attempt` grades objectively on the server and clamps marks `[0, question.marks]`.
5. **Input Validation & Injection Protection:** Centralized Zod schemas (`src/validation/schemas.ts`), React DOM escaping, CSV formula-injection escaping (`src/services/csvService.ts`), and CSP headers (`index.html`).
6. **Edge Function Security:** `admin-exam-api` enforces JWT admin verification or `ADMIN_API_SECRET`, sliding-window rate limiting (`60 req/min`), idempotency keys, and audit logging.
7. **Privacy-Respecting Integrity Monitoring:** Logs only visibility, tab-switch, and fullscreen-exit events after candidate acknowledgment; never accesses camera, microphone, or local files.
8. **No Secret Exposure:** Only `VITE_SUPABASE_ANON_KEY` (publishable) is ever used on the frontend; `.env*` files are gitignored.
