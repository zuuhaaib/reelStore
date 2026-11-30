import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, money } from '../../api.ts'
import { formatDate, type AdminOrder } from '../../orders.ts'

const FIELDS = ['customer', 'item', 'from', 'to'] as const

/** Sales history: every order, filterable by customer, item and date range. Filters live in the URL. */
export default function AdminSales() {
  const [params, setParams] = useSearchParams()
  const [orders, setOrders] = useState<AdminOrder[] | null>(null)
  const [error, setError] = useState('')

  const query = params.toString()
  useEffect(() => {
    let current = true // ignore a response that arrives after the filters changed again
    api<{ orders: AdminOrder[] }>(`/admin/orders${query ? `?${query}` : ''}`)
      .then((r) => {
        if (!current) return
        setOrders(r.orders)
        setError('')
      })
      .catch((e) => current && setError(e.message))
    return () => {
      current = false
    }
  }, [query])

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const next = new URLSearchParams()
    for (const f of FIELDS) {
      const v = String(form.get(f) ?? '').trim()
      if (v) next.set(f, v)
    }
    setParams(next)
  }

  const revenue = orders?.reduce((sum, o) => sum + o.totalCents, 0) ?? 0
  const units = orders?.reduce((sum, o) => sum + o.items.reduce((n, l) => n + l.qty, 0), 0) ?? 0

  return (
    <>
      {/* key resets the inputs when the URL changes (e.g. Clear) */}
      <form key={query} className="filters" onSubmit={onSubmit} role="search" aria-label="Filter orders">
        <label>Customer<input name="customer" placeholder="Name or email" defaultValue={params.get('customer') ?? ''} /></label>
        <label>Item<input name="item" placeholder="Title or item id" defaultValue={params.get('item') ?? ''} /></label>
        <label>From<input name="from" type="date" defaultValue={params.get('from') ?? ''} /></label>
        <label>To<input name="to" type="date" defaultValue={params.get('to') ?? ''} /></label>
        <button className="secondary">Filter</button>
        {query && <button type="button" className="link" onClick={() => setParams({})}>Clear</button>}
      </form>

      {error && <p className="error" role="alert">{error}</p>}
      {orders === null && !error ? (
        <p className="muted">Loading…</p>
      ) : orders && (
        <>
          <dl className="stats">
            <div><dt>Orders</dt><dd className="num">{orders.length}</dd></div>
            <div><dt>Revenue</dt><dd className="num">{money(revenue)}</dd></div>
            <div><dt>Units sold</dt><dd className="num">{units}</dd></div>
          </dl>
          {orders.length === 0 ? (
            <p className="empty">No orders match those filters.</p>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th className="right">Total</th></tr>
                </thead>
                <tbody>
                  {orders.map((o) => (
                    <tr key={o.id}>
                      <td className="num">#{o.id}</td>
                      <td className="nowrap">{formatDate(o.createdAt)}</td>
                      <td>
                        <Link to={`/admin/users/${o.customer.id}`}>{o.customer.name}</Link>
                        <div className="meta">{o.customer.email}</div>
                      </td>
                      <td className="lines">
                        {o.items.map((l) => (
                          <div key={l.itemId}>{l.name} × {l.qty} <span className="num">@ {money(l.priceCents)}</span></div>
                        ))}
                      </td>
                      <td className="right num">{money(o.totalCents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  )
}
