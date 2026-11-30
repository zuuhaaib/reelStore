import { useState, type FormEvent } from 'react'
import type { User } from './api.ts'

/**
 * Edit name, shipping address and card. Used by the customer's own profile page and by admins editing a customer.
 * The saved card is only shown masked; filling in the card fields replaces it, leaving them empty keeps it.
 */
export function ProfileForm({ user, onSave, title }: { user: User; onSave: (body: object) => Promise<User>; title: string }) {
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  // Bumped after each save so the card fields clear (they're uncontrolled inputs).
  const [formKey, setFormKey] = useState(0)

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const body: Record<string, unknown> = {
      firstName: f.firstName,
      lastName: f.lastName,
      address: { street: f.street, city: f.city, province: f.province, country: f.country, zip: f.zip, phone: f.phone },
    }
    if (f.cardNumber || f.cardName || f.cardExpiry) {
      body.card = { name: f.cardName, number: f.cardNumber, expiry: f.cardExpiry }
    }
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      await onSave(body)
      setSaved(true)
      setFormKey((k) => k + 1)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const a = user.address
  return (
    <form key={formKey} onSubmit={onSubmit} className="form-card" onChange={() => setSaved(false)}>
      <h2 className="section-title">{title}</h2>
      <fieldset>
        <legend>Name</legend>
        <div className="row">
          <label>First name<input name="firstName" autoComplete="given-name" defaultValue={user.firstName} required /></label>
          <label>Last name<input name="lastName" autoComplete="family-name" defaultValue={user.lastName} required /></label>
        </div>
        <label>Email<input value={user.email} disabled aria-describedby="email-note" /></label>
        <p id="email-note" className="hint">Email is your sign-in and can't be changed.</p>
      </fieldset>
      <fieldset>
        <legend>Shipping address</legend>
        <label>Street<input name="street" autoComplete="street-address" defaultValue={a?.street} required /></label>
        <div className="row">
          <label>City<input name="city" autoComplete="address-level2" defaultValue={a?.city} required /></label>
          <label>Province<input name="province" autoComplete="address-level1" defaultValue={a?.province} required /></label>
        </div>
        <div className="row">
          <label>Country<input name="country" autoComplete="country-name" defaultValue={a?.country ?? 'Canada'} required /></label>
          <label>Postal code<input name="zip" autoComplete="postal-code" defaultValue={a?.zip} required /></label>
        </div>
        <label>Phone (optional)<input name="phone" type="tel" autoComplete="tel" defaultValue={a?.phone ?? ''} /></label>
      </fieldset>
      <fieldset>
        <legend>Credit card</legend>
        <p className="hint">
          {user.card
            ? <>Saved: card ending <span className="num">{user.card.last4}</span>, expires {user.card.expiry}. Fill in below only to replace it.</>
            : 'No card saved. Add one below.'}
        </p>
        <label>Name on card<input name="cardName" autoComplete="cc-name" /></label>
        <div className="row">
          <label>Card number<input name="cardNumber" inputMode="numeric" autoComplete="cc-number" /></label>
          <label>Expiry (MM/YY)<input name="cardExpiry" placeholder="MM/YY" autoComplete="cc-exp" pattern="(0[1-9]|1[0-2])/\d{2}" /></label>
        </div>
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        {saved && <span className="muted" role="status">Saved.</span>}
      </div>
    </form>
  )
}
