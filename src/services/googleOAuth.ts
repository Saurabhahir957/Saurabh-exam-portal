import { getEnvConfig } from '@/config/env';

const INTENT_KEY = 'sep_google_oauth_intent';
const START_PARAM = 'sep_google';
const INTENT_TTL = 15 * 60 * 1000;

export type GoogleFlow = 'start' | 'callback' | 'failed';
type StorageReader = Pick<Storage, 'getItem'>;

/** Google uses PKCE in its own page lifecycle. Existing email links retain the original implicit flow. */
export function detectGoogleFlow(href: string, storage: StorageReader, now = Date.now()): GoogleFlow | null {
  const url = new URL(href);
  const started = Number(storage.getItem(INTENT_KEY));
  if (!started || !Number.isFinite(started) || now < started || now - started > INTENT_TTL) return null;
  const fragment = new URLSearchParams(url.hash.slice(1));
  if (url.searchParams.has('error') || url.searchParams.has('error_code') || fragment.has('error') || fragment.has('error_code')) return 'failed';
  if (url.searchParams.has('code')) return 'callback';
  if (url.searchParams.get(START_PARAM) === 'start') return 'start';
  return null;
}

export function currentGoogleFlow(): GoogleFlow | null {
  try { return detectGoogleFlow(window.location.href, window.sessionStorage); }
  catch { return null; }
}

export function portalRoot(href: string): string {
  const url = new URL(href);
  return url.origin + url.pathname;
}

export function beginGoogleFlow(): void {
  const env = getEnvConfig();
  if (env.mode !== 'supabase' || !env.isConfiguredForSupabase) throw new Error('Google sign-in is available on the live portal.');
  window.sessionStorage.setItem(INTENT_KEY, String(Date.now()));
  const target = new URL(portalRoot(window.location.href));
  target.searchParams.set(START_PARAM, 'start');
  // A fresh page uses the PKCE configuration without changing legacy email flows.
  window.location.assign(target.toString());
}

export function clearGoogleFlow(): void {
  window.sessionStorage.removeItem(INTENT_KEY);
  const url = new URL(window.location.href);
  for (const key of [START_PARAM, 'code', 'error', 'error_code', 'error_description', 'flow_id']) url.searchParams.delete(key);
  if (url.hash && !url.hash.startsWith('#/')) url.hash = '';
  window.history.replaceState(window.history.state, '', url.toString());
}

export async function checkGoogleProvider(): Promise<void> {
  const { supabaseUrl, supabaseAnonKey } = getEnvConfig();
  // GoTrue exposes enabled providers via its public settings endpoint.
  // Do not read or store any server/provider secret.
  try {
    const response = await fetch(supabaseUrl.replace(/\/$/, '') + '/auth/v1/settings', {
      headers: { apikey: supabaseAnonKey }, signal: AbortSignal.timeout(5000),
    });
    if (response.ok) {
      const settings: { external?: Record<string, boolean> } = await response.json();
      if (settings.external?.google === false) throw new Error('Google sign-in is not enabled yet. Please use your existing email and password, or contact the portal administrator.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Google sign-in is not enabled')) throw error;
    // The authorize endpoint remains authoritative if status cannot be checked.
  }
}
