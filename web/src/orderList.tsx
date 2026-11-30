import { money } from './api.ts'
import { edition, formatDate, type Order } from './orders.ts'

const itemCount = (o: Order) => o.items.reduce((n, l) => n + l.qty, 0)

/** Order history as cards: what was bought, where it went, how it was paid. */
export function OrderList({ orders }: { orders: Order[] }) {
  if (orders.length === 0) return <p className="empty">No orders yet.</p>
  return (
    <ul className="orders">
      {orders.map((o) => (
        <li key={o.id} className="order">
          <div className="order-head">
            <span>
              <strong>Order #{o.id}</strong>
              <span className="muted"> · {formatDate(o.createdAt)}</span>
            </span>
            <span className="num"><strong>{money(o.totalCents)}</strong></span>
          </div>
          <ul className="order-lines">
            {o.items.map((l) => (
              <li key={l.itemId}>
                <span>{l.name} <span className="muted">· {edition(l)} × {l.qty}</span></span>
                <span className="num muted">{money(l.priceCents * l.qty)}</span>
              </li>
            ))}
          </ul>
          <p className="order-foot">
            {itemCount(o)} {itemCount(o) === 1 ? 'item' : 'items'} · {o.status.toLowerCase()} with card ending {o.cardLast4} ·
            shipped to {o.shipping.street}, {o.shipping.city}
          </p>
        </li>
      ))}
    </ul>
  )
}
