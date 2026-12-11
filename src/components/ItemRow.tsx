import type { Item } from '../lib/types'
import { CheckIcon, EditIcon } from './Icons'

interface Props {
  item: Item
  showStore?: boolean
  onToggle: (item: Item) => void
  onEdit: (item: Item) => void
}

export function ItemRow({ item, showStore, onToggle, onEdit }: Props) {
  const qty = (item.quantity ?? '').trim()
  return (
    <li className={`item${item.checked ? ' item-checked' : ''}`}>
      <button
        type="button"
        className="item-main"
        role="checkbox"
        aria-checked={item.checked}
        onClick={() => onToggle(item)}
      >
        <span className="checkbox" aria-hidden="true">
          {item.checked && <CheckIcon />}
        </span>
        <span className="item-text">
          <span className="item-name">{item.name}</span>
          {showStore && item.store && <span className="item-store">{item.store}</span>}
        </span>
        {qty && qty !== '1' && <span className="item-qty">{qty}</span>}
      </button>
      <button type="button" className="icon-btn" aria-label={`Edit ${item.name}`} onClick={() => onEdit(item)}>
        <EditIcon />
      </button>
    </li>
  )
}
