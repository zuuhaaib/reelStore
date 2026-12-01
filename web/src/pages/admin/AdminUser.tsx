import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, type User } from '../../api.ts'
import { useAuth } from '../../auth.tsx'
import { OrderList } from '../../orderList.tsx'
import type { Order } from '../../orders.ts'
import { ProfileForm } from '../../profileForm.tsx'

/** One customer: edit their details, see their purchase history. */
export default function AdminUser() {
  const { id } = useParams()
  const auth = useAuth()
  // Tagged with the id it belongs to, so a stale result never shows for a different customer.
  const [result, setResult] = useState<{ id?: string; user?: User; orders?: Order[]; error?: string }>({})

  useEffect(() => {
    api<{ user: User; orders: Order[] }>(`/admin/users/${id}`)
      .then((r) => setResult({ id, ...r }))
      .catch((e) => setResult({ id, error: e.message }))
  }, [id])

  const { user, orders, error } = result.id === id ? result : {}
  if (error) return <p className="error" role="alert">{error}. <Link to="/admin/users">Back to customers</Link></p>
  if (!user || !orders) return <p className="muted">Loading…</p>

  async function save(body: object) {
    const { user: updated } = await api<{ user: User }>(`/admin/users/${id}`, { method: 'PUT', body })
    setResult((r) => ({ ...r, user: updated }))
    if (updated.id === auth.user?.id) auth.setUser(updated) // admin edited their own account
    return updated
  }

  return (
    <>
      <Link to="/admin/users" className="back">← Customers</Link>
      <div className="page-head">
        <h1>{user.firstName} {user.lastName}</h1>
        <p className="subline">{user.email}{user.role === 'admin' && <> · <span className="tag">admin</span></>}</p>
      </div>
      <div className="account">
        <ProfileForm key={user.id} user={user} onSave={save} title="Customer details" />
        <section>
          <h2 className="section-title">Purchase history</h2>
          <OrderList orders={orders} />
        </section>
      </div>
    </>
  )
}
