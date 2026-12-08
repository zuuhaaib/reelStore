import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type Item } from './api.ts'
import { useAuth } from './auth.tsx'

export type CartLine = { item: Item; qty: number }
type ServerCart = { lines: CartLine[]; totalCents: number }

type CartState = {
  lines: CartLine[] | null // null while loading
  count: number
  totalCents: number
  /** Sets a line to an exact quantity. Rejects with a readable message (e.g. "Only 2 of Hereditary left"). */
  setQty: (item: Item, qty: number) => Promise<void>
  add: (item: Item, qty?: number) => Promise<void>
  remove: (itemId: number) => Promise<void>
  /** Reloads the signed-in user's cart from the server (after checkout empties it or finds a stock change). */
  refresh: () => Promise<void>
}

const CartContext = createContext<CartState | null>(null)

// Guests keep their cart in this browser as { itemId: qty }; it's folded into the account on sign-in.
const GUEST_KEY = 'reelstore.cart'
const MAX_QTY = 99 // same cap as the server

function readGuest(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(GUEST_KEY) ?? '{}')
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

function writeGuest(cart: Record<string, number>) {
  try {
    if (Object.keys(cart).length) localStorage.setItem(GUEST_KEY, JSON.stringify(cart))
    else localStorage.removeItem(GUEST_KEY)
  } catch {
    // storage blocked (private mode): the guest cart just won't survive a reload
  }
}

// One load per signed-in user at a time. React runs effects twice in development, and two merges would double every quantity.
let pending: { userId: number; promise: Promise<ServerCart> } | null = null

function loadAccountCart(userId: number): Promise<ServerCart> {
  if (pending?.userId === userId) return pending.promise
  const guest = Object.entries(readGuest())
  const promise = guest.length
    ? api<ServerCart>('/cart/merge', { body: { lines: guest.map(([id, qty]) => ({ itemId: Number(id), qty })) } }).then((c) => {
        writeGuest({}) // only after the merge succeeded, so a failed request loses nothing
        return c
      })
    : api<ServerCart>('/cart')
  pending = { userId, promise }
  promise.finally(() => {
    if (pending?.promise === promise) pending = null
  }).catch(() => {})
  return promise
}

async function loadGuestCart(): Promise<CartLine[]> {
  const lines = await Promise.all(
    Object.entries(readGuest()).map(([id, qty]) =>
      api<{ item: Item }>(`/items/${id}`).then((r) => ({ item: r.item, qty })).catch(() => null), // item gone: drop it
    ),
  )
  return lines.filter((l): l is CartLine => l !== null)
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth()
  const [lines, setLines] = useState<CartLine[] | null>(null)
  const userId = user?.id

  useEffect(() => {
    if (loading) return
    let current = true
    const load = userId ? loadAccountCart(userId).then((c) => c.lines) : loadGuestCart()
    load.then((l) => current && setLines(l)).catch(() => current && setLines([]))
    return () => {
      current = false
    }
  }, [userId, loading])

  async function setQty(item: Item, qty: number) {
    if (userId) {
      const c = await api<ServerCart>(`/cart/${item.id}`, { method: 'PUT', body: { qty } })
      setLines(c.lines)
      return
    }
    if (item.quantity === 0) throw new Error(`${item.name} is sold out`)
    if (qty > item.quantity) throw new Error(`Only ${item.quantity} of ${item.name} left`)
    if (qty < 1 || qty > MAX_QTY) throw new Error(`Quantity must be from 1 to ${MAX_QTY}`)
    writeGuest({ ...readGuest(), [item.id]: qty })
    setLines((prev) => {
      const rest = (prev ?? []).filter((l) => l.item.id !== item.id)
      return [...rest, { item, qty }].sort((a, b) => a.item.name.localeCompare(b.item.name) || a.item.id - b.item.id)
    })
  }

  async function remove(itemId: number) {
    if (userId) {
      const c = await api<ServerCart>(`/cart/${itemId}`, { method: 'DELETE' })
      setLines(c.lines)
      return
    }
    const { [itemId]: _removed, ...rest } = readGuest()
    writeGuest(rest)
    setLines((prev) => (prev ?? []).filter((l) => l.item.id !== itemId))
  }

  async function refresh() {
    if (userId) setLines((await api<ServerCart>('/cart')).lines)
  }

  async function add(item: Item, qty = 1) {
    const have = lines?.find((l) => l.item.id === item.id)?.qty ?? 0
    await setQty(item, have + qty)
  }

  const count = lines?.reduce((n, l) => n + l.qty, 0) ?? 0
  const totalCents = lines?.reduce((sum, l) => sum + l.qty * l.item.priceCents, 0) ?? 0

  return <CartContext.Provider value={{ lines, count, totalCents, setQty, add, remove, refresh }}>{children}</CartContext.Provider>
}

export function useCart(): CartState {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
