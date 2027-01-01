export type AppDataMode = 'local' | 'supabase';

export interface EnvConfig {
  mode: AppDataMode;
  supabaseUrl: string;
  supabaseAnonKey: string;
  institutionName: string;
  isConfiguredForSupabase: boolean;
  configurationError: string | null;
}

export function getEnvConfig(): EnvConfig {
  const rawMode = (import.meta.env.VITE_APP_MODE as string | undefined)?.trim().toLowerCase();
  const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || 'https://ruwbpdinwehilieqpzdq.supabase.co';
  const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || 'sb_publishable_dgCr-DFIqNJ2En8fFBOnTg_QPLNWHip';
  const institutionName = (import.meta.env.VITE_INSTITUTION_NAME as string | undefined)?.trim() || 'SAURABH EXAM PORTAL';

  // In production, if mode is explicitly 'supabase' or unset when deployed, require valid Supabase config.
  // Never silently fall back to synthetic data when supabase mode is active.
  const mode: AppDataMode = (import.meta.env.DEV || import.meta.env.MODE === 'test') && rawMode !== 'supabase' ? 'local' : 'supabase';

  const hasValidSupabase =
    supabaseUrl.startsWith('https://') &&
    supabaseAnonKey.length > 20 &&
    !supabaseAnonKey.includes('your-supabase-anon-key');

  let configurationError: string | null = null;
  if (mode === 'supabase' && !hasValidSupabase) {
    configurationError =
      'Supabase production configuration is missing or incomplete. Please set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment.';
  }

  return {
    mode,
    supabaseUrl,
    supabaseAnonKey,
    institutionName,
    isConfiguredForSupabase: hasValidSupabase,
    configurationError,
  };
}
