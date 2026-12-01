import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getRuntimeConfig, isSupabaseConfigured } from './config';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function getSupabaseClient(): SupabaseClient | null {
  const config = getRuntimeConfig();
  if (!isSupabaseConfigured(config)) {
    return null;
  }

  const key = `${config.supabaseUrl}::${config.supabaseAnonKey}`;
  if (cachedClient && cachedKey === key) {
    return cachedClient;
  }

  cachedClient = createClient(config.supabaseUrl, config.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });
  cachedKey = key;
  return cachedClient;
}

export function resetSupabaseClient(): void {
  cachedClient = null;
  cachedKey = '';
}
