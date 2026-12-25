// Small building blocks of the dashboard: mark, tiles, badges and charts.
import { useId, type ReactNode } from 'react'
import { useWidth } from '../viz/useWidth'
import { Icon, type IconName } from './icons'

/** The gold chevron. Ids are unique, because a gradient of a hidden copy would not be painted. */
export function Mark({ size = 44 }: { size?: number }) {
  const id = useId()
  return <svg width={size} height={(size * 38) / 48} viewBox="0 0 48 38" className="mark" aria-hidden="true"><defs><linearGradient id={`${id}a`} x1="0" y1="1" x2=".7" y2="0"><stop stopColor="#e9900f" /><stop offset="1" stopColor="#ffe08a" /></linearGradient><linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffd15a" /><stop offset="1" stopColor="#b3540b" /></linearGradient></defs><path d="M20.500 1h7L11 37H0z" fill={`url(#${id}a)`} /><path d="M27.500 1 48 37H36.500L22 11.500z" fill={`url(#${id}b)`} /><path d="M15.500 28.500 30 22l4.200 7.400z" fill="#ffcf57" /></svg>
}
export type Tone = 'azure' | 'mint' | 'crimson' | 'rose' | 'gold' | 'ember' | 'violet'
export function Head({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) { return <header className="page-h"><div><h1>{title}</h1><p>{sub}</p></div>{children && <div className="row">{children}</div>}</header> }
export function Tile({ tone, icon, label, value, note, up }: { tone: Tone; icon: IconName; label: string; value: ReactNode; note: string; up?: boolean | null }) { return <div className={`tile-k n-${tone}`}><span className="ic"><Icon name={icon} size={21} /></span><span className="tx"><span>{label}</span><b>{value}</b><small className={up === true ? 'up' : up === false ? 'dn' : ''}>{note}</small></span></div> }
export function Glyph({ tone, icon }: { tone: Tone; icon: IconName }) { return <span className={`glyph n-${tone}`}><Icon name={icon} size={19} /></span> }
export const Pill = ({ tone, children }: { tone: Tone | 'mute'; children: ReactNode }) => <span className={`pillk n-${tone}`}>{children}</span>
export const STATUS = { mastered: ['mint', 'Mastered'], learning: ['gold', 'In progress'], new: ['mute', 'New'] } as const
export const MODULE_LOOK: Record<string, [Tone, IconName]> = { S01: ['gold', 'target'], S02: ['azure', 'layers'], S03: ['violet', 'route'], S04: ['mint', 'db'], S05: ['ember', 'pulse'], S06: ['crimson', 'cpu'], S07: ['rose', 'refresh'], S08: ['azure', 'shield'], S09: ['gold', 'bulb'] }

export function Donut({ parts, big, small }: { parts: { label: string; n: number; color: string }[]; big: string; small: string }) {
  const sum = parts.reduce((n, p) => n + p.n, 0) || 1, R = 42, L = 2 * Math.PI * R
  const rings = parts.map((p, i) => ({ ...p, len: (L * p.n) / sum, at: (L * parts.slice(0, i).reduce((n, q) => n + q.n, 0)) / sum }))
  return <div className="donut"><svg viewBox="0 0 110 110" role="img" aria-label={parts.map(p => `${p.label}: ${p.n}`).join(', ')}><circle cx="55" cy="55" r={R} fill="none" stroke="#1d1a29" strokeWidth="13" />{rings.filter(p => p.n).map(p => <circle key={p.label} cx="55" cy="55" r={R} fill="none" stroke={p.color} strokeWidth="13" strokeDasharray={`${Math.max(0.5, p.len - (p.n === sum ? 0 : 1.6))} ${L}`} strokeDashoffset={-p.at} transform="rotate(-90 55 55)" />)}<text x="55" y="54" className="d1">{big}</text><text x="55" y="68" className="d2">{small}</text></svg><ul>{parts.map(p => <li key={p.label}><i style={{ background: p.color }} />{p.label}<b>{p.n}</b></li>)}</ul></div>
}
export interface Line { name: string; color: string; pts: number[]; fill?: boolean }
/** Lines over equal steps, such as days. Whole-number scale from zero. */
export function Trend({ lines, labels, height = 170, label }: { lines: Line[]; labels: string[]; height?: number; label: string }) {
  const [ref, w] = useWidth<HTMLDivElement>(460), id = useId(), top = Math.max(1, ...lines.flatMap(l => l.pts)), step = top <= 4 ? 1 : Math.ceil(top / 4), max = step * Math.ceil(top / step), L = 32, B = 22, T = 8, n = labels.length, X = (i: number) => L + (n > 1 ? (i * (w - L - 12)) / (n - 1) : (w - L) / 2), Y = (v: number) => T + (height - T - B) * (1 - v / max), every = Math.ceil(n / Math.max(2, Math.floor(w / 64)))
  return <div ref={ref} className="trend"><div className="lg">{lines.map(l => <span key={l.name}><i style={{ background: l.color }} />{l.name}</span>)}</div><svg width="100%" height={height} viewBox={`0 0 ${w} ${height}`} role="img" aria-label={`${label}. ${lines.map(l => `${l.name}: ${l.pts.join(', ')}`).join('. ')}`}>
    {Array.from({ length: max / step + 1 }, (_, i) => i * step).map(v => <g key={v}><line x1={L} x2={w - 8} y1={Y(v)} y2={Y(v)} stroke="#262433" /><text x={L - 8} y={Y(v) + 4} textAnchor="end">{v}</text></g>)}
    {labels.map((t, i) => (i % every === (n - 1) % every ? <text key={i} x={X(i)} y={height - 5} textAnchor={i === n - 1 ? 'end' : i ? 'middle' : 'start'}>{t}</text> : null))}
    {lines.map((l, k) => { const d = l.pts.map((v, i) => `${i ? 'L' : 'M'}${X(i)},${Y(v)}`).join(''); return <g key={l.name}>{l.fill !== false && <><defs><linearGradient id={`${id}${k}`} x1="0" y1="0" x2="0" y2="1"><stop stopColor={l.color} stopOpacity=".38" /><stop offset="1" stopColor={l.color} stopOpacity="0" /></linearGradient></defs><path d={`${d}L${X(l.pts.length - 1)},${Y(0)}L${X(0)},${Y(0)}Z`} fill={`url(#${id}${k})`} /></>}<path d={d} fill="none" stroke={l.color} strokeWidth="2" strokeLinejoin="round" />{n <= 31 && l.pts.map((v, i) => <circle key={i} cx={X(i)} cy={Y(v)} r="2.6" fill={l.color} />)}</g> })}
  </svg></div>
}
export function Radar({ rows, color = '#f7b52c' }: { rows: { label: string; v: number }[]; color?: string }) {
  const n = rows.length, P = (i: number, r: number) => { const a = (2 * Math.PI * i) / n - Math.PI / 2; return [180 + Math.cos(a) * r, 118 + Math.sin(a) * r] }, poly = (f: (i: number) => number) => rows.map((_, i) => P(i, f(i)).map(x => x.toFixed(1)).join()).join(' ')
  return <svg className="radar" viewBox="0 0 360 236" role="img" aria-label={rows.map(r => `${r.label} ${r.v}%`).join(', ')}>{[25, 50, 75, 100].map(k => <polygon key={k} points={poly(() => k * 0.82)} fill="none" stroke="#2f2b40" />)}{rows.map((_, i) => { const [x, y] = P(i, 82); return <line key={i} x1="180" y1="118" x2={x} y2={y} stroke="#262433" /> })}<polygon points={poly(i => rows[i].v * 0.82)} fill={color} fillOpacity=".28" stroke={color} strokeWidth="1.800" strokeLinejoin="round" />{rows.map((r, i) => { const [x, y] = P(i, 97); return <text key={r.label} x={x} y={y + 4} textAnchor={x > 190 ? 'start' : x < 170 ? 'end' : 'middle'}>{r.label}</text> })}</svg>
}
