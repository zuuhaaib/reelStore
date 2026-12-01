import { edition, type AdminOrder } from '../../orders.ts'

/** Sales summaries and CSV export for the admin Sales page. Pure functions: they work on whatever orders the filters returned. */

export type MonthTotal = { year: number; month: number; revenueCents: number; orders: number }
export type BestSeller = { itemId: number; name: string; edition: string; units: number; revenueCents: number }

const toLocal = (utc: string) => new Date(utc.replace(' ', 'T') + 'Z')

/** Revenue per calendar month (viewer's time zone), oldest first. Months without sales are included as 0; at most the last 12. */
export function revenueByMonth(orders: AdminOrder[]): MonthTotal[] {
  if (orders.length === 0) return []
  const byMonth = new Map<number, { revenueCents: number; orders: number }>()
  for (const o of orders) {
    const d = toLocal(o.createdAt)
    const key = d.getFullYear() * 12 + d.getMonth()
    const t = byMonth.get(key) ?? { revenueCents: 0, orders: 0 }
    t.revenueCents += o.totalCents
    t.orders += 1
    byMonth.set(key, t)
  }
  const keys = [...byMonth.keys()]
  const last = Math.max(...keys)
  const first = Math.max(Math.min(...keys), last - 11)
  const out: MonthTotal[] = []
  for (let k = first; k <= last; k++) {
    const t = byMonth.get(k) ?? { revenueCents: 0, orders: 0 }
    out.push({ year: Math.floor(k / 12), month: k % 12, ...t })
  }
  return out
}

/** Items ranked by units sold (ties broken by revenue). */
export function bestSellers(orders: AdminOrder[], limit = 5): BestSeller[] {
  const byItem = new Map<number, BestSeller>()
  for (const o of orders) {
    for (const l of o.items) {
      const s = byItem.get(l.itemId) ?? { itemId: l.itemId, name: l.name, edition: edition(l), units: 0, revenueCents: 0 }
      s.units += l.qty
      s.revenueCents += l.qty * l.priceCents
      byItem.set(l.itemId, s)
    }
  }
  return [...byItem.values()].sort((a, b) => b.units - a.units || b.revenueCents - a.revenueCents).slice(0, limit)
}

export const monthName = (m: MonthTotal, style: 'short' | 'long' = 'long') =>
  new Date(m.year, m.month, 1).toLocaleDateString('en-US', style === 'long' ? { month: 'long', year: 'numeric' } : { month: 'short' })

/**
 * One CSV cell. Quotes when needed, and neutralises spreadsheet formulas: a customer could
 * name themselves "=HYPERLINK(...)", which Excel would otherwise run when the admin opens the file.
 */
function cell(v: string | number): string {
  let s = String(v)
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const dollars = (cents: number) => (cents / 100).toFixed(2)

/** One row per order line, so the file can be pivoted by customer, item or date in a spreadsheet. */
export function salesCsv(orders: AdminOrder[]): string {
  const rows: (string | number)[][] = [
    ['Order', 'Date (UTC)', 'Customer', 'Email', 'Item ID', 'Item', 'Edition', 'Quantity', 'Unit price', 'Line total', 'Order total'],
  ]
  for (const o of orders) {
    for (const l of o.items) {
      rows.push([o.id, o.createdAt, o.customer.name, o.customer.email, l.itemId, l.name, edition(l), l.qty,
        dollars(l.priceCents), dollars(l.priceCents * l.qty), dollars(o.totalCents)])
    }
  }
  return rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

/** Saves text as a file in the browser. The BOM makes Excel read the file as UTF-8 (accents in names). */
export function downloadFile(filename: string, text: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob(['﻿', text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
