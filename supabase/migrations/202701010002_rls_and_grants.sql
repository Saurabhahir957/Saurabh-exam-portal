-- ==============================================================================
-- SAURABH EXAM PORTAL — Migration 0002: Row Level Security, Roles & Grants
-- ==============================================================================

-- Helper: Check if current authenticated user is an active administrator
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND role = 'admin'
      AND status = 'active'
  );
$$;

-- Trigger: Always create new user profiles as 'student' (never allow self-assignment of admin)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role, status)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', ''),
    'student',
    'active'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Trigger: Prevent non-admins from escalating their own role or status
CREATE OR REPLACE FUNCTION public.prevent_role_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Unauthorized: role and account status can only be modified by an administrator';
    END IF;
  END IF;
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_role_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_role_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_role_self_escalation();

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answer_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.construction_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.integrity_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evaluation_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_rate_limits ENABLE ROW LEVEL SECURITY;

-- Revoke broad public/anon access by default
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated;

-- Explicit table grants for authenticated users (RLS still enforces row-level access)
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.exams TO authenticated;
GRANT SELECT, INSERT ON public.exam_versions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.questions TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.answer_keys TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.attempts TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.responses TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.results TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.construction_submissions TO authenticated;
GRANT SELECT, INSERT ON public.integrity_events TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.evaluation_records TO authenticated;
GRANT SELECT, INSERT ON public.audit_logs TO authenticated;

-- Service role full access for Edge Functions
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- ------------------------------------------------------------------------------
-- RLS Policies
-- ------------------------------------------------------------------------------

-- PROFILES
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- EXAMS
DROP POLICY IF EXISTS "exams_select_published_or_admin" ON public.exams;
CREATE POLICY "exams_select_published_or_admin" ON public.exams
  FOR SELECT TO authenticated
  USING (status IN ('published', 'closed') OR public.is_admin());

DROP POLICY IF EXISTS "exams_admin_insert" ON public.exams;
CREATE POLICY "exams_admin_insert" ON public.exams
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "exams_admin_update" ON public.exams;
CREATE POLICY "exams_admin_update" ON public.exams
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "exams_admin_delete" ON public.exams;
CREATE POLICY "exams_admin_delete" ON public.exams
  FOR DELETE TO authenticated
  USING (
    public.is_admin()
    AND NOT EXISTS (SELECT 1 FROM public.attempts a WHERE a.exam_id = exams.id)
  );

-- EXAM VERSIONS
DROP POLICY IF EXISTS "exam_versions_select_auth" ON public.exam_versions;
CREATE POLICY "exam_versions_select_auth" ON public.exam_versions
  FOR SELECT TO authenticated
  USING (TRUE);

DROP POLICY IF EXISTS "exam_versions_admin_insert" ON public.exam_versions;
CREATE POLICY "exam_versions_admin_insert" ON public.exam_versions
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

-- QUESTIONS
DROP POLICY IF EXISTS "questions_select_published_or_admin" ON public.questions;
CREATE POLICY "questions_select_published_or_admin" ON public.questions
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.exams e
      WHERE e.id = questions.exam_id AND e.status IN ('published', 'closed')
    )
  );

DROP POLICY IF EXISTS "questions_admin_all" ON public.questions;
CREATE POLICY "questions_admin_all" ON public.questions
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ANSWER KEYS (Strictly Administrator-Only; never readable by students)
DROP POLICY IF EXISTS "answer_keys_admin_only" ON public.answer_keys;
CREATE POLICY "answer_keys_admin_only" ON public.answer_keys
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ATTEMPTS
DROP POLICY IF EXISTS "attempts_select_own_or_admin" ON public.attempts;
CREATE POLICY "attempts_select_own_or_admin" ON public.attempts
  FOR SELECT TO authenticated
  USING (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "attempts_insert_own" ON public.attempts;
CREATE POLICY "attempts_insert_own" ON public.attempts
  FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "attempts_update_own_active_or_admin" ON public.attempts;
CREATE POLICY "attempts_update_own_active_or_admin" ON public.attempts
  FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR (student_id = auth.uid() AND status = 'in_progress')
  )
  WITH CHECK (
    public.is_admin()
    OR (student_id = auth.uid())
  );

-- RESPONSES
DROP POLICY IF EXISTS "responses_select_own_or_admin" ON public.responses;
CREATE POLICY "responses_select_own_or_admin" ON public.responses
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.attempts a
      WHERE a.id = responses.attempt_id AND a.student_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "responses_insert_own_active" ON public.responses;
CREATE POLICY "responses_insert_own_active" ON public.responses
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.attempts a
      WHERE a.id = responses.attempt_id
        AND a.student_id = auth.uid()
        AND a.status = 'in_progress'
    )
  );

DROP POLICY IF EXISTS "responses_update_own_active_or_admin" ON public.responses;
CREATE POLICY "responses_update_own_active_or_admin" ON public.responses
  FOR UPDATE TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.attempts a
      WHERE a.id = responses.attempt_id
        AND a.student_id = auth.uid()
        AND a.status = 'in_progress'
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.attempts a
      WHERE a.id = responses.attempt_id
        AND a.student_id = auth.uid()
        AND a.status = 'in_progress'
    )
  );

-- RESULTS (Students see only their own published results)
DROP POLICY IF EXISTS "results_select_own_published_or_admin" ON public.results;
CREATE POLICY "results_select_own_published_or_admin" ON public.results
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (
      published_at IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.attempts a
        WHERE a.id = results.attempt_id AND a.student_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "results_admin_write" ON public.results;
CREATE POLICY "results_admin_write" ON public.results
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- CONSTRUCTION SUBMISSIONS
DROP POLICY IF EXISTS "constructions_select_own_or_admin" ON public.construction_submissions;
CREATE POLICY "constructions_select_own_or_admin" ON public.construction_submissions
  FOR SELECT TO authenticated
  USING (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "constructions_upsert_own" ON public.construction_submissions;
CREATE POLICY "constructions_upsert_own" ON public.construction_submissions
  FOR ALL TO authenticated
  USING (student_id = auth.uid() OR public.is_admin())
  WITH CHECK (student_id = auth.uid() OR public.is_admin());

-- INTEGRITY EVENTS
DROP POLICY IF EXISTS "integrity_select_own_or_admin" ON public.integrity_events;
CREATE POLICY "integrity_select_own_or_admin" ON public.integrity_events
  FOR SELECT TO authenticated
  USING (student_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "integrity_insert_own" ON public.integrity_events;
CREATE POLICY "integrity_insert_own" ON public.integrity_events
  FOR INSERT TO authenticated
  WITH CHECK (student_id = auth.uid() OR public.is_admin());

-- EVALUATION RECORDS
DROP POLICY IF EXISTS "evaluation_records_admin_all" ON public.evaluation_records;
CREATE POLICY "evaluation_records_admin_all" ON public.evaluation_records
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- AUDIT LOGS
DROP POLICY IF EXISTS "audit_logs_admin_select" ON public.audit_logs;
CREATE POLICY "audit_logs_admin_select" ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "audit_logs_admin_insert" ON public.audit_logs;
CREATE POLICY "audit_logs_admin_insert" ON public.audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());
