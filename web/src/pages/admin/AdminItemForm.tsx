import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, type Facets, type Item } from '../../api.ts'

/** Add a new item (/admin/items/new) or edit one (/admin/items/:id). Price is typed in dollars and sent as cents. */
export default function AdminItemForm() {
  const { id } = useParams()
  const isNew = id === undefined
  const navigate = useNavigate()
  const [item, setItem] = useState<Item | null>(null)
  const [facets, setFacets] = useState<Facets | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<Facets>('/items/facets').then(setFacets).catch(() => setFacets(null)) // only feeds suggestions
    if (!isNew) {
      api<{ item: Item }>(`/items/${id}`)
        .then((r) => setItem(r.item))
        .catch((e) => setError(e.message))
    }
  }, [id, isNew])

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>
    const body: Record<string, unknown> = {
      name: f.name,
      description: f.description,
      category: f.category,
      brand: f.brand,
      model: f.model,
      genre: f.genre,
      priceCents: Math.round(Number(f.price) * 100),
      quantity: Number(f.quantity),
      imageUrl: f.imageUrl.trim() || null,
      trailerUrl: f.trailerUrl.trim() || null,
    }
    if (!isNew && f.reason?.trim()) body.reason = f.reason.trim()
    setBusy(true)
    setError('')
    try {
      if (isNew) await api('/admin/items', { body })
      else await api(`/admin/items/${id}`, { method: 'PUT', body })
      navigate('/admin/items')
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  if (!isNew && !item) {
    return error ? <p className="error" role="alert">{error}. <Link to="/admin/items">Back to inventory</Link></p> : <p className="muted">Loading…</p>
  }

  const suggest = (key: keyof Facets) => (
    <datalist id={`${key}-list`}>{facets?.[key].map((v) => <option key={v} value={v} />)}</datalist>
  )

  return (
    <>
      <Link to="/admin/items" className="back">← Inventory</Link>
      <form onSubmit={onSubmit} className="form-card item-form">
        <h2 className="section-title">{isNew ? 'Add item' : `Edit ${item!.name}`}</h2>
        <fieldset>
          <legend>Listing</legend>
          <label>Title<input name="name" defaultValue={item?.name} maxLength={200} required /></label>
          <label>Description<textarea name="description" defaultValue={item?.description} maxLength={2000} required /></label>
          <div className="row">
            <label>Format<input name="category" list="categories-list" placeholder="Blu-ray, 4K UHD, DVD, Poster" defaultValue={item?.category} required /></label>
            <label>Genre<input name="genre" list="genres-list" defaultValue={item?.genre} required /></label>
          </div>
          <div className="row">
            <label>Label<input name="brand" list="brands-list" placeholder="Criterion, A24…" defaultValue={item?.brand} required /></label>
            <label>Edition<input name="model" list="models-list" placeholder="Standard, Steelbook…" defaultValue={item?.model ?? 'Standard'} required /></label>
          </div>
          {suggest('categories')}{suggest('genres')}{suggest('brands')}{suggest('models')}
        </fieldset>
        <fieldset>
          <legend>Price and stock</legend>
          <div className="row">
            <label>Price (CAD)<input name="price" type="number" min="0" step="0.01" inputMode="decimal"
              defaultValue={item ? (item.priceCents / 100).toFixed(2) : ''} required /></label>
            <label>In stock<input name="quantity" type="number" min="0" step="1" inputMode="numeric" defaultValue={item?.quantity ?? 0} required /></label>
          </div>
          {!isNew && (
            <label>Reason for a stock change (optional)<input name="reason" placeholder="Admin edit" maxLength={100} /></label>
          )}
          <p className="hint">Every change to stock is recorded in Stock history.</p>
        </fieldset>
        <fieldset>
          <legend>Media</legend>
          <label>Cover image URL (optional)<input name="imageUrl" type="url" placeholder="https://…" defaultValue={item?.imageUrl ?? ''} /></label>
          <p className="hint">Leave empty to use a generated cover with the title.</p>
          <label>Trailer URL (optional)<input name="trailerUrl" type="url" placeholder="https://…" defaultValue={item?.trailerUrl ?? ''} /></label>
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions">
          <button disabled={busy}>{busy ? 'Saving…' : isNew ? 'Add item' : 'Save changes'}</button>
          <Link to="/admin/items" className="muted">Cancel</Link>
        </div>
      </form>
    </>
  )
}
