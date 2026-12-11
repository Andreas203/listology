import { useEffect, useState } from 'react'
import { hasStoredSession, supabase } from '../lib/supabase'
import { readJSON, removeKey, writeJSON } from '../lib/storage'
import type { AuthUser } from '../lib/types'

const LAST_USER_KEY = 'listology:lastUser'

export interface SessionState {
  /** True once we know whether someone is signed in. */
  ready: boolean
  /**
   * The signed-in user. When offline with an expired token we keep using the
   * last known user so the cached list still renders at the shop.
   */
  user: AuthUser | null
  /** True when supabase-js holds a usable session (network calls will be authenticated). */
  live: boolean
}

export function useSession(): SessionState {
  const [lastUser] = useState(() => readJSON<AuthUser>(LAST_USER_KEY))
  const [state, setState] = useState<SessionState>(() => ({
    // With a cached user we render immediately instead of waiting on a token
    // refresh that may hang on a bad mobile connection.
    ready: lastUser != null && hasStoredSession(),
    user: hasStoredSession() ? lastUser : null,
    live: false,
  }))

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user) {
        const user: AuthUser = { id: session.user.id, email: session.user.email ?? null }
        writeJSON(LAST_USER_KEY, user)
        setState((s) =>
          s.ready && s.live && s.user?.id === user.id && s.user.email === user.email
            ? s
            : { ready: true, user, live: true },
        )
        return
      }
      if (event === 'SIGNED_OUT' || !hasStoredSession()) {
        removeKey(LAST_USER_KEY)
        setState({ ready: true, user: null, live: false })
        return
      }
      // No usable session, but one is still stored: the refresh failed for a
      // network reason. Stay "signed in" offline; supabase-js retries the
      // refresh and will emit TOKEN_REFRESHED once we're back online.
      setState((s) => ({ ready: true, user: s.user ?? lastUser, live: false }))
    })
    return () => subscription.unsubscribe()
  }, [lastUser])

  return state
}
