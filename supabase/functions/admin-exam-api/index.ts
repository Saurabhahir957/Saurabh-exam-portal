// ==============================================================================
// SAURABH EXAM PORTAL — Supabase Edge Function: admin-exam-api
// Authenticated Administrator API for Examination Management & ChatGPT Actions
// ==============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-idempotency-key, x-admin-api-key',
  'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

const VALID_KINDS = new Set([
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
  'image',
]);

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const adminApiSecret = Deno.env.get('ADMIN_API_SECRET');

  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server configuration incomplete' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Authenticate caller (Admin JWT or X-Admin-API-Key)
  let actorId: string | null = null;
  let actorRole = 'api_key';

  const apiKeyHeader = req.headers.get('x-admin-api-key');
  const authHeader = req.headers.get('authorization');

  if (adminApiSecret && apiKeyHeader && apiKeyHeader === adminApiSecret) {
    actorRole = 'admin_api_key';
  } else if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7);
    const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
    if (userErr || !userData.user) {
      return jsonResponse({ error: 'Invalid or expired authentication token' }, 401);
    }
    const { data: profile } = await adminClient
      .from('profiles')
      .select('role, status')
      .eq('id', userData.user.id)
      .single();

    if (!profile || profile.role !== 'admin' || profile.status !== 'active') {
      return jsonResponse({ error: 'Forbidden: active administrator role required' }, 403);
    }
    actorId = userData.user.id;
    actorRole = 'admin';
  } else {
    return jsonResponse({ error: 'Authentication required' }, 401);
  }

  // 2. Simple sliding-window rate limit (60 req/min per actor)
  const rateKey = `admin_api:${actorId ?? 'api_key'}`;
  const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
  const { data: rl } = await adminClient
    .from('api_rate_limits')
    .select('*')
    .eq('rate_key', rateKey)
    .maybeSingle();

  if (rl && rl.window_start > oneMinuteAgo && rl.request_count >= 60) {
    return jsonResponse({ error: 'Rate limit exceeded. Retry after 60 seconds.' }, 429);
  }

  if (!rl || rl.window_start <= oneMinuteAgo) {
    await adminClient.from('api_rate_limits').upsert({
      rate_key: rateKey,
      window_start: new Date().toISOString(),
      request_count: 1,
    });
  } else {
    await adminClient
      .from('api_rate_limits')
      .update({ request_count: rl.request_count + 1 })
      .eq('rate_key', rateKey);
  }

  // 3. Parse route / action
  const url = new URL(req.url);
  const action = url.searchParams.get('action');
  const idempotencyKey = req.headers.get('x-idempotency-key');

  if (idempotencyKey && req.method !== 'GET') {
    const { data: existingAudit } = await adminClient
      .from('audit_logs')
      .select('id, metadata')
      .eq('action', action ?? req.method)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existingAudit) {
      return jsonResponse({
        idempotent_replay: true,
        cached_result: existingAudit.metadata?.response ?? null,
      });
    }
  }

  try {
    let payload: Record<string, unknown> = {};
    if (req.method !== 'GET') {
      payload = await req.json();
    }

    const logAudit = async (act: string, resourceType: string, resourceId: string | null, responseData: unknown) => {
      await adminClient.from('audit_logs').insert({
        actor_id: actorId,
        actor_role: actorRole,
        action: act,
        resource_type: resourceType,
        resource_id: resourceId,
        idempotency_key: idempotencyKey,
        metadata: { response: responseData },
      });
    };

    switch (action) {
      case 'list_exams': {
        const { data, error } = await adminClient
          .from('exams')
          .select('*')
          .order('created_at', { ascending: false });
        if (error) throw error;
        return jsonResponse({ exams: data });
      }

      case 'create_exam': {
        const title = String(payload.title ?? '').trim();
        const duration = Number(payload.duration_minutes ?? 45);
        if (!title || duration < 1 || duration > 480) {
          return jsonResponse({ error: 'Valid title and duration_minutes (1-480) required' }, 400);
        }
        const examCode = String(payload.exam_code ?? `SEP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`);
        const { data, error } = await adminClient
          .from('exams')
          .insert({
            title,
            description: String(payload.description ?? ''),
            subject: String(payload.subject ?? 'Mathematics Part II — Geometry'),
            board: String(payload.board ?? 'Maharashtra State Board'),
            class_level: String(payload.class_level ?? '10th SSC'),
            duration_minutes: duration,
            total_marks: Number(payload.total_marks ?? 40),
            passing_marks: Number(payload.passing_marks ?? 14),
            exam_code: examCode,
            status: 'draft',
            instructions: String(payload.instructions ?? ''),
            created_by: actorId,
          })
          .select()
          .single();
        if (error) throw error;
        await logAudit('create_exam', 'exam', data.id, data);
        return jsonResponse({ exam: data }, 201);
      }

      case 'update_exam': {
        const examId = String(payload.exam_id ?? '');
        if (!examId) return jsonResponse({ error: 'exam_id is required' }, 400);
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        for (const field of [
          'title', 'description', 'subject', 'duration_minutes', 'total_marks',
          'passing_marks', 'instructions', 'randomize_questions', 'randomize_options',
          'max_attempts', 'result_release_mode', 'start_at', 'end_at',
        ]) {
          if (payload[field] !== undefined) updates[field] = payload[field];
        }
        const { data, error } = await adminClient
          .from('exams')
          .update(updates)
          .eq('id', examId)
          .select()
          .single();
        if (error) throw error;
        await logAudit('update_exam', 'exam', examId, data);
        return jsonResponse({ exam: data });
      }

      case 'add_questions':
      case 'import_question_set': {
        const examId = String(payload.exam_id ?? '');
        const questions = Array.isArray(payload.questions) ? payload.questions : [];
        if (!examId || questions.length === 0) {
          return jsonResponse({ error: 'exam_id and non-empty questions array required' }, 400);
        }
        const inserted: unknown[] = [];
        for (let i = 0; i < questions.length; i++) {
          const q = questions[i] as Record<string, unknown>;
          const kind = String(q.kind ?? 'mcq');
          if (!VALID_KINDS.has(kind)) {
            return jsonResponse({ error: `Invalid question kind at index ${i}: ${kind}` }, 400);
          }
          const marks = Number(q.marks ?? 1);
          if (marks <= 0) {
            return jsonResponse({ error: `Question marks must be positive at index ${i}` }, 400);
          }
          const { data: qRow, error: qErr } = await adminClient
            .from('questions')
            .insert({
              exam_id: examId,
              title: String(q.title ?? `Question ${i + 1}`),
              prompt: String(q.prompt ?? ''),
              description: String(q.description ?? ''),
              kind,
              options: q.options ?? [],
              marks,
              position: Number(q.position ?? i + 1),
              math_notation: String(q.math_notation ?? ''),
              explanation: String(q.explanation ?? ''),
              rubric: String(q.rubric ?? ''),
              partial_marks_enabled: Boolean(q.partial_marks_enabled ?? false),
              numerical_tolerance: Number(q.numerical_tolerance ?? 0),
              difficulty: String(q.difficulty ?? 'medium'),
              subject_tag: String(q.subject_tag ?? 'Geometry'),
              chapter_tag: String(q.chapter_tag ?? ''),
            })
            .select()
            .single();
          if (qErr) throw qErr;

          if (q.answer !== undefined) {
            const { error: akErr } = await adminClient.from('answer_keys').upsert({
              question_id: qRow.id,
              answer: { value: q.answer },
              tolerance: Number(q.numerical_tolerance ?? 0),
              reference_solution: String(q.reference_solution ?? q.explanation ?? ''),
            });
            if (akErr) throw akErr;
          }
          inserted.push(qRow);
        }
        await logAudit(action, 'question_batch', examId, { count: inserted.length });
        return jsonResponse({ inserted_count: inserted.length, questions: inserted }, 201);
      }

      case 'update_question': {
        const questionId = String(payload.question_id ?? '');
        if (!questionId) return jsonResponse({ error: 'question_id is required' }, 400);
        const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
        for (const field of ['title', 'prompt', 'description', 'kind', 'options', 'marks', 'position', 'rubric', 'explanation']) {
          if (payload[field] !== undefined) updates[field] = payload[field];
        }
        const { data, error } = await adminClient
          .from('questions')
          .update(updates)
          .eq('id', questionId)
          .select()
          .single();
        if (error) throw error;
        await logAudit('update_question', 'question', questionId, data);
        return jsonResponse({ question: data });
      }

      case 'publish_exam': {
        const examId = String(payload.exam_id ?? '');
        if (!examId) return jsonResponse({ error: 'exam_id is required' }, 400);
        const { data: exam } = await adminClient.from('exams').select('*').eq('id', examId).single();
        const { data: qs } = await adminClient.from('questions').select('*').eq('exam_id', examId).order('position');
        if (!exam || !qs || qs.length === 0) {
          return jsonResponse({ error: 'Cannot publish an examination with zero questions' }, 400);
        }
        const nextVersion = (exam.version ?? 0) + 1;
        await adminClient.from('exam_versions').upsert({
          exam_id: examId,
          version: nextVersion,
          snapshot: { exam, questions: qs },
          created_by: actorId,
        });
        const { data, error } = await adminClient
          .from('exams')
          .update({ status: 'published', version: nextVersion, updated_at: new Date().toISOString() })
          .eq('id', examId)
          .select()
          .single();
        if (error) throw error;
        await logAudit('publish_exam', 'exam', examId, data);
        return jsonResponse({ exam: data });
      }

      case 'close_exam': {
        const examId = String(payload.exam_id ?? '');
        if (!examId) return jsonResponse({ error: 'exam_id is required' }, 400);
        const { data, error } = await adminClient
          .from('exams')
          .update({ status: 'closed', updated_at: new Date().toISOString() })
          .eq('id', examId)
          .select()
          .single();
        if (error) throw error;
        await logAudit('close_exam', 'exam', examId, data);
        return jsonResponse({ exam: data });
      }

      case 'get_submissions': {
        const examId = url.searchParams.get('exam_id') ?? String(payload.exam_id ?? '');
        let query = adminClient.from('attempts').select('*, profiles(full_name, email, roll_number)');
        if (examId) query = query.eq('exam_id', examId);
        const { data, error } = await query.order('started_at', { ascending: false });
        if (error) throw error;
        return jsonResponse({ submissions: data });
      }

      case 'get_results': {
        const examId = url.searchParams.get('exam_id') ?? String(payload.exam_id ?? '');
        const { data, error } = await adminClient
          .from('results')
          .select('*, attempts!inner(exam_id, student_id, started_at, submitted_at)');
        if (error) throw error;
        const filtered = examId ? (data ?? []).filter((r: { attempts: { exam_id: string } }) => r.attempts.exam_id === examId) : data;
        return jsonResponse({ results: filtered });
      }

      case 'get_stats': {
        const [studentsRes, examsRes, attemptsRes, resultsRes] = await Promise.all([
          adminClient.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'student'),
          adminClient.from('exams').select('id, status'),
          adminClient.from('attempts').select('id, status'),
          adminClient.from('results').select('id, evaluation_status, percentage, passed'),
        ]);
        const exams = examsRes.data ?? [];
        const results = resultsRes.data ?? [];
        return jsonResponse({
          stats: {
            total_students: studentsRes.count ?? 0,
            total_exams: exams.length,
            active_exams: exams.filter((e: { status: string }) => e.status === 'published').length,
            total_submissions: (attemptsRes.data ?? []).length,
            pending_evaluations: results.filter((r: { evaluation_status: string }) => r.evaluation_status === 'pending_evaluation').length,
            published_results: results.filter((r: { evaluation_status: string }) => r.evaluation_status === 'published').length,
          },
        });
      }

      default:
        return jsonResponse({ error: `Unsupported action: ${action ?? 'none'}` }, 400);
    }
  } catch (err) {
    console.error('admin-exam-api error:', err);
    return jsonResponse({ error: 'Internal processing error' }, 500);
  }
});
