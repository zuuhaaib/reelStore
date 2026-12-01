import { useEffect, useRef, useState } from 'react'
import { money } from '../../api.ts'
import { monthName, type BestSeller, type MonthTotal } from './salesReport.ts'

// One neutral series color: the site's only hue (amber) is reserved for stock marks.
// Bars lighten to white on hover/focus. Text stays in text colors, never the bar color.

// The SVG is drawn at its real pixel width (measured), so text stays 11px on a phone instead of shrinking.
const H = 220
const M = { top: 22, right: 8, bottom: 40, left: 52 }
const PH = H - M.top - M.bottom

/** A round axis maximum and step (1, 2, 2.5, 5 × 10^k) giving about 4 gridlines. */
function niceScale(maxDollars: number): { max: number; step: number } {
  if (maxDollars <= 0) return { max: 100, step: 25 }
  const rough = maxDollars / 4
  const pow = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough)!
  return { max: Math.ceil(maxDollars / step) * step, step }
}

const tick = (d: number) => (d >= 10_000 ? `$${d / 1000}K` : `$${d.toLocaleString('en-US')}`)

/** Column path: square at the baseline, 4px rounded top. */
function column(x: number, y: number, w: number, h: number): string {
  const r = Math.min(4, h, w / 2)
  return `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + w - r} Q${x + w},${y} ${x + w},${y + r} V${y + h} Z`
}

/** Monthly revenue as columns, with a hover/focus tooltip per month. */
export function RevenueChart({ months }: { months: MonthTotal[] }) {
  const [active, setActive] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(560)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const PW = W - M.left - M.right
  const scale = niceScale(Math.max(...months.map((m) => m.revenueCents)) / 100)
  const y = (cents: number) => M.top + PH - (cents / 100 / scale.max) * PH
  const band = PW / months.length
  const barW = Math.min(24, band * 0.6)
  const ticks = Array.from({ length: Math.round(scale.max / scale.step) + 1 }, (_, i) => i * scale.step)

  // Label selectively: the best month and the latest month, not every column.
  const best = months.reduce((b, m, i) => (m.revenueCents > months[b].revenueCents ? i : b), 0)
  const labelled = new Set(band >= 44 ? [best, months.length - 1] : [best]) // fewer labels when columns are narrow

  const a = active === null ? null : months[active]
  return (
    <div className="chart" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="group" aria-label="Revenue by month">
        {ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={M.left} x2={W - M.right} y1={y(t * 100)} y2={y(t * 100)} />
            <text className="axis" x={M.left - 8} y={y(t * 100)} dy="0.32em" textAnchor="end">{tick(t)}</text>
          </g>
        ))}
        {months.map((m, i) => {
          const cx = M.left + band * i + band / 2
          const top = y(m.revenueCents)
          const showYear = i === 0 || m.month === 0
          return (
            <g
              key={`${m.year}-${m.month}`}
              className={`col${active === i ? ' on' : ''}`}
              tabIndex={0}
              role="img"
              aria-label={`${monthName(m)}: ${money(m.revenueCents)} from ${m.orders} ${m.orders === 1 ? 'order' : 'orders'}`}
              onPointerEnter={() => setActive(i)}
              onPointerLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            >
              {/* hit target: the whole band, bigger than the bar */}
              <rect className="hit" x={M.left + band * i} y={M.top} width={band} height={PH} />
              {m.revenueCents > 0 && <path className="bar" d={column(cx - barW / 2, top, barW, M.top + PH - top)} />}
              {labelled.has(i) && m.revenueCents > 0 && (
                <text className="cap" x={cx} y={top - 6} textAnchor="middle">{money(m.revenueCents)}</text>
              )}
              <text className="axis" x={cx} y={H - M.bottom + 16} textAnchor="middle">{monthName(m, 'short')}</text>
              {showYear && <text className="axis faint" x={cx} y={H - M.bottom + 30} textAnchor="middle">{m.year}</text>}
            </g>
          )
        })}
        <line className="baseline" x1={M.left} x2={W - M.right} y1={M.top + PH} y2={M.top + PH} />
      </svg>
      {a && (
        <div
          className="tip"
          role="status"
          style={{ left: `${((M.left + band * active! + band / 2) / W) * 100}%`, top: `${((y(a.revenueCents) - 8) / H) * 100}%` }}
        >
          <strong>{money(a.revenueCents)}</strong>
          <span>{monthName(a)} · {a.orders} {a.orders === 1 ? 'order' : 'orders'}</span>
        </div>
      )}
    </div>
  )
}

/** Top items by units sold: horizontal bars with the value at the tip. */
export function BestSellersChart({ items }: { items: BestSeller[] }) {
  const max = Math.max(...items.map((i) => i.units))
  return (
    <ol className="hbars">
      {items.map((s) => (
        <li key={s.itemId} title={`${s.name} (${s.edition}): ${s.units} sold, ${money(s.revenueCents)}`}>
          <span className="hname">{s.name} <span className="faint">· {s.edition}</span></span>
          <span className="hrev num">{money(s.revenueCents)}</span>
          <span className="htrack">
            <span className="hbar" style={{ width: `calc((100% - 40px) * ${s.units / max})` }} />
            <span className="hval num">{s.units}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}
