import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';
const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Content-Type': 'application/json' };
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (req.method !== 'POST') return respond({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL'), key = Deno.env.get('SUPABASE_ANON_KEY'), auth = req.headers.get('authorization');
  if (!url || !key || !auth?.startsWith('Bearer ')) return respond({ error: 'Authentication required' }, 401);
  const client = createClient(url, key, { global: { headers: { Authorization: auth } }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: user, error: authError } = await client.auth.getUser(auth.slice(7));
  if (authError || !user.user) return respond({ error: 'Invalid session' }, 401);
  try {
    const body = await req.json();
    const { data, error } = body.mode === 'manual_finalize'
      ? await client.rpc('finalize_manual_evaluation', { p_attempt_id: body.attempt_id, p_marks: body.question_marks, p_feedback: body.overall_feedback ?? '', p_publish: Boolean(body.publish) })
      : body.mode === 'auto' || body.mode === undefined
        ? await client.rpc('submit_and_evaluate_attempt', { p_attempt_id: body.attempt_id, p_auto_submitted: Boolean(body.auto_submitted) })
        : { data: null, error: { message: 'Invalid mode' } };
    return error ? respond({ error: 'Evaluation request rejected' }, 400) : respond(data);
  } catch { return respond({ error: 'Invalid request' }, 400); }
});
