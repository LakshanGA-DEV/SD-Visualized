import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { CodeBlock } from '../components/Code'
import Markdown from '../components/Markdown'
import Quiz from '../components/Quiz'
import Workspace from '../components/Workspace'
import { cleanScript, loadLesson, type Lesson as L } from '../content/lessons'
import { MODULES, PRIORITY, TOPIC_BY_CODE, TOPICS, type Topic } from '../content/topics'
import { CHECK_TEXT, CHECKS, topicProgress, useStore } from '../store'
import { Icon } from '../ui/icons'
import { Pill } from '../ui/bits'

const NONE = [false, false, false, false]
export default function Lesson() {
  const { code = '' } = useParams(), t = TOPIC_BY_CODE[code.toUpperCase()]
  return t ? <Page key={t.code} t={t} /> : <div className="page-h"><h1>No topic called {code}</h1><Link className="btn" to="/topics">All topics</Link></div>
}
function Page({ t }: { t: Topic }) {
  const [l, setL] = useState<L | null>(null), [err, setErr] = useState(false), [values, setValues] = useState<Record<string, string>>({}), { hash } = useLocation(), end = useRef<HTMLDivElement>(null)
  const { set, markRead, markWatched, toggleCheck, setNote, toggleMark } = useStore.getState(), checks = useStore(s => s.progress[t.code]) ?? NONE, study = useStore(s => s.study[t.code]), note = useStore(s => s.notes[t.code]) ?? '', marked = useStore(s => s.marks.includes(t.code))
  const i = TOPICS.indexOf(t), prev = TOPICS[i - 1], next = TOPICS[i + 1], m = MODULES.find(x => x.id === t.module)!, p = topicProgress(checks, study)
  useEffect(() => { document.title = `${t.title} | SD Visualizer`; set({ last: t.code }); loadLesson(t.code).then(setL, () => setErr(true)) }, [t, set])
  useEffect(() => { if (l && hash) setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView(), 60) }, [l, hash])
  // A lesson counts as read when its end has been on screen for two seconds, but not within the first 20 seconds.
  useEffect(() => { if (!l || !end.current || typeof IntersectionObserver === 'undefined') return; const from = Date.now(); let k = 0; const io = new IntersectionObserver(([e]) => { clearTimeout(k); if (e.isIntersecting) k = window.setTimeout(() => markRead(t.code), Math.max(2000, 20000 - (Date.now() - from))) }); io.observe(end.current); return () => { io.disconnect(); clearTimeout(k) } }, [l, t, markRead])
  const s = l?.sections ?? [], cut = s.findIndex(x => x.id === 'how-it-works') + 1, sec = (xs: typeof s) => xs.map(x => <section key={x.id} id={x.id}><h2>{x.title}</h2><Markdown src={x.body} /></section>)
  return (
    <div className="lesson-page">
      <article>
        <header className="l-h"><p className="crumb"><Link to="/topics">Topics</Link> / <Link to={`/topics?m=${m.id}`}>{m.name}</Link></p><h1><span>{t.code}</span> {t.title}</h1><p className="lead">{t.def}</p><div className="row"><Pill tone={t.pr === 'C' ? 'crimson' : 'azure'}>{PRIORITY[t.pr]}</Pill><span className="soft">{l ? `About ${l.minutes} minutes` : 'Loading…'}</span><button className="btn sm" aria-pressed={marked} onClick={() => toggleMark(t.code)}><Icon name="mark" size={16} />{marked ? 'Bookmarked' : 'Bookmark'}</button><Link className="btn sm" to={`/simulator/${t.code}`}><Icon name="play" size={16} />Open in the simulator</Link></div></header>
        {err && <p className="note bad" role="alert">The lesson could not be loaded. Check your connection and reload the page.</p>}
        {!l && !err && <span className="loading" role="status" aria-label="Loading" />}
        {l && <div className="lesson-text">
          {sec(s.slice(0, cut))}
          <section id="see-it"><h2>See it run</h2><Workspace title={t.title} script={l.script} values={values} onValues={setValues} auto={false} stacked onEnd={() => markWatched(t.code)} /></section>
          {sec(s.slice(cut))}
          <section id="python"><h2>The whole script</h2><p>Copy it, run it on your computer, then write it again without looking.</p><CodeBlock name={`${t.code}.py`} code={cleanScript(l.script)} output={l.output} /><div className="row"><Link className="btn sm" to={`/simulator/${t.code}?tab=edit`}><Icon name="code" size={16} />Change this code and watch it</Link><Link className="btn sm" to={`/simulator/${t.code}?tab=fill`}><Icon name="target" size={16} />Fill in missing lines</Link></div></section>
          <section id="quiz"><h2>Quiz</h2><Quiz code={t.code} quiz={l.quiz} /></section>
          <div ref={end} className="nextprev">{prev ? <Link className="btn" to={`/learn/${prev.code}`}>← {prev.title}</Link> : <span />}{next && <Link className="btn primary" to={`/learn/${next.code}`}>{next.title} <Icon name="arrow" size={17} /></Link>}</div>
        </div>}
      </article>
      <aside className="aside">
        <div className="card pad"><div className="row between"><b>Finish this topic</b><span className="soft">{p.percent}%</span></div><div className="meter" style={{ margin: '10px 0 8px' }}><i style={{ width: `${p.percent}%` }} /></div>{CHECKS.map((c, k) => <label key={c} className="tick"><input type="checkbox" checked={checks[k]} onChange={() => toggleCheck(t.code, k)} /><span>{c}<small>{CHECK_TEXT[k]}</small></span></label>)}<p className="soft" style={{ fontSize: '.86rem', marginTop: 8 }}>{p.auto[0] ? '✓' : '○'} read&ensp;{p.auto[1] ? '✓' : '○'} watched&ensp;{p.auto[2] ? '✓' : '○'} quiz{study?.filled ? <>&ensp;✓ gaps filled</> : ''}</p></div>
        <label className="card pad" style={{ display: 'grid', gap: 8 }}><b>My notes</b><textarea rows={5} value={note} placeholder="Explain it in your own words" onChange={e => setNote(t.code, e.target.value)} style={{ resize: 'vertical', width: '100%' }} /></label>
        {l && <nav className="toc card pad" aria-label="On this page">{[...s.slice(0, cut), { id: 'see-it', title: 'See it run' }, ...s.slice(cut), { id: 'python', title: 'The whole script' }, { id: 'quiz', title: 'Quiz' }].map(x => <a key={x.id} href={`#/learn/${t.code}`} onClick={e => { e.preventDefault(); document.getElementById(x.id)?.scrollIntoView({ behavior: 'smooth' }) }}>{x.title}</a>)}</nav>}
      </aside>
    </div>
  )
}
