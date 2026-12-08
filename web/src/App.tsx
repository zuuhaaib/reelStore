import { Link, Route, Routes, useNavigate } from 'react-router-dom'
import { useAuth } from './auth.tsx'
import { useCart } from './cart.tsx'
import Cart from './pages/Cart.tsx'
import Catalog from './pages/Catalog.tsx'
import Checkout from './pages/Checkout.tsx'
import ItemDetail from './pages/ItemDetail.tsx'
import Login from './pages/Login.tsx'
import OrderPlaced from './pages/OrderPlaced.tsx'
import Profile from './pages/Profile.tsx'
import Register from './pages/Register.tsx'
import AdminInventory from './pages/admin/AdminInventory.tsx'
import AdminItemForm from './pages/admin/AdminItemForm.tsx'
import AdminLayout from './pages/admin/AdminLayout.tsx'
import AdminSales from './pages/admin/AdminSales.tsx'
import AdminStockHistory from './pages/admin/AdminStockHistory.tsx'
import AdminUser from './pages/admin/AdminUser.tsx'
import AdminUsers from './pages/admin/AdminUsers.tsx'

export default function App() {
  const { user, loading, logout } = useAuth()
  const { count } = useCart()
  const navigate = useNavigate()

  return (
    <>
      <header>
        <div className="bar">
          <Link to="/" className="brand">
            {/* Mark: a film frame with sprocket holes */}
            <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
              <rect x="1" y="3" width="20" height="16" rx="3" fill="var(--accent)" />
              <rect x="6" y="6" width="10" height="10" rx="1" fill="var(--ground)" />
              {[6, 10, 14].map((y) => <g key={y}><rect x="2.5" y={y} width="2" height="2" fill="var(--ground)" /><rect x="17.5" y={y} width="2" height="2" fill="var(--ground)" /></g>)}
            </svg>
            Reel Store
          </Link>
          <nav className="links">
            <Link to="/cart" aria-label={`Cart, ${count} ${count === 1 ? 'item' : 'items'}`}>
              Cart{count > 0 && <span className="count num">{count}</span>}
            </Link>
            {loading ? null : user ? (
              <>
                <span className="muted">Hi, {user.firstName}</span>
                {user.role === 'admin' && <Link to="/admin">Admin</Link>}
                <Link to="/profile">Account</Link>
                <button className="secondary" onClick={() => logout().then(() => navigate('/'))}>Sign out</button>
              </>
            ) : (
              <>
                <Link to="/login">Sign in</Link>
                <Link to="/register" className="button">Create account</Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main>
        {/* Each feature adds its routes here: /items/:id, /cart, /checkout, /profile, /admin */}
        <Routes>
          <Route path="/" element={<Catalog />} />
          <Route path="/items/:id" element={<ItemDetail />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/checkout/done" element={<OrderPlaced />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminSales />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="users/:id" element={<AdminUser />} />
            <Route path="items" element={<AdminInventory />} />
            <Route path="items/new" element={<AdminItemForm key="new" />} />
            <Route path="items/:id" element={<AdminItemForm />} />
            <Route path="stock-history" element={<AdminStockHistory />} />
          </Route>
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </>
  )
}
