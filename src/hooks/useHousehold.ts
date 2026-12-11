import { useCallback, useEffect, useState } from 'react'
import { hasLiveSession, supabase } from '../lib/supabase'
import { readJSON, removeKey, writeJSON } from '../lib/storage'
import type { Household } from '../lib/types'

export type HouseholdStatus = 'loading' | 'ready' | 'none' | 'error'

const cacheKey = (userId: string) => `listology:household:${userId}`

export function useHousehold(userId: string, live: boolean) {
  const [household, setHousehold] = useState<Household | null>(() =>
    readJSON<Household>(cacheKey(userId)),
  )
  const [status, setStatus] = useState<HouseholdStatus>(() => (household ? 'ready' : 'loading'))

  const apply = useCallback(
    (h: Household | null) => {
      setHousehold(h)
      setStatus(h ? 'ready' : 'none')
      if (h) writeJSON(cacheKey(userId), h)
      else removeKey(cacheKey(userId))
    },
    [userId],
  )

  const refresh = useCallback(async () => {
    if (!(await hasLiveSession())) {
      // Offline with no cached household: nothing we can show yet.
      setStatus((s) => (s === 'loading' ? 'error' : s))
      return
    }
    const { data, error } = await supabase.from('households').select('*').limit(1).maybeSingle()
    if (error) {
      setStatus((s) => (s === 'ready' ? s : 'error'))
      return
    }
    apply((data as Household | null) ?? null)
  }, [apply])

  useEffect(() => {
    if (live) void refresh()
  }, [live, refresh])

  const create = useCallback(
    async (name: string) => {
      const { data, error } = await supabase.rpc('create_household', { p_name: name })
      if (error) throw new Error(friendlyError(error.message))
      apply(firstRow<Household>(data))
    },
    [apply],
  )

  const join = useCallback(
    async (code: string) => {
      const { data, error } = await supabase.rpc('join_household', { p_code: code })
      if (error) {
        if (error.message.includes('invalid_code')) {
          throw new Error("That code didn't match a list. Check it and try again.")
        }
        throw new Error(friendlyError(error.message))
      }
      apply(firstRow<Household>(data))
    },
    [apply],
  )

  return { household, status, refresh, create, join }
}

/** RPCs returning a row type may come back as an object or a one-element array. */
function firstRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) return (data[0] as T) ?? null
  return (data as T) ?? null
}

function friendlyError(message: string): string {
  if (/fetch|network/i.test(message)) return "Couldn't reach the server. Check your connection."
  return message
}
