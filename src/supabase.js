import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';

let client;

export function getSupabase() {
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    return null;
  }

  if (!client) {
    client = createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  return client;
}

export function isDbConfigured() {
  return Boolean(config.supabaseUrl && config.supabaseAnonKey);
}

export async function checkSupabaseHealth() {
  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    return { ok: false, reason: 'missing_credentials' };
  }

  try {
    const response = await fetch(`${config.supabaseUrl}/auth/v1/health`, {
      headers: {
        apikey: config.supabaseAnonKey,
        Authorization: `Bearer ${config.supabaseAnonKey}`,
      },
    });

    return {
      ok: response.ok,
      status: response.status,
      host: new URL(config.supabaseUrl).host,
    };
  } catch (error) {
    return {
      ok: false,
      reason: error.cause?.code || error.message,
      host: config.supabaseUrl ? new URL(config.supabaseUrl).host : null,
    };
  }
}
