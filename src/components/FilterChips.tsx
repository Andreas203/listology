import type { Chip, Filter } from '../lib/view'

interface Props {
  chips: Chip[]
  selected: Filter
  onSelect: (f: Filter) => void
}

export function FilterChips({ chips, selected, onSelect }: Props) {
  return (
    <nav className="chips" aria-label="Filter by store">
      {chips.map((c) => (
        <button
          key={c.key}
          type="button"
          className={`chip${c.key === selected ? ' chip-active' : ''}`}
          aria-pressed={c.key === selected}
          onClick={() => onSelect(c.key)}
        >
          {c.label}
          <span className="chip-count">{c.count}</span>
        </button>
      ))}
    </nav>
  )
}
