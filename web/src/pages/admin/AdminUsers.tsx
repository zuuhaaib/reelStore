import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type User } from '../../api.ts'

/** Customer accounts. Click a name to see their orders and edit their details. */
export default function AdminUsers() {
  const [users, setUsers] = useState<User[] | null>(null)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')

  useEffect(() => {
    api<{ users: User[] }>('/admin/users')
      .then((r) => setUsers(r.users))
      .catch((e) => setError(e.message))
  }, [])

  const needle = q.trim().toLowerCase()
  const shown = users?.filter((u) => !needle || `${u.firstName} ${u.lastName} ${u.email}`.toLowerCase().includes(needle))

  return (
    <>
      <div className="filters">
        <label>Search<input type="search" placeholder="Name or email" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {shown === undefined && !error ? (
        <p className="muted">Loading…</p>
      ) : shown?.length === 0 ? (
        <p className="empty">No accounts match.</p>
      ) : shown && (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr><th>Name</th><th>Email</th><th>Role</th><th>City</th><th>Card</th></tr>
            </thead>
            <tbody>
              {shown.map((u) => (
                <tr key={u.id}>
                  <td><Link to={`/admin/users/${u.id}`}>{u.firstName} {u.lastName}</Link></td>
                  <td>{u.email}</td>
                  <td>{u.role === 'admin' ? <span className="tag">admin</span> : 'customer'}</td>
                  <td>{u.address ? `${u.address.city}, ${u.address.province}` : '—'}</td>
                  <td className="num">{u.card ? `•••• ${u.card.last4}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
