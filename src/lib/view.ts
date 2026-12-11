import type { Item } from './types'

/** Filter value: 'all', ANY_STORE, or a store name. */
export type Filter = string
export const ALL = 'all'
export const ANY_STORE = '\u0000any'
export const ANY_STORE_LABEL = 'Any store'

export interface Group {
  key: string
  label: string
  items: Item[]
}

export interface Chip {
  key: Filter
  label: string
  count: number
}

const byName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' })
const byCreated = (a: Item, b: Item) => a.created_at.localeCompare(b.created_at)
const byCheckedDesc = (a: Item, b: Item) => (b.checked_at ?? '').localeCompare(a.checked_at ?? '')

export function buildChips(items: Item[], filter: Filter): Chip[] {
  const counts = new Map<string, number>()
  let any = 0
  let total = 0
  for (const i of items) {
    if (i.checked) continue
    total++
    if (i.store == null) any++
    else counts.set(i.store, (counts.get(i.store) ?? 0) + 1)
  }
  // Keep the selected store visible even when it has nothing left.
  if (filter !== ALL && filter !== ANY_STORE && !counts.has(filter)) counts.set(filter, 0)

  const chips: Chip[] = [{ key: ALL, label: 'All', count: total }]
  for (const name of [...counts.keys()].sort(byName)) {
    chips.push({ key: name, label: name, count: counts.get(name)! })
  }
  if (any > 0 || filter === ANY_STORE) chips.push({ key: ANY_STORE, label: ANY_STORE_LABEL, count: any })
  return chips
}

/**
 * Group unchecked items by store (alphabetical, "Any store" last) and collect
 * checked items for the "In cart" section. When a specific store is selected
 * we show that store plus "Any store" items, since those can be bought there too.
 */
export function buildView(items: Item[], filter: Filter): { groups: Group[]; checked: Item[] } {
  const visible = items.filter((i) => {
    if (filter === ALL) return true
    if (filter === ANY_STORE) return i.store == null
    return i.store === filter || i.store == null
  })

  const groupsByKey = new Map<string, Item[]>()
  const checked: Item[] = []
  for (const i of visible) {
    if (i.checked) {
      checked.push(i)
      continue
    }
    const key = i.store ?? ANY_STORE
    const list = groupsByKey.get(key)
    if (list) list.push(i)
    else groupsByKey.set(key, [i])
  }

  const keys = [...groupsByKey.keys()].sort((a, b) => {
    if (a === ANY_STORE) return 1
    if (b === ANY_STORE) return -1
    return byName(a, b)
  })
  const groups = keys.map((key) => ({
    key,
    label: key === ANY_STORE ? ANY_STORE_LABEL : key,
    items: groupsByKey.get(key)!.sort(byCreated),
  }))
  return { groups, checked: checked.sort(byCheckedDesc) }
}
