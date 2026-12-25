import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { MODULES, PRIORITY, TOPIC_BY_CODE, TOPICS } from '../content/topics'
import { shortName } from '../lib/stats'
import { topicProgress, useStore, type Status } from '../store'
import { Glyph, Head, MODULE_LOOK, Pill, STATUS } from '../ui/bits'
import { Icon } from '../ui/icons'

const TABS: [string, string, (s: Status, marked: boolean) => boolean][] = [['all', 'All Topics', () => true], ['learning', 'In progress', s => s === 'learning'], ['mastered', 'Mastered', s => s === 'mastered'], ['new', 'New', s => s === 'new'], ['marks', 'Bookmarks', (_, m) => m]]
export default function Topics() {
  const [sp, setSp] = useSearchParams(), study = useStore(s => s.study), progress = useStore(s => s.progress), marks = useStore(s => s.marks), last = useStore(s => s.last), [q, setQ] = useState('')
  const tab = TABS.find(t => t[0] === sp.get('tab')) ?? TABS[0], m = MODULES.find(x => x.id === sp.get('m')), pr = sp.get('p') ?? '', put = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }) }
  useEffect(() => { document.title = 'Topics | SD Visualizer' }, [])
  const all = TOPICS.map(t => ({ t, p: topicProgress(progress[t.code], study[t.code]), mark: marks.includes(t.code) })), words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const list = all.filter(({ t, p, mark }) => tab[2](p.status, mark) && (!m || t.module === m.id) && (!pr || t.pr === pr) && words.every(w => `${t.code} ${t.title} ${t.def}`.toLowerCase().includes(w)))
  return (
    <>
      <Head title="Topic Registry" sub="All 90 topics of the curriculum, each with a lesson, a live simulation and a quiz"><Link className="btn primary" to={`/learn/${last && TOPIC_BY_CODE[last] ? last : 'SD001'}`}>{last ? 'Continue' : 'Start'}</Link></Head>
      <div className="card pane">
        <div className="row between filters"><div className="tabs" role="group" aria-label="Status">{TABS.map(t => <button key={t[0]} aria-pressed={t === tab} onClick={() => put('tab', t[0] === 'all' ? '' : t[0])}>{t[1]} <i>{all.filter(x => t[2](x.p.status, x.mark)).length}</i></button>)}</div>
          <div className="row"><select aria-label="Module" value={m?.id ?? ''} onChange={e => put('m', e.target.value)}><option value="">All modules</option>{MODULES.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select><select aria-label="Priority" value={pr} onChange={e => put('p', e.target.value)}><option value="">All priorities</option><option value="C">Core</option><option value="N">Next</option></select><input type="search" aria-label="Search topics" placeholder="Search topics..." value={q} onChange={e => setQ(e.target.value)} /></div></div>
        {m && <p className="soft pad0">{m.blurb}</p>}
        <div className="scroll"><table className="reg"><thead><tr><th>Topic</th><th>Module</th><th>Quiz</th><th>Done</th><th>Status</th><th><span className="sr-only">Simulate</span></th></tr></thead><tbody>
          {list.map(({ t, p }) => { const [tone, icon] = MODULE_LOOK[t.module], st = study[t.code], [stone, slabel] = STATUS[p.status]; return <tr key={t.code}><td><Link to={`/learn/${t.code}`} className="tcell"><Glyph tone={tone} icon={icon} /><span><b>{t.title}</b><small>{t.code} • {PRIORITY[t.pr]}</small></span></Link></td><td><span className="mchip">{shortName(t.module)}</span></td><td className={st?.of ? 'up' : 'mute'}>{st?.of ? `${st.best ?? 0} of ${st.of}` : '–'}</td><td>{p.percent}%</td><td><Pill tone={stone}>{slabel}</Pill></td><td><Link className="go" to={`/simulator/${t.code}`} aria-label={`Simulate ${t.title}`}><Icon name="play" size={24} /></Link></td></tr> })}
        </tbody></table></div>
        {!list.length && <p className="soft pad0">No topic matches these filters.</p>}
      </div>
    </>
  )
}
