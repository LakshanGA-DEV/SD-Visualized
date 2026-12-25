import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SCENARIOS, type Scenario } from '../content/labs'
import { loadScript } from '../content/lessons'
import { TOPIC_BY_CODE } from '../content/topics'
import { engine } from '../worker/client'
import { Head, Pill, Tile } from '../ui/bits'
import { Icon } from '../ui/icons'

interface Result { bad: string; good: string; harmed: boolean; safe: boolean }
const TONE = { High: 'crimson', Medium: 'gold', Low: 'azure' } as const, query = (v: Record<string, string>) => '?' + new URLSearchParams(Object.entries(v).map(([k, x]) => [`v.${k}`, x]))
export default function Failures() {
  const [res, setRes] = useState<Record<string, Result>>({}), [busy, setBusy] = useState(''), [err, setErr] = useState(''), [open, setOpen] = useState('')
  useEffect(() => { document.title = 'Failure Lab | SD Visualizer' }, [])
  const one = async (s: Scenario) => { setBusy(s.id); const script = await loadScript(s.code), bad = await engine.run(script, s.bad, 'key'), good = await engine.run(script, s.good, 'key'); if (bad.error || good.error) throw new Error(`${s.title}: ${(bad.error ?? good.error)!.message}`); const pick = (o: string) => o.trimEnd().split('\n').filter(l => !s.only || s.only.test(l)).join('\n'); setRes(r => ({ ...r, [s.id]: { bad: pick(bad.out), good: pick(good.out), harmed: s.harm.test(bad.out), safe: !s.harm.test(good.out) } })) }
  const go = async (list: Scenario[]) => { setErr(''); try { for (const s of list) await one(s) } catch (e) { setErr((e as Error).message) } setBusy('') }
  const n = Object.values(res), ran = n.length
  return (
    <>
      <Head title="Failure Lab" sub="Break each system on purpose, then run it again with protection"><button className="btn primary" disabled={!!busy} onClick={() => go(SCENARIOS)}><Icon name="shield" size={18} />{busy ? 'Running…' : 'Run all scenarios'}</button></Head>
      <div className="tiles4"><Tile tone="azure" icon="flask" label="Scenarios run" value={<>{ran}<small>/{SCENARIOS.length}</small></>} note="in this visit" /><Tile tone="crimson" icon="x" label="Damage without protection" value={ran ? n.filter(r => r.harmed).length : '–'} note="found in the output" /><Tile tone="mint" icon="shield" label="Safe with protection" value={ran ? n.filter(r => r.safe).length : '–'} note="same failure, repeated" /><Tile tone="gold" icon="lock" label="High risk" value={SCENARIOS.filter(s => s.risk === 'High').length} note="money, access or lost data" /></div>
      {err && <p className="note bad" role="alert">{err}</p>}
      <div className="fails">{SCENARIOS.map(s => { const r = res[s.id], on = open === s.id; return <article key={s.id} className="card fail"><header><span className={`glyph n-${TONE[s.risk]}`}><Icon name={r ? 'check' : 'shield'} size={19} /></span><div className="grow"><h2>{s.title}</h2><p className="soft">{s.what}</p></div><Pill tone={TONE[s.risk]}>{s.risk}</Pill><button className="btn red" disabled={!!busy} onClick={() => { setOpen(on && r ? '' : s.id); if (!r) void go([s]) }}>{busy === s.id ? 'Running…' : r ? (on ? 'Hide' : 'Show') : 'Break it'}</button></header>
        {r && on && <div className="two"><div className="res no"><b>✕ Without protection</b><pre tabIndex={0}>{r.bad}</pre><Link className="lnk" to={`/simulator/${s.code}${query(s.bad)}`}>Watch it fail step by step</Link></div><div className="res ok"><b>✓ {s.fix}</b><pre tabIndex={0}>{r.good}</pre><Link className="lnk" to={`/simulator/${s.code}${query(s.good)}`}>Watch it hold</Link></div></div>}
        {r && !on && <p className="verdict"><span className="dn">✕ {r.harmed ? 'Damage' : 'No damage'} without protection</span><span className="up">✓ {r.safe ? 'Safe' : 'Not safe'}: {s.fix}</span></p>}
        <footer><Link to={`/learn/${s.code}`}>{TOPIC_BY_CODE[s.code].title}</Link></footer></article> })}</div>
    </>
  )
}
