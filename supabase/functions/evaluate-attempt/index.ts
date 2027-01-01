// ==============================================================================
// SAURABH EXAM PORTAL — Supabase Edge Function: evaluate-attempt
// Server-side idempotent automatic & manual evaluation finalization
// ==============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server configuration incomplete' }, 500);
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Authentication required' }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const token = authHeader.slice(7);
  const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
  if (userErr || !userData.user) {
    return jsonResponse({ error: 'Invalid authentication token' }, 401);
  }

  try {
    const body = await req.json();
    const attemptId = String(body.attempt_id ?? '');
    const mode = String(body.mode ?? 'auto'); // 'auto' | 'manual_finalize'

    if (!attemptId) {
      return jsonResponse({ error: 'attempt_id is required' }, 400);
    }

    if (mode === 'auto') {
      const userClient = createClient(supabaseUrl, Deno.env.get('SUPABASE_ANON_KEY') ?? serviceRoleKey, {
        global: { headers: { Authorization: authHeader } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await userClient.rpc('submit_and_evaluate_attempt', {
        p_attempt_id: attemptId,
        p_auto_submitted: Boolean(body.auto_submitted ?? false),
      });
      if (error) throw error;
      return jsonResponse(data);
    }

    // Manual finalization requires active admin role
    const { data: profile } = await adminClient
      .from('profiles')
      .select('role, status')
      .eq('id', userData.user.id)
      .single();

    if (!profile || profile.role !== 'admin' || profile.status !== 'active') {
      return jsonResponse({ error: 'Forbidden: administrator role required for manual evaluation' }, 403);
    }

    const questionMarks = Array.isArray(body.question_marks) ? body.question_marks : [];
    const publishResult = Boolean(body.publish ?? false);
    const overallFeedback = String(body.overall_feedback ?? '');

    const { data: attempt } = await adminClient.from('attempts').select('*').eq('id', attemptId).single();
    if (!attempt) return jsonResponse({ error: 'Attempt not found' }, 404);

    const { data: exam } = await adminClient.from('exams').select('*').eq('id', attempt.exam_id).single();
    const { data: questions } = await adminClient.from('questions').select('*').eq('exam_id', attempt.exam_id);
    const questionMap = new Map((questions ?? []).map((q: { id: string; marks: number }) => [q.id, q]));

    for (const item of questionMarks) {
      const q = questionMap.get(item.question_id);
      if (!q) continue;
      const clamped = Math.max(0, Math.min(Number(q.marks), Number(item.awarded_marks ?? 0)));
      await adminClient
        .from('responses')
        .upsert({
          attempt_id: attemptId,
          question_id: item.question_id,
          manual_marks: clamped,
          awarded_marks: clamped,
          evaluator_comment: String(item.comment ?? ''),
          evaluated_by: userData.user.id,
          evaluated_at: new Date().toISOString(),
        }, { onConflict: 'attempt_id,question_id' });
    }

    const { data: allResponses } = await adminClient
      .from('responses')
      .select('awarded_marks')
      .eq('attempt_id', attemptId);

    const totalObtained = (allResponses ?? []).reduce(
      (sum: number, r: { awarded_marks: number | null }) => sum + Number(r.awarded_marks ?? 0),
      0
    );
    const totalMarks = (questions ?? []).reduce((sum: number, q: { marks: number }) => sum + Number(q.marks), 0);
    const percentage = totalMarks > 0 ? Number(((totalObtained / totalMarks) * 100).toFixed(2)) : 0;
    const passed = totalObtained >= Number(exam?.passing_marks ?? 0);
    const evalStatus = publishResult ? 'published' : 'evaluated';

    await adminClient
      .from('results')
      .update({
        marks: totalObtained,
        total_marks: totalMarks,
        percentage,
        passed,
        evaluation_status: evalStatus,
        admin_feedback: overallFeedback,
        evaluated_by: userData.user.id,
        evaluated_at: new Date().toISOString(),
        published_at: publishResult ? new Date().toISOString() : null,
      })
      .eq('attempt_id', attemptId);

    await adminClient.from('attempts').update({ status: 'evaluated' }).eq('id', attemptId);

    return jsonResponse({
      attempt_id: attemptId,
      marks: totalObtained,
      total_marks: totalMarks,
      percentage,
      passed,
      evaluation_status: evalStatus,
    });
  } catch (err) {
    console.error('evaluate-attempt error:', err);
    return jsonResponse({ error: 'Evaluation processing failed' }, 500);
  }
});
