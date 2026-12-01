import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, money, type Item } from '../../api.ts'
import { LOW_STOCK } from '../../stock.tsx'

/** Every item with its stock. Edit an item to change price or restock it; changes to stock are logged. */
export default function AdminInventory() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [lowOnly, setLowOnly] = useState(false)

  useEffect(() => {
    api<{ items: Item[] }>('/items')
      .then((r) => setItems(r.items))
      .catch((e) => setError(e.message))
  }, [])

  const needle = q.trim().toLowerCase()
  const shown = items?.filter(
    (i) =>
      (!lowOnly || i.quantity <= LOW_STOCK) &&
      (!needle || `${i.name} ${i.category} ${i.brand} ${i.model}`.toLowerCase().includes(needle)),
  )
  const lowCount = items?.filter((i) => i.quantity <= LOW_STOCK).length ?? 0
  const units = items?.reduce((n, i) => n + i.quantity, 0) ?? 0

  return (
    <>
      {items && (
        <dl className="stats">
          <div><dt>Items</dt><dd className="num">{items.length}</dd></div>
          <div><dt>Units in stock</dt><dd className="num">{units}</dd></div>
          <div><dt>Low or sold out</dt><dd className="num">{lowCount > 0 ? <span className="low">{lowCount}</span> : 0}</dd></div>
        </dl>
      )}
      <div className="filters">
        <label>Search<input type="search" placeholder="Title, format, label" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <button type="button" className="secondary" aria-pressed={lowOnly} onClick={() => setLowOnly((v) => !v)}>
          {lowOnly ? 'Showing low stock' : 'Low stock only'}
        </button>
        <span className="spacer" />
        <Link to="/admin/items/new" className="button">Add item</Link>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {shown === undefined && !error ? (
        <p className="muted">Loading…</p>
      ) : shown?.length === 0 ? (
        <p className="empty">No items match.</p>
      ) : shown && (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr><th /><th>Title</th><th>Format</th><th>Edition</th><th>Label</th><th className="right">Price</th><th className="right">Stock</th><th /></tr>
            </thead>
            <tbody>
              {shown.map((i) => (
                <tr key={i.id}>
                  <td><img className="thumb" src={i.imageUrl ?? ''} alt="" loading="lazy" /></td>
                  <td><Link to={`/items/${i.id}`}>{i.name}</Link></td>
                  <td>{i.category}</td>
                  <td>{i.model}</td>
                  <td>{i.brand}</td>
                  <td className="right num">{money(i.priceCents)}</td>
                  <td className="right num">
                    {i.quantity === 0 ? <span className="out">Sold out</span> : i.quantity <= LOW_STOCK ? <span className="low">{i.quantity}</span> : i.quantity}
                  </td>
                  <td className="right"><Link to={`/admin/items/${i.id}`}>Edit</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
