# Google login setup

The production student login and registration pages use Supabase Google OAuth with PKCE. Email/password login remains available. Google uses the existing Supabase project and profile IDs, so existing results, attempts and certificates are not migrated or duplicated by this frontend.

## Enable the provider once

1. In Google Auth Platform, configure branding and the intended audience. For development/testing, authorize the intended test users; for public access, finish the applicable Google publishing requirements.
2. Create an OAuth client with the Web application type.
3. Authorized JavaScript origin: `https://saurabh-exam-portal.pages.dev`
4. Authorized redirect URI: `https://ruwbpdinwehilieqpzdq.supabase.co/auth/v1/callback`
5. Open the existing Supabase project's Authentication > Providers > Google. Enter its client ID and client secret directly in the Supabase dashboard and enable Google. Never commit or share the client secret.
6. In Supabase Authentication > URL Configuration, ensure `https://saurabh-exam-portal.pages.dev/` is the site URL or an exact approved redirect. Preserve existing approved URLs and email sign-in configuration.
7. Test with an existing verified email and confirm the same student ID and results remain visible. Test cancellation and sign-in with an authorized new Google account, then check that the new profile is student-only.

No database schema change is necessary: the existing auth trigger provisions new student profiles, and Supabase automatically links appropriate verified same-email identities.

If the provider is disabled, the application displays an explicit error and offers the normal sign-in page. Do not enable skip-nonce or manual identity linking, relax RLS, or disable email verification to get around a provider setup error.

References:
- https://supabase.com/docs/guides/auth/social-sign-in/auth-google
- https://supabase.com/docs/guides/auth/identities
