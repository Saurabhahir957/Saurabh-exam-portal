-- ==============================================================================
-- SAURABH EXAM PORTAL — Migration 0004: Enterprise Security, Sessions, Queue,
-- Rechecking, Certificates, Notifications, and Branding Settings
-- ==============================================================================

-- 1. Expand Roles: owner_admin, staff, student (preserving 'admin' compatibility)
DO $$
BEGIN
  ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
  ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('student', 'staff', 'owner_admin', 'admin'));
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

CREATE OR REPLACE FUNCTION public.is_owner_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('owner_admin', 'admin')
      AND status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND role IN ('owner_admin', 'admin', 'staff')
      AND status = 'active'
  );
$$;

-- Prevent staff or students from modifying owner_admin accounts or escalating roles
CREATE OR REPLACE FUNCTION public.prevent_role_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_owner_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Unauthorized: only Owner Admin can modify roles or account status';
    END IF;
    IF OLD.role IN ('owner_admin', 'admin') THEN
      RAISE EXCEPTION 'Unauthorized: cannot modify an Owner Admin account';
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- 2. Extend Exams & Questions
ALTER TABLE public.exams
  ADD COLUMN IF NOT EXISTS negative_marking_ratio NUMERIC(4,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS invited_only BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS alternative_answers JSONB DEFAULT '[]'::jsonb;

DO $$
BEGIN
  ALTER TABLE public.questions DROP CONSTRAINT IF EXISTS questions_kind_check;
  ALTER TABLE public.questions
    ADD CONSTRAINT questions_kind_check
    CHECK (kind IN (
      'mcq', 'multiple_mcq', 'true_false', 'fill_blank', 'numeric',
      'short_answer', 'long_answer', 'equation', 'theorem', 'proof',
      'construction', 'diagram', 'image', 'match_following'
    ));
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 3. Extend Integrity Events with confidence & duration
ALTER TABLE public.integrity_events
  ADD COLUMN IF NOT EXISTS duration_ms INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS confidence TEXT NOT NULL DEFAULT 'medium' CHECK (confidence IN ('low', 'medium', 'high'));

DO $$
BEGIN
  ALTER TABLE public.integrity_events DROP CONSTRAINT IF EXISTS integrity_events_event_type_check;
  ALTER TABLE public.integrity_events
    ADD CONSTRAINT integrity_events_event_type_check
    CHECK (event_type IN (
      'tab_switch', 'visibility_hidden', 'fullscreen_exit', 'window_blur',
      'split_screen_resize', 'multi_window_suspicion', 'session_conflict',
      'network_disconnect', 'network_reconnect', 'mandatory_auto_submit'
    ));
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

-- 4. Exam Invitations (Restrict exam to selected students)
CREATE TABLE IF NOT EXISTS public.exam_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_email TEXT NOT NULL,
  invited_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_email)
);

-- 5. Single Active Examination Sessions
CREATE TABLE IF NOT EXISTS public.exam_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL UNIQUE REFERENCES public.attempts(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_token TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  revoked_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Persistent Evaluation Queue
CREATE TABLE IF NOT EXISTS public.evaluation_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL UNIQUE REFERENCES public.attempts(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN (
    'submitted', 'queued', 'evaluating', 'partially_evaluated',
    'manual_review_required', 'evaluation_completed', 'result_published', 'evaluation_failed'
  )),
  retry_count INTEGER NOT NULL DEFAULT 0,
  confidence_score NUMERIC(4,2),
  error_message TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Rechecking Requests & Result Revisions
CREATE TABLE IF NOT EXISTS public.rechecking_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.attempts(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id UUID REFERENCES public.questions(id) ON DELETE SET NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_response TEXT NOT NULL DEFAULT '',
  reviewed_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.result_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.attempts(id) ON DELETE CASCADE,
  previous_marks NUMERIC(6,2) NOT NULL,
  new_marks NUMERIC(6,2) NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  changed_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Certificates & QR Verification
CREATE TABLE IF NOT EXISTS public.certificates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_code TEXT NOT NULL UNIQUE,
  attempt_id UUID NOT NULL UNIQUE REFERENCES public.attempts(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  certificate_type TEXT NOT NULL DEFAULT 'achievement' CHECK (certificate_type IN ('achievement', 'participation')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'revoked')),
  student_name TEXT NOT NULL,
  exam_title TEXT NOT NULL,
  subject TEXT NOT NULL,
  class_level TEXT NOT NULL,
  marks NUMERIC(6,2) NOT NULL,
  total_marks NUMERIC(6,2) NOT NULL,
  percentage NUMERIC(5,2) NOT NULL,
  grade TEXT NOT NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ,
  revocation_reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_certificates_code ON public.certificates(verification_code);

-- Minimal public verification RPC (never exposes email, marksheet, or full profile)
CREATE OR REPLACE FUNCTION public.get_certificate_verification(p_code TEXT)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'found', TRUE,
    'verification_code', c.verification_code,
    'status', c.status,
    'certificate_type', c.certificate_type,
    'student_name', c.student_name,
    'exam_title', c.exam_title,
    'grade', c.grade,
    'issued_at', c.issued_at,
    'revocation_reason', c.revocation_reason
  )
  FROM public.certificates c
  WHERE c.verification_code = TRIM(p_code)
  LIMIT 1;
$$;

GRANT EXECUTE ON FUNCTION public.get_certificate_verification(TEXT) TO anon, authenticated;

-- 9. Notifications & Application Settings
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'general',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  link TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read);

CREATE TABLE IF NOT EXISTS public.app_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  portal_name TEXT NOT NULL DEFAULT 'SAURABH EXAM PORTAL',
  institution_subtitle TEXT NOT NULL DEFAULT 'Institutional Academic Examination Platform',
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  maintenance_message TEXT NOT NULL DEFAULT 'The portal is undergoing scheduled maintenance.',
  allow_student_registration BOOLEAN NOT NULL DEFAULT TRUE,
  default_warning_limit INTEGER NOT NULL DEFAULT 3,
  certificate_min_percentage NUMERIC(5,2) NOT NULL DEFAULT 35,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.app_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

-- 10. Enable RLS & Grants on New Tables
ALTER TABLE public.exam_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluation_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rechecking_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.result_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.exam_invitations TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.exam_sessions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.evaluation_jobs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.rechecking_requests TO authenticated;
GRANT SELECT, INSERT ON public.result_revisions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.certificates TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.notifications TO authenticated;
GRANT SELECT, UPDATE ON public.app_settings TO authenticated;

CREATE POLICY "invitations_admin" ON public.exam_invitations FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "sessions_own_or_admin" ON public.exam_sessions FOR ALL TO authenticated
  USING (student_id = auth.uid() OR public.is_admin()) WITH CHECK (student_id = auth.uid() OR public.is_admin());

CREATE POLICY "eval_jobs_admin" ON public.evaluation_jobs FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "recheck_own_or_admin" ON public.rechecking_requests FOR SELECT TO authenticated
  USING (student_id = auth.uid() OR public.is_admin());

CREATE POLICY "recheck_insert_own" ON public.rechecking_requests FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid());

CREATE POLICY "recheck_update_admin" ON public.rechecking_requests FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "revisions_admin" ON public.result_revisions FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "certificates_own_or_admin" ON public.certificates FOR SELECT TO authenticated
  USING (student_id = auth.uid() OR public.is_admin());

CREATE POLICY "certificates_admin_write" ON public.certificates FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

CREATE POLICY "notifications_own" ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "notifications_update_own" ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

CREATE POLICY "notifications_admin_insert" ON public.notifications FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY "app_settings_read_auth" ON public.app_settings FOR SELECT TO authenticated USING (TRUE);
CREATE POLICY "app_settings_owner_write" ON public.app_settings FOR UPDATE TO authenticated
  USING (public.is_owner_admin()) WITH CHECK (public.is_owner_admin());
