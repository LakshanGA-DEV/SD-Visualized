import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Inline } from '../components/Markdown'
import { advice, big, estimate, FIELDS, PRESETS, size, type Load } from '../content/capacity'
import { useStore } from '../store'
import { Head, Tile } from '../ui/bits'

const GROUPS = [...new Set(FIELDS.map(f => f.group))]
/** Reads a saved estimate and ignores values that are outside the allowed range. */
export function readLoad(text: string | undefined): Load { const l = { ...PRESETS[0].load }; try { const v = JSON.parse(text ?? '{}'); for (const f of FIELDS) if (typeof v?.[f.key] === 'number' && v[f.key] >= f.min && v[f.key] <= f.max) l[f.key] = v[f.key] } catch { /* not a saved estimate */ } return l }
/** A number box that never changes what you type. A value outside the range is marked and put right when you leave the box. */
function Num({ value, min, max, label, unit, onSet }: { value: number; min: number; max: number; label: string; unit: string; onSet: (v: number) => void }) {
  const [t, setT] = useState(String(value)), v = Number(t), ok = t.trim() !== '' && Number.isFinite(v) && v >= min && v <= max
  useEffect(() => { setT(x => (x.trim() !== '' && Number(x) === value ? x : String(value))) }, [value])
  return <label><span>{label}{!ok && <small className="dn"> {min.toLocaleString('en-US')} to {max.toLocaleString('en-US')}</small>}</span><span className="numf"><input type="text" inputMode="decimal" aria-invalid={!ok} value={t} onChange={e => { const x = e.target.value, n = Number(x); setT(x); if (x.trim() !== '' && Number.isFinite(n) && n >= min && n <= max) onSet(n) }} onBlur={() => { if (ok) return; const n = t.trim() === '' || !Number.isFinite(v) ? value : Math.min(max, Math.max(min, v)); setT(String(n)); onSet(n) }} />{unit && <i>{unit}</i>}</span></label>
}
export default function Capacity() {
  const saved = useStore(s => s.drafts.capacity), setDraft = useStore(s => s.setDraft), [load, setLoad] = useState(() => readLoad(saved)), e = estimate(load), put = (l: Load) => { setLoad(l); setDraft('capacity', JSON.stringify(l)) }
  useEffect(() => { document.title = 'Capacity | SD Visualizer' }, [])
  const steps = [['Requests per day', `${big(load.users)} users × ${load.actions}`, big(e.perDay)], ['Average per second', '÷ 86,400 seconds', big(e.average)], ['Peak per second', `× ${load.peak}`, big(e.peak)], ['In progress at the peak', `× ${load.seconds} s each`, big(e.atOnce)], ['Servers', `× ${1 + load.reserve / 100} reserve ÷ ${load.perServer} per server`, String(e.servers)], ['New data per day', `${load.kb} KB × ${load.copies} copies`, size(e.gbDay)], [`Data after ${load.days} days`, `× ${load.days}`, size(e.gbTotal)], ...(load.tokens ? [['Model tokens per day', `× ${big(load.tokens)}`, big(e.tokensDay)], ['Model cost per 30 days', `× 30 × your price ${load.price} per million`, big(e.costMonth)]] : [])]
  return (
    <>
      <Head title="Capacity Planner" sub="From users to servers, storage and cost in nine lines of arithmetic"><Link className="btn" to="/studio">Design Studio</Link><label><span className="sr-only">Example</span><select className="goldsel" value="" onChange={x => { const p = PRESETS[+x.target.value]; if (p) put(p.load) }}><option value="">Load an example</option>{PRESETS.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}</select></label></Head>
      <div className="tiles4"><Tile tone="azure" icon="pulse" label="Peak per second" value={big(e.peak)} note={`average ${big(e.average)}`} /><Tile tone="mint" icon="cpu" label="Servers" value={big(e.servers)} note={`${Math.round(e.load * 100)}% busy at the peak`} /><Tile tone="violet" icon="db" label="Storage" value={size(e.gbTotal)} note={`${size(e.gbDay)} per day`} /><Tile tone="gold" icon="star" label="Model cost, 30 days" value={load.tokens ? big(e.costMonth) : '–'} note={load.tokens ? 'in the currency of your price' : 'no model calls'} /></div>
      <div className="cap">
        <section className="card pad"><h2 className="h3">Your assumptions</h2>{GROUPS.map(g => <fieldset key={g}><legend>{g}</legend>{FIELDS.filter(f => f.group === g).map(f => <Num key={f.key} label={f.label} unit={f.unit} min={f.min} max={f.max} value={load[f.key]} onSet={v => put({ ...load, [f.key]: v })} />)}</fieldset>)}</section>
        <div className="gap14"><section className="card pane"><h2 className="h3">The calculation</h2><div className="scroll" tabIndex={0} role="region" aria-label="The calculation"><table className="reg num"><tbody>{steps.map(([a, b, c]) => <tr key={a}><td><b>{a}</b></td><td className="mute">{b}</td><td className="gold">{c}</td></tr>)}</tbody></table></div></section>
          <section className="card pad"><h2 className="h3">What this means for the design</h2><ul className="adv">{advice(load, e).map(a => <li key={a}><Inline text={a} /></li>)}</ul><p className="soft sm">An estimate shows the order of magnitude. Confirm it with a load test (<Link className="lnk" to="/learn/SD076">SD076</Link>). The method is explained in <Link className="lnk" to="/learn/SD005">SD005</Link>.</p></section></div>
      </div>
    </>
  )
}
