-- Existing published exams keep their current eligibility rules (including active sittings).
-- New and current draft exams require the student's profile standard to match.
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS enforce_profile_class boolean NOT NULL DEFAULT false;
ALTER TABLE public.exams ALTER COLUMN enforce_profile_class SET DEFAULT true;
UPDATE public.exams SET enforce_profile_class=true WHERE status='draft' AND NOT enforce_profile_class;

CREATE OR REPLACE FUNCTION public.can_join_invited(p_exam uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (
   SELECT 1 FROM public.exams e JOIN public.profiles p ON p.id=auth.uid()
   WHERE e.id=p_exam AND p.status='active'
     AND (NOT e.invited_only OR EXISTS(
       SELECT 1 FROM public.exam_invitations i WHERE i.exam_id=e.id AND lower(i.student_email)=lower(p.email)))
     AND (
       NOT e.enforce_profile_class
       OR EXISTS(SELECT 1 FROM public.attempts a WHERE a.exam_id=e.id AND a.student_id=p.id AND a.status='in_progress')
       OR (
         substring(p.board_class from '(?:^|[^0-9])(1[0-2]|[1-9])(?:[^0-9]|$)') IS NOT NULL
         AND substring(p.board_class from '(?:^|[^0-9])(1[0-2]|[1-9])(?:[^0-9]|$)')
           = substring(e.class_level from '(?:^|[^0-9])(1[0-2]|[1-9])(?:[^0-9]|$)')
       )
     )
 );
$$;

-- Explicitly maintain admin-only direct table access and narrow student paper RPC.
-- In-progress candidates and students with their own published result retain access.
CREATE OR REPLACE FUNCTION public.get_exam_questions(p_exam_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE output jsonb;
BEGIN
 IF public.is_admin() THEN
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.position),'[]') INTO output FROM public.questions q WHERE q.exam_id=p_exam_id;
 ELSIF public.active_student() AND EXISTS(
   SELECT 1 FROM public.attempts a LEFT JOIN public.results r ON r.attempt_id=a.id
   WHERE a.exam_id=p_exam_id AND a.student_id=auth.uid()
     AND (a.status='in_progress' OR r.published_at IS NOT NULL)
 ) THEN
  SELECT coalesce(jsonb_agg((to_jsonb(q)-ARRAY['explanation','rubric','alternative_answers','numerical_tolerance'])
    || jsonb_build_object('explanation','','rubric','','numerical_tolerance',0) ORDER BY q.position),'[]')
  INTO output FROM public.questions q WHERE q.exam_id=p_exam_id;
 ELSE RAISE EXCEPTION 'Examination questions are not available';
 END IF;
 RETURN output;
END; $$;

REVOKE EXECUTE ON FUNCTION public.can_join_invited(uuid), public.get_exam_questions(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_join_invited(uuid), public.get_exam_questions(uuid) TO authenticated;
