export interface Household {
  id: string
  name: string
  invite_code: string
  created_at: string
}

export interface Store {
  id: string
  household_id: string
  name: string
  created_at: string
}

export interface Item {
  id: string
  household_id: string
  name: string
  quantity: string
  /** null = "Any store" */
  store: string | null
  checked: boolean
  created_by: string | null
  created_at: string
  checked_at: string | null
}

/** Columns the client sends when inserting an item. */
export type NewItem = Pick<Item, 'id' | 'household_id' | 'name' | 'quantity' | 'store' | 'checked'>

export type ItemPatch = Partial<Pick<Item, 'name' | 'quantity' | 'store' | 'checked' | 'checked_at'>>

export interface AuthUser {
  id: string
  email: string | null
}
