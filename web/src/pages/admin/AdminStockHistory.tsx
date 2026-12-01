import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, type Item } from '../../api.ts'
import { formatDate, type InventoryEntry } from '../../orders.ts'

/** Every stock change (new items, admin edits, sales), newest first, optionally for one item. */
export default function AdminStockHistory() {
  const [params, setParams] = useSearchParams()
  const [items, setItems] = useState<Item[]>([])
  const [entries, setEntries] = useState<InventoryEntry[] | null>(null)
  const [error, setError] = useState('')
  const item = params.get('item') ?? ''

  useEffect(() => {
    api<{ items: Item[] }>('/items').then((r) => setItems(r.items)).catch(() => setItems([])) // only feeds the dropdown
  }, [])

  useEffect(() => {
    let current = true
    api<{ entries: InventoryEntry[] }>(`/admin/inventory-log${item ? `?item=${encodeURIComponent(item)}` : ''}`)
      .then((r) => {
        if (!current) return
        setEntries(r.entries)
        setError('')
      })
      .catch((e) => current && setError(e.message))
    return () => {
      current = false
    }
  }, [item])

  return (
    <>
      <div className="filters">
        <label>Item
          <select value={item} onChange={(e) => setParams(e.target.value ? { item: e.target.value } : {})}>
            <option value="">All items</option>
            {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.category}, {i.model})</option>)}
          </select>
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {entries === null && !error ? (
        <p className="muted">Loading…</p>
      ) : entries?.length === 0 ? (
        <p className="empty">No stock changes recorded{item ? ' for this item' : ''} yet.</p>
      ) : entries && (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr><th>When</th><th>Item</th><th className="right">Change</th><th>Reason</th></tr>
            </thead>
            <tbody>
              {entries.map((e, n) => (
                <tr key={n}>
                  <td className="nowrap">{formatDate(e.createdAt)}</td>
                  <td><Link to={`/admin/items/${e.itemId}`}>{e.itemName}</Link></td>
                  <td className="right num">{e.change > 0 ? `+${e.change}` : `−${Math.abs(e.change)}`}</td>
                  <td>{e.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
