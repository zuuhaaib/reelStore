import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, money, type Item } from '../api.ts'
import { useCart } from '../cart.tsx'
import { StockNote } from '../stock.tsx'

/** Product page: full details plus how many are left in stock. */
export default function ItemDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  // Result is tagged with the id it belongs to, so a stale result never shows for a different id.
  const [result, setResult] = useState<{ id?: string; item?: Item; error?: string }>({})

  useEffect(() => {
    api<{ item: Item }>(`/items/${id}`)
      .then((r) => setResult({ id, item: r.item }))
      .catch((e) => setResult({ id, error: e.message }))
  }, [id])

  const { item, error } = result.id === id ? result : {}
  if (error) return <p className="error" role="alert">{error}. <Link to="/">Back to catalog</Link></p>
  if (!item) return <p className="muted">Loading…</p>

  return (
    <>
      {/* Back keeps the catalog's filters (they live in the previous URL); opened directly, there's no previous page, so go to the catalog */}
      <button type="button" className="link back" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'))}>← Catalog</button>
      <article className="detail">
        <span className="cover">
          <img src={item.imageUrl ?? ''} alt={`${item.name} cover`} />
          <span className="case">{item.category}</span>
        </span>
        <div className="panel">
          <h1>{item.name}</h1>
          <p className="meta">{item.brand} · {item.model} edition · {item.genre}</p>
          <p className="price-line big">
            <span className="num">{money(item.priceCents)}</span>
            <StockNote quantity={item.quantity} />
          </p>
          <p className="description">{item.description}</p>
          <dl className="well">
            <dt>Format</dt><dd>{item.category}</dd>
            <dt>Edition</dt><dd>{item.model}</dd>
            <dt>Label</dt><dd>{item.brand}</dd>
            <dt>Genre</dt><dd>{item.genre}</dd>
            <dt>In stock</dt><dd className="num">{item.quantity > 0 ? item.quantity : 'Sold out'}</dd>
          </dl>
          <AddToCart item={item} />
        </div>
      </article>
    </>
  )
}

/** Add-to-cart button with its own result line: "Added · 2 in your cart" or the stock error. */
function AddToCart({ item }: { item: Item }) {
  const { lines, add } = useCart()
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const inCart = lines?.find((l) => l.item.id === item.id)?.qty ?? 0

  async function onAdd() {
    setBusy(true)
    try {
      await add(item)
      setStatus({ ok: true, text: `Added · ${inCart + 1} in your cart` })
    } catch (e) {
      setStatus({ ok: false, text: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  if (item.quantity === 0) return <p className="buy"><button disabled>Sold out</button></p>
  return (
    <div className="buy">
      <button onClick={onAdd} disabled={busy || lines === null}>Add to cart</button>
      <p role="status" className={status && !status.ok ? 'error' : 'muted'}>
        {status?.text}
        {status?.ok && <> · <Link to="/cart">View cart</Link></>}
      </p>
    </div>
  )
}
