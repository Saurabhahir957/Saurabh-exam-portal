-- Historical test rankings are computed from retained, final published results.
-- Student access remains own-standard and opt-in names only. Private exam catalog
-- entries are restricted to candidates with an attempt, or authorized staff.
CREATE OR REPLACE FUNCTION exam_portal_private.ranking_viewer_is_admin(p_standard text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE viewer record;
BEGIN
 IF auth.uid() IS NULL OR p_standard IS NULL OR p_standard !~ '^(1[0-2]|[1-9])$' THEN
   RAISE EXCEPTION 'Choose a valid standard' USING ERRCODE='42501';
 END IF;
 SELECT p.role,p.status,p.board_class INTO viewer FROM public.profiles p WHERE p.id=auth.uid();
 IF NOT FOUND OR viewer.status<>'active' THEN
   RAISE EXCEPTION 'Active portal account required' USING ERRCODE='42501';
 END IF;
 IF viewer.role IN ('admin','owner_admin','staff') THEN RETURN true; END IF;
 IF viewer.role='student' AND substring(viewer.board_class from '(?:^|[^0-9])(1[0-2]|[1-9])(?:[^0-9]|$)')=p_standard THEN
   RETURN false;
 END IF;
 RAISE EXCEPTION 'Rankings are available only for your recorded standard' USING ERRCODE='42501';
END;
$$;
REVOKE ALL ON FUNCTION exam_portal_private.ranking_viewer_is_admin(text) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION exam_portal_private.ranking_catalog(p_standard text)
RETURNS TABLE(exam_id uuid, subject text, exam_title text, published_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE is_staff boolean:=exam_portal_private.ranking_viewer_is_admin(p_standard);
BEGIN
 RETURN QUERY
 SELECT e.id,coalesce(nullif(btrim(e.subject),''),'Other'),e.title,max(r.published_at)
 FROM public.exams e
 JOIN public.attempts a ON a.exam_id=e.id
 JOIN public.results r ON r.attempt_id=a.id
 WHERE e.status IN ('published','closed','archived')
   AND substring(e.class_level from '(?:^|[^0-9])(1[0-2]|[1-9])(?:[^0-9]|$)')=p_standard
   AND r.evaluation_status='published' AND r.published_at IS NOT NULL AND r.total_marks>0
   AND (is_staff OR NOT coalesce(e.invited_only,false) OR EXISTS (
     SELECT 1 FROM public.attempts own_attempt WHERE own_attempt.exam_id=e.id AND own_attempt.student_id=auth.uid()
   ))
 GROUP BY e.id,e.subject,e.title
 ORDER BY max(r.published_at) DESC,e.title,e.id;
END;
$$;
REVOKE ALL ON FUNCTION exam_portal_private.ranking_catalog(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION exam_portal_private.ranking_catalog(text) TO authenticated;

CREATE OR REPLACE FUNCTION exam_portal_private.ranking_history(
 p_standard text,p_subject text,p_exam_id uuid,p_visible_only boolean
) RETURNS TABLE(rank bigint,full_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE is_staff boolean:=exam_portal_private.ranking_viewer_is_admin(p_standard);
        only_consented boolean:=NOT is_staff OR coalesce(p_visible_only,true);
BEGIN
 RETURN QUERY
 WITH per_exam AS (
   SELECT a.student_id,a.exam_id,max(r.marks*100/r.total_marks) AS best_percent
   FROM public.attempts a
   JOIN public.results r ON r.attempt_id=a.id
   JOIN public.exams e ON e.id=a.exam_id
   JOIN public.profiles p ON p.id=a.student_id
   LEFT JOIN public.leaderboard_preferences c ON c.student_id=p.id
   WHERE e.status IN ('published','closed','archived')
     AND substring(e.class_level from '(?:^|[^0-9])(1[0-2]|[1-9])(?:[^0-9]|$)')=p_standard
     AND (p_subject IS NULL OR lower(coalesce(nullif(btrim(e.subject),''),'Other'))=lower(btrim(p_subject)))
     AND (p_exam_id IS NULL OR e.id=p_exam_id)
     AND (is_staff OR NOT coalesce(e.invited_only,false) OR EXISTS (
       SELECT 1 FROM public.attempts own_attempt WHERE own_attempt.exam_id=e.id AND own_attempt.student_id=auth.uid()
     ))
     AND r.evaluation_status='published' AND r.published_at IS NOT NULL AND r.total_marks>0
     AND p.role='student' AND length(btrim(p.full_name))>0
     AND (NOT only_consented OR (coalesce(c.show_name_and_rank,false) AND p.status='active'
       AND substring(p.board_class from '(?:^|[^0-9])(1[0-2]|[1-9])(?:[^0-9]|$)')=p_standard))
   GROUP BY a.student_id,a.exam_id
 ), scores AS (
   SELECT pe.student_id,round(avg(pe.best_percent),2) AS performance
   FROM per_exam pe GROUP BY pe.student_id
 ), ranked AS (
   SELECT s.student_id,rank() OVER (ORDER BY s.performance DESC) AS class_rank FROM scores s
 )
 SELECT ranked.class_rank,p.full_name FROM ranked JOIN public.profiles p ON p.id=ranked.student_id
 ORDER BY ranked.class_rank,p.full_name,ranked.student_id;
END;
$$;
REVOKE ALL ON FUNCTION exam_portal_private.ranking_history(text,text,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION exam_portal_private.ranking_history(text,text,uuid,boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_ranking_catalog(p_standard text)
RETURNS TABLE(exam_id uuid,subject text,exam_title text,published_at timestamptz)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT * FROM exam_portal_private.ranking_catalog(p_standard);
$$;
CREATE OR REPLACE FUNCTION public.get_ranking_history(p_standard text,p_subject text,p_exam_id uuid,p_visible_only boolean)
RETURNS TABLE(rank bigint,full_name text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT * FROM exam_portal_private.ranking_history(p_standard,p_subject,p_exam_id,p_visible_only);
$$;
REVOKE ALL ON FUNCTION public.get_ranking_catalog(text),public.get_ranking_history(text,text,uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_ranking_catalog(text),public.get_ranking_history(text,text,uuid,boolean) TO authenticated;
