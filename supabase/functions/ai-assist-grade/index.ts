// Deliberately disabled until a provider, consent, authorization and cost controls are approved.
// No student answers are sent to any third party.
Deno.serve(() => new Response(JSON.stringify({ error: 'AI grading is not enabled. Faculty review is required.' }), {
  status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
}));
