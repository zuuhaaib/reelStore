import { Navigate, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../auth.tsx'
import '../../account.css'

/** Shell for /admin/*: admin-only guard plus the section tabs. The server checks the role too; this just avoids a broken page. */
export default function AdminLayout() {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <p className="muted">Loading…</p>
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />
  if (user.role !== 'admin') return <p className="error" role="alert">This area is for store admins only.</p>

  return (
    <>
      <div className="page-head">
        <h1>Store admin</h1>
      </div>
      <nav className="tabs admin-tabs" aria-label="Admin sections">
        <NavLink to="/admin" end>Sales</NavLink>
        <NavLink to="/admin/users">Customers</NavLink>
        <NavLink to="/admin/items">Inventory</NavLink>
        <NavLink to="/admin/stock-history">Stock history</NavLink>
      </nav>
      <div className="admin-body">
        <Outlet />
      </div>
    </>
  )
}
