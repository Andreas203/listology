/**
 * Persistent outbox for offline-first mutations.
 *
 * Every change the user makes is appended here (localStorage) and the UI
 * renders "server state + pending ops" on top of each other. `flushOutbox`
 * replays ops strictly in order; an op is removed only once Supabase accepts
 * it. Inserts are `upsert ... on conflict (id) do nothing`, updates/deletes
 * are by id, so replaying the same op twice is harmless.
 */
import { hasLiveSession, supabase } from './supabase'
import { readJSON, uuid, writeJSON } from './storage'
import type { Item, ItemPatch, NewItem, Store } from './types'

export type OutboxOp = { opId: string; householdId: string; attempts?: number } & (
  | { kind: 'insert'; item: NewItem; createdAt: string; createdBy: string | null }
  | { kind: 'update'; itemId: string; patch: ItemPatch }
  | { kind: 'delete'; itemIds: string[] }
  | { kind: 'store'; name: string }
)

/** Distributive Omit so each union member keeps its own fields. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never
export type NewOp = DistributiveOmit<OutboxOp, 'opId' | 'attempts'>

const KEY = 'listology:outbox:v1'
/** Auth/permission failures are retried a few times (token may be refreshing), then dropped. */
const MAX_AUTH_ATTEMPTS = 8

let ops: OutboxOp[] = readJSON<OutboxOp[]>(KEY) ?? []
const listeners = new Set<() => void>()

function persist(next: OutboxOp[]) {
  ops = next
  writeJSON(KEY, ops)
  listeners.forEach((l) => l())
}

export function getOutbox(): OutboxOp[] {
  return ops
}

export function subscribeOutbox(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function enqueue(op: NewOp): void {
  persist([...ops, { ...op, opId: uuid() } as OutboxOp])
}

export function clearOutbox(): void {
  persist([])
}

/* ------------------------------------------------------------------ */
/* Applying ops to local state                                          */
/* ------------------------------------------------------------------ */

/** Apply one op to an item list (used both for the pending overlay and to commit sent ops). */
export function applyOpToItems(items: Item[], op: OutboxOp): Item[] {
  switch (op.kind) {
    case 'insert':
      if (items.some((i) => i.id === op.item.id)) return items
      return [
        ...items,
        { ...op.item, created_by: op.createdBy, created_at: op.createdAt, checked_at: null },
      ]
    case 'update':
      return items.map((i) => (i.id === op.itemId ? { ...i, ...op.patch } : i))
    case 'delete': {
      const ids = new Set(op.itemIds)
      return items.filter((i) => !ids.has(i.id))
    }
    case 'store':
      return items
  }
}

export function applyOpToStores(stores: Store[], op: OutboxOp): Store[] {
  if (op.kind !== 'store' || stores.some((s) => s.name === op.name)) return stores
  return [
    ...stores,
    { id: `local:${op.name}`, household_id: op.householdId, name: op.name, created_at: new Date().toISOString() },
  ]
}

/* ------------------------------------------------------------------ */
/* Sending                                                             */
/* ------------------------------------------------------------------ */

type Outcome = 'ok' | 'retry' | 'drop'

async function send(op: OutboxOp): Promise<Outcome> {
  let res: { error: { code?: string; message: string } | null; status: number }
  try {
    switch (op.kind) {
      case 'insert':
        res = await supabase
          .from('items')
          .upsert(op.item, { onConflict: 'id', ignoreDuplicates: true })
        break
      case 'update':
        res = await supabase.from('items').update(op.patch).eq('id', op.itemId)
        break
      case 'delete':
        res = await supabase.from('items').delete().in('id', op.itemIds)
        break
      case 'store':
        res = await supabase
          .from('stores')
          .upsert(
            { household_id: op.householdId, name: op.name },
            { onConflict: 'household_id,name', ignoreDuplicates: true },
          )
        break
    }
  } catch {
    return 'retry' // network error thrown instead of returned
  }
  if (!res.error) return 'ok'
  const { status } = res
  // Network failure (status 0), server trouble, throttling: keep and try later.
  if (status === 0 || status >= 500 || status === 408 || status === 429) return 'retry'
  // Auth / RLS: maybe a token refresh is in progress. Retry a bounded number of times.
  if (status === 401 || status === 403 || res.error.code === '42501' || res.error.code?.startsWith('PGRST3')) {
    return (op.attempts ?? 0) + 1 >= MAX_AUTH_ATTEMPTS ? 'drop' : 'retry'
  }
  // Anything else (bad input, FK violation because the household is gone, ...)
  // will never succeed: drop it so it doesn't block the queue forever.
  console.warn('[outbox] dropping op that the server rejected', op, res.error)
  return 'drop'
}

let flushing: Promise<boolean> | null = null

/**
 * Replay queued ops in order. Resolves true when the queue is empty, false
 * if we stopped because we're offline / can't reach the server.
 * `onCommitted` is called for every op the server accepted.
 */
export function flushOutbox(onCommitted: (op: OutboxOp) => void): Promise<boolean> {
  if (!flushing) {
    flushing = (async () => {
      try {
        if (ops.length === 0) return true
        if (!(await hasLiveSession())) return false
        while (ops.length > 0) {
          const op = ops[0]
          const outcome = await send(op)
          if (outcome === 'retry') {
            persist(ops.map((o) => (o.opId === op.opId ? { ...o, attempts: (o.attempts ?? 0) + 1 } : o)))
            return false
          }
          if (outcome === 'ok') onCommitted(op)
          persist(ops.filter((o) => o.opId !== op.opId))
        }
        return true
      } finally {
        flushing = null
      }
    })()
  }
  return flushing
}
