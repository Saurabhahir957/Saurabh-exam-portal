# Production hardening handover

Supabase migrations 0001–0006 were applied to the existing empty foundation as two migration transactions. Do not replay them against the deployed project. Production runs through database RPCs instead of trusting browser-written attempt records or marks.

- Students may read only their own attempts and published results; answer keys and full question rubrics are administrator-only.
- The database locks attempts, validates question ownership, enforces deadlines and rejects post-deadline editing. A once-per-minute pg_cron job finalizes expired attempts, including closed browser sessions.
- Prolonged browser-reported page departures (at least five seconds) count toward a three-event submission rule when explicitly enabled. These are NOT proof of cheating; split screen, resize, fullscreen, focus and network interruptions are not countable. A normal browser cannot prevent use of another device or guarantee detection.
- Objective items are graded immediately on the database; construction, proof and other uncertain responses require human review. There is no 10–15 minute guarantee for subjective responses; the external AI grader is disabled.
- Public certificate verification exposes only code, status, certificate type, issue date and issuer; student identity and grades remain private.
- The public repository's SSC sample is only a demo, not a secret live question bank. Import private questions through an authenticated administrator or an authorized Supabase session. Published exam content is immutable; duplicate to edit.
- All registrations create student profiles. Owner activation requires a verified account and a trusted database administrator to promote that exact auth user ID; never accept a student-entered role.
- Do not deploy the historical admin-exam-api Edge Function until it has been audited and its credentials, rate limits and transactional imports configured. The authenticated admin dashboard and database RPCs are the supported production path.
- The GitHub Pages workflow requires the repository's ENABLE_PAGES_DEPLOY variable and GitHub Pages Actions configuration. Production must use the public Supabase publishable key (never service_role).
