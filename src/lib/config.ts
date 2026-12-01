import type { RuntimeConfig } from '../types';

const STORAGE_KEY = 'mytask_runtime_config_v1';

export function normalizeSupabaseUrl(url: string): string {
  return url
    .trim()
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');
}

export function getEnvConfig(): RuntimeConfig {
  return {
    supabaseUrl: normalizeSupabaseUrl((import.meta.env.VITE_SUPABASE_URL as string | undefined) || ''),
    supabaseAnonKey: (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '',
    googleClientId: (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '',
  };
}

export function getRuntimeConfig(): RuntimeConfig {
  const env = getEnvConfig();
  if (typeof window === 'undefined') return env;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return env;
    const saved = JSON.parse(raw) as Partial<RuntimeConfig>;
    return {
      supabaseUrl: env.supabaseUrl || normalizeSupabaseUrl(saved.supabaseUrl || ''),
      supabaseAnonKey: env.supabaseAnonKey || saved.supabaseAnonKey?.trim() || '',
      googleClientId: env.googleClientId || saved.googleClientId?.trim() || '',
    };
  } catch {
    return env;
  }
}

export function saveRuntimeConfig(config: RuntimeConfig): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      supabaseUrl: normalizeSupabaseUrl(config.supabaseUrl),
      supabaseAnonKey: config.supabaseAnonKey.trim(),
      googleClientId: config.googleClientId.trim(),
    })
  );
}

export function clearRuntimeConfig(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function isSupabaseConfigured(config: RuntimeConfig = getRuntimeConfig()): boolean {
  return Boolean(config.supabaseUrl && config.supabaseAnonKey);
}
