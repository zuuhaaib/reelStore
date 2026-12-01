import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { api, type User } from '../api.ts'
import { useAuth } from '../auth.tsx'
import { OrderList } from '../orderList.tsx'
import type { Order } from '../orders.ts'
import { ProfileForm } from '../profileForm.tsx'
import '../account.css'

/** The signed-in customer's account: edit details on the left, order history on the right. */
export default function Profile() {
  const { user, loading, setUser } = useAuth()
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [error, setError] = useState('')

  // Reload when the account changes, not on every profile edit.
  const userId = user?.id
  useEffect(() => {
    if (userId === undefined) return
    api<{ orders: Order[] }>('/me/orders')
      .then((r) => setOrders(r.orders))
      .catch((e) => setError(e.message))
  }, [userId])

  if (loading) return <p className="muted">Loading…</p>
  if (!user) return <Navigate to="/login?next=/profile" replace />

  async function save(body: object) {
    const { user: updated } = await api<{ user: User }>('/me', { method: 'PUT', body })
    setUser(updated) // header greeting picks up a new first name
    return updated
  }

  return (
    <>
      <div className="page-head">
        <h1>Your account</h1>
        <p className="subline">{user.email}</p>
      </div>
      <div className="account">
        <ProfileForm user={user} onSave={save} title="Details" />
        <section>
          <h2 className="section-title">Order history</h2>
          {error && <p className="error" role="alert">Couldn't load your orders: {error}</p>}
          {orders === null && !error ? <p className="muted">Loading…</p> : orders && <OrderList orders={orders} />}
        </section>
      </div>
    </>
  )
}
