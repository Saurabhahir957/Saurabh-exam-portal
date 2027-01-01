-- ==============================================================================
-- SAURABH EXAM PORTAL — Migration 0001: Non-Destructive Schema Extension
-- Compatible with existing tables:
--   public.exams, public.questions, public.answer_keys,
--   public.attempts, public.responses, public.results
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profiles & Role Management
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT '',
  roll_number TEXT,
  board_class TEXT DEFAULT '10th SSC',
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'pending')),
  accessibility_accommodations JSONB NOT NULL DEFAULT '{"extraTimeMinutes": 0, "highContrast": false, "largeText": false}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- 2. Extend public.exams non-destructively
ALTER TABLE public.exams
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS subject TEXT NOT NULL DEFAULT 'Mathematics Part II — Geometry',
  ADD COLUMN IF NOT EXISTS board TEXT NOT NULL DEFAULT 'Maharashtra State Board',
  ADD COLUMN IF NOT EXISTS class_level TEXT NOT NULL DEFAULT '10th SSC',
  ADD COLUMN IF NOT EXISTS exam_code TEXT,
  ADD COLUMN IF NOT EXISTS total_marks NUMERIC(6,2) NOT NULL DEFAULT 40,
  ADD COLUMN IF NOT EXISTS passing_marks NUMERIC(6,2) NOT NULL DEFAULT 14,
  ADD COLUMN IF NOT EXISTS start_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS end_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS max_attempts INTEGER NOT NULL DEFAULT 1 CHECK (max_attempts >= 1),
  ADD COLUMN IF NOT EXISTS randomize_questions BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS randomize_options BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS auto_submit BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS integrity_warning_limit INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS auto_submit_on_violation BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS result_release_mode TEXT NOT NULL DEFAULT 'after_manual_evaluation' CHECK (result_release_mode IN ('immediate', 'after_manual_evaluation', 'manual_publish')),
  ADD COLUMN IF NOT EXISTS instructions TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Ensure exam status constraint supports draft, published, closed, archived
DO $$
BEGIN
  ALTER TABLE public.exams DROP CONSTRAINT IF EXISTS exams_status_check;
  ALTER TABLE public.exams
    ADD CONSTRAINT exams_status_check
    CHECK (status IN ('draft', 'published', 'closed', 'archived'));
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_exams_exam_code_unique ON public.exams(exam_code) WHERE exam_code IS NOT NULL;

-- 3. Versioned Exam Snapshots (protects active attempts if published exam is edited)
CREATE TABLE IF NOT EXISTS public.exam_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  snapshot JSONB NOT NULL,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, version)
);

-- 4. Extend public.questions non-destructively
ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS description TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS math_notation TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS image_url TEXT,
  ADD COLUMN IF NOT EXISTS diagram_svg TEXT,
  ADD COLUMN IF NOT EXISTS explanation TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS rubric TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS partial_marks_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS numerical_tolerance NUMERIC(10,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS difficulty TEXT NOT NULL DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
  ADD COLUMN IF NOT EXISTS subject_tag TEXT NOT NULL DEFAULT 'Geometry',
  ADD COLUMN IF NOT EXISTS chapter_tag TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Safely extend questions.kind check constraint while preserving existing values
DO $$
BEGIN
  ALTER TABLE public.questions DROP CONSTRAINT IF EXISTS questions_kind_check;
  ALTER TABLE public.questions
    ADD CONSTRAINT questions_kind_check
    CHECK (kind IN (
      'mcq',
      'multiple_mcq',
      'true_false',
      'numeric',
      'short_answer',
      'long_answer',
      'equation',
      'proof',
      'construction',
      'diagram',
      'image'
    ));
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_questions_exam_position ON public.questions(exam_id, position);

-- 5. Extend public.answer_keys
ALTER TABLE public.answer_keys
  ADD COLUMN IF NOT EXISTS tolerance NUMERIC(10,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS partial_rules JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS reference_solution TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- 6. Extend public.attempts & safely migrate unique constraint for multiple attempts
ALTER TABLE public.attempts
  ADD COLUMN IF NOT EXISTS attempt_number INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS exam_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS question_order JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS option_orders JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'auto_submitted', 'evaluated')),
  ADD COLUMN IF NOT EXISTS server_deadline_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS integrity_warnings_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_heartbeat_at TIMESTAMPTZ DEFAULT NOW();

DO $$
DECLARE
  con_name TEXT;
BEGIN
  -- Find any unique constraint on (exam_id, student_id) only
  SELECT c.conname INTO con_name
  FROM pg_constraint c
  JOIN pg_class t ON c.conrelid = t.oid
  JOIN pg_namespace n ON t.relnamespace = n.oid
  WHERE n.nspname = 'public'
    AND t.relname = 'attempts'
    AND c.contype = 'u'
    AND array_length(c.conkey, 1) = 2;

  IF con_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.attempts DROP CONSTRAINT %I', con_name);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'attempts_exam_student_number_unique'
  ) THEN
    ALTER TABLE public.attempts
      ADD CONSTRAINT attempts_exam_student_number_unique
      UNIQUE (exam_id, student_id, attempt_number);
  END IF;
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_attempts_student ON public.attempts(student_id);
CREATE INDEX IF NOT EXISTS idx_attempts_exam ON public.attempts(exam_id);

-- 7. Extend public.responses
ALTER TABLE public.responses
  ADD COLUMN IF NOT EXISTS is_marked_for_review BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_answered BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS saved_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS auto_marks NUMERIC(6,2),
  ADD COLUMN IF NOT EXISTS manual_marks NUMERIC(6,2),
  ADD COLUMN IF NOT EXISTS evaluator_comment TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS evaluated_by UUID REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS evaluated_at TIMESTAMPTZ;

-- 8. Extend public.results
ALTER TABLE public.results
  ADD COLUMN IF NOT EXISTS percentage NUMERIC(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS passed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS correct_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS incorrect_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unanswered_count INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS time_taken_seconds INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS evaluation_status TEXT NOT NULL DEFAULT 'pending_evaluation' CHECK (evaluation_status IN ('pending_evaluation', 'evaluated', 'published')),
  ADD COLUMN IF NOT EXISTS admin_feedback TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS evaluated_by UUID REFERENCES public.profiles(id),
  ADD COLUMN IF NOT EXISTS evaluated_at TIMESTAMPTZ;

-- 9. Geometry Construction Submissions
CREATE TABLE IF NOT EXISTS public.construction_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  construction_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  preview_svg TEXT NOT NULL DEFAULT '',
  uploaded_image_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (attempt_id, question_id)
);

-- 10. Privacy-Respecting Integrity Events
CREATE TABLE IF NOT EXISTS public.integrity_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES public.attempts(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES public.exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('tab_switch', 'visibility_hidden', 'fullscreen_exit', 'window_blur', 'network_disconnect', 'network_reconnect')),
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_integrity_attempt ON public.integrity_events(attempt_id);

-- 11. Evaluation Records
CREATE TABLE IF NOT EXISTS public.evaluation_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL UNIQUE REFERENCES public.attempts(id) ON DELETE CASCADE,
  evaluator_id UUID REFERENCES public.profiles(id),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'completed', 'published')),
  overall_feedback TEXT NOT NULL DEFAULT '',
  total_awarded_marks NUMERIC(6,2) NOT NULL DEFAULT 0,
  evaluated_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. Audit Logs & API Rate Limits
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID,
  actor_role TEXT NOT NULL DEFAULT 'system',
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  idempotency_key TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_audit_idempotency ON public.audit_logs(action, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.api_rate_limits (
  rate_key TEXT PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  request_count INTEGER NOT NULL DEFAULT 1
);
