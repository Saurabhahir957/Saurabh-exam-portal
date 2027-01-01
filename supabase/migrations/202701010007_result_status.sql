-- Students can see that their own submission is waiting, without seeing unreleased scores.
CREATE OR REPLACE FUNCTION public.get_my_exam_results() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE output jsonb;
BEGIN
 IF NOT public.active_student() THEN RAISE EXCEPTION 'Active student login required'; END IF;
 SELECT coalesce(jsonb_agg(
   (CASE WHEN r.published_at IS NOT NULL AND r.evaluation_status='published' THEN to_jsonb(r)
    ELSE jsonb_build_object('attempt_id',a.id,'evaluation_status',coalesce(r.evaluation_status,'pending_evaluation'),
      'marks',0,'total_marks',0,'percentage',0,'passed',false,'correct_count',0,'incorrect_count',0,
      'unanswered_count',0,'time_taken_seconds',0,'admin_feedback','') END)
    || jsonb_build_object('exam_id',e.id,'exam_title',e.title)
    ORDER BY a.submitted_at DESC),'[]') INTO output
 FROM public.attempts a JOIN public.exams e ON e.id=a.exam_id LEFT JOIN public.results r ON r.attempt_id=a.id
 WHERE a.student_id=auth.uid() AND a.status<>'in_progress';
 RETURN output;
END; $$;
REVOKE EXECUTE ON FUNCTION public.get_my_exam_results() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_exam_results() TO authenticated;
