-- Invitations are stored only in the administrator-only invitations table.
CREATE OR REPLACE FUNCTION public.can_join_invited(p_exam uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (SELECT 1 FROM public.exams e JOIN public.profiles p ON p.id=auth.uid()
 WHERE e.id=p_exam AND p.status='active' AND (NOT e.invited_only OR
 EXISTS(SELECT 1 FROM public.exam_invitations i WHERE i.exam_id=e.id AND lower(i.student_email)=lower(p.email))));
$$;
ALTER TABLE public.exams ADD CONSTRAINT exams_no_inline_invite_emails CHECK (invited_emails IS NULL OR invited_emails='[]'::jsonb);
ALTER TABLE public.attempts ADD CONSTRAINT attempts_profile_fkey FOREIGN KEY(student_id) REFERENCES public.profiles(id);
-- Do not allow students to alter notification content or ownership.
REVOKE UPDATE ON public.notifications FROM authenticated;
GRANT UPDATE(is_read) ON public.notifications TO authenticated;
-- Uploaded student SVGs are never interpreted as active markup in the frontend.
-- Registration setting is enforced at profile creation; admin invitations are handled separately.
