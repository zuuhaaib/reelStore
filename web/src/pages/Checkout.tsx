import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, ApiError, money } from '../api.ts'
import { useAuth } from '../auth.tsx'
import { useCart } from '../cart.tsx'
import type { Order } from '../orders.ts'
import '../account.css'

/**
 * Checkout: pick the saved address and card or enter others for this order, review the cart, place the order.
 * A declined card keeps the cart and the form, so "Try again" just resubmits.
 */
export default function Checkout() {
  const { user, loading } = useAuth()
  const { lines, count, totalCents, refresh } = useCart()
  const navigate = useNavigate()
  const [newAddress, setNewAddress] = useState(false)
  const [newCard, setNewCard] = useState(false)
  const [error, setError] = useState<{ status: number; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  if (loading || lines === null) return <p className="muted">Loading…</p>
  if (!user) {
    return (
      <section className="checkout-gate">
        <h1>Checkout</h1>
        <p className="muted">Sign in or create an account to place your order. Your cart comes with you.</p>
        <div className="actions">
          <Link to="/login?next=/checkout" className="button">Sign in</Link>
          <Link to="/register?next=/checkout" className="button secondary">Create account</Link>
        </div>
      </section>
    )
  }
  if (lines.length === 0) return <p className="cart-empty">Your cart is empty. <Link to="/">Browse the catalog</Link></p>

  const useNewAddress = newAddress || !user.address
  const useNewCard = newCard || !user.card
  const short = lines.some((l) => l.qty > l.item.quantity)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const body: Record<string, unknown> = {}
    if (useNewAddress) body.address = { street: f.street, city: f.city, province: f.province, country: f.country, zip: f.zip, phone: f.phone }
    if (useNewCard) body.card = { name: f.cardName, number: f.cardNumber, expiry: f.cardExpiry }
    setBusy(true)
    setError(null)
    try {
      const { order } = await api<{ order: Order }>('/checkout', { body })
      await refresh() // the server emptied the cart
      navigate('/checkout/done', { replace: true, state: { order } })
    } catch (err) {
      setError({ status: err instanceof ApiError ? err.status : 0, text: (err as Error).message })
      if (err instanceof ApiError && err.status === 409) await refresh().catch(() => {}) // show the new stock levels
    } finally {
      setBusy(false)
    }
  }

  const declined = error?.status === 402
  // A section, not a fragment: the sign-in form styles target forms placed directly in <main>.
  return (
    <section>
      <h1>Checkout</h1>
      <form className="cart checkout" onSubmit={onSubmit}>
        <div className="checkout-steps">
          <fieldset>
            <legend>Shipping address</legend>
            {user.address && (
              <Choice
                name="address"
                saved={<>{user.address.street}, {user.address.city}, {user.address.province} {user.address.zip}</>}
                other="Ship somewhere else"
                useOther={newAddress}
                onChange={setNewAddress}
              />
            )}
            {useNewAddress && (
              <>
                <label>Street<input name="street" autoComplete="street-address" required /></label>
                <div className="row">
                  <label>City<input name="city" autoComplete="address-level2" required /></label>
                  <label>Province<input name="province" autoComplete="address-level1" required /></label>
                </div>
                <div className="row">
                  <label>Country<input name="country" autoComplete="country-name" defaultValue="Canada" required /></label>
                  <label>Postal code<input name="zip" autoComplete="postal-code" required /></label>
                </div>
                <label>Phone (optional)<input name="phone" type="tel" autoComplete="tel" /></label>
              </>
            )}
          </fieldset>

          <fieldset>
            <legend>Payment</legend>
            {user.card && (
              <Choice
                name="card"
                saved={<>Card ending <span className="num">{user.card.last4}</span>, expires {user.card.expiry}</>}
                other="Use a different card"
                useOther={newCard}
                onChange={setNewCard}
              />
            )}
            {useNewCard && (
              <>
                <label>Name on card<input name="cardName" autoComplete="cc-name" defaultValue={`${user.firstName} ${user.lastName}`} required /></label>
                <div className="row">
                  <label>Card number<input name="cardNumber" inputMode="numeric" autoComplete="cc-number" required /></label>
                  <label>Expiry (MM/YY)<input name="cardExpiry" placeholder="MM/YY" autoComplete="cc-exp" pattern="(0[1-9]|1[0-2])/\d{2}" required /></label>
                </div>
              </>
            )}
            <p className="hint">Used for this order only. Change your saved details in Account.</p>
          </fieldset>
        </div>

        <aside className="cart-summary">
          <h2 className="summary-title">Order summary</h2>
          <ul className="summary-lines">
            {lines.map(({ item, qty }) => (
              <li key={item.id}>
                <span>{item.name} <span className="muted">· {item.category} × {qty}</span></span>
                <span className="num">{money(qty * item.priceCents)}</span>
              </li>
            ))}
          </ul>
          <p className="total">
            <span>Total</span>
            <span className="num">{money(totalCents)}</span>
          </p>
          {error && (
            <p className="error" role="alert">
              {error.text}
              {declined && ' Check the card details or try again.'}
              {error.status === 409 && <> <Link to="/cart">Update your cart</Link></>}
            </p>
          )}
          {short && !error && <p className="low">Some items have less stock than your cart. <Link to="/cart">Update your cart</Link></p>}
          <button disabled={busy || short}>
            {busy ? 'Placing order…' : declined ? 'Try again' : `Place order · ${count} ${count === 1 ? 'item' : 'items'}`}
          </button>
          <Link to="/cart" className="continue">{declined ? 'Cancel and go back to cart' : 'Back to cart'}</Link>
        </aside>
      </form>
    </section>
  )
}

/** Saved-vs-other radio pair for the address or card. */
function Choice({ name, saved, other, useOther, onChange }: {
  name: string
  saved: ReactNode
  other: string
  useOther: boolean
  onChange: (useOther: boolean) => void
}) {
  return (
    <div className="choices">
      <label className="choice">
        <input type="radio" name={`${name}-choice`} checked={!useOther} onChange={() => onChange(false)} />
        <span>{saved}</span>
      </label>
      <label className="choice">
        <input type="radio" name={`${name}-choice`} checked={useOther} onChange={() => onChange(true)} />
        <span>{other}</span>
      </label>
    </div>
  )
}
