import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import {
  applyOpToItems,
  applyOpToStores,
  enqueue,
  flushOutbox,
  getOutbox,
  subscribeOutbox,
  type OutboxOp,
} from '../lib/outbox'
import { hasLiveSession, supabase } from '../lib/supabase'
import { readJSON, uuid, writeJSON } from '../lib/storage'
import type { Item, ItemPatch, Store } from '../lib/types'

interface Base {
  items: Item[]
  stores: Store[]
}
type BaseUpdate = (b: Base) => Base

const cacheKey = (householdId: string) => `listology:cache:${householdId}`
const RETRY_MS = 20_000

function upsertById<T extends { id: string }>(list: T[], row: T): T[] {
  const idx = list.findIndex((x) => x.id === row.id)
  if (idx === -1) return [...list, row]
  const next = list.slice()
  next[idx] = row
  return next
}

function useOnline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener('online', cb)
      window.addEventListener('offline', cb)
      return () => {
        window.removeEventListener('online', cb)
        window.removeEventListener('offline', cb)
      }
    },
    () => navigator.onLine,
  )
}

export function useList(householdId: string, userId: string, live: boolean) {
  // Server state as last seen (fetch + realtime + our committed ops), cached for instant start.
  const [base, setBase] = useState<Base>(
    () => readJSON<Base>(cacheKey(householdId)) ?? { items: [], stores: [] },
  )
  const allOps = useSyncExternalStore(subscribeOutbox, getOutbox)
  const ops = useMemo(() => allOps.filter((o) => o.householdId === householdId), [allOps, householdId])
  const online = useOnline()
  const [reachable, setReachable] = useState(true)
  const [hasSynced, setHasSynced] = useState(false)
  // Without a usable session (e.g. token refresh failing on no signal) we're
  // effectively offline; allow a short grace period at startup to avoid a flash.
  const [graceOver, setGraceOver] = useState(false)
  useEffect(() => {
    const t = window.setTimeout(() => setGraceOver(true), 2500)
    return () => window.clearTimeout(t)
  }, [])

  useEffect(() => {
    writeJSON(cacheKey(householdId), base)
  }, [householdId, base])

  // While a fetch is in flight, changes from realtime / committed ops are also
  // buffered and re-applied on top of the (possibly older) fetch result.
  const fetching = useRef(false)
  const buffered = useRef<BaseUpdate[]>([])
  const applyToBase = useCallback((fn: BaseUpdate) => {
    if (fetching.current) buffered.current.push(fn)
    setBase(fn)
  }, [])

  const commit = useCallback(
    (op: OutboxOp) => {
      if (op.householdId !== householdId) return
      applyToBase((b) => ({ items: applyOpToItems(b.items, op), stores: applyOpToStores(b.stores, op) }))
    },
    [householdId, applyToBase],
  )

  const flush = useCallback(async () => {
    const ok = await flushOutbox(commit)
    if (ok) setReachable(true)
    else if (getOutbox().length > 0) setReachable(false)
    return ok
  }, [commit])

  // Single-flight "push pending ops, then pull fresh state".
  const syncing = useRef(false)
  const again = useRef(false)
  const sync = useCallback(async () => {
    if (syncing.current) {
      again.current = true
      return
    }
    syncing.current = true
    try {
      do {
        again.current = false
        if (!(await hasLiveSession())) {
          setReachable(false)
          return
        }
        if (!(await flush())) return
        fetching.current = true
        buffered.current = []
        const [itemsRes, storesRes] = await Promise.all([
          supabase.from('items').select('*').eq('household_id', householdId),
          supabase.from('stores').select('*').eq('household_id', householdId),
        ])
        fetching.current = false
        if (itemsRes.error || storesRes.error) {
          setReachable(false)
          return
        }
        const fresh: Base = { items: itemsRes.data as Item[], stores: storesRes.data as Store[] }
        const pending = buffered.current
        buffered.current = []
        setBase(pending.reduce((b, fn) => fn(b), fresh))
        setReachable(true)
        setHasSynced(true)
      } while (again.current)
    } catch {
      setReachable(false)
    } finally {
      fetching.current = false
      syncing.current = false
    }
  }, [flush, householdId])

  // Initial sync + realtime.
  useEffect(() => {
    void sync()
    const channel = supabase
      // Unique topic per effect run: realtime-js reuses channels by topic, and the
      // previous one may still be leaving (StrictMode remount), which would throw.
      .channel(`household:${householdId}:${uuid()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'items', filter: `household_id=eq.${householdId}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            // DELETE events may ignore the filter; removing an unknown id is a no-op.
            const id = (payload.old as Partial<Item>).id
            if (id) applyToBase((b) => ({ ...b, items: b.items.filter((i) => i.id !== id) }))
            return
          }
          const row = payload.new as Item
          if (row.household_id !== householdId) return
          applyToBase((b) => ({ ...b, items: upsertById(b.items, row) }))
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stores', filter: `household_id=eq.${householdId}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const id = (payload.old as Partial<Store>).id
            if (id) applyToBase((b) => ({ ...b, stores: b.stores.filter((s) => s.id !== id) }))
            return
          }
          const row = payload.new as Store
          if (row.household_id !== householdId) return
          applyToBase((b) => ({
            ...b,
            // Replace any optimistic "local:" placeholder with the real row.
            stores: upsertById(
              b.stores.filter((s) => s.name !== row.name || s.id === row.id),
              row,
            ),
          }))
        },
      )
      .subscribe((status) => {
        // (Re)subscribed: pull anything we missed while disconnected.
        if (status === 'SUBSCRIBED') void sync()
      })
    return () => {
      void supabase.removeChannel(channel)
    }
  }, [householdId, sync, applyToBase])

  // Auth came back (e.g. token refreshed after being offline): catch up.
  useEffect(() => {
    if (live) void sync()
  }, [live, sync])

  // iOS suspends sockets in background PWAs: resync when we come back.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void sync()
    }
    const onOnline = () => void sync()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [sync])

  // Spotty shop signal rarely fires "online": keep retrying while something is stuck.
  const stuck = ops.length > 0 || !reachable
  useEffect(() => {
    if (!stuck) return
    const t = window.setInterval(() => void sync(), RETRY_MS)
    return () => window.clearInterval(t)
  }, [stuck, sync])

  /* ---------------- derived view ---------------- */

  const items = useMemo(() => ops.reduce(applyOpToItems, base.items), [base.items, ops])

  const storeNames = useMemo(() => {
    const names = new Set<string>()
    ops.reduce(applyOpToStores, base.stores).forEach((s) => names.add(s.name))
    items.forEach((i) => i.store && names.add(i.store))
    return [...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
  }, [base.stores, ops, items])

  /** Map typed text to an existing store's spelling ("lidl" -> "Lidl"); empty -> null (Any store). */
  const resolveStore = useCallback(
    (raw: string): string | null => {
      const name = raw.trim().replace(/\s+/g, ' ')
      if (!name) return null
      return storeNames.find((s) => s.localeCompare(name, undefined, { sensitivity: 'base' }) === 0) ?? name
    },
    [storeNames],
  )

  /* ---------------- mutations ---------------- */

  const mutate = useCallback(
    (...newOps: Parameters<typeof enqueue>[0][]) => {
      newOps.forEach(enqueue)
      void flush()
    },
    [flush],
  )

  const storeOp = useCallback(
    (store: string | null) =>
      store && !storeNames.includes(store) ? [{ kind: 'store' as const, householdId, name: store }] : [],
    [storeNames, householdId],
  )

  const addItem = useCallback(
    (name: string, quantity: string, store: string | null) => {
      mutate(...storeOp(store), {
        kind: 'insert',
        householdId,
        createdAt: new Date().toISOString(),
        createdBy: userId,
        item: { id: uuid(), household_id: householdId, name, quantity: quantity || '1', store, checked: false },
      })
    },
    [mutate, storeOp, householdId, userId],
  )

  const updateItem = useCallback(
    (itemId: string, patch: ItemPatch) => {
      mutate(...storeOp(patch.store ?? null), { kind: 'update', householdId, itemId, patch })
    },
    [mutate, storeOp, householdId],
  )

  const toggleItem = useCallback(
    (item: Item) => {
      const checked = !item.checked
      updateItem(item.id, { checked, checked_at: checked ? new Date().toISOString() : null })
    },
    [updateItem],
  )

  const deleteItems = useCallback(
    (itemIds: string[]) => {
      if (itemIds.length > 0) mutate({ kind: 'delete', householdId, itemIds })
    },
    [mutate, householdId],
  )

  return {
    items,
    storeNames,
    pendingCount: ops.length,
    offline: !online || !reachable || (!live && graceOver),
    hasSynced,
    sync,
    resolveStore,
    addItem,
    updateItem,
    toggleItem,
    deleteItems,
  }
}
