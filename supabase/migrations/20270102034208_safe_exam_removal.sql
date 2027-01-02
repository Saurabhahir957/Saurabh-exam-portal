-- Safe owner-controlled exam removal. Existing attempts and certificates never
-- get deleted by this API. The parent lock serializes against join_exam_by_code.
-- Paper children belong to their exam; deleting a genuinely unused exam should
-- clean up its questions and answer keys atomically.
ALTER TABLE public.questions DROP CONSTRAINT questions_exam_id_fkey;
ALTER TABLE public.questions ADD CONSTRAINT questions_exam_id_fkey
  FOREIGN KEY (exam_id) REFERENCES public.exams(id) ON DELETE CASCADE;
ALTER TABLE public.answer_keys DROP CONSTRAINT answer_keys_question_id_fkey;
ALTER TABLE public.answer_keys ADD CONSTRAINT answer_keys_question_id_fkey
  FOREIGN KEY (question_id) REFERENCES public.questions(id) ON DELETE CASCADE;

-- No direct client DELETE: only the owner-checked RPC can perform removal.
REVOKE DELETE ON public.exams FROM PUBLIC, anon, authenticated;
DROP POLICY IF EXISTS exams_admin_delete ON public.exams;

CREATE OR REPLACE FUNCTION public.remove_exam(p_exam_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE e public.exams%ROWTYPE; attempt_count integer; certificate_count integer; action_name text; actor_role_name text;
BEGIN
  IF NOT public.is_owner_admin() THEN RAISE EXCEPTION 'Owner admin required to remove a test'; END IF;
  SELECT * INTO e FROM public.exams WHERE id=p_exam_id FOR UPDATE;
  IF e.id IS NULL THEN RAISE EXCEPTION 'Test not found or already removed'; END IF;
  SELECT count(*)::integer INTO attempt_count FROM public.attempts WHERE exam_id=e.id;
  SELECT count(*)::integer INTO certificate_count FROM public.certificates WHERE exam_id=e.id;
  IF attempt_count>0 OR certificate_count>0 THEN
    UPDATE public.exams SET status='archived' WHERE id=e.id;
    action_name='archived';
  ELSE
    -- attempts.exam_id deliberately retains its non-cascading FK as a second guard.
    DELETE FROM public.exams WHERE id=e.id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Test could not be removed'; END IF;
    action_name='deleted';
  END IF;
  SELECT role INTO actor_role_name FROM public.profiles WHERE id=auth.uid();
  INSERT INTO public.audit_logs(actor_id,actor_role,action,resource_type,resource_id,metadata)
  VALUES(auth.uid(),coalesce(actor_role_name,'owner_admin'),'exam_'||action_name,'exam',e.id::text,
    jsonb_build_object('title',e.title,'previous_status',e.status,'attempt_count',attempt_count,'certificate_count',certificate_count));
  RETURN jsonb_build_object('action',action_name,'attempt_count',attempt_count,'certificate_count',certificate_count);
END; $$;
REVOKE EXECUTE ON FUNCTION public.remove_exam(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.remove_exam(uuid) TO authenticated;
