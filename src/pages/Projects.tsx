import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { EVIDENCE, PROJECTS } from '../content/labs'
import { MODULES } from '../content/topics'
import { moduleRows, shortName } from '../lib/stats'
import { useStore } from '../store'
import { Glyph, Head, MODULE_LOOK, Pill } from '../ui/bits'

/** Ticks are saved as text such as "0,2" among the drafts, so they are part of the backup. */
export const readTicks = (s: string | undefined, n: number) => (s ?? '').split(',').filter(Boolean).map(Number).filter((x, i, a) => Number.isInteger(x) && x >= 0 && x < n && a.indexOf(x) === i)
export default function Projects() {
  const [sp, setSp] = useSearchParams(), tab = sp.get('tab') === 'checks' ? 'checks' : 'milestones', s = useStore(), rows = moduleRows(s)
  useEffect(() => { document.title = 'Projects | SD Visualizer' }, [])
  const flip = (id: string, k: number, n: number) => { const t = readTicks(s.drafts[id], n), v = t.includes(k) ? t.filter(x => x !== k) : [...t, k].sort((a, b) => a - b); s.setDraft(id, v.length ? v.join() : null) }
  return (
    <>
      <Head title="Projects" sub="Turn the topics into systems you built yourself"><Link className="btn" to="/studio">Design Studio</Link><Link className="btn primary" to="/capacity">Plan the capacity</Link></Head>
      <div className="tabs" role="group" aria-label="View"><button aria-pressed={tab === 'milestones'} onClick={() => setSp({})}>Milestones <i>{PROJECTS.length}</i></button><button aria-pressed={tab === 'checks'} onClick={() => setSp({ tab: 'checks' })}>Module tasks <i>{MODULES.length}</i></button></div>
      {tab === 'milestones' ? <div className="proj">{PROJECTS.map((p, i) => { const done = readTicks(s.drafts[`project-${p.id}`], EVIDENCE.length), know = Math.round(p.modules.reduce((n, m) => n + rows.find(r => r.id === m)!.percent, 0) / p.modules.length); return <article key={p.id} className="card pad"><header className="row between"><div className="row"><span className="glyph n-violet">{i + 1}</span><h2>{p.name}</h2></div><Pill tone={done.length === EVIDENCE.length ? 'mint' : done.length ? 'gold' : 'mute'}>{done.length === EVIDENCE.length ? 'Completed' : done.length ? 'Running' : 'Not started'}</Pill></header><p>{p.what}</p>
        <div className="chips">{p.modules.map(m => <Link key={m} className="chip" to={`/topics?m=${m}`}>{shortName(m)} <small>{rows.find(r => r.id === m)!.percent}%</small></Link>)}</div><p className="soft sm">Topics studied so far: {know}%. From the DSA Visualizer: {p.dsa}.</p>
        <fieldset><legend>Evidence, {done.length} of {EVIDENCE.length}</legend>{EVIDENCE.map((x, k) => <label key={x} className="tick"><input type="checkbox" checked={done.includes(k)} onChange={() => flip(`project-${p.id}`, k, EVIDENCE.length)} /><span>{x}</span></label>)}</fieldset></article> })}</div>
        : <div className="fails">{MODULES.map((m, i) => { const ok = readTicks(s.drafts['module-tasks'], MODULES.length).includes(i), [tone, icon] = MODULE_LOOK[m.id]; return <article key={m.id} className="card fail"><header><Glyph tone={tone} icon={icon} /><div className="grow"><h2>{m.name}</h2><p className="soft">{m.check}</p></div><Pill tone={ok ? 'mint' : 'mute'}>{ok ? 'Done' : 'Open'}</Pill><button className="btn red" aria-pressed={ok} onClick={() => flip('module-tasks', i, MODULES.length)}>{ok ? 'Reopen' : 'Mark as done'}</button></header><footer><Link to={`/topics?m=${m.id}`}>10 topics, {rows[i].percent}% studied</Link></footer></article> })}</div>}
    </>
  )
}
