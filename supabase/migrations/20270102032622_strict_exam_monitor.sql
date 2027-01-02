-- Strict exam monitoring: only this attempt's page state, no device or other app access.
CREATE SCHEMA IF NOT EXISTS exam_monitor_private;
REVOKE ALL ON SCHEMA exam_monitor_private FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS exam_monitor_private.attempt_monitor (
  attempt_id uuid PRIMARY KEY REFERENCES public.attempts(id) ON DELETE CASCADE,
  last_seen_at timestamptz NOT NULL,
  last_visible boolean NOT NULL,
  fullscreen_armed boolean NOT NULL DEFAULT false,
  fullscreen_exited_at timestamptz
);
ALTER TABLE exam_monitor_private.attempt_monitor ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON exam_monitor_private.attempt_monitor FROM PUBLIC, anon, authenticated;

ALTER TABLE public.integrity_events DROP CONSTRAINT IF EXISTS integrity_events_event_type_check;
ALTER TABLE public.integrity_events ADD CONSTRAINT integrity_events_event_type_check
  CHECK (event_type IN ('tab_switch','visibility_hidden','fullscreen_exit','window_blur','split_screen_resize','multi_window_suspicion','session_conflict','network_disconnect','network_reconnect','mandatory_auto_submit','heartbeat_gap','orientation_change','restricted_shortcut'));

-- Browser reports are indicators, never proof of misconduct. Only prolonged
-- page departures count toward the existing three-departure submission policy.
CREATE OR REPLACE FUNCTION public.record_exam_integrity(p_attempt_id uuid,p_event text,p_duration_ms int DEFAULT 0) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.attempts%ROWTYPE; e public.exams%ROWTYPE; countable boolean; c int; duration int;
BEGIN
 IF NOT public.active_student() THEN RAISE EXCEPTION 'Active student login required'; END IF;
 SELECT * INTO a FROM public.attempts WHERE id=p_attempt_id AND student_id=auth.uid() FOR UPDATE;
 IF a.id IS NULL THEN RAISE EXCEPTION 'Unauthorized attempt'; END IF;
 IF a.status<>'in_progress' THEN RETURN a.integrity_warnings_count; END IF;
 IF clock_timestamp()>=a.server_deadline_at THEN PERFORM public.finalize_exam_internal(a.id,'auto_timeout'); RETURN a.integrity_warnings_count; END IF;
 SELECT * INTO e FROM public.exams WHERE id=a.exam_id;
 IF p_event NOT IN ('visibility_hidden','fullscreen_exit','window_blur','split_screen_resize','network_disconnect','network_reconnect','orientation_change','restricted_shortcut') THEN RAISE EXCEPTION 'Unsupported integrity event'; END IF;
 IF EXISTS(SELECT 1 FROM public.integrity_events WHERE attempt_id=a.id AND event_type=p_event AND created_at>now()-interval '5 seconds') THEN RETURN a.integrity_warnings_count; END IF;
 duration=least(greatest(coalesce(p_duration_ms,0),0),3600000);
 countable=p_event='visibility_hidden' AND duration>=5000;
 INSERT INTO public.integrity_events(attempt_id,exam_id,student_id,event_type,duration_ms,confidence,details)
 VALUES(a.id,a.exam_id,a.student_id,p_event,duration,CASE WHEN countable OR (p_event='window_blur' AND duration>=3000) OR (p_event='visibility_hidden' AND duration>=4000) THEN 'medium' ELSE 'low' END,jsonb_build_object('counted',countable,'source','browser_report','review_required',true));
 c=a.integrity_warnings_count;
 IF countable THEN
  UPDATE public.attempts SET integrity_warnings_count=integrity_warnings_count+1 WHERE id=a.id RETURNING integrity_warnings_count INTO c;
  IF e.auto_submit_on_violation AND c>=3 THEN
   INSERT INTO public.integrity_events(attempt_id,exam_id,student_id,event_type,confidence,details) VALUES(a.id,a.exam_id,a.student_id,'mandatory_auto_submit','medium','{"reason":"three reported prolonged departures"}');
   PERFORM public.finalize_exam_internal(a.id,'mandatory_auto_violation');
  END IF;
 END IF;
 RETURN c;
END; $$;
REVOKE EXECUTE ON FUNCTION public.record_exam_integrity(uuid,text,int) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.record_exam_integrity(uuid,text,int) TO authenticated;

-- The server clocks the grace period and heartbeat gap. The desktop fullscreen
-- rule is armed only after the browser first reports successful fullscreen.
-- Hidden pages and unsupported fullscreen never start or extend a fullscreen
-- termination countdown. A heartbeat gap by itself never terminates an exam.
CREATE OR REPLACE FUNCTION public.exam_monitor_tick(p_attempt_id uuid,p_visible boolean,p_fullscreen text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.attempts%ROWTYPE; e public.exams%ROWTYPE; m exam_monitor_private.attempt_monitor%ROWTYPE;
  t timestamptz:=clock_timestamp(); gap_ms int; grace_ms int:=NULL; result_status text; ended boolean:=false;
BEGIN
 IF NOT public.active_student() THEN RAISE EXCEPTION 'Active student login required'; END IF;
 IF p_visible IS NULL OR p_fullscreen IS NULL OR p_fullscreen NOT IN ('active','inactive','unavailable') THEN
  RAISE EXCEPTION 'Invalid monitor state';
 END IF;
 SELECT * INTO a FROM public.attempts WHERE id=p_attempt_id AND student_id=auth.uid() FOR UPDATE;
 IF a.id IS NULL THEN RAISE EXCEPTION 'Unauthorized attempt'; END IF;
 IF a.status<>'in_progress' THEN RETURN jsonb_build_object('status',a.status,'warning_count',a.integrity_warnings_count,'fullscreen_grace_ms',NULL); END IF;
 IF t>=a.server_deadline_at THEN
  PERFORM public.finalize_exam_internal(a.id,'auto_timeout');
  SELECT status INTO result_status FROM public.attempts WHERE id=a.id;
  RETURN jsonb_build_object('status',result_status,'warning_count',a.integrity_warnings_count,'fullscreen_grace_ms',NULL);
 END IF;
 SELECT * INTO e FROM public.exams WHERE id=a.exam_id;
 SELECT * INTO m FROM exam_monitor_private.attempt_monitor WHERE attempt_id=a.id;
 IF m.attempt_id IS NULL THEN
  INSERT INTO exam_monitor_private.attempt_monitor(attempt_id,last_seen_at,last_visible,fullscreen_armed)
  VALUES(a.id,t,p_visible,p_visible AND p_fullscreen='active') RETURNING * INTO m;
 ELSE
  gap_ms=least(3600000,greatest(0,extract(epoch FROM t-m.last_seen_at)*1000))::int;
  -- Log once on resumption, not for every polling interval. Network gaps are review-only.
  IF gap_ms>=24000 THEN
   INSERT INTO public.integrity_events(attempt_id,exam_id,student_id,event_type,duration_ms,confidence,details)
   VALUES(a.id,a.exam_id,a.student_id,'heartbeat_gap',gap_ms,CASE WHEN NOT m.last_visible OR NOT p_visible THEN 'medium' ELSE 'low' END,
     jsonb_build_object('counted',false,'source','server_heartbeat','page_hidden_reported',NOT m.last_visible OR NOT p_visible,'review_required',true));
   m.fullscreen_exited_at=NULL;
  END IF;
 END IF;
 IF p_visible AND p_fullscreen='active' THEN
  m.fullscreen_armed=true; m.fullscreen_exited_at=NULL;
 ELSIF NOT p_visible OR p_fullscreen='unavailable' THEN
  m.fullscreen_exited_at=NULL;
 ELSIF p_visible AND p_fullscreen='inactive' AND m.fullscreen_armed THEN
  IF m.fullscreen_exited_at IS NULL THEN
   m.fullscreen_exited_at=t;
   INSERT INTO public.integrity_events(attempt_id,exam_id,student_id,event_type,duration_ms,confidence,details)
   VALUES(a.id,a.exam_id,a.student_id,'fullscreen_exit',0,'low','{"counted":false,"source":"browser_fullscreen","review_required":true}');
  END IF;
  grace_ms=greatest(0,5000-(extract(epoch FROM t-m.fullscreen_exited_at)*1000)::int);
  IF grace_ms=0 AND e.auto_submit_on_violation THEN
   INSERT INTO public.integrity_events(attempt_id,exam_id,student_id,event_type,duration_ms,confidence,details)
   VALUES(a.id,a.exam_id,a.student_id,'mandatory_auto_submit',5000,'medium','{"reason":"desktop fullscreen not restored after five-second visible grace","source":"browser_fullscreen","review_required":true}');
   PERFORM public.finalize_exam_internal(a.id,'mandatory_auto_violation');
   ended=true;
  END IF;
 END IF;
 UPDATE exam_monitor_private.attempt_monitor SET last_seen_at=t,last_visible=p_visible,fullscreen_armed=m.fullscreen_armed,fullscreen_exited_at=m.fullscreen_exited_at WHERE attempt_id=a.id;
 UPDATE public.attempts SET last_heartbeat_at=t WHERE id=a.id;
 SELECT status,integrity_warnings_count INTO result_status,a.integrity_warnings_count FROM public.attempts WHERE id=a.id;
 RETURN jsonb_build_object('status',result_status,'warning_count',a.integrity_warnings_count,'fullscreen_grace_ms',CASE WHEN ended THEN NULL ELSE grace_ms END);
END; $$;
REVOKE EXECUTE ON FUNCTION public.exam_monitor_tick(uuid,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.exam_monitor_tick(uuid,boolean,text) TO authenticated;
