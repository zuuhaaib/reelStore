import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { money } from '../api.ts'
import { useCart, type CartLine } from '../cart.tsx'

/** The cart: change quantities or remove lines; the total updates as soon as each change is saved. */
export default function Cart() {
  const { lines, count, totalCents } = useCart()
  const navigate = useNavigate()
  const short = lines?.some((l) => l.qty > l.item.quantity) ?? false

  return (
    <>
      <div className="title-row">
        <h1>Your cart</h1>
        {lines !== null && lines.length > 0 && (
          <p className="subline">{count} {count === 1 ? 'item' : 'items'}</p>
        )}
      </div>

      {lines === null ? (
        <p className="muted cart-empty">Loading your cart…</p>
      ) : lines.length === 0 ? (
        <p className="cart-empty">Your cart is empty. <Link to="/">Browse the catalog</Link></p>
      ) : (
        <div className="cart">
          <ul className="cart-lines">
            {lines.map((l) => <Line key={l.item.id} line={l} />)}
          </ul>
          <aside className="cart-summary">
            <p className="total">
              <span>Total</span>
              <span className="num">{money(totalCents)}</span>
            </p>
            <p className="muted">Shipping and payment come next, at checkout.</p>
            <button disabled={short} onClick={() => navigate('/checkout')}>Checkout</button>
            <Link to="/" className="continue">Continue shopping</Link>
          </aside>
        </div>
      )}
    </>
  )
}

function Line({ line: { item, qty } }: { line: CartLine }) {
  const { setQty, remove } = useCart()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const short = qty > item.quantity // stock fell after this was added (or the admin changed it)

  async function run(change: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await change()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className="cart-line">
      <Link to={`/items/${item.id}`} className="cover thumb" tabIndex={-1} aria-hidden="true">
        <img src={item.imageUrl ?? ''} alt="" />
      </Link>
      <div className="cart-info">
        <Link to={`/items/${item.id}`} className="name">{item.name}</Link>
        <span className="meta">{item.category} · {item.model} · <span className="num">{money(item.priceCents)}</span> each</span>
        {short && (
          <span className="low">
            {item.quantity === 0 ? 'Sold out now. Remove it to check out.' : `Only ${item.quantity} left. Lower the quantity to check out.`}
          </span>
        )}
        {error && <span className="error" role="alert">{error}</span>}
      </div>
      <div className="stepper" role="group" aria-label={`Quantity of ${item.name}`}>
        <button className="secondary" aria-label="One fewer" disabled={busy || qty <= 1} onClick={() => run(() => setQty(item, qty - 1))}>−</button>
        <span className="num" aria-live="polite">{qty}</span>
        <button className="secondary" aria-label="One more" disabled={busy || qty >= item.quantity} onClick={() => run(() => setQty(item, qty + 1))}>+</button>
      </div>
      <span className="num line-total">{money(qty * item.priceCents)}</span>
      <button className="link remove" disabled={busy} onClick={() => run(() => remove(item.id))}>Remove</button>
    </li>
  )
}
