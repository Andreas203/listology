import { useState, type FormEvent } from 'react'
import type { Item, ItemPatch } from '../lib/types'
import { Sheet } from './Sheet'

interface Props {
  item: Item | null
  resolveStore: (raw: string) => string | null
  onSave: (id: string, patch: ItemPatch) => void
  onDelete: (id: string) => void
  onClose: () => void
}

export function EditItemSheet({ item, resolveStore, onSave, onDelete, onClose }: Props) {
  return (
    <Sheet open={item != null} title="Edit item" onClose={onClose}>
      {item && (
        // Keyed so the form state resets for each item.
        <EditForm key={item.id} item={item} resolveStore={resolveStore} onSave={onSave} onDelete={onDelete} onClose={onClose} />
      )}
    </Sheet>
  )
}

function EditForm({ item, resolveStore, onSave, onDelete, onClose }: Props & { item: Item }) {
  const [name, setName] = useState(item.name)
  const [quantity, setQuantity] = useState(item.quantity ?? '1')
  const [store, setStore] = useState(item.store ?? '')

  function submit(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    const patch: ItemPatch = {}
    if (trimmed !== item.name) patch.name = trimmed
    const q = quantity.trim() || '1'
    if (q !== item.quantity) patch.quantity = q
    const s = resolveStore(store)
    if (s !== item.store) patch.store = s
    if (Object.keys(patch).length > 0) onSave(item.id, patch)
    onClose()
  }

  return (
    <form className="stack" onSubmit={submit}>
      <label className="field">
        <span>Name</span>
        <input value={name} maxLength={200} required onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="row">
        <label className="field field-narrow">
          <span>Quantity</span>
          <input value={quantity} maxLength={20} onChange={(e) => setQuantity(e.target.value)} />
        </label>
        <label className="field">
          <span>Store</span>
          <input
            list="store-options"
            placeholder="Any store"
            value={store}
            maxLength={60}
            autoComplete="off"
            onChange={(e) => setStore(e.target.value)}
          />
        </label>
      </div>
      <button className="btn btn-primary btn-block" type="submit" disabled={!name.trim()}>
        Save
      </button>
      <div className="row">
        <button
          className="btn btn-danger"
          type="button"
          onClick={() => {
            onDelete(item.id)
            onClose()
          }}
        >
          Delete
        </button>
        <button className="btn btn-secondary" type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  )
}
