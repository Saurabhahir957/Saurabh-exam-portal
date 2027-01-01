-- ==============================================================================
-- SAURABH EXAM PORTAL — Migration 0003: Storage Buckets & Server-Authoritative RPCs
-- ==============================================================================

-- 1. Private Storage Buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('question-assets', 'question-assets', FALSE, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']),
  ('construction-uploads', 'construction-uploads', FALSE, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Storage RLS Policies
DROP POLICY IF EXISTS "question_assets_read_auth" ON storage.objects;
CREATE POLICY "question_assets_read_auth" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'question-assets');

DROP POLICY IF EXISTS "question_assets_admin_write" ON storage.objects;
CREATE POLICY "question_assets_admin_write" ON storage.objects
  FOR ALL TO authenticated
  USING (bucket_id = 'question-assets' AND public.is_admin())
  WITH CHECK (bucket_id = 'question-assets' AND public.is_admin());

DROP POLICY IF EXISTS "construction_uploads_own_or_admin" ON storage.objects;
CREATE POLICY "construction_uploads_own_or_admin" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'construction-uploads'
    AND (public.is_admin() OR (storage.foldername(name))[1] = auth.uid()::text)
  );

DROP POLICY IF EXISTS "construction_uploads_insert_own" ON storage.objects;
CREATE POLICY "construction_uploads_insert_own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'construction-uploads'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

-- 2. Server-authoritative RPC: Join or Resume Examination by Code
CREATE OR REPLACE FUNCTION public.join_exam_by_code(p_exam_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_exam public.exams%ROWTYPE;
  v_existing_attempt public.attempts%ROWTYPE;
  v_attempt_count INTEGER;
  v_extra_minutes INTEGER := 0;
  v_deadline TIMESTAMPTZ;
  v_new_attempt public.attempts%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_exam
  FROM public.exams
  WHERE UPPER(exam_code) = UPPER(TRIM(p_exam_code))
  LIMIT 1;

  IF v_exam.id IS NULL THEN
    RAISE EXCEPTION 'Invalid examination code';
  END IF;

  IF v_exam.status <> 'published' THEN
    RAISE EXCEPTION 'This examination is not currently accepting attempts (status: %)', v_exam.status;
  END IF;

  IF v_exam.start_at IS NOT NULL AND NOW() < v_exam.start_at THEN
    RAISE EXCEPTION 'This examination has not started yet';
  END IF;

  IF v_exam.end_at IS NOT NULL AND NOW() > v_exam.end_at THEN
    RAISE EXCEPTION 'This examination window has closed';
  END IF;

  -- Resume in-progress attempt if present
  SELECT * INTO v_existing_attempt
  FROM public.attempts
  WHERE exam_id = v_exam.id
    AND student_id = v_user_id
    AND status = 'in_progress'
  ORDER BY attempt_number DESC
  LIMIT 1;

  IF v_existing_attempt.id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'attempt', to_jsonb(v_existing_attempt),
      'exam', to_jsonb(v_exam),
      'resumed', TRUE
    );
  END IF;

  SELECT COUNT(*) INTO v_attempt_count
  FROM public.attempts
  WHERE exam_id = v_exam.id
    AND student_id = v_user_id;

  IF v_attempt_count >= v_exam.max_attempts THEN
    RAISE EXCEPTION 'Maximum attempts (%) reached for this examination', v_exam.max_attempts;
  END IF;

  SELECT COALESCE((accessibility_accommodations ->> 'extraTimeMinutes')::INTEGER, 0)
  INTO v_extra_minutes
  FROM public.profiles
  WHERE id = v_user_id;

  v_deadline := NOW() + ((v_exam.duration_minutes + GREATEST(v_extra_minutes, 0)) || ' minutes')::INTERVAL;

  INSERT INTO public.attempts (
    exam_id,
    student_id,
    attempt_number,
    exam_version,
    started_at,
    server_deadline_at,
    status
  )
  VALUES (
    v_exam.id,
    v_user_id,
    v_attempt_count + 1,
    v_exam.version,
    NOW(),
    v_deadline,
    'in_progress'
  )
  RETURNING * INTO v_new_attempt;

  RETURN jsonb_build_object(
    'attempt', to_jsonb(v_new_attempt),
    'exam', to_jsonb(v_exam),
    'resumed', FALSE
  );
END;
$$;

-- 3. Server-authoritative RPC: Idempotent Objective Evaluation & Submission
CREATE OR REPLACE FUNCTION public.submit_and_evaluate_attempt(
  p_attempt_id UUID,
  p_auto_submitted BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_attempt public.attempts%ROWTYPE;
  v_exam public.exams%ROWTYPE;
  v_q RECORD;
  v_resp public.responses%ROWTYPE;
  v_key public.answer_keys%ROWTYPE;
  v_awarded NUMERIC(6,2);
  v_total_obtained NUMERIC(6,2) := 0;
  v_total_marks NUMERIC(6,2) := 0;
  v_correct INTEGER := 0;
  v_incorrect INTEGER := 0;
  v_unanswered INTEGER := 0;
  v_needs_manual BOOLEAN := FALSE;
  v_eval_status TEXT;
  v_published_at TIMESTAMPTZ := NULL;
  v_time_taken INTEGER;
  v_student_val TEXT;
  v_key_val TEXT;
BEGIN
  SELECT * INTO v_attempt FROM public.attempts WHERE id = p_attempt_id;
  IF v_attempt.id IS NULL THEN
    RAISE EXCEPTION 'Attempt not found';
  END IF;

  IF v_attempt.student_id <> v_user_id AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized attempt access';
  END IF;

  -- Idempotency: if already submitted/evaluated, return existing result
  IF v_attempt.status IN ('submitted', 'auto_submitted', 'evaluated') THEN
    RETURN (
      SELECT jsonb_build_object('already_submitted', TRUE, 'result', to_jsonb(r))
      FROM public.results r
      WHERE r.attempt_id = p_attempt_id
    );
  END IF;

  SELECT * INTO v_exam FROM public.exams WHERE id = v_attempt.exam_id;

  FOR v_q IN
    SELECT * FROM public.questions WHERE exam_id = v_attempt.exam_id ORDER BY position ASC
  LOOP
    v_total_marks := v_total_marks + v_q.marks;
    SELECT * INTO v_resp FROM public.responses WHERE attempt_id = p_attempt_id AND question_id = v_q.id;
    SELECT * INTO v_key FROM public.answer_keys WHERE question_id = v_q.id;

    IF v_resp.id IS NULL OR NOT v_resp.is_answered THEN
      v_unanswered := v_unanswered + 1;
      CONTINUE;
    END IF;

    IF v_q.kind IN ('mcq', 'true_false') AND v_key.question_id IS NOT NULL THEN
      v_student_val := LOWER(TRIM(COALESCE(v_resp.response ->> 'value', '')));
      v_key_val := LOWER(TRIM(COALESCE(v_key.answer ->> 'value', '')));
      IF v_student_val = v_key_val THEN
        v_awarded := v_q.marks;
        v_correct := v_correct + 1;
      ELSE
        v_awarded := 0;
        v_incorrect := v_incorrect + 1;
      END IF;
      UPDATE public.responses
      SET auto_marks = v_awarded, awarded_marks = v_awarded
      WHERE attempt_id = p_attempt_id AND question_id = v_q.id;
      v_total_obtained := v_total_obtained + v_awarded;
    ELSIF v_q.kind = 'numeric' AND v_key.question_id IS NOT NULL THEN
      BEGIN
        IF ABS((v_resp.response ->> 'value')::NUMERIC - (v_key.answer ->> 'value')::NUMERIC) <= COALESCE(v_key.tolerance, v_q.numerical_tolerance, 0) THEN
          v_awarded := v_q.marks;
          v_correct := v_correct + 1;
        ELSE
          v_awarded := 0;
          v_incorrect := v_incorrect + 1;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        v_awarded := 0;
        v_incorrect := v_incorrect + 1;
      END;
      UPDATE public.responses
      SET auto_marks = v_awarded, awarded_marks = v_awarded
      WHERE attempt_id = p_attempt_id AND question_id = v_q.id;
      v_total_obtained := v_total_obtained + v_awarded;
    ELSE
      v_needs_manual := TRUE;
    END IF;
  END LOOP;

  IF v_needs_manual THEN
    v_eval_status := 'pending_evaluation';
    v_published_at := NULL;
  ELSE
    IF v_exam.result_release_mode = 'immediate' THEN
      v_eval_status := 'published';
      v_published_at := NOW();
    ELSE
      v_eval_status := 'evaluated';
      v_published_at := NULL;
    END IF;
  END IF;

  v_time_taken := GREATEST(0, EXTRACT(EPOCH FROM (NOW() - v_attempt.started_at))::INTEGER);

  UPDATE public.attempts
  SET
    submitted_at = NOW(),
    status = CASE WHEN p_auto_submitted THEN 'auto_submitted' ELSE 'submitted' END
  WHERE id = p_attempt_id;

  INSERT INTO public.results (
    attempt_id,
    marks,
    total_marks,
    percentage,
    passed,
    correct_count,
    incorrect_count,
    unanswered_count,
    time_taken_seconds,
    evaluation_status,
    published_at
  )
  VALUES (
    p_attempt_id,
    v_total_obtained,
    v_total_marks,
    CASE WHEN v_total_marks > 0 THEN ROUND((v_total_obtained / v_total_marks) * 100, 2) ELSE 0 END,
    v_total_obtained >= v_exam.passing_marks,
    v_correct,
    v_incorrect,
    v_unanswered,
    v_time_taken,
    v_eval_status,
    v_published_at
  )
  ON CONFLICT (attempt_id) DO NOTHING;

  RETURN jsonb_build_object(
    'already_submitted', FALSE,
    'evaluation_status', v_eval_status,
    'needs_manual_evaluation', v_needs_manual
  );
END;
$$;
