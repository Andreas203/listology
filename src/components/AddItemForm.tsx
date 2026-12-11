import { useEffect, useRef, useState, type FormEvent } from 'react'

interface Props {
  storeNames: string[]
  /** Store to preselect (last used, or the currently selected chip). */
  defaultStore: string
  onAdd: (name: string, quantity: string, store: string) => void
}

const prefersFinePointer = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches

export function AddItemForm({ storeNames, defaultStore, onAdd }: Props) {
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [store, setStore] = useState(defaultStore)
  const nameRef = useRef<HTMLInputElement>(null)

  // Follow the chip selection ("I'm at Lidl" -> new items default to Lidl).
  useEffect(() => setStore(defaultStore), [defaultStore])

  function submit(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      nameRef.current?.focus()
      return
    }
    onAdd(trimmed, quantity.trim() || '1', store)
    setName('')
    setQuantity('1')
    nameRef.current?.focus()
  }

  return (
    <form className="add-form" onSubmit={submit} aria-label="Add item">
      <input
        ref={nameRef}
        className="add-name"
        placeholder="Add an item…"
        aria-label="Item name"
        value={name}
        maxLength={200}
        enterKeyHint="done"
        autoComplete="off"
        autoFocus={prefersFinePointer()}
        onChange={(e) => setName(e.target.value)}
      />
      <input
        className="add-qty"
        aria-label="Quantity"
        value={quantity}
        maxLength={20}
        autoComplete="off"
        enterKeyHint="done"
        onFocus={(e) => e.target.select()}
        onChange={(e) => setQuantity(e.target.value)}
      />
      <input
        className="add-store"
        list="store-options"
        placeholder="Any store"
        aria-label="Store"
        value={store}
        maxLength={60}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(e) => setStore(e.target.value)}
      />
      <button className="btn btn-primary add-btn" type="submit" disabled={!name.trim()}>
        Add
      </button>
      <datalist id="store-options">
        {storeNames.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </form>
  )
}
