// Network-only PWA. Never cache student pages, identity tokens, exam questions,
// response bodies, result records, or Supabase requests.
self.addEventListener('install', () => {});
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener('fetch', event => {
  if(event.request.method !== 'GET' || event.request.mode !== 'navigate' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(event.request).catch(() => new Response(
    '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Exam Portal — Offline</title><main style="font:16px system-ui;max-width:500px;padding:32px;margin:auto"><h1>Internet connection required</h1><p>This examination portal does not store tests or private results offline. Reconnect and reopen the app.</p></main></html>',
    {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}}
  )));
});
