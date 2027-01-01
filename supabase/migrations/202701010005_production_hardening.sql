-- Apply with migrations 0001–0004 in a single transaction on the existing foundation.
-- Keep student data, credentials, and answer keys server-side.
ALTER TABLE public.attempts ADD COLUMN IF NOT EXISTS submission_reason text;
ALTER TABLE public.questions ADD COLUMN IF NOT EXISTS alternative_answers jsonb DEFAULT '[]';
ALTER TABLE public.answer_keys ADD COLUMN IF NOT EXISTS alternative_answers jsonb DEFAULT '[]';
ALTER TABLE public.exams ADD COLUMN IF NOT EXISTS invited_emails jsonb DEFAULT '[]';
CREATE UNIQUE INDEX IF NOT EXISTS exams_normalized_code_unique ON public.exams (upper(trim(exam_code))) WHERE exam_code IS NOT NULL;

CREATE OR REPLACE FUNCTION public.active_student() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role='student' AND status='active');
$$;
CREATE OR REPLACE FUNCTION public.prevent_role_self_escalation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND NOT public.is_owner_admin() THEN
   IF NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status
      OR NEW.email IS DISTINCT FROM OLD.email OR NEW.id IS DISTINCT FROM OLD.id
      OR coalesce(NEW.accessibility_accommodations->>'extraTimeMinutes','0') IS DISTINCT FROM coalesce(OLD.accessibility_accommodations->>'extraTimeMinutes','0')
      OR (OLD.role IN ('owner_admin','admin') AND auth.uid()<>OLD.id) THEN
     RAISE EXCEPTION 'Restricted profile field';
   END IF;
 END IF;
 NEW.updated_at=now();
 RETURN NEW;
END; $$;
CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 INSERT INTO public.profiles(id,email,full_name,roll_number,board_class,role,status)
 VALUES(NEW.id,coalesce(NEW.email,''),left(coalesce(NEW.raw_user_meta_data->>'full_name',''),150),
 left(NEW.raw_user_meta_data->>'roll_number',60),left(coalesce(NEW.raw_user_meta_data->>'board_class','10th SSC'),40),'student','active')
 ON CONFLICT(id) DO NOTHING;
 RETURN NEW;
END; $$;

-- No direct student writes to authoritative exam state, grades, or event counters.
DROP POLICY IF EXISTS attempts_insert_own ON public.attempts;
DROP POLICY IF EXISTS attempts_update_own_active_or_admin ON public.attempts;
DROP POLICY IF EXISTS responses_insert_own_active ON public.responses;
DROP POLICY IF EXISTS responses_update_own_active_or_admin ON public.responses;
DROP POLICY IF EXISTS constructions_upsert_own ON public.construction_submissions;
DROP POLICY IF EXISTS integrity_insert_own ON public.integrity_events;
DROP POLICY IF EXISTS sessions_own_or_admin ON public.exam_sessions;
DROP POLICY IF EXISTS exam_versions_select_auth ON public.exam_versions;
CREATE POLICY exam_versions_admin_read ON public.exam_versions FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS questions_select_published_or_admin ON public.questions;
DROP POLICY IF EXISTS responses_select_own_or_admin ON public.responses;
CREATE POLICY responses_read_after_release ON public.responses FOR SELECT TO authenticated USING (
 public.is_admin() OR (public.active_student() AND EXISTS (
 SELECT 1 FROM public.attempts a LEFT JOIN public.results r ON r.attempt_id=a.id
 WHERE a.id=responses.attempt_id AND a.student_id=auth.uid() AND (a.status='in_progress' OR r.published_at IS NOT NULL))));
REVOKE INSERT, UPDATE ON public.attempts, public.responses, public.construction_submissions, public.integrity_events, public.exam_sessions FROM authenticated;
DROP POLICY IF EXISTS exams_select_published_or_admin ON public.exams;
-- Invitations themselves are admin-only; a definer helper avoids RLS hiding valid invitations.
CREATE OR REPLACE FUNCTION public.can_join_invited(p_exam uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (SELECT 1 FROM public.exams e JOIN public.profiles p ON p.id=auth.uid()
 WHERE e.id=p_exam AND p.status='active' AND (NOT e.invited_only OR
 EXISTS(SELECT 1 FROM public.exam_invitations i WHERE i.exam_id=e.id AND lower(i.student_email)=lower(p.email))
 OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(e.invited_emails,'[]')) em WHERE lower(em)=lower(p.email))));
$$;
CREATE POLICY exams_read_allowed ON public.exams FOR SELECT TO authenticated USING (
 public.is_admin() OR (public.active_student() AND
 (EXISTS(SELECT 1 FROM public.attempts a WHERE a.exam_id=exams.id AND a.student_id=auth.uid()) OR
 (status='published' AND public.can_join_invited(id)))));
DROP POLICY IF EXISTS recheck_insert_own ON public.rechecking_requests;
CREATE POLICY recheck_insert_own ON public.rechecking_requests FOR INSERT TO authenticated WITH CHECK (
 public.active_student() AND student_id=auth.uid() AND status='pending' AND admin_response='' AND reviewed_by IS NULL
 AND EXISTS(SELECT 1 FROM public.attempts a JOIN public.results r ON r.attempt_id=a.id
 WHERE a.id=rechecking_requests.attempt_id AND a.student_id=auth.uid() AND r.published_at IS NOT NULL
 AND (rechecking_requests.question_id IS NULL OR EXISTS(SELECT 1 FROM public.questions q WHERE q.id=rechecking_requests.question_id AND q.exam_id=a.exam_id))));
DROP POLICY IF EXISTS question_assets_read_auth ON storage.objects;

-- Freeze published exam content so a live attempt cannot change under a student.
CREATE OR REPLACE FUNCTION public.freeze_question_content() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
DECLARE eid uuid;
BEGIN
 IF TG_TABLE_NAME='questions' THEN
  eid=CASE WHEN TG_OP='DELETE' THEN OLD.exam_id ELSE NEW.exam_id END;
  IF TG_OP='UPDATE' AND NEW.exam_id<>OLD.exam_id THEN RAISE EXCEPTION 'Question cannot be moved'; END IF;
 ELSE
  SELECT exam_id INTO eid FROM public.questions WHERE id=CASE WHEN TG_OP='DELETE' THEN OLD.question_id ELSE NEW.question_id END;
 END IF;
 IF EXISTS(SELECT 1 FROM public.exams WHERE id=eid AND status<>'draft') THEN RAISE EXCEPTION 'Published exam content is locked; duplicate to edit'; END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END; $$;
CREATE TRIGGER freeze_questions BEFORE INSERT OR UPDATE OR DELETE ON public.questions FOR EACH ROW EXECUTE FUNCTION public.freeze_question_content();
CREATE TRIGGER freeze_keys BEFORE INSERT OR UPDATE OR DELETE ON public.answer_keys FOR EACH ROW EXECUTE FUNCTION public.freeze_question_content();
CREATE OR REPLACE FUNCTION public.validate_exam_publish() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' AND NEW.status<>'draft' THEN RAISE EXCEPTION 'Create the exam as draft first'; END IF;
 IF TG_OP='UPDATE' AND OLD.status<>'draft' THEN
  IF NEW.status='draft' OR (to_jsonb(NEW)-ARRAY['status','updated_at'])<>(to_jsonb(OLD)-ARRAY['status','updated_at']) THEN
   RAISE EXCEPTION 'Published exam settings locked; duplicate to edit';
  END IF;
 END IF;
 IF NEW.status='published' AND (TG_OP='INSERT' OR OLD.status='draft') THEN
  IF coalesce(trim(NEW.exam_code),'')='' OR NEW.passing_marks<0 OR NEW.passing_marks>NEW.total_marks
    OR NEW.integrity_warning_limit<>3 OR (NEW.start_at IS NOT NULL AND NEW.end_at IS NOT NULL AND NEW.end_at<=NEW.start_at)
    OR NOT EXISTS(SELECT 1 FROM public.questions WHERE exam_id=NEW.id)
    OR NEW.total_marks<>(SELECT sum(marks) FROM public.questions WHERE exam_id=NEW.id)
    OR EXISTS(SELECT 1 FROM public.questions q LEFT JOIN public.answer_keys k ON q.id=k.question_id WHERE q.exam_id=NEW.id AND q.kind IN ('mcq','true_false','numeric','multiple_mcq') AND (k.question_id IS NULL OR k.answer->'value' IS NULL))
  THEN RAISE EXCEPTION 'Invalid exam: verify marks, schedule, code, 3-warning setting, and objective answer keys'; END IF;
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER validate_exam_publish BEFORE INSERT OR UPDATE ON public.exams FOR EACH ROW EXECUTE FUNCTION public.validate_exam_publish();

CREATE OR REPLACE FUNCTION public.get_exam_questions(p_exam_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE output jsonb;
BEGIN
 IF public.is_admin() THEN
  SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.position),'[]') INTO output FROM public.questions q WHERE q.exam_id=p_exam_id;
 ELSIF public.active_student() AND EXISTS(SELECT 1 FROM public.attempts a WHERE a.exam_id=p_exam_id AND a.student_id=auth.uid()) THEN
  SELECT coalesce(jsonb_agg((to_jsonb(q)-ARRAY['explanation','rubric','alternative_answers','numerical_tolerance']) || jsonb_build_object('explanation','','rubric','','numerical_tolerance',0) ORDER BY q.position),'[]')
  INTO output FROM public.questions q WHERE q.exam_id=p_exam_id;
 ELSE RAISE EXCEPTION 'Examination questions are not available'; END IF;
 RETURN output;
END; $$;

CREATE OR REPLACE FUNCTION public.join_exam_by_code(p_exam_code text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); e public.exams%ROWTYPE; a public.attempts%ROWTYPE; n integer; extra integer; deadline timestamptz; qorder jsonb; oorders jsonb;
BEGIN
 IF NOT public.active_student() THEN RAISE EXCEPTION 'Active student login required'; END IF;
 SELECT * INTO e FROM public.exams WHERE upper(trim(exam_code))=upper(trim(p_exam_code)) FOR SHARE;
 IF e.id IS NULL OR NOT public.can_join_invited(e.id) THEN RAISE EXCEPTION 'Exam unavailable'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(e.id::text||u::text,0));
 SELECT * INTO a FROM public.attempts WHERE exam_id=e.id AND student_id=u AND status='in_progress' ORDER BY attempt_number DESC LIMIT 1;
 IF a.id IS NOT NULL THEN RETURN jsonb_build_object('attempt',to_jsonb(a),'exam',to_jsonb(e),'resumed',true); END IF;
 IF e.status<>'published' OR (e.start_at IS NOT NULL AND now()<e.start_at) OR (e.end_at IS NOT NULL AND now()>=e.end_at) THEN RAISE EXCEPTION 'Examination not open'; END IF;
 SELECT count(*) INTO n FROM public.attempts WHERE exam_id=e.id AND student_id=u;
 IF n>=e.max_attempts THEN RAISE EXCEPTION 'Maximum attempts reached'; END IF;
 SELECT least(120,greatest(0,coalesce((accessibility_accommodations->>'extraTimeMinutes')::integer,0))) INTO extra FROM public.profiles WHERE id=u;
 deadline=least(now()+make_interval(mins=>e.duration_minutes+extra),coalesce(e.end_at,'infinity'::timestamptz));
 IF e.randomize_questions THEN SELECT jsonb_agg(id ORDER BY random()) INTO qorder FROM public.questions WHERE exam_id=e.id;
 ELSE SELECT jsonb_agg(id ORDER BY position) INTO qorder FROM public.questions WHERE exam_id=e.id; END IF;
 SELECT coalesce(jsonb_object_agg(q.id::text,(SELECT jsonb_agg(o->>'id' ORDER BY random()) FROM jsonb_array_elements(q.options) o)),'{}') INTO oorders
 FROM public.questions q WHERE q.exam_id=e.id AND e.randomize_options AND q.kind IN ('mcq','multiple_mcq') AND jsonb_typeof(q.options)='array' AND jsonb_array_length(q.options)>1;
 INSERT INTO public.attempts(exam_id,student_id,attempt_number,exam_version,started_at,server_deadline_at,status,question_order,option_orders)
 VALUES(e.id,u,n+1,e.version,now(),deadline,'in_progress',coalesce(qorder,'[]'),oorders) RETURNING * INTO a;
 RETURN jsonb_build_object('attempt',to_jsonb(a),'exam',to_jsonb(e),'resumed',false);
END; $$;

CREATE OR REPLACE FUNCTION public.save_exam_response(p_attempt_id uuid,p_question_id uuid,p_patch jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.attempts%ROWTYPE; r public.responses%ROWTYPE;
BEGIN
 IF NOT public.active_student() THEN RAISE EXCEPTION 'Active student login required'; END IF;
 SELECT * INTO a FROM public.attempts WHERE id=p_attempt_id AND student_id=auth.uid() FOR UPDATE;
 IF a.id IS NULL OR a.status<>'in_progress' OR clock_timestamp()>=a.server_deadline_at THEN RAISE EXCEPTION 'Attempt is closed'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.questions WHERE id=p_question_id AND exam_id=a.exam_id) THEN RAISE EXCEPTION 'Invalid question'; END IF;
 IF jsonb_typeof(p_patch)<>'object' OR octet_length(p_patch::text)>100000 OR (p_patch-ARRAY['response','is_answered','is_marked_for_review'])<>'{}' THEN RAISE EXCEPTION 'Invalid response patch'; END IF;
 INSERT INTO public.responses(attempt_id,question_id,response,is_answered,is_marked_for_review,saved_at)
 VALUES(a.id,p_question_id,coalesce(p_patch->'response','{}'),coalesce((p_patch->>'is_answered')::boolean,false),coalesce((p_patch->>'is_marked_for_review')::boolean,false),clock_timestamp())
 ON CONFLICT(attempt_id,question_id) DO UPDATE SET response=coalesce(p_patch->'response',responses.response),is_answered=coalesce((p_patch->>'is_answered')::boolean,responses.is_answered),
 is_marked_for_review=coalesce((p_patch->>'is_marked_for_review')::boolean,responses.is_marked_for_review),saved_at=clock_timestamp() RETURNING * INTO r;
 RETURN to_jsonb(r);
END; $$;

CREATE OR REPLACE FUNCTION public.save_exam_construction(p_attempt_id uuid,p_question_id uuid,p_scene jsonb,p_preview text,p_image text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.attempts%ROWTYPE; s public.construction_submissions%ROWTYPE;
BEGIN
 IF NOT public.active_student() THEN RAISE EXCEPTION 'Active student login required'; END IF;
 SELECT * INTO a FROM public.attempts WHERE id=p_attempt_id AND student_id=auth.uid() FOR UPDATE;
 IF a.id IS NULL OR a.status<>'in_progress' OR clock_timestamp()>=a.server_deadline_at THEN RAISE EXCEPTION 'Attempt is closed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.questions WHERE id=p_question_id AND exam_id=a.exam_id AND kind IN ('construction','diagram','image')) THEN RAISE EXCEPTION 'Invalid construction question'; END IF;
 IF jsonb_typeof(p_scene)<>'object' OR octet_length(p_scene::text)>500000 OR octet_length(p_preview)>500000 OR (p_image IS NOT NULL AND (octet_length(p_image)>6500000 OR p_image !~ '^data:image/(png|jpeg|webp);base64,')) THEN RAISE EXCEPTION 'Invalid construction payload'; END IF;
 INSERT INTO public.construction_submissions(attempt_id,question_id,student_id,construction_json,preview_svg,uploaded_image_path)
 VALUES(a.id,p_question_id,auth.uid(),p_scene,p_preview,p_image)
 ON CONFLICT(attempt_id,question_id) DO UPDATE SET construction_json=excluded.construction_json,preview_svg=excluded.preview_svg,uploaded_image_path=excluded.uploaded_image_path,updated_at=now() RETURNING * INTO s;
 PERFORM public.save_exam_response(a.id,p_question_id,jsonb_build_object('response',jsonb_build_object('construction_id',s.id),'is_answered',true));
 RETURN to_jsonb(s);
END; $$;

-- Internal synchronous, idempotent grading; every subjective/ambiguous answer is reviewed by faculty.
CREATE OR REPLACE FUNCTION public.finalize_exam_internal(p_attempt_id uuid,p_reason text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.attempts%ROWTYPE; e public.exams%ROWTYPE; q record; got jsonb; expected jsonb; score numeric:=0; total numeric:=0; awarded numeric; correct int:=0; wrong int:=0; blank int:=0; manual boolean:=false; state text; published timestamptz;
BEGIN
 SELECT * INTO a FROM public.attempts WHERE id=p_attempt_id FOR UPDATE;
 IF a.id IS NULL THEN RAISE EXCEPTION 'Attempt not found'; END IF;
 IF a.status<>'in_progress' THEN RETURN jsonb_build_object('already_submitted',true); END IF;
 SELECT * INTO e FROM public.exams WHERE id=a.exam_id;
 FOR q IN SELECT qu.*,k.answer AS key_answer,k.tolerance AS key_tolerance,r.response AS student_response,r.is_answered AS answered
 FROM public.questions qu LEFT JOIN public.answer_keys k ON k.question_id=qu.id LEFT JOIN public.responses r ON r.question_id=qu.id AND r.attempt_id=a.id WHERE qu.exam_id=e.id LOOP
  total=total+q.marks; got=q.student_response->'value'; expected=q.key_answer->'value'; awarded=0;
  IF NOT coalesce(q.answered,false) THEN blank=blank+1; CONTINUE; END IF;
  IF q.kind IN ('mcq','true_false') AND expected IS NOT NULL AND expected<>'null' THEN
   IF got=expected THEN awarded=q.marks; END IF;
  ELSIF q.kind='numeric' AND expected IS NOT NULL THEN
   BEGIN
    IF (got#>>'{}') ~ '^[+-]?[0-9]+(\.[0-9]+)?$' AND (expected#>>'{}') ~ '^[+-]?[0-9]+(\.[0-9]+)?$'
       AND abs((got#>>'{}')::numeric-(expected#>>'{}')::numeric)<=greatest(0,coalesce(q.key_tolerance,q.numerical_tolerance,0)) THEN awarded=q.marks; END IF;
   EXCEPTION WHEN OTHERS THEN awarded=0; END;
  ELSIF q.kind='multiple_mcq' AND jsonb_typeof(expected)='array' THEN
   IF jsonb_typeof(got)='array' AND got @> expected AND expected @> got THEN awarded=q.marks; END IF;
  ELSE manual=true; CONTINUE;
  END IF;
  IF awarded=q.marks THEN correct=correct+1; ELSE wrong=wrong+1; END IF;
  UPDATE public.responses SET auto_marks=awarded,awarded_marks=awarded WHERE attempt_id=a.id AND question_id=q.id;
  score=score+awarded;
 END LOOP;
 state=CASE WHEN manual THEN 'pending_evaluation' WHEN e.result_release_mode='manual_publish' THEN 'evaluated' ELSE 'published' END;
 published=CASE WHEN state='published' THEN now() ELSE NULL END;
 UPDATE public.attempts SET status=CASE WHEN p_reason='manual' THEN 'submitted' ELSE 'auto_submitted' END,submitted_at=least(clock_timestamp(),server_deadline_at),submission_reason=p_reason WHERE id=a.id;
 INSERT INTO public.results(attempt_id,marks,total_marks,percentage,passed,correct_count,incorrect_count,unanswered_count,time_taken_seconds,evaluation_status,published_at)
 VALUES(a.id,score,total,CASE WHEN total>0 THEN round(score/total*100,2) ELSE 0 END,NOT manual AND score>=e.passing_marks,correct,wrong,blank,greatest(0,extract(epoch FROM least(clock_timestamp(),a.server_deadline_at)-a.started_at)::int),state,published);
 INSERT INTO public.evaluation_jobs(attempt_id,status,completed_at) VALUES(a.id,CASE WHEN manual THEN 'manual_review_required' WHEN state='published' THEN 'result_published' ELSE 'evaluation_completed' END,CASE WHEN manual THEN NULL ELSE now() END);
 RETURN jsonb_build_object('already_submitted',false,'evaluation_status',state,'needs_manual_evaluation',manual);
END; $$;
CREATE OR REPLACE FUNCTION public.submit_and_evaluate_attempt(p_attempt_id uuid,p_auto_submitted boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.attempts%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
 SELECT * INTO a FROM public.attempts WHERE id=p_attempt_id FOR UPDATE;
 IF a.id IS NULL OR NOT (public.is_admin() OR (public.active_student() AND a.student_id=auth.uid())) THEN RAISE EXCEPTION 'Unauthorized attempt'; END IF;
 RETURN public.finalize_exam_internal(a.id,CASE WHEN clock_timestamp()>=a.server_deadline_at THEN 'auto_timeout' ELSE 'manual' END);
END; $$;

-- Browser-reported prolonged departures are an exam-rule signal, not proof of cheating.
-- Resize, focus, fullscreen, and network events never count toward forced submission.
CREATE OR REPLACE FUNCTION public.record_exam_integrity(p_attempt_id uuid,p_event text,p_duration_ms int DEFAULT 0) RETURNS int
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.attempts%ROWTYPE; e public.exams%ROWTYPE; countable boolean; c int;
BEGIN
 IF NOT public.active_student() THEN RAISE EXCEPTION 'Active student login required'; END IF;
 SELECT * INTO a FROM public.attempts WHERE id=p_attempt_id AND student_id=auth.uid() FOR UPDATE;
 IF a.id IS NULL THEN RAISE EXCEPTION 'Unauthorized attempt'; END IF;
 IF a.status<>'in_progress' THEN RETURN a.integrity_warnings_count; END IF;
 IF clock_timestamp()>=a.server_deadline_at THEN PERFORM public.finalize_exam_internal(a.id,'auto_timeout'); RETURN a.integrity_warnings_count; END IF;
 SELECT * INTO e FROM public.exams WHERE id=a.exam_id;
 IF p_event NOT IN ('visibility_hidden','fullscreen_exit','window_blur','split_screen_resize','network_disconnect','network_reconnect') THEN RAISE EXCEPTION 'Unsupported integrity event'; END IF;
 IF EXISTS(SELECT 1 FROM public.integrity_events WHERE attempt_id=a.id AND event_type=p_event AND created_at>now()-interval '5 seconds') THEN RETURN a.integrity_warnings_count; END IF;
 countable=p_event='visibility_hidden' AND p_duration_ms>=5000;
 INSERT INTO public.integrity_events(attempt_id,exam_id,student_id,event_type,duration_ms,confidence,details)
 VALUES(a.id,a.exam_id,a.student_id,p_event,least(greatest(p_duration_ms,0),3600000),CASE WHEN countable THEN 'medium' ELSE 'low' END,jsonb_build_object('counted',countable,'source','browser_report'));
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
CREATE OR REPLACE FUNCTION public.finalize_expired_exams() RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a record; n int:=0;
BEGIN
 FOR a IN SELECT id FROM public.attempts WHERE status='in_progress' AND server_deadline_at<=now() ORDER BY server_deadline_at LIMIT 200 FOR UPDATE SKIP LOCKED LOOP
  PERFORM public.finalize_exam_internal(a.id,'auto_timeout'); n=n+1;
 END LOOP; RETURN n;
END; $$;

CREATE OR REPLACE FUNCTION public.get_certificate_verification(p_code text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT jsonb_build_object('verification_code',c.verification_code,'status',c.status,'certificate_type',c.certificate_type,'issued_at',c.issued_at,'issuer','SAURABH EXAM PORTAL')
 FROM public.certificates c WHERE c.verification_code=upper(trim(p_code)) LIMIT 1;
$$;
-- Faculty evaluation is atomic and only operates on submitted attempts.
CREATE OR REPLACE FUNCTION public.finalize_manual_evaluation(p_attempt_id uuid,p_marks jsonb,p_feedback text,p_publish boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.attempts%ROWTYPE; e public.exams%ROWTYPE; item jsonb; q public.questions%ROWTYPE; r public.results%ROWTYPE; amount numeric; state text;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator required'; END IF;
 SELECT * INTO a FROM public.attempts WHERE id=p_attempt_id FOR UPDATE;
 IF a.id IS NULL OR a.status='in_progress' THEN RAISE EXCEPTION 'Submission required'; END IF;
 SELECT * INTO e FROM public.exams WHERE id=a.exam_id;
 IF jsonb_typeof(p_marks)<>'array' OR jsonb_array_length(p_marks)<>(SELECT count(*) FROM public.questions WHERE exam_id=e.id)
 OR (SELECT count(DISTINCT x->>'question_id') FROM jsonb_array_elements(p_marks) x)<>jsonb_array_length(p_marks) THEN RAISE EXCEPTION 'Provide marks for every question exactly once'; END IF;
 FOR item IN SELECT * FROM jsonb_array_elements(p_marks) LOOP
  SELECT * INTO q FROM public.questions WHERE id=(item->>'question_id')::uuid AND exam_id=e.id;
  amount=(item->>'awarded_marks')::numeric;
  IF q.id IS NULL OR amount IS NULL OR amount='NaN'::numeric OR amount<0 OR amount>q.marks THEN RAISE EXCEPTION 'Invalid marks'; END IF;
  INSERT INTO public.responses(attempt_id,question_id,manual_marks,awarded_marks,evaluator_comment,evaluated_by,evaluated_at)
  VALUES(a.id,q.id,amount,amount,left(coalesce(item->>'comment',''),4000),auth.uid(),now())
  ON CONFLICT(attempt_id,question_id) DO UPDATE SET manual_marks=excluded.manual_marks,awarded_marks=excluded.awarded_marks,evaluator_comment=excluded.evaluator_comment,evaluated_by=excluded.evaluated_by,evaluated_at=excluded.evaluated_at;
 END LOOP;
 SELECT coalesce(sum(awarded_marks),0) INTO amount FROM public.responses WHERE attempt_id=a.id;
 state=CASE WHEN p_publish THEN 'published' ELSE 'evaluated' END;
 UPDATE public.results SET marks=amount,percentage=round(amount/total_marks*100,2),passed=amount>=e.passing_marks,evaluation_status=state,admin_feedback=left(coalesce(p_feedback,''),4000),evaluated_by=auth.uid(),evaluated_at=now(),published_at=CASE WHEN p_publish THEN now() ELSE NULL END WHERE attempt_id=a.id RETURNING * INTO r;
 UPDATE public.attempts SET status='evaluated' WHERE id=a.id;
 UPDATE public.evaluation_jobs SET status=CASE WHEN p_publish THEN 'result_published' ELSE 'evaluation_completed' END,completed_at=now(),updated_at=now() WHERE attempt_id=a.id;
 RETURN to_jsonb(r);
END; $$;
CREATE OR REPLACE FUNCTION public.publish_exam_result(p_attempt_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.results%ROWTYPE;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator required'; END IF;
 UPDATE public.results SET published_at=now(),evaluation_status='published' WHERE attempt_id=p_attempt_id AND evaluation_status IN ('evaluated','published') RETURNING * INTO r;
 IF r.attempt_id IS NULL THEN RAISE EXCEPTION 'Complete evaluation before publishing'; END IF;
 UPDATE public.evaluation_jobs SET status='result_published',updated_at=now() WHERE attempt_id=p_attempt_id;
 RETURN to_jsonb(r);
END; $$;
CREATE OR REPLACE FUNCTION public.issue_exam_certificate(p_attempt_id uuid,p_type text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a public.attempts%ROWTYPE; e public.exams%ROWTYPE; r public.results%ROWTYPE; p public.profiles%ROWTYPE; c public.certificates%ROWTYPE; minimum numeric;
BEGIN
 IF NOT public.is_admin() THEN RAISE EXCEPTION 'Administrator required'; END IF;
 IF p_type NOT IN ('achievement','participation') THEN RAISE EXCEPTION 'Invalid certificate type'; END IF;
 SELECT * INTO a FROM public.attempts WHERE id=p_attempt_id FOR UPDATE;
 SELECT * INTO r FROM public.results WHERE attempt_id=a.id AND evaluation_status='published' AND published_at IS NOT NULL;
 IF r.attempt_id IS NULL THEN RAISE EXCEPTION 'Published result required'; END IF;
 SELECT certificate_min_percentage INTO minimum FROM public.app_settings WHERE id='default';
 IF p_type='achievement' AND (NOT r.passed OR r.percentage<minimum) THEN RAISE EXCEPTION 'Achievement criteria not met'; END IF;
 SELECT * INTO e FROM public.exams WHERE id=a.exam_id; SELECT * INTO p FROM public.profiles WHERE id=a.student_id;
 INSERT INTO public.certificates(verification_code,attempt_id,student_id,exam_id,certificate_type,student_name,exam_title,subject,class_level,marks,total_marks,percentage,grade)
 VALUES('SEP-'||upper(replace(gen_random_uuid()::text,'-','')),a.id,a.student_id,e.id,p_type,p.full_name,e.title,e.subject,e.class_level,r.marks,r.total_marks,r.percentage,
 CASE WHEN r.percentage>=90 THEN 'A+' WHEN r.percentage>=75 THEN 'A' WHEN r.percentage>=60 THEN 'B' WHEN r.percentage>=45 THEN 'C' WHEN r.passed THEN 'D' ELSE 'F' END)
 ON CONFLICT(attempt_id) DO NOTHING;
 SELECT * INTO c FROM public.certificates WHERE attempt_id=a.id; RETURN to_jsonb(c);
END; $$;
REVOKE INSERT, UPDATE ON public.results,public.evaluation_jobs FROM authenticated;
REVOKE INSERT ON public.certificates FROM authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin(),public.is_owner_admin(),public.active_student(),public.can_join_invited(uuid),public.get_exam_questions(uuid),public.join_exam_by_code(text),public.save_exam_response(uuid,uuid,jsonb),public.save_exam_construction(uuid,uuid,jsonb,text,text),public.submit_and_evaluate_attempt(uuid,boolean),public.record_exam_integrity(uuid,text,int) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_manual_evaluation(uuid,jsonb,text,boolean),public.publish_exam_result(uuid),public.issue_exam_certificate(uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_certificate_verification(text) TO anon,authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
CREATE INDEX IF NOT EXISTS attempts_expiry_idx ON public.attempts(server_deadline_at) WHERE status='in_progress';
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('exam-portal-expire-attempts','* * * * *','select public.finalize_expired_exams()');
