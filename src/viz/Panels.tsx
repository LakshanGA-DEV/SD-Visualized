// Draws every kind of picture the engine can describe.
import { Component, memo, useId, type CSSProperties, type ReactNode } from 'react'
import type { ArrayPanel, BitsPanel, BucketsPanel, ChartPanel, GraphPanel, GridPanel, HBarPanel, LanesPanel, LinkedPanel, MapPanel, Panel, PlanePanel, SeqPanel, StatPanel, SystemPanel, TablePanel, TextPanel, Tone, TreePanel } from '../engine/types'
import { iconFor, SysIcon } from './sysicons'
import { useWidth } from './useWidth'

const col = (t: Tone | undefined, d = 'var(--edge)') => (t ? `var(--t-${t})` : d)
const cls = (t: Tone | undefined) => (t ? ` t-${t}` : '')
const nice = (v: number) => (Math.abs(v) >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e4 ? `${+(v / 1e3).toFixed(1)}k` : String(+v.toFixed(Math.abs(v) < 1 ? 3 : 2)))
const More = ({ n }: { n: number }) => (n > 0 ? <p className="more">and {n} more</p> : null)

function Cells({ p }: { p: ArrayPanel }) {
  const n = p.cells.length, wide = p.cells.some(c => c.t.length > 4), ghost = p.ptrs.filter(q => q.i === n)
  if (!n && !ghost.length) return <p className="empty">empty</p>
  return (
    <div className={`cells${wide ? ' wide' : ''}${n > 16 ? ' many' : ''}`} role="img" aria-label={`${p.title}: ${p.cells.map(c => c.t || 'empty').join(', ')}. ${p.ptrs.map(q => `${q.label} at ${q.i}`).join(', ')}`}>
      {p.cells.map((c, i) => { const at = p.ptrs.filter(q => q.i === i); return <div key={i} className={`cell${cls(c.tone)}${at.length ? ' at' : ''}`}><i>{i}</i><b>{c.t}</b><span>{at.map(q => <em key={q.label}>{q.label}</em>)}</span></div> })}
      {ghost.length > 0 && <div className="cell ghost"><i>{n}</i><b>end</b><span>{ghost.map(q => <em key={q.label}>{q.label}</em>)}</span></div>}
    </div>
  )
}
function Bars({ p }: { p: ArrayPanel }) {
  const vs = p.cells.map(c => c.v ?? 0), hi = Math.max(1e-9, ...vs), lo = Math.min(0, ...vs)
  return <div className="bars" role="img" aria-label={`${p.title}: ${vs.join(', ')}. ${p.ptrs.map(q => `${q.label} at ${q.i}`).join(', ')}`}>{p.cells.map((c, i) => { const at = p.ptrs.filter(q => q.i === i); return <div key={i} className={`bar${cls(c.tone)}${at.length ? ' at' : ''}`}><b>{c.t}</b><u style={{ height: `${8 + (92 * (vs[i] - lo)) / (hi - lo || 1)}%` }} /><span>{at.map(q => <em key={q.label}>{q.label}</em>)}</span></div> })}</div>
}
const Queue = ({ p }: { p: ArrayPanel }) => (p.cells.length ? <div className="queue" role="img" aria-label={`${p.title}: ${p.cells.map(c => c.t).join(', ')}`}><small>front</small>{p.cells.map((c, i) => <b key={i} className={`box${cls(c.tone)}`}>{c.t}</b>)}<small>back</small></div> : <p className="empty">empty</p>)
const Stack = ({ p }: { p: ArrayPanel }) => (p.cells.length ? <div className="stackv" role="img" aria-label={`${p.title}, top first: ${p.cells.map(c => c.t).reverse().join(', ')}`}>{p.cells.map((c, i) => <b key={i} className={`box${cls(c.tone)}${i === p.cells.length - 1 ? ' is-top' : ''}`}>{c.t}{i === p.cells.length - 1 && <small>top</small>}</b>).reverse()}</div> : <p className="empty">empty</p>)

function Grid({ p }: { p: GridPanel }) {
  return (
    <div className="scroll"><table className={`gridt${p.cols.length > 9 ? ' small' : ''}`} aria-label={p.title}>
      <thead><tr><td aria-label="row" />{p.cols.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
      <tbody>{p.cells.map((r, i) => <tr key={i}><th scope="row">{p.rows[i]}</th>{r.map((c, j) => <td key={j} className={`g${cls(c.tone)}`}>{c.t}</td>)}</tr>)}</tbody>
    </table></div>
  )
}
const MapV = ({ p }: { p: MapPanel }) => (p.entries.length ? <div className="mapv">{p.entries.map(e => <div key={e.k} className={`pair${cls(e.tone)}`}><b>{e.k}</b>{e.v !== '' && <span>{e.v}</span>}</div>)}<More n={p.hidden} /></div> : <p className="empty">empty</p>)
const Buckets = ({ p }: { p: BucketsPanel }) => <div className="buckets">{p.rows.map((r, i) => <div key={i} className={`bucket${cls(r.tone)}`}><i>{i}</i>{r.items.length ? r.items.map((x, j) => <span key={j}>{j > 0 && <small aria-hidden="true">→</small>}<b className="box">{x}</b></span>) : <small className="none">–</small>}</div>)}</div>

function Linked({ p }: { p: LinkedPanel }) {
  const rows = Math.max(-1, ...p.nodes.map(n => n.row)) + 1, by = new Map(p.nodes.map(n => [n.id, n]))
  return (
    <div className="linked" role="img" aria-label={`${p.title}: ${p.nodes.map(n => n.t).join(' to ')}`}>
      {Array.from({ length: rows }, (_, r) => { const ns = p.nodes.filter(n => n.row === r); return <div key={r} className="chain">{ns.map((n, i) => { const t = n.next === null ? null : by.get(n.next), straight = t && ns[i + 1]?.id === t.id, back = p.doubly && n.next !== null && by.get(n.next)?.prev === n.id; return (
        <div key={n.id} className={`lnode${cls(n.tone)}`}><span className="tags">{n.ptrs.map(x => <em key={x}>{x}</em>)}</span><b className="box">{n.t}</b><small aria-hidden="true">{straight ? (back ? '⇄' : '→') : t ? <span className="loop">↩ {t.t}</span> : '→ None'}</small></div>) })}</div> })}
      {p.loose.length > 0 && <p className="more">{p.loose.join(', ')} = None</p>}
    </div>
  )
}

function Tree({ p }: { p: TreePanel }) {
  const long = Math.max(...p.nodes.map(n => Math.max(n.t.length, (n.sub?.length ?? 0) * 0.8))), bw = Math.max(34, Math.min(120, long * 8.2 + 16)), sub = p.nodes.some(n => n.sub), gx = bw + 12, gy = sub ? 82 : 58, bh = 30, W = Math.max(p.w * gx, 160), H = p.h * gy + 4, by = new Map(p.nodes.map(n => [n.id, n])), X = (x: number) => x * gx + gx / 2 + (W - p.w * gx) / 2, Y = (y: number) => y * gy + 18
  return (
    <div className="scroll center"><svg viewBox={`0 0 ${W} ${H}`} style={{ width: Math.min(W * 1.25, 900), maxHeight: 340, minWidth: Math.min(W, 300) }} role="img" aria-label={`${p.title}: ${p.nodes.map(n => n.t + (n.sub ? ` (${n.sub})` : '')).join(', ')}`}>
      {p.nodes.map(n => { const a = n.parent ? by.get(n.parent) : null; if (!a) return null; const mx = (X(a.x) + X(n.x)) / 2, my = (Y(a.y) + Y(n.y)) / 2; return <g key={`e${n.id}`}><path d={`M${X(a.x)},${Y(a.y) + bh / 2 + (a.sub ? 17 : 0)}C${X(a.x)},${my} ${X(n.x)},${my} ${X(n.x)},${Y(n.y) - bh / 2}`} fill="none" stroke={n.tone === 'cur' || n.tone === 'a' ? col(n.tone) : 'var(--edge)'} strokeWidth={1.8} />{n.edge && n.edge !== n.t && <text x={mx + 8} y={my + 4} className="lab">{n.edge}</text>}</g> })}
      {p.nodes.map(n => <g key={n.id} className={`node${cls(n.tone)}`}><rect x={X(n.x) - bw / 2} y={Y(n.y) - bh / 2} width={bw} height={bh} rx={bh / 2} /><text x={X(n.x)} y={Y(n.y) + 5} textAnchor="middle">{n.t}</text>{n.sub && <text x={X(n.x)} y={Y(n.y) + bh / 2 + 13} textAnchor="middle" className="lab">{n.sub}</text>}</g>)}
    </svg><More n={p.hidden} /></div>
  )
}

function Graph({ p }: { p: GraphPanel }) {
  const [ref, cw] = useWidth<HTMLDivElement>(560), id = useId(), W = Math.max(260, Math.min(cw, 720)), sub = p.nodes.some(n => n.sub !== undefined), H = Math.max(190, Math.min(340, W * 0.52)), long = Math.max(...p.nodes.map(n => n.id.length)), rx = Math.max(19, long * 4.6 + 8), ry = 18
  const X = (x: number) => rx + 8 + x * (W - 2 * rx - 16), Y = (y: number) => ry + 6 + y * (H - 2 * ry - (sub ? 28 : 12)), by = new Map(p.nodes.map(n => [n.id, n]))
  return (
    <div ref={ref}><svg viewBox={`0 0 ${W} ${H}`} style={{ width: W, maxWidth: '100%', display: 'block', margin: '0 auto' }} role="img" aria-label={`${p.title}. ${p.nodes.map(n => n.id + (n.sub ? ` ${n.sub}` : '')).join(', ')}. ${p.edges.length} edges`}>
      <defs>{(['cur', 'done', 'a', 'none'] as const).map(t => <marker key={t} id={`${id}${t}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,1L10,5L0,9z" fill={t === 'none' ? 'var(--edge)' : `var(--t-${t})`} /></marker>)}</defs>
      {p.edges.map(e => {
        const a = by.get(e.a), b = by.get(e.b)
        if (!a || !b) return null
        const twin = p.directed && p.edges.some(o => o.a === e.b && o.b === e.a), x1 = X(a.x), y1 = Y(a.y), x2 = X(b.x), y2 = Y(b.y), d = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / d, uy = (y2 - y1) / d, off = twin ? 7 : 0, reach = 1 / Math.sqrt((ux / rx) ** 2 + (uy / ry) ** 2)
        const sx = x1 + ux * reach - uy * off, sy = y1 + uy * reach + ux * off, tx = x2 - ux * (reach + (p.directed ? 2 : 0)) - uy * off, ty = y2 - uy * (reach + (p.directed ? 2 : 0)) + ux * off, wide = e.tone && e.tone !== 'dim'
        return <g key={`${e.a}>${e.b}`}><line x1={sx} y1={sy} x2={tx} y2={ty} stroke={col(e.tone)} strokeWidth={wide ? 3.2 : 1.7} markerEnd={p.directed ? `url(#${id}${e.tone === 'cur' || e.tone === 'done' || e.tone === 'a' ? e.tone : 'none'})` : undefined} />{e.w !== undefined && <text x={(sx + tx) / 2 - uy * 11} y={(sy + ty) / 2 + ux * 11 + 4} textAnchor="middle" className="lab strong">{e.w}</text>}</g>
      })}
      {p.nodes.map(n => <g key={n.id} className={`node${cls(n.tone)}`}><ellipse cx={X(n.x)} cy={Y(n.y)} rx={rx} ry={ry} /><text x={X(n.x)} y={Y(n.y) + 5} textAnchor="middle">{n.id}</text>{n.sub !== undefined && <text x={X(n.x)} y={Y(n.y) + ry + 14} textAnchor="middle" className="lab strong">{n.sub}</text>}</g>)}
    </svg></div>
  )
}

function System({ p }: { p: SystemPanel }) {
  const [ref, cw] = useWidth<HTMLDivElement>(700), id = useId(), tall = cw < Math.max(330, p.layers * 114), BW = 112, BH = 66, W = tall ? Math.max(cw, p.rows * (BW + 14)) : Math.max(320, cw), gx = tall ? W / p.rows : W / p.layers, H = tall ? p.layers * (BH + 42) : Math.max(p.rows * (BH + 34), 130)
  const at = (n: SystemPanel['nodes'][number]) => (tall ? [n.row * gx + gx / 2, n.layer * (BH + 42) + BH / 2 + 8] : [n.layer * gx + gx / 2, (n.row + 0.5) * (H / p.rows)]), bw = tall ? BW : Math.min(BW, gx - 26), by = new Map(p.nodes.map(n => [n.id, n]))
  return (
    <div ref={ref}><svg viewBox={`0 0 ${W} ${H}`} className="sys" style={{ width: '100%', display: 'block' }} role="img" aria-label={`${p.title}: ${p.nodes.map(n => n.id + (n.badge ? ` (${n.badge})` : '') + (n.tone === 'bad' ? ', failed' : n.tone === 'cur' ? ', active' : '')).join('; ')}`}>
      <defs>{(['cur', 'bad', 'done', 'none'] as const).map(t => <marker key={t} id={`${id}${t}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.500" markerHeight="6.500" orient="auto-start-reverse"><path d="M0,1L10,5L0,9z" fill={t === 'none' ? 'var(--edge)' : `var(--t-${t})`} /></marker>)}</defs>
      {p.edges.map(e => {
        const a = by.get(e.a), b = by.get(e.b)
        if (!a || !b) return null
        const [ax, ay] = at(a), [bx, by2] = at(b)
        let x1 = ax, y1 = ay, x2 = bx, y2 = by2, d: string
        if (tall || a.layer === b.layer) { const s = Math.sign(by2 - ay) || 1; if (tall && a.layer === b.layer) { const q = Math.sign(bx - ax) || 1; x1 += (q * bw) / 2; x2 -= (q * bw) / 2 + q * 3; d = `M${x1},${y1}L${x2},${y2}` } else { y1 += (s * BH) / 2; y2 -= (s * BH) / 2 + s * 3; const m = (y1 + y2) / 2; d = `M${x1},${y1}C${x1},${m} ${x2},${m} ${x2},${y2}` } }
        else { const s = Math.sign(bx - ax), far = Math.abs(b.layer - a.layer) > 1 && Math.abs(ay - by2) < 4; x1 += (s * bw) / 2; x2 -= (s * bw) / 2 + s * 3; const m = (x1 + x2) / 2; d = far ? `M${ax},${ay - BH / 2}C${ax},${ay - BH / 2 - 34} ${bx},${by2 - BH / 2 - 34} ${bx},${by2 - BH / 2 - 3}` : `M${x1},${y1}C${m},${y1} ${m},${y2} ${x2},${y2}` }
        const t = e.tone, m = `url(#${id}${t === 'cur' || t === 'bad' || t === 'done' ? t : 'none'})`
        return <g key={`${e.a}>${e.b}`}><path d={d} fill="none" stroke={col(t)} strokeWidth={t && t !== 'dim' ? 3 : 1.6} strokeDasharray={t === 'dim' || t === 'bad' ? '6 5' : undefined} markerEnd={e.back ? undefined : m} markerStart={e.back ? m : undefined} />{t && t !== 'dim' && <circle key={`${t}${e.back}`} r={5.5} className="packet" fill={col(t)} style={{ offsetPath: `path("${d}")`, animationDirection: e.back ? 'reverse' : 'normal' } as CSSProperties} />}</g>
      })}
      {p.nodes.map(n => { const [x, y] = at(n), name = n.id.replace(/_/g, ' '), fs = Math.min(13, (bw - 10) / Math.max(1, name.length * 0.62)); return <g key={n.id} className={`node sysn${cls(n.tone)}`}><rect x={x - bw / 2} y={y - BH / 2} width={bw} height={BH} rx={12} /><g transform={`translate(${x - 10},${y - BH / 2 + 7})`} className="ico"><SysIcon name={iconFor(n.id)} /></g><text x={x} y={y + (n.badge ? 11 : 17)} textAnchor="middle" style={{ fontSize: fs }}>{name}</text>{n.badge && <text x={x} y={y + 26} textAnchor="middle" className="lab strong" style={{ fontSize: Math.min(11.5, (bw - 8) / (n.badge.length * 0.62)) }}>{n.badge}</text>}</g> })}
    </svg></div>
  )
}

const ticks = (lo: number, hi: number, n = 4) => { const span = hi - lo || 1, raw = span / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= raw) ?? raw, out: number[] = []; for (let v = Math.ceil(lo / s) * s; v <= hi + s * 1e-6; v += s) out.push(+v.toPrecision(10)); return out }
export function Chart({ p, dash }: { p: ChartPanel; dash?: string[] }) {
  const [ref, cw] = useWidth<HTMLDivElement>(520), W = Math.max(240, cw), H = Math.max(170, Math.min(280, W * 0.45)), all = p.series.flatMap(s => s.pts)
  if (!all.length) return <p className="empty">no values yet</p>
  const bar = p.type === 'bar', n = p.labels?.length ?? 0, ys = all.map(q => q[1]).concat(p.limit ?? []), y1 = Math.max(...ys, Math.min(...ys) + 1e-9), y0 = Math.min(0, ...ys), xs = all.map(q => q[0]), x0 = Math.min(...xs), x1 = Math.max(...xs, x0 + 1e-9), yt = ticks(y0, y1), L = Math.max(34, ...yt.map(v => nice(v).length * 7.5 + 12)), B = p.x || (bar && n) ? 38 : 24, T = 10, R = 14
  const X = (v: number) => (bar ? L + ((v + 0.5) * (W - L - R)) / n : L + ((v - x0) * (W - L - R)) / (x1 - x0)), Y = (v: number) => H - B - ((v - y0) * (H - B - T)) / (y1 * 1.04 - y0 || 1)
  return (
    <div ref={ref}>
      {(p.series.length > 1 || p.series[0].name) && <div className="legend">{p.series.map((s, i) => <span key={s.name}><i style={{ background: `var(--s${(i % 5) + 1})` }} className={dash?.includes(s.name) ? 'dash' : ''} />{s.name}</span>)}</div>}
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }} role="img" aria-label={`${p.title}. ${p.series.map(s => `${s.name} from ${nice(s.pts[0]?.[1] ?? 0)} to ${nice(s.pts[s.pts.length - 1]?.[1] ?? 0)}`).join('; ')}`}>
        {yt.map(v => <g key={v}><line x1={L} x2={W - R} y1={Y(v)} y2={Y(v)} stroke="var(--gridl)" /><text x={L - 7} y={Y(v) + 4} textAnchor="end" className="lab">{nice(v)}</text></g>)}
        {bar ? p.labels!.map((l, i) => (n <= 14 || i % Math.ceil(n / 14) === 0) && <text key={i} x={X(i)} y={H - B + 15} textAnchor="middle" className="lab">{l}</text>) : ticks(x0, x1, W < 360 ? 3 : 6).map(v => <text key={v} x={X(v)} y={H - B + 15} textAnchor="middle" className="lab">{nice(v)}</text>)}
        {p.x && <text x={(L + W - R) / 2} y={H - 5} textAnchor="middle" className="lab">{p.x}</text>}
        {p.limit !== undefined && <line x1={L} x2={W - R} y1={Y(p.limit)} y2={Y(p.limit)} stroke="var(--t-bad)" strokeDasharray="6 4" strokeWidth={1.6} />}
        {p.series.map((s, i) => bar ? s.pts.map(([x, y]) => { const w = Math.min(38, ((W - L - R) / n) * 0.66); return <rect key={x} x={X(x) - w / 2} y={Math.min(Y(y), Y(0))} width={w} height={Math.max(1, Math.abs(Y(y) - Y(0)))} rx={3} fill="var(--s1)"><title>{`${p.labels![x]}: ${nice(y)}`}</title></rect> }) : <g key={s.name}><polyline points={s.pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')} fill="none" stroke={`var(--s${(i % 5) + 1})`} strokeWidth={2.2} strokeLinejoin="round" strokeDasharray={dash?.includes(s.name) ? '6 5' : undefined} />{s.pts.length <= 26 && !dash?.includes(s.name) && s.pts.map(([x, y]) => <circle key={x} cx={X(x)} cy={Y(y)} r={3.4} fill={`var(--s${(i % 5) + 1})`}><title>{`${s.name ? s.name + ', ' : ''}${nice(x)}: ${nice(y)}`}</title></circle>)}</g>)}
      </svg>
    </div>
  )
}
const HBar = ({ p }: { p: HBarPanel }) => <div className="hbars">{p.items.map(i => <div key={i.label} className={`hb${cls(i.tone)}`}><span>{i.label}</span><div><u style={{ width: `${Math.max(1, Math.min(100, (100 * i.v) / p.max))}%` }} /></div><b>{i.t}</b></div>)}</div>

function Lanes({ p }: { p: LanesPanel }) {
  const [ref, cw] = useWidth<HTMLDivElement>(560), W = Math.max(260, cw), L = Math.min(104, Math.max(30, ...p.lanes.map(l => l.length * 7.2 + 12))), rh = 28, H = p.lanes.length * rh + 24, X = (v: number) => L + (v * (W - L - 12)) / p.end
  return (
    <div ref={ref}><svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }} role="img" aria-label={`${p.title}: ${p.items.map(i => `${p.lanes[i.lane]} ${i.t} ${nice(i.a)} to ${nice(i.b)}`).join('; ')}`}>
      {ticks(0, p.end, W < 380 ? 4 : 8).map(v => <g key={v}><line x1={X(v)} x2={X(v)} y1={0} y2={H - 20} stroke="var(--gridl)" /><text x={X(v)} y={H - 6} textAnchor="middle" className="lab">{nice(v)}</text></g>)}
      {p.lanes.map((l, i) => <text key={l} x={L - 8} y={i * rh + 19} textAnchor="end" className="lab strong">{l}</text>)}
      {p.items.map((i, k) => { const w = Math.max(3, X(i.b) - X(i.a) - 1.5); return <g key={k} className={`lane${cls(i.tone ?? 'b')}`}><rect x={X(i.a)} y={i.lane * rh + 4} width={w} height={rh - 8} rx={4}><title>{`${i.t} ${nice(i.a)} to ${nice(i.b)} ${p.unit}`}</title></rect>{i.t.length * 6.6 + 6 < w && <text x={X(i.a) + w / 2} y={i.lane * rh + 18.500} textAnchor="middle">{i.t}</text>}</g> })}
      {p.now !== undefined && <line x1={X(p.now)} x2={X(p.now)} y1={0} y2={H - 20} stroke="var(--t-cur)" strokeWidth={2} />}
    </svg></div>
  )
}
const Table = ({ p }: { p: TablePanel }) => (p.rows.length ? <div className="scroll"><table className="tbl">{p.cols.some(Boolean) && <thead><tr>{p.cols.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>}<tbody>{p.rows.map((r, i) => <tr key={i} className={p.at.includes(i) ? 'hi' : ''}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table><More n={p.hidden} /></div> : <p className="empty">no rows yet</p>)

function Seq({ p }: { p: SeqPanel }) {
  const [ref, cw] = useWidth<HTMLDivElement>(560), id = useId(), W = Math.max(280, cw), n = p.actors.length, gx = W / Math.max(1, n), rh = 34, H = 34 + p.msgs.length * rh + 8, X = (i: number) => gx * (i + 0.5)
  return (
    <div ref={ref}><svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', display: 'block' }} role="img" aria-label={`${p.title}: ${p.msgs.map(m => `${p.actors[m.a]} to ${p.actors[m.b]}: ${m.t}`).join('; ')}`}>
      <defs>{(['cur', 'bad', 'none'] as const).map(t => <marker key={t} id={`${id}${t}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,1L10,5L0,9z" fill={t === 'none' ? 'var(--t-b)' : `var(--t-${t})`} /></marker>)}</defs>
      {p.actors.map((a, i) => <g key={a} className="node"><line x1={X(i)} x2={X(i)} y1={26} y2={H} stroke="var(--edge)" strokeDasharray="4 5" /><rect x={X(i) - Math.min(gx - 8, a.length * 7.4 + 18) / 2} y={2} width={Math.min(gx - 8, a.length * 7.4 + 18)} height={24} rx={7} /><text x={X(i)} y={18} textAnchor="middle" style={{ fontSize: Math.min(12.5, (gx - 12) / (a.length * 0.6)) }}>{a}</text></g>)}
      {p.msgs.map((m, i) => { const y = 34 + i * rh + 22, s = m.a === m.b ? 0 : Math.sign(m.b - m.a), t = m.tone === 'cur' || m.tone === 'bad' ? m.tone : 'none', c = m.tone ? col(m.tone) : 'var(--t-b)', mid = s ? (X(m.a) + X(m.b)) / 2 : X(m.a), w = m.t.length * 6.3, tx = Math.max(w / 2 + 2, Math.min(W - w / 2 - 2, mid)); return <g key={i}>{s ? <line x1={X(m.a)} x2={X(m.b) - s * 3} y1={y} y2={y} stroke={c} strokeWidth={m.tone === 'cur' ? 2.6 : 1.7} strokeDasharray={m.tone === 'bad' || m.tone === 'dim' ? '5 4' : undefined} markerEnd={`url(#${id}${t})`} /> : <circle cx={X(m.a)} cy={y} r={4.5} fill={c} />}<text x={tx} y={y - 6} textAnchor="middle" className="lab strong halo">{m.t}</text></g> })}
    </svg><More n={p.hidden} /></div>
  )
}
const Stat = ({ p }: { p: StatPanel }) => <div className="stats">{p.items.map(i => <div key={i.label}><span>{i.label}</span><b>{i.t}</b></div>)}</div>
function Plane({ p }: { p: PlanePanel }) {
  const [ref, cw] = useWidth<HTMLDivElement>(480), W = Math.max(240, Math.min(cw, 640)), [x0, y0, x1, y1] = p.box, H = p.circle ? Math.min(400, W * 0.8) : Math.max(200, Math.min(330, W * 0.6)), X = (v: number) => 30 + ((v - x0) * (W - 44)) / (x1 - x0 || 1), Y = (v: number) => H - 22 - ((v - y0) * (H - 34)) / (y1 - y0 || 1)
  return (
    <div ref={ref}><svg viewBox={`0 0 ${W} ${H}`} style={{ width: W, maxWidth: '100%', display: 'block', margin: '0 auto' }} role="img" aria-label={`${p.title}: ${p.pts.length} points`}>
      {ticks(x0, x1, 5).map(v => <g key={`x${v}`}><line x1={X(v)} x2={X(v)} y1={10} y2={H - 22} stroke="var(--gridl)" /><text x={X(v)} y={H - 7} textAnchor="middle" className="lab">{nice(v)}</text></g>)}
      {ticks(y0, y1, 5).map(v => <g key={`y${v}`}><line x1={30} x2={W - 14} y1={Y(v)} y2={Y(v)} stroke="var(--gridl)" /><text x={24} y={Y(v) + 4} textAnchor="end" className="lab">{nice(v)}</text></g>)}
      {p.circle && <ellipse cx={X(p.circle[0])} cy={Y(p.circle[1])} rx={X(p.circle[0] + p.circle[2]) - X(p.circle[0])} ry={Y(p.circle[1]) - Y(p.circle[1] + p.circle[2])} fill="none" stroke="var(--t-a)" strokeWidth={1.6} strokeDasharray="5 5" />}
      {p.lines.map((l, i) => <line key={i} x1={X(l.a[0])} y1={Y(l.a[1])} x2={X(l.b[0])} y2={Y(l.b[1])} stroke={col(l.tone, 'var(--t-a)')} strokeWidth={1.5} opacity={0.7} />)}
      {p.pts.map((q, i) => <g key={i} className={`node${cls(q.tone)}`}><circle cx={X(q.x)} cy={Y(q.y)} r={q.tone === 'cur' ? 9 : 6.5} />{q.t && <text x={X(q.x)} y={Y(q.y) - 12} textAnchor="middle" className="lab strong">{q.t}</text>}</g>)}
    </svg></div>
  )
}
const Text = ({ p }: { p: TextPanel }) => <pre className="ptext">{p.lines.map((l, i) => <span key={i} className={i === p.at ? 'hi' : ''}>{l || ' '}{'\n'}</span>)}</pre>
const Bits = ({ p }: { p: BitsPanel }) => <div className="bits">{p.rows.map(r => <div key={r.label}><span>{r.label}</span><p role="img" aria-label={`${r.label} is ${r.dec}, in binary ${r.bits}`}>{[...r.bits].map((b, i) => <b key={i} className={b === '1' ? 'on' : ''}>{b}</b>)}</p><i>{r.dec}</i></div>)}</div>

/** One broken picture shows a message. The rest of the page keeps working. */
class Guard extends Component<{ children: ReactNode }, { bad: boolean }> { state = { bad: false }; static getDerivedStateFromError() { return { bad: true } } render() { return this.state.bad ? <p className="empty">This picture could not be drawn. The note and the variables are still right.</p> : this.props.children } }
function draw(p: Panel): ReactNode {
  switch (p.kind) {
    case 'array': return <Cells p={p} />
    case 'bars': return <Bars p={p} />
    case 'queue': return <Queue p={p} />
    case 'stack': return <Stack p={p} />
    case 'grid': return <Grid p={p} />
    case 'map': return <MapV p={p} />
    case 'buckets': return <Buckets p={p} />
    case 'linked': return <Linked p={p} />
    case 'tree': return <Tree p={p} />
    case 'graph': return <Graph p={p} />
    case 'system': return <System p={p} />
    case 'chart': return <Chart p={p} />
    case 'hbar': return <HBar p={p} />
    case 'lanes': return <Lanes p={p} />
    case 'table': return <Table p={p} />
    case 'seq': return <Seq p={p} />
    case 'stat': return <Stat p={p} />
    case 'plane': return <Plane p={p} />
    case 'text': return <Text p={p} />
    case 'bits': return <Bits p={p} />
  }
}
/** Pictures that need the whole width of the stage. */
const roomy = (p: Panel) => p.kind === 'stat' || p.kind === 'system' || p.kind === 'seq' || (p.kind === 'table' && Math.max(p.cols.length, ...p.rows.map(r => r.length)) > 3) || (p.kind === 'array' && (p.cells.length > 12 || p.cells.reduce((n, c) => n + c.t.length, 0) > 28)) || (p.kind === 'text' && p.lines.some(l => l.length > 44))
export const PanelView = memo(({ p }: { p: Panel }) => <figure className={`panel k-${p.kind}${roomy(p) ? ' wide' : ''}`}>{p.title && <figcaption>{p.title}</figcaption>}<Guard>{draw(p)}</Guard>{'hidden' in p && (p.kind === 'array' || p.kind === 'bars') && <More n={p.hidden} />}</figure>)
