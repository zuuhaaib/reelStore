import { Link, useLocation } from 'react-router-dom'
import { OrderList } from '../orderList.tsx'
import type { Order } from '../orders.ts'
import '../account.css'

/** Shown after a paid checkout. The order comes from the checkout response; a reload loses it, so point to Account. */
export default function OrderPlaced() {
  const order = (useLocation().state as { order?: Order } | null)?.order
  if (!order) return <p>Your orders are listed in <Link to="/profile">Account</Link>.</p>
  return (
    <section className="placed">
      <h1>Thanks, your order is placed</h1>
      <p className="muted">Order #{order.id} is paid and on its way. You can find it any time in <Link to="/profile">Account</Link>.</p>
      <OrderList orders={[order]} />
      <Link to="/" className="button">Keep shopping</Link>
    </section>
  )
}
