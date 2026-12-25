import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Editor, useCopy } from '../components/Code'
import Fill from '../components/Fill'
import { WhatIf } from '../components/Measure'
import Workspace from '../components/Workspace'
import { loadScript } from '../content/lessons'
import { MODULES, TOPIC_BY_CODE, TOPICS, topicsOf, type Topic } from '../content/topics'
import { isLiteral, readSource } from '../engine/source'
import { topicProgress, useStore } from '../store'
import { Head, Pill, STATUS } from '../ui/bits'
import { Icon } from '../ui/icons'

export default function Simulator() {
  const { code } = useParams(), last = useStore(s => s.last), t = TOPIC_BY_CODE[(code ?? '').toUpperCase()]
  if (!code) return <Navigate to={`/simulator/${last && TOPIC_BY_CODE[last] ? last : 'SD041'}`} replace />
  return t ? <Page key={t.code} t={t} /> : <Head title={`No simulation called ${code}`} sub="Choose one from the list of topics."><Link className="btn" to="/topics">All topics</Link></Head>
}
function Runs({ t }: { t: Topic }) {
  const study = useStore(s => s.study), [m, setM] = useState(t.module), at = useRef<HTMLAnchorElement>(null)
  useEffect(() => { const el = at.current, box = el?.closest('ul'); if (el && box) box.scrollTop = el.offsetTop - box.clientHeight / 2 }, [])
  return <aside className="card runs" aria-label="Simulations"><div className="runs-h"><b>Simulations ({TOPICS.length})</b><select aria-label="Module" value={m} onChange={e => setM(e.target.value)}>{MODULES.map(x => <option key={x.id} value={x.id}>{x.id}: {x.name}</option>)}</select></div><ul>{topicsOf(m).map(x => <li key={x.code}><Link ref={x === t ? at : null} to={`/simulator/${x.code}`} aria-current={x === t ? 'true' : undefined}><span><small>#{x.code}</small>{x.title}</span>{study[x.code]?.watched && <i className="up" title="Watched to the end">✓</i>}</Link></li>)}</ul></aside>
}
const TABS = [['run', 'Simulation'], ['what-if', 'What if'], ['fill', 'Fill the gaps'], ['edit', 'Edit the code']] as const
function Page({ t }: { t: Topic }) {
  const [sp, setSp] = useSearchParams(), nav = useNavigate(), [script, setScript] = useState(''), [err, setErr] = useState(false), { set, markWatched, setDraft } = useStore.getState(), saved = useStore(s => s.drafts[t.code]), [draft, setText] = useState<string | null>(saved ?? null), [ran, setRan] = useState<{ text: string; n: number } | null>(null), exec = (t: string) => setRan(r => ({ text: t, n: (r?.n ?? 0) + 1 })), prog = topicProgress(useStore(s => s.progress[t.code]), useStore(s => s.study[t.code]))
  // values in the address let you share a link; anything that is not plain data is ignored
  const values = Object.fromEntries([...sp].filter(([k, v]) => k.startsWith('v.') && v.length < 500 && isLiteral(v)).map(([k, v]) => [k.slice(2), v])), [msg, copy] = useCopy(() => window.location.href)
  useEffect(() => { document.title = `${t.title}, simulated | SD Visualizer`; set({ last: t.code }); loadScript(t.code).then(setScript, () => setErr(true)) }, [t, set])
  const put = (v: Record<string, string>) => { const n = new URLSearchParams([...sp].filter(([k]) => !k.startsWith('v.'))); Object.entries(v).forEach(([k, x]) => n.set(`v.${k}`, x)); setSp(n, { replace: true }) }, go = (id: string) => { const n = new URLSearchParams(sp); if (id === 'run') n.delete('tab'); else n.set('tab', id); setSp(n, { replace: true }) }
  const src = script ? readSource(script) : null, tabs = TABS.filter(x => x[0] !== 'what-if' || src?.sweep), tab = tabs.find(x => x[0] === sp.get('tab'))?.[0] ?? 'run', text = draft ?? script, i = TOPICS.indexOf(t), [tone, label] = STATUS[prog.status]
  return (
    <>
      <Head title="Simulator" sub="Watch each system work step by step, change it and break it"><button className="btn" onClick={copy}>{msg === 'Copy' ? 'Copy link' : msg}</button><Link className="btn primary" to={`/learn/${t.code}`}>Open the lesson</Link></Head>
      <div className="trace">
        <Runs t={t} />
        <div className="trace-m">
          <div className="card trace-h"><div><h2>{t.title} <Pill tone={tone}>{label}</Pill></h2><p className="soft">{t.code} • {MODULES.find(m => m.id === t.module)!.name}</p></div>
            <label className="only-s"><span className="sr-only">Topic</span><select value={t.code} onChange={e => nav(`/simulator/${e.target.value}`)}>{MODULES.map(m => <optgroup key={m.id} label={m.name}>{topicsOf(m.id).map(x => <option key={x.code} value={x.code}>{x.title}</option>)}</optgroup>)}</select></label>
            {src?.cost && <dl><div><dt>You gain</dt><dd>{src.cost.time}</dd></div><div><dt>You pay with</dt><dd>{src.cost.space}</dd></div></dl>}</div>
          <div className="row between"><div className="tabs" role="tablist" aria-label="Views">{tabs.map(([id, l]) => <button key={id} role="tab" aria-selected={tab === id} aria-controls="vp" onClick={() => go(id)}>{l}</button>)}</div><div className="row">{TOPICS[i - 1] && <Link className="btn sm" to={`/simulator/${TOPICS[i - 1].code}`} aria-label={`Previous: ${TOPICS[i - 1].title}`}>←</Link>}{TOPICS[i + 1] && <Link className="btn sm" to={`/simulator/${TOPICS[i + 1].code}`} aria-label={`Next: ${TOPICS[i + 1].title}`}>→</Link>}</div></div>
          <div id="vp" role="tabpanel">
            {err ? <p className="note bad" role="alert">The simulation could not be loaded. Reload the page.</p> : !script ? <span className="loading" role="status" aria-label="Loading" /> : tab === 'run' ? <Workspace title={t.title} script={script} values={values} onValues={put} onEnd={() => markWatched(t.code)} /> : tab === 'what-if' ? <WhatIf script={script} /> : tab === 'fill' ? <Fill code={t.code} script={script} /> : <div className="gap14">
              <p className="soft">Change anything and run it. Lines that begin with <code>#@</code> draw the pictures and <code>#:</code> writes the notes. You can keep them, change them or delete them.</p>
              <Editor label={`Python code for ${t.title}`} value={text} onChange={v => { setText(v); setDraft(t.code, v) }} onRun={() => exec(text)} rows={18} />
              <div className="row"><button className="btn primary" onClick={() => exec(text)}><Icon name="play" size={18} />Run and watch</button>{draft !== null && draft !== script && <button className="btn" onClick={() => { setText(null); setDraft(t.code, null); setRan(null) }}>Back to the original</button>}</div>
              {ran && <Workspace key={ran.n} title="Your version" script={ran.text} values={{}} own />}</div>}
          </div>
        </div>
      </div>
    </>
  )
}
