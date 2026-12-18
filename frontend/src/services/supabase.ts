// ==============================================================================
// Supabase Client Service & Environment Configuration Boundary
// Project: Student Assessment Platform (Analytix Bench / DataSpace Academy)
// ==============================================================================

import { createClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const IS_PRODUCTION = import.meta.env.PROD;

/**
 * True only when real non-placeholder Supabase URL and anon/publishable key are set.
 * Service-role keys are NEVER permitted in frontend code.
 */
export const isConfigured = Boolean(
  supabaseUrl &&
  supabaseAnonKey &&
  (/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(supabaseUrl)) &&
  !supabaseUrl.includes('placeholder') &&
  !supabaseUrl.includes('your-project') &&
  !supabaseAnonKey.includes('placeholder')
);

/**
 * Guard that fails closed whenever backend configuration is missing.
 */
export function assertSupabaseConfigured(operation = 'this operation'): void {
  if (!isConfigured) {
    throw new Error(
      `Service Unavailable: Backend authentication and database configuration is missing. Cannot execute ${operation}.`
    );
  }
}

export const supabase = createClient(
  supabaseUrl || 'https://unconfigured.supabase.invalid',
  supabaseAnonKey || 'unconfigured-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);
