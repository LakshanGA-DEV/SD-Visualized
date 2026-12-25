import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useSweep } from '../components/Measure'
import { SWEEPS } from '../content/labs'
import { loadScript } from '../content/lessons'
import { MODULES, TOPIC_BY_CODE } from '../content/topics'
import { readSource } from '../engine/source'
import { Glyph, Head, MODULE_LOOK } from '../ui/bits'
import { Chart } from '../viz/Panels'

const COLORS = ['#f7b52c', '#38b0ff', '#ff6fa8', '#2fe08a'], show = (n: number | undefined) => (n === undefined ? '…' : Math.abs(n) >= 1000 ? Math.round(n).toLocaleString('en-US') : String(+n.toFixed(2)))
export default function Benchmarks() {
  const [sp, setSp] = useSearchParams(), code = (SWEEPS as readonly string[]).includes(sp.get('b') ?? '') ? sp.get('b')! : 'SD006', t = TOPIC_BY_CODE[code], [script, setScript] = useState(''), [err, setErr] = useState(false), [typed, setTyped] = useState(''), [bad, setBad] = useState(false), [over, setOver] = useState<{ input: string; values: number[] } | undefined>()
  useEffect(() => { document.title = 'Benchmarks | SD Visualizer' }, [])
  useEffect(() => { let on = true; setScript(''); setOver(undefined); setTyped(''); loadScript(code).then(s => on && setScript(s), () => on && setErr(true)); return () => { on = false } }, [code])
  const src = script ? readSource(script) : null, run = useSweep(script, over), input = src?.inputs.find(i => i.name === src.sweep?.input), xs = Object.values(run.data)[0]?.map(p => p[0]) ?? [], range = input?.type === 'range' ? input : null
  const own = () => { const v = [...new Set(typed.split(/[\s,;]+/).filter(Boolean).map(Number).filter(n => Number.isFinite(n) && (!range || (n >= range.min && n <= range.max))))].sort((a, b) => a - b).slice(0, 12); setBad(!v.length); if (v.length && src?.sweep) setOver({ input: src.sweep.input, values: v }) }
  return (
    <>
      <Head title="Benchmark Lab" sub="Change one number and measure what the whole system does. Every row is a real run."><label><span className="sr-only">Benchmark</span><select className="goldsel" value={code} onChange={e => setSp({ b: e.target.value })}>{MODULES.map(m => { const cs = SWEEPS.filter(c => TOPIC_BY_CODE[c].module === m.id); return cs.length ? <optgroup key={m.id} label={m.name}>{cs.map(c => <option key={c} value={c}>{TOPIC_BY_CODE[c].title}</option>)}</optgroup> : null })}</select></label></Head>
      <section className="card pane">
        <div className="row between"><div className="row"><Glyph tone={MODULE_LOOK[t.module][0]} icon={MODULE_LOOK[t.module][1]} /><div><h2 className="h3">{t.title}</h2><p className="soft">{input ? `Changing: ${input.label}` : 'Loading…'}</p></div></div><div className="row"><Link className="btn sm" to={`/simulator/${code}`}>Watch one run</Link><Link className="btn sm" to={`/learn/${code}`}>Lesson</Link></div></div>
        {(err || run.err) && <p className="note bad" role="alert">{run.err || 'The benchmark could not be loaded. Reload the page.'}</p>}
        {!err && !run.err && (!src || !xs.length) && <span className="loading" role="status" aria-label="Running" />}
        {src?.sweep && xs.length > 0 && <div className="bench"><div className="scroll" tabIndex={0} role="region" aria-label="Measured values"><table className="reg num"><thead><tr><th>{input?.label}</th>{src.sweep.outputs.map(o => <th key={o.label}>{o.label}</th>)}</tr></thead><tbody>{xs.map((x, i) => <tr key={x}><td><b>{show(x)}</b></td>{src.sweep!.outputs.map(o => <td key={o.label}>{show(run.data[o.label]?.[i]?.[1])}</td>)}</tr>)}</tbody></table></div>
          <div className="charts one">{src.sweep.outputs.map((o, i) => <figure key={o.label} className="panel" style={{ '--s1': COLORS[i % 4] } as React.CSSProperties}><figcaption>{o.label}</figcaption><Chart p={{ kind: 'chart', title: o.label, type: 'line', x: input?.label ?? '', y: '', series: [{ name: '', pts: run.data[o.label] ?? [] }] }} /></figure>)}</div></div>}
        {src?.sweep && <form className="row own" onSubmit={e => { e.preventDefault(); own() }}><label className="grow">Your own values{range ? `, ${range.min} to ${range.max}` : ''}<input type="text" inputMode="decimal" placeholder="for example 2, 5, 9" value={typed} aria-invalid={bad} onChange={e => { setTyped(e.target.value); setBad(false) }} />{bad && <em role="alert" className="dn">Write numbers{range ? ` from ${range.min} to ${range.max}` : ''}, with a comma between them.</em>}</label><button className="btn primary" disabled={run.busy}>Run</button>{over && <button type="button" className="btn" onClick={() => { setOver(undefined); setTyped('') }}>Original values</button>}</form>}
      </section>
      <section className="sec"><h2 className="h3">All {SWEEPS.length} benchmarks</h2><div className="tiles">{SWEEPS.map(c => { const [tone, icon] = MODULE_LOOK[TOPIC_BY_CODE[c].module]; return <button key={c} className="tile card" aria-pressed={c === code} onClick={() => { setSp({ b: c }); window.scrollTo(0, 0) }}><Glyph tone={tone} icon={icon} /><span><b>{TOPIC_BY_CODE[c].title}</b><small>{c}</small></span></button> })}</div></section>
    </>
  )
}
