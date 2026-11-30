import type { Address } from './api.ts'

export type Order = {
  id: number
  createdAt: string
  totalCents: number
  status: string
  shipping: Address
  cardLast4: string
  items: { itemId: number; name: string; category: string; model: string; qty: number; priceCents: number }[]
}

export type AdminOrder = Order & { customer: { id: number; email: string; name: string } }

export type InventoryEntry = { itemId: number; itemName: string; change: number; reason: string; createdAt: string }

/** The API sends UTC times like "2026-11-30 14:02:11"; show them in the viewer's time zone. */
export function formatDate(utc: string, withTime = true): string {
  const d = new Date(utc.replace(' ', 'T') + 'Z')
  return withTime
    ? d.toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })
    : d.toLocaleDateString('en-CA', { dateStyle: 'medium' })
}

/** "Blu-ray" or "4K UHD, Steelbook": tells editions of the same title apart. */
export const edition = (l: { category: string; model: string }) => (l.model === 'Standard' ? l.category : `${l.category}, ${l.model}`)
