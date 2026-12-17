/**
 * Vistāra Krafts Admin Portal — Central Environment Configuration
 *
 * Seamlessly resolves environment variables from Vercel, Vite, and local `.env`:
 * Supports both VITE_ prefixed and root variables (e.g. SUPABASE_URL, VITE_SUPABASE_URL).
 */

const env = (import.meta as any).env || {};

export const SUPABASE_URL: string =
  env.VITE_SUPABASE_URL ||
  env.SUPABASE_URL ||
  'https://niamxrskqhjvzwxomxrx.supabase.co';

export const SUPABASE_ANON_KEY: string =
  env.VITE_SUPABASE_ANON_KEY ||
  env.SUPABASE_ANON_KEY ||
  'sb_publishable_gK22Lr7xNqKI7VFAfnsQTA_7UD0S2iu';

export const IS_PRODUCTION: boolean = env.PROD ?? false;
