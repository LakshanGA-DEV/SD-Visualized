import { useEffect, useState, type CSSProperties } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Inline } from '../components/Markdown'
import { MISSIONS } from '../content/missions'
import { TOPIC_BY_CODE } from '../content/topics'
import type { SystemPanel, Tone } from '../engine/types'
import { advice, FACTS, judge, LIMITS, loadTest, PRICE, priceOf, START, type Design, type Goal, type Incident, type Load, type Report } from '../lib/studio'
import { useStore } from '../store'
import { Head, Pill, Tile, Trend } from '../ui/bits'
import { Icon } from '../ui/icons'
import { PanelView } from '../viz/Panels'
import { readTicks } from './Projects'

const INCIDENTS: [Incident, string][] = [['none', 'Nothing breaks'], ['spike', `${FACTS.spike} times the visitors for 15 s`], ['server', 'One server stops for 20 s'], ['cache', 'The cache restarts empty'], ['database', 'The database stops for 20 s'], ['model', 'The model is 4 times slower for 20 s']]
const FREE: Load = { rate: 200, reads: 0.9, ai: 0.02, incident: 'none' }
const within = (v: unknown, [lo, hi]: readonly [number, number], d: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : d)
/** Reads what was saved and repairs values that make no sense. */
export function readDesign(text: string | undefined): Design {
  let v: Partial<Record<keyof Design, unknown>> = {}
  try { const x = JSON.parse(text ?? '{}'); if (x && typeof x === 'object') v = x } catch { /* start with one server */ }
  return { servers: within(v.servers, LIMITS.servers, START.servers), replicas: within(v.replicas, LIMITS.replicas, 0), workers: within(v.workers, LIMITS.workers, 1), models: within(v.models, LIMITS.models, 1), auto: v.auto === true, limiter: v.limiter === true, cache: v.cache === true, queue: v.queue === true }
}
/** The architecture as a picture. During the playback every part shows how busy it is. */
export function draw(d: Design, ai: boolean, r: Report | null, k: number): SystemPanel {
  const q = r?.seconds[k], tone = (x: number | undefined): Tone | undefined => (x === undefined ? undefined : x > 0.9 ? 'bad' : x > 0.65 ? 'cur' : 'done'), pct = (x: number | undefined) => (x === undefined ? undefined : `${Math.round(100 * x)}% busy`), nodes: SystemPanel['nodes'] = [], edges: SystemPanel['edges'] = []
  const put = (id: string, layer: number, row: number, badge?: string, t?: Tone) => nodes.push({ id, layer, row, badge, tone: t }), link = (a: string, b: string, t?: Tone) => edges.push({ a, b, tone: t })
  const servers = `${q ? q.servers : d.servers} server${(q ? q.servers : d.servers) === 1 ? '' : 's'}`
  const n = 1 + (d.cache ? 1 : 0) + (ai ? 1 : 0), mid = (n - 1) / 2
  put('Visitors', 0, mid, q ? `${q.asked} per s` : undefined); put(d.limiter ? 'Load balancer + limiter' : 'Load balancer', 1, mid, q?.refused ? `${q.refused} refused` : undefined, q?.refused ? 'cur' : undefined); put(servers, 2, mid, pct(q?.busy.servers), tone(q?.busy.servers))
  link('Visitors', nodes[1].id, q && q.failed > q.asked * 0.05 ? 'bad' : undefined); link(nodes[1].id, servers)
  let row = 0
  if (d.cache) { put('Cache', 3, row++, r ? `${Math.round(100 * r.hit)}% hits` : undefined, q ? 'done' : undefined); link(servers, 'Cache') }
  put('Database', 3, row++, pct(q?.busy.database), tone(q?.busy.database)); link(servers, 'Database')
  if (ai) { if (d.queue) { const w = `Queue + ${d.workers} worker${d.workers === 1 ? '' : 's'}`; put(w, 3, row, q ? `${q.backlog} waiting` : undefined, q ? (q.backlog > d.workers * 3 ? 'cur' : 'done') : undefined); link(servers, w); put(`${d.models} model cop${d.models === 1 ? 'y' : 'ies'}`, 4, row, pct(q?.busy.model), tone(q?.busy.model)); link(w, nodes[nodes.length - 1].id) } else { put(`${d.models} model cop${d.models === 1 ? 'y' : 'ies'}`, 3, row, pct(q?.busy.model), tone(q?.busy.model)); link(servers, nodes[nodes.length - 1].id) } row++ }
  if (d.replicas) { const c = `${d.replicas} read cop${d.replicas === 1 ? 'y' : 'ies'}`; put(c, 4, d.cache ? 1 : 0, pct(q?.busy.replicas), tone(q?.busy.replicas)); link('Database', c) }
  return { kind: 'system', title: '', nodes, edges, layers: Math.max(...nodes.map(n => n.layer)) + 1, rows: n }
}
function Count({ label, note, value, range, onSet }: { label: string; note: string; value: number; range: readonly [number, number]; onSet: (v: number) => void }) {
  return <div className="cnt" role="group" aria-label={label}><span><b>{label}</b><small>{note}</small></span><button className="btn sm" aria-label={`Fewer: ${label}`} disabled={value <= range[0]} onClick={() => onSet(value - 1)}>−</button><output>{value}</output><button className="btn sm" aria-label={`More: ${label}`} disabled={value >= range[1]} onClick={() => onSet(value + 1)}>+</button></div>
}
function Toggle({ label, note, on, flip }: { label: string; note: string; on: boolean; flip: () => void }) { return <button className="sw" role="switch" aria-label={label} aria-checked={on} onClick={flip}><span><b>{label}</b><small>{note}</small></span><i /></button> }

export default function Studio() {
  const [sp, setSp] = useSearchParams(), i = MISSIONS.findIndex(m => m.id === sp.get('m')), free = sp.get('m') === 'free', m = free ? null : MISSIONS[Math.max(0, i)], drafts = useStore(s => s.drafts), setDraft = useStore(s => s.setDraft)
  const key = `studio-${m?.id ?? 'free'}`, d = readDesign(drafts[key]), solved = readTicks(drafts['studio-solved'], MISSIONS.length), [own, setOwn] = useState<Load>(FREE), load = m?.load ?? own, ai = load.ai > 0, goal: Goal | null = m?.goal ?? null
  const [res, setRes] = useState<{ key: string; r: Report } | null>(null), [sec, setSec] = useState(0), [on, setOn] = useState(false), now = JSON.stringify([key, d, load]), r = res?.key === now ? res.r : null, checks = r && goal ? judge(r, goal) : null, won = !!checks?.every(c => c.ok), over = r && !on && sec === FACTS.seconds - 1
  useEffect(() => { document.title = 'Design Studio | SD Visualizer' }, [])
  useEffect(() => { if (!on) return; if (sec >= FACTS.seconds - 1) { setOn(false); return } const t = setTimeout(() => setSec(s => s + 1), 110); return () => clearTimeout(t) }, [on, sec])
  const put = (v: Partial<Design>) => { setOn(false); setDraft(key, JSON.stringify({ ...d, ...v })) }
  const run = () => {
    const rep = loadTest(d, load), calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    setRes({ key: now, r: rep }); setSec(calm ? FACTS.seconds - 1 : 0); setOn(!calm)
    if (m && judge(rep, m.goal).every(c => c.ok)) { const k = MISSIONS.indexOf(m); if (!solved.includes(k)) setDraft('studio-solved', [...solved, k].sort((a, b) => a - b).join()) }
  }
  const go = (id: string) => { setOn(false); setSp({ m: id }) }, panel = draw(d, ai, r, sec), upTo = (f: (x: Report['seconds'][0]) => number) => r!.seconds.slice(0, sec + 1).map(f), next = m && MISSIONS.find((_, k) => !solved.includes(k) && MISSIONS[k] !== m)
  return (
    <>
      <Head title="Design Studio" sub="Build an architecture, put a crowd in front of it and see where it breaks"><Link className="btn" to="/capacity">Capacity planner</Link><button className="btn primary" onClick={run}><Icon name="play" size={18} />Run the load test</button></Head>
      <div className="tabs st-tabs" role="group" aria-label="Tasks">{MISSIONS.map((x, k) => <button key={x.id} aria-pressed={x === m} onClick={() => go(x.id)}>{solved.includes(k) ? <span className="up" aria-label="solved">✓</span> : <i>{k + 1}</i>}{x.title}</button>)}<button aria-pressed={free} onClick={() => go('free')}>Free design</button></div>
      <div className="studio">
        <aside className="card pad gap14" aria-label="Your design">
          <div className="row between"><h2 className="h3">Your design</h2><b className={goal && priceOf(d, ai) > goal.budget ? 'dn' : 'gold'}>{priceOf(d, ai)}{goal ? ` / ${goal.budget}` : ''} points</b></div>
          <Count label="Servers" note={`${PRICE.server} points each, ${FACTS.serverSlots} requests at once`} value={d.servers} range={LIMITS.servers} onSet={v => put({ servers: v })} />
          <Toggle label="Automatic scaling" note="Adds 2 servers when all are busy, a start takes 4 s" on={d.auto} flip={() => put({ auto: !d.auto })} />
          <Toggle label="Cache" note={`${PRICE.cache} points, keeps a page for ${FACTS.ttlMs / 1000} s`} on={d.cache} flip={() => put({ cache: !d.cache })} />
          <Count label="Read copies of the database" note={`${PRICE.replica} points each, can take over`} value={d.replicas} range={LIMITS.replicas} onSet={v => put({ replicas: v })} />
          <Toggle label="Rate limiter" note={`${PRICE.limiter} point, turns requests away when the line is long`} on={d.limiter} flip={() => put({ limiter: !d.limiter })} />
          {ai && <><Count label="Model copies" note={`${PRICE.model} points each, ${FACTS.modelSlots} answers at once`} value={d.models} range={LIMITS.models} onSet={v => put({ models: v })} /><Toggle label="Queue for AI requests" note={`${PRICE.queue} points, the answer follows later`} on={d.queue} flip={() => put({ queue: !d.queue })} />{d.queue && <Count label="Workers" note={`${PRICE.worker} points each, one job at a time`} value={d.workers} range={LIMITS.workers} onSet={v => put({ workers: v })} />}</>}
          <button className="btn ghost sm" onClick={() => { setOn(false); setDraft(key, null) }}>Start with one server again</button>
        </aside>
        <div className="gap14">
          <section className="card pad gap14">{m ? <><div className="row between"><h2 className="h3">{m.title}</h2>{solved.includes(MISSIONS.indexOf(m)) && <Pill tone="mint">Solved</Pill>}</div><p>{m.story}</p></> : <><h2 className="h3">Your own crowd</h2><div className="st-own"><label>Requests per second: {own.rate}<input type="range" min={10} max={800} step={10} value={own.rate} style={{ '--v': `${(own.rate - 10) / 7.9}%` } as CSSProperties} onChange={e => setOwn({ ...own, rate: +e.target.value })} /></label><label>Only reading: {Math.round(own.reads * 100)}%<input type="range" min={0} max={100} step={5} value={Math.round(own.reads * 100)} style={{ '--v': `${own.reads * 100}%` } as CSSProperties} onChange={e => setOwn({ ...own, reads: +e.target.value / 100 })} /></label><label>AI requests: {Math.round(own.ai * 100)}%<input type="range" min={0} max={20} step={1} value={Math.round(own.ai * 100)} style={{ '--v': `${own.ai * 500}%` } as CSSProperties} onChange={e => setOwn({ ...own, ai: +e.target.value / 100 })} /></label><label>What goes wrong<select value={own.incident} onChange={e => setOwn({ ...own, incident: e.target.value as Incident })}>{INCIDENTS.map(([id, l]) => <option key={id} value={id}>{l}</option>)}</select></label></div></>}
            {m && <p className="soft sm">{load.rate} requests per second, {Math.round(load.reads * 100)}% {ai ? 'of the normal ones ' : ''}only read{ai ? `, ${Math.round(load.ai * 100)}% ask the model` : ''}. {load.incident === 'none' ? 'Nothing breaks.' : `After ${FACTS.incidentAt} seconds: ${INCIDENTS.find(x => x[0] === load.incident)![1].toLowerCase()}.`}</p>}
            {goal && <ul className="goals">{(checks ?? judge0(goal)).map(c => <li key={c.label} className={checks && over ? (c.ok ? 'ok' : 'no') : ''}><span aria-hidden="true">{checks && over ? (c.ok ? '✓' : '✕') : '○'}</span><span>{c.label} <b>{c.want}</b></span>{checks && over && <em>{c.got}</em>}</li>)}</ul>}
          </section>
          <section className="stage" aria-label="Architecture"><header><span className={`live${on ? ' on' : ''}`} aria-hidden="true" /><h2>{r ? `Second ${sec + 1} of ${FACTS.seconds}` : 'Ready for the test'}</h2>{r && load.incident !== 'none' && sec >= FACTS.incidentAt && sec < FACTS.incidentAt + (load.incident === 'spike' ? 15 : load.incident === 'cache' ? 3 : 20) && <span className="dn">{INCIDENTS.find(x => x[0] === load.incident)![1]}</span>}</header><div className="panels n1"><PanelView p={panel} /></div>
            {r ? <div className="player" role="group" aria-label="Playback"><button className="btn primary play" onClick={() => { if (sec >= FACTS.seconds - 1) setSec(0); setOn(!on) }}>{on ? 'Pause' : 'Play'}</button><input type="range" min={0} max={FACTS.seconds - 1} value={sec} aria-label="Second" style={{ '--v': `${(100 * sec) / (FACTS.seconds - 1)}%` } as CSSProperties} onChange={e => { setOn(false); setSec(+e.target.value) }} /><button className="btn" disabled={sec === FACTS.seconds - 1} onClick={() => { setOn(false); setSec(FACTS.seconds - 1) }}>To the result</button></div> : <p className="soft">Choose the parts, then run the load test. One minute of traffic is simulated request by request.</p>}</section>
          {r && over && <>
            <p className="note" role="status"><span>{checks ? (won ? <><b>Solved with {r.cost} points.</b> {next ? <button className="lnk" onClick={() => go(next.id)}>Next task: {next.title}</button> : 'All tasks are done. Try to solve them with fewer points.'}</> : <><b>Not there yet.</b> {checks.filter(c => !c.ok).length} of {checks.length} goals are missing.</>) : <b>{r.ok.toLocaleString('en-US')} of {r.asked.toLocaleString('en-US')} requests were answered.</b>}</span></p>
            <div className="tiles4"><Tile tone="mint" icon="heart" label="Answered" value={`${(Math.floor(1000 * r.okRate) / 10).toFixed(1)}%`} note={`${r.failed} failed, ${r.refused} refused`} /><Tile tone="azure" icon="pulse" label="Half are faster than" value={`${Math.round(r.p50)} ms`} note={`95% faster than ${Math.round(r.p95)} ms`} /><Tile tone="violet" icon="cpu" label="Servers" value={+r.servers.toFixed(1)} note={d.auto ? 'on average' : 'all the time'} /><Tile tone="gold" icon="star" label="Points" value={r.cost} note="made up for this exercise" /></div>
            <section className="card pad"><h2 className="h3">What to look at</h2><ul className="adv">{advice(d, load, r).map(a => <li key={a}><Inline text={a} /></li>)}</ul>{m && <p className="row">{m.learn.map(c => <Link key={c} className="btn sm" to={`/learn/${c}`}>{TOPIC_BY_CODE[c].title}</Link>)}</p>}</section></>}
          {r && <section className="card pad"><h2 className="h3">Requests per second</h2><Trend label="Requests per second" lines={[{ name: 'Answered', color: '#2fe08a', pts: upTo(x => x.ok) }, { name: 'Failed or refused', color: '#ff3b52', pts: upTo(x => x.failed + x.refused) }]} labels={r.seconds.slice(0, sec + 1).map((_, k) => `${k + 1} s`)} /></section>}
          <details className="card pad"><summary><b>What the test assumes</b></summary><p className="soft" style={{ marginTop: 12 }}>A server handles {FACTS.serverSlots} requests at once and needs {FACTS.serverMs} ms for its own work. A database handles {FACTS.dbSlots} at once: {FACTS.readMs} ms to read, {FACTS.writeMs} ms to write. A model copy handles {FACTS.modelSlots} at once and needs {FACTS.modelMs / 1000} seconds. Every time varies by up to 30%. A client gives up after {FACTS.timeoutMs / 1000} seconds, and the load balancer notices a dead server after {FACTS.healthMs / 1000} seconds. The numbers are chosen for learning. Real systems need a real load test (<Link className="lnk" to="/learn/SD076">SD076</Link>).</p></details>
        </div>
      </div>
    </>
  )
}
/** The goals before the first test. */
const judge0 = (g: Goal) => judge({ okRate: 0, ok: 0, p95: 0, cost: 0, jobs: 0, jobWait: 0 } as Report, g)
