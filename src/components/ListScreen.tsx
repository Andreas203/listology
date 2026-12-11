import { useMemo, useState } from 'react'
import { useList } from '../hooks/useList'
import { readJSON, writeJSON } from '../lib/storage'
import type { AuthUser, Household, Item } from '../lib/types'
import { ALL, ANY_STORE, buildChips, buildView, type Filter } from '../lib/view'
import { AddItemForm } from './AddItemForm'
import { EditItemSheet } from './EditItemSheet'
import { FilterChips } from './FilterChips'
import { ChevronIcon, CloudOffIcon, MenuIcon } from './Icons'
import { ItemRow } from './ItemRow'
import { SettingsSheet } from './SettingsSheet'

interface Props {
  household: Household
  user: AuthUser
  live: boolean
  onSignOut: () => void
}

const LAST_STORE_KEY = 'listology:lastStore'
const filterKey = (hid: string) => `listology:filter:${hid}`

export function ListScreen({ household, user, live, onSignOut }: Props) {
  const list = useList(household.id, user.id, live)
  const [filter, setFilterState] = useState<Filter>(() => readJSON<Filter>(filterKey(household.id)) ?? ALL)
  const [lastStore, setLastStore] = useState(() => readJSON<string>(LAST_STORE_KEY) ?? '')
  const [cartOpen, setCartOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const chips = useMemo(() => buildChips(list.items, filter), [list.items, filter])
  const { groups, checked } = useMemo(() => buildView(list.items, filter), [list.items, filter])
  const editing = editingId ? (list.items.find((i) => i.id === editingId) ?? null) : null
  const allChecked = useMemo(() => list.items.filter((i) => i.checked), [list.items])

  function setFilter(f: Filter) {
    setFilterState(f)
    writeJSON(filterKey(household.id), f)
  }

  const defaultStore = filter === ALL ? lastStore : filter === ANY_STORE ? '' : filter

  function addItem(name: string, quantity: string, rawStore: string) {
    const store = list.resolveStore(rawStore)
    list.addItem(name, quantity, store)
    setLastStore(store ?? '')
    writeJSON(LAST_STORE_KEY, store ?? '')
  }

  function clearCart() {
    const n = allChecked.length
    if (n === 0) return
    if (window.confirm(`Remove ${n === 1 ? 'the 1 item' : `all ${n} items`} in the cart?`)) {
      list.deleteItems(allChecked.map((i) => i.id))
    }
  }

  const edit = (item: Item) => setEditingId(item.id)
  const nothingToBuy = groups.length === 0

  return (
    <div className="app">
      <header className="top">
        <div className="header">
          <h1 className="header-title">{household.name || 'Listology'}</h1>
          <button
            type="button"
            className="icon-btn header-btn"
            aria-label="List settings and invite code"
            onClick={() => setSettingsOpen(true)}
          >
            <MenuIcon />
          </button>
        </div>
        {list.offline ? (
          <div className="banner" role="status">
            <CloudOffIcon />
            <span>
              Offline: changes will sync
              {list.pendingCount > 0 && ` (${list.pendingCount} pending)`}
            </span>
          </div>
        ) : (
          list.pendingCount > 0 && (
            <div className="banner banner-quiet" role="status">
              Syncing {list.pendingCount} change{list.pendingCount === 1 ? '' : 's'}…
            </div>
          )
        )}
        <AddItemForm storeNames={list.storeNames} defaultStore={defaultStore} onAdd={addItem} />
        {chips.length > 1 && <FilterChips chips={chips} selected={filter} onSelect={setFilter} />}
      </header>

      <main className="list">
        {nothingToBuy && (
          <div className="empty">
            {list.items.length === 0 && !list.hasSynced && !list.offline ? (
              <p className="muted">Loading…</p>
            ) : (
              <>
                <p className="empty-title">{filter === ALL ? 'All done!' : 'Nothing to get here'}</p>
                <p className="muted">
                  {filter === ALL
                    ? 'Add something above and it will show up for both of you.'
                    : 'Nothing on the list for this store right now.'}
                </p>
              </>
            )}
          </div>
        )}

        {groups.map((g) => (
          <section key={g.key} className="group">
            <h2 className="group-title">
              {g.label}
              <span className="group-count">{g.items.length}</span>
            </h2>
            <ul className="items">
              {g.items.map((item) => (
                <ItemRow key={item.id} item={item} onToggle={list.toggleItem} onEdit={edit} />
              ))}
            </ul>
          </section>
        ))}

        {checked.length > 0 && (
          <section className="group cart">
            <div className="cart-header">
              <button
                type="button"
                className="cart-toggle"
                aria-expanded={cartOpen}
                onClick={() => setCartOpen(!cartOpen)}
              >
                <span>In cart ({checked.length})</span>
                <ChevronIcon open={cartOpen} />
              </button>
              <button type="button" className="btn btn-small btn-danger-outline" onClick={clearCart}>
                Clear cart
              </button>
            </div>
            {cartOpen && (
              <ul className="items">
                {checked.map((item) => (
                  <ItemRow key={item.id} item={item} showStore onToggle={list.toggleItem} onEdit={edit} />
                ))}
              </ul>
            )}
          </section>
        )}
      </main>

      <EditItemSheet
        item={editing}
        resolveStore={list.resolveStore}
        onSave={list.updateItem}
        onDelete={(id) => list.deleteItems([id])}
        onClose={() => setEditingId(null)}
      />
      <SettingsSheet
        open={settingsOpen}
        household={household}
        email={user.email}
        pendingCount={list.pendingCount}
        onSignOut={onSignOut}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  )
}
