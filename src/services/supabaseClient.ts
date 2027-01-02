import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getEnvConfig } from '@/config/env';
import { currentGoogleFlow } from '@/services/googleOAuth';

let cachedClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  const env = getEnvConfig();
  if (env.mode !== 'supabase' || !env.isConfiguredForSupabase) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: {
        flowType: currentGoogleFlow() ? 'pkce' : 'implicit',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}
