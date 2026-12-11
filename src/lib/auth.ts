import { clearOutbox } from './outbox'
import { clearAppData, removeKey } from './storage'
import { AUTH_STORAGE_KEY, supabase } from './supabase'

/** Sign out and wipe local caches. Works offline too. */
export async function signOut(): Promise<void> {
  clearOutbox()
  clearAppData()
  try {
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (!error) return
  } catch {
    /* fall through */
  }
  // Couldn't reach the server: drop the local session ourselves and restart.
  removeKey(AUTH_STORAGE_KEY)
  window.location.reload()
}
