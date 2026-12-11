import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

export const isConfigured = Boolean(url && key)

/** Where supabase-js persists the session in localStorage. */
export const AUTH_STORAGE_KEY = 'listology-auth'

/**
 * The Supabase client. Only valid when `isConfigured` is true: App renders a
 * "not configured" screen otherwise and never touches this.
 */
export const supabase: SupabaseClient = isConfigured
  ? createClient(url!, key!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: AUTH_STORAGE_KEY,
      },
    })
  : (null as unknown as SupabaseClient)

/**
 * True when we hold a valid (or successfully refreshed) session. Without one,
 * requests would silently go out with the anon key and RLS would return empty
 * results, which we must never mistake for "the list is empty".
 */
export async function hasLiveSession(): Promise<boolean> {
  try {
    const { data, error } = await supabase.auth.getSession()
    return !error && !!data.session
  } catch {
    return false
  }
}

/** Is a session (possibly with an expired access token) still stored locally? */
export function hasStoredSession(): boolean {
  try {
    return localStorage.getItem(AUTH_STORAGE_KEY) != null
  } catch {
    return false
  }
}
