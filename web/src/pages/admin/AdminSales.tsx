import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, money } from '../../api.ts'
import { edition, formatDate, type AdminOrder } from '../../orders.ts'
import { BestSellersChart, RevenueChart } from './salesCharts.tsx'
import { bestSellers, downloadFile, monthName, revenueByMonth, salesCsv } from './salesReport.ts'

const FIELDS = ['customer', 'item', 'from', 'to'] as const

/**
 * Sales history: every order, filterable by customer, item and date range (filters live in the URL).
 * Above the orders: totals, revenue by month and best sellers for the current filter, plus CSV / PDF export.
 */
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
  const months = orders ? revenueByMonth(orders) : []
  const top = orders ? bestSellers(orders) : []

  // Plain-words description of the filters, used in the printed report and the CSV file name.
  const filterText = FIELDS.filter((f) => params.get(f)).map((f) => `${f}: ${params.get(f)}`).join(', ') || 'all orders'
  const [openedAt] = useState(() => new Date().toISOString().slice(0, 19).replace('T', ' ')) // UTC, like order dates

  function exportCsv() {
    const today = new Date().toISOString().slice(0, 10)
    downloadFile(`reelstore-sales-${today}${query ? '-filtered' : ''}.csv`, salesCsv(orders ?? []))
  }

  return (
    <div className="sales-report">
      <div className="print-only">
        <h1>Reel Store sales report</h1>
        <p>{filterText} · as of {formatDate(openedAt)}</p>
      </div>
      {/* key resets the inputs when the URL changes (e.g. Clear) */}
      <form key={query} className="filters no-print" onSubmit={onSubmit} role="search" aria-label="Filter orders">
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
          <div className="report-head">
            <dl className="stats">
              <div><dt>Orders</dt><dd>{orders.length}</dd></div>
              <div><dt>Revenue</dt><dd>{money(revenue)}</dd></div>
              <div><dt>Units sold</dt><dd>{units}</dd></div>
            </dl>
            {orders.length > 0 && (
              <div className="actions no-print">
                <button type="button" className="secondary" onClick={exportCsv}>Download CSV</button>
                <button type="button" className="secondary" onClick={() => window.print()}>Print / save as PDF</button>
              </div>
            )}
          </div>
          {orders.length > 0 && (
            <>
              <div className="charts">
                <section className="chart-card">
                  <h2 className="section-title">Revenue by month</h2>
                  <RevenueChart months={months} />
                </section>
                <section className="chart-card">
                  <h2 className="section-title">Best sellers <span className="muted">· units sold</span></h2>
                  <BestSellersChart items={top} />
                </section>
              </div>
              <details className="chart-table no-print">
                <summary>Revenue by month as a table</summary>
                <table className="data">
                  <thead><tr><th>Month</th><th className="right">Orders</th><th className="right">Revenue</th></tr></thead>
                  <tbody>
                    {months.map((m) => (
                      <tr key={`${m.year}-${m.month}`}>
                        <td>{monthName(m)}</td>
                        <td className="right num">{m.orders}</td>
                        <td className="right num">{money(m.revenueCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </>
          )}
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
                          <div key={l.itemId}>{l.name} ({edition(l)}) × {l.qty} <span className="num">@ {money(l.priceCents)}</span></div>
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
    </div>
  )
}
