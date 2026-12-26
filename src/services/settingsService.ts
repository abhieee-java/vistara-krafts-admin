import { supabase, isSupabaseConfigured } from './supabaseClient';
import { authService } from './authService';

/**
 * Writes a setting through the token-checked SECURITY DEFINER RPC
 * `public.admin_upsert_setting` instead of direct table writes.
 */
export async function upsertAdminSetting(
  key: string,
  value: unknown,
  description?: string | null
): Promise<{ data: unknown; error: { message: string } | null }> {
  if (!isSupabaseConfigured) {
    return { data: null, error: { message: 'Supabase is not configured.' } };
  }

  const session = authService.getStoredSession();
  const token = session?.token || '';
  if (!token) {
    return { data: null, error: { message: 'Administrator session required. Please sign in again.' } };
  }

  const { data, error } = await supabase.rpc('admin_upsert_setting', {
    p_key: key,
    p_value: value,
    p_description: description ?? null,
    p_token: token
  });

  if (error) {
    return { data: null, error: { message: error.message } };
  }
  return { data, error: null };
}
