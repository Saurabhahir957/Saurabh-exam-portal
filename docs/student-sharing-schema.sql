-- Staging migration: apply only after schema review and integration tests.
-- Existing active_student() is used to enforce the portal's existing account policy.
BEGIN;
CREATE SCHEMA IF NOT EXISTS portal_private;
REVOKE ALL ON SCHEMA portal_private FROM PUBLIC, anon, authenticated;
CREATE TABLE public.student_sharing_preferences (
  student_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  parent_phone text CHECK(parent_phone IS NULL OR parent_phone ~ '^\+[1-9][0-9]{7,14}$'),
  parent_whatsapp text CHECK(parent_whatsapp IS NULL OR parent_whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  whatsapp_requested boolean NOT NULL DEFAULT false,
  leaderboard_requested boolean NOT NULL DEFAULT false,
  CHECK (NOT whatsapp_requested OR parent_whatsapp IS NOT NULL)
);
ALTER TABLE public.student_sharing_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.student_sharing_preferences FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.student_sharing_preferences TO authenticated;
CREATE POLICY own_preferences ON public.student_sharing_preferences FOR SELECT TO authenticated
USING (student_id = (SELECT auth.uid()) AND public.active_student());
-- Only a trusted backend can confirm parental consent and verify ownership.
-- A request/checkbox is never treated as verification.
CREATE TABLE portal_private.sharing_approval (
  student_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  verified_whatsapp text,
  whatsapp_consented_at timestamptz,
  approved_leaderboard_name text,
  leaderboard_consented_at timestamptz
);
ALTER TABLE portal_private.sharing_approval ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON portal_private.sharing_approval FROM PUBLIC, anon, authenticated;
CREATE TABLE portal_private.result_delivery_queue (
  attempt_id uuid PRIMARY KEY REFERENCES public.results(attempt_id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  delivery_status text NOT NULL DEFAULT 'pending' CHECK(delivery_status IN ('pending','processing','sent','failed','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  provider_message_id text
);
ALTER TABLE portal_private.result_delivery_queue ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON portal_private.result_delivery_queue FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.save_student_sharing_preferences(p_phone text,p_whatsapp text,p_whatsapp_requested boolean,p_leaderboard_requested boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE old_row public.student_sharing_preferences;
BEGIN
  IF NOT public.active_student() THEN RAISE EXCEPTION 'Active student login required'; END IF;
  SELECT * INTO old_row FROM public.student_sharing_preferences WHERE student_id=auth.uid() FOR UPDATE;
  IF old_row.parent_whatsapp IS DISTINCT FROM p_whatsapp OR NOT p_whatsapp_requested THEN
    UPDATE portal_private.sharing_approval SET verified_whatsapp=NULL, whatsapp_consented_at=NULL WHERE student_id=auth.uid();
    UPDATE portal_private.result_delivery_queue SET delivery_status='cancelled' WHERE student_id=auth.uid() AND delivery_status='pending';
  END IF;
  IF NOT p_leaderboard_requested THEN
    UPDATE portal_private.sharing_approval SET approved_leaderboard_name=NULL, leaderboard_consented_at=NULL WHERE student_id=auth.uid();
  END IF;
  INSERT INTO public.student_sharing_preferences(student_id,parent_phone,parent_whatsapp,whatsapp_requested,leaderboard_requested)
  VALUES(auth.uid(),p_phone,p_whatsapp,p_whatsapp_requested,p_leaderboard_requested)
  ON CONFLICT(student_id) DO UPDATE SET parent_phone=EXCLUDED.parent_phone,parent_whatsapp=EXCLUDED.parent_whatsapp,whatsapp_requested=EXCLUDED.whatsapp_requested,leaderboard_requested=EXCLUDED.leaderboard_requested;
END;
$$;
REVOKE ALL ON FUNCTION public.save_student_sharing_preferences(text,text,boolean,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_student_sharing_preferences(text,text,boolean,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.get_class_leaderboard(p_standard text)
RETURNS TABLE(rank bigint,full_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NOT public.active_student() THEN RAISE EXCEPTION 'Active student login required'; END IF;
  IF p_standard IS NULL OR p_standard !~ '^(1[0-2]|[1-9])$' THEN RAISE EXCEPTION 'Invalid standard'; END IF;
  RETURN QUERY
  WITH best AS (
    SELECT a.student_id,a.exam_id,max(r.percentage) AS percentage
    FROM public.results r JOIN public.attempts a ON a.id=r.attempt_id
    JOIN public.exams e ON e.id=a.exam_id
    JOIN public.profiles p ON p.id=a.student_id
    JOIN public.student_sharing_preferences s ON s.student_id=p.id
    JOIN portal_private.sharing_approval ap ON ap.student_id=p.id
    WHERE r.evaluation_status='published' AND r.published_at IS NOT NULL
      AND r.percentage IS NOT NULL AND r.total_marks>0
      AND p.role='student' AND p.status='active'
      AND s.leaderboard_requested AND ap.leaderboard_consented_at IS NOT NULL
      AND ap.approved_leaderboard_name=p.full_name AND length(trim(p.full_name))>0
      AND (regexp_match(e.class_level,'(?:^|[^0-9])(1[0-2]|[1-9])(?:[^0-9]|$)'))[1]=p_standard
    GROUP BY a.student_id,a.exam_id
  ), average AS (
    SELECT student_id,avg(percentage) AS performance FROM best GROUP BY student_id
  )
  SELECT dense_rank() OVER (ORDER BY av.performance DESC), p.full_name
  FROM average av JOIN public.profiles p ON p.id=av.student_id
  ORDER BY av.performance DESC,p.full_name,p.id;
END;
$$;
REVOKE ALL ON FUNCTION public.get_class_leaderboard(text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_class_leaderboard(text) TO authenticated;
CREATE OR REPLACE FUNCTION portal_private.queue_published_result() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NEW.evaluation_status='published' AND NEW.published_at IS NOT NULL THEN
    INSERT INTO portal_private.result_delivery_queue(attempt_id,student_id)
    SELECT NEW.attempt_id,a.student_id
    FROM public.attempts a JOIN public.student_sharing_preferences s ON s.student_id=a.student_id
    JOIN portal_private.sharing_approval ap ON ap.student_id=a.student_id
    JOIN public.profiles p ON p.id=a.student_id
    WHERE a.id=NEW.attempt_id AND p.role='student' AND p.status='active' AND s.whatsapp_requested
      AND ap.whatsapp_consented_at IS NOT NULL AND ap.verified_whatsapp=s.parent_whatsapp
    ON CONFLICT(attempt_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION portal_private.queue_published_result() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER queue_published_result AFTER INSERT OR UPDATE OF evaluation_status,published_at ON public.results
FOR EACH ROW EXECUTE FUNCTION portal_private.queue_published_result();
COMMIT;
