-- Voluntary class leaderboard. Private results stay behind existing RLS.
CREATE SCHEMA IF NOT EXISTS exam_portal_private;
REVOKE ALL ON SCHEMA exam_portal_private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA exam_portal_private TO authenticated;

CREATE TABLE IF NOT EXISTS public.leaderboard_preferences (
  student_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  show_name_and_rank boolean NOT NULL DEFAULT false
);
ALTER TABLE public.leaderboard_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.leaderboard_preferences FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.leaderboard_preferences TO authenticated;
CREATE POLICY leaderboard_own_select ON public.leaderboard_preferences FOR SELECT TO authenticated
  USING (student_id = (SELECT auth.uid()) AND (SELECT public.active_student()));
CREATE POLICY leaderboard_own_insert ON public.leaderboard_preferences FOR INSERT TO authenticated
  WITH CHECK (student_id = (SELECT auth.uid()) AND (SELECT public.active_student()));
CREATE POLICY leaderboard_own_update ON public.leaderboard_preferences FOR UPDATE TO authenticated
  USING (student_id = (SELECT auth.uid()) AND (SELECT public.active_student()))
  WITH CHECK (student_id = (SELECT auth.uid()) AND (SELECT public.active_student()));

-- Rank active, consenting students of the caller's own standard only.
-- Best final published attempt per exam, then average percentage across distinct exams.
-- Return exactly rank and full name; no identifiers, scores, responses or contact information.
CREATE OR REPLACE FUNCTION exam_portal_private.class_leaderboard(p_standard text)
RETURNS TABLE(rank bigint, full_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.active_student() OR p_standard IS NULL OR
     p_standard !~ '^(1[0-2]|[1-9])$' OR NOT EXISTS (
       SELECT 1 FROM public.profiles AS me WHERE me.id = auth.uid()
       AND me.role = 'student' AND me.status = 'active'
       AND substring(me.board_class from '(?:^|[^0-9])(1[0-2]|[1-9])(?:[^0-9]|$)') = p_standard
     ) THEN
    RAISE EXCEPTION 'Leaderboard is available only for your own recorded standard' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    WITH per_exam AS (
      SELECT a.student_id, a.exam_id, max(r.marks * 100 / r.total_marks) AS best_percent
      FROM public.attempts a
      JOIN public.results r ON r.attempt_id = a.id
      JOIN public.exams e ON e.id = a.exam_id
      JOIN public.profiles p ON p.id = a.student_id
      JOIN public.leaderboard_preferences c ON c.student_id = p.id AND c.show_name_and_rank
      WHERE p.role = 'student' AND p.status = 'active' AND length(trim(p.full_name)) > 0
         AND e.status IN ('published','closed','archived')
         AND r.evaluation_status = 'published' AND r.published_at IS NOT NULL
         AND r.total_marks > 0
         AND substring(p.board_class from '(?:^|[^0-9])(1[0-2]|[1-9])(?:[^0-9]|$)') = p_standard
         AND substring(e.class_level from '(?:^|[^0-9])(1[0-2]|[1-9])(?:[^0-9]|$)') = p_standard
      GROUP BY a.student_id, a.exam_id
    ), scores AS (
      SELECT pe.student_id, round(avg(pe.best_percent),2) AS performance
      FROM per_exam pe GROUP BY pe.student_id
    ), ranked AS (
      SELECT s.student_id, rank() OVER (ORDER BY s.performance DESC) AS class_rank FROM scores s
    )
    SELECT ranked.class_rank, p.full_name
    FROM ranked JOIN public.profiles p ON p.id = ranked.student_id
    ORDER BY ranked.class_rank, p.full_name, ranked.student_id;
END;
$$;
REVOKE ALL ON FUNCTION exam_portal_private.class_leaderboard(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION exam_portal_private.class_leaderboard(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_class_leaderboard(p_standard text)
RETURNS TABLE(rank bigint, full_name text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT * FROM exam_portal_private.class_leaderboard(p_standard);
$$;
REVOKE ALL ON FUNCTION public.get_class_leaderboard(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_class_leaderboard(text) TO authenticated;
