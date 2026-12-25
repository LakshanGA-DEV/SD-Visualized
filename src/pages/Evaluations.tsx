import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Quiz from '../components/Quiz'
import { loadLesson, type Lesson } from '../content/lessons'
import { MODULES, TOPIC_BY_CODE, topicsOf } from '../content/topics'
import { ago, moduleRows, period, quizOf, scoreGroups } from '../lib/stats'
import { useStore } from '../store'
import { Head } from '../ui/bits'

export default function Evaluations() {
  const [sp, setSp] = useSearchParams(), m = MODULES.find(x => x.id === sp.get('run')), tab = sp.get('tab') === 'history' ? 'history' : 'results', s = useStore()
  useEffect(() => { document.title = 'Evaluations | SD Visualizer' }, [])
  if (m) return <Run key={m.id} id={m.id} name={m.name} stop={() => setSp({})} />
  const rows = moduleRows(s), quizzes = Object.values(s.study).filter(q => q.of), right = quizzes.reduce((n, q) => n + (q.best ?? 0), 0), of = quizzes.reduce((n, q) => n + q.of!, 0), groups = scoreGroups(s.study), top = Math.max(1, ...groups.map(g => g.n)), { now, before } = period(s.log, 7), rate = (t: typeof now) => (t.answers ? Math.round((100 * t.right) / t.answers) : null), a = rate(now), b = rate(before), past = s.log.filter(x => x.what === 'quiz')
  return (
    <>
      <Head title="Evaluation Center" sub="Test what you know, module by module, with an explanation for each answer"><label><select aria-label="Start an evaluation" className="goldsel" value="" onChange={e => setSp({ run: e.target.value })}><option value="">+ New Evaluation</option>{MODULES.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label></Head>
      <div className="tabs" role="group" aria-label="View"><button aria-pressed={tab === 'results'} onClick={() => setSp({})}>Results</button><button aria-pressed={tab === 'history'} onClick={() => setSp({ tab: 'history' })}>History <i>{past.length}</i></button></div>
      {tab === 'results' ? <div className="ev">
        <div className="score-big"><span>Overall Score</span><b>{of ? `${Math.round((100 * right) / of)}%` : '–'}</b><small className={a !== null && b !== null && a < b ? 'dn' : 'up'}>{a !== null && b !== null ? `${a >= b ? '+' : ''}${a - b} points this week` : of ? `${right} of ${of} answers` : 'No quiz yet'}</small></div>
        <section className="card pad"><h2 className="h3">Best result per module</h2><ul className="gb green">{rows.map(r => <li key={r.id}><Link to={`/evaluations?run=${r.id}`}>{r.short}</Link><span><i style={{ width: `${r.score ?? 0}%` }} /></span><b>{r.score === null ? '–' : `${r.score}%`}</b></li>)}</ul></section>
        <section className="card pad"><h2 className="h3">Score Distribution</h2><div className="dist" role="img" aria-label={groups.map(g => `${g.label}: ${g.n} topics`).join(', ')}>{groups.map(g => <div key={g.label}><b>{g.n}</b><i style={{ height: `${(100 * g.n) / top}%` }} /><span>{g.label}</span></div>)}</div><p className="soft sm">{quizzes.length} of 90 topics have a quiz result.</p></section>
      </div> : <div className="card pane">{past.length ? <div className="scroll" tabIndex={0} role="region" aria-label="History"><table className="reg"><thead><tr><th>Topic</th><th>Result</th><th>When</th></tr></thead><tbody>{past.slice(0, 60).map(x => { const q = quizOf(x); return <tr key={x.at + x.code}><td><Link to={`/learn/${x.code}#quiz`} aria-label={TOPIC_BY_CODE[x.code]?.title ?? x.code}><b>{TOPIC_BY_CODE[x.code]?.title ?? x.code}</b></Link></td><td className={x.ok ? 'up' : 'dn'}>{x.ok ? '✓' : '✕'} {q ? `${q[0]} of ${q[1]}` : ''}</td><td className="mute">{ago(x.at)}</td></tr> })}</tbody></table></div> : <p className="soft pad0">No quiz answered yet.</p>}</div>}
    </>
  )
}
/** The ten quizzes of a module in a row. Each one is saved for its topic as soon as it is answered. */
function Run({ id, name, stop }: { id: string; name: string; stop: () => void }) {
  const ts = topicsOf(id), [ls, setLs] = useState<Lesson[] | null>(null), [err, setErr] = useState(false), [i, setI] = useState(0), [got, setGot] = useState<(number | null)[]>(ts.map(() => null))
  useEffect(() => { Promise.all(topicsOf(id).map(t => loadLesson(t.code))).then(setLs, () => setErr(true)) }, [id])
  const right = got.reduce<number>((n, g) => n + (g ?? 0), 0), given = got.reduce<number>((n, g, k) => n + (g === null ? 0 : ls![k].quiz.length), 0), done = got.every(g => g !== null)
  return (
    <>
      <Head title={name} sub={`Evaluation with ${ts.length} topics and ${ts.length * 2} questions`}><button className="btn" onClick={stop}>Back to the results</button></Head>
      {err && <p className="note bad" role="alert">The questions could not be loaded. Reload the page.</p>}{!ls && !err && <span className="loading" role="status" aria-label="Loading" />}
      {ls && <div className="ev-run"><nav className="card runs" aria-label="Topics of this evaluation"><div className="runs-h"><b>{right} of {given} right</b></div><ul>{ts.map((t, k) => <li key={t.code}><button aria-label={`${t.code} ${t.title}`} aria-current={k === i ? 'true' : undefined} onClick={() => setI(k)}><span><small>#{t.code}</small>{t.title}</span>{got[k] !== null && <i className={got[k] === ls[k].quiz.length ? 'up' : 'dn'}>{got[k]}/{ls[k].quiz.length}</i>}</button></li>)}</ul></nav>
        <div className="gap14"><h2 className="h3">{ts[i].title}</h2><Quiz key={ts[i].code} code={ts[i].code} quiz={ls[i].quiz} onDone={n => setGot(g => g.map((x, k) => (k === i ? n : x)))} />
          <div className="row between">{i > 0 ? <button className="btn" onClick={() => setI(i - 1)}>← Back</button> : <span />}{i < ts.length - 1 ? <button className="btn primary" onClick={() => setI(i + 1)}>Next topic →</button> : <button className="btn primary" onClick={stop}>Finish</button>}</div>
          {done && <p className="note" role="status"><span><b>All ten topics answered: {right} of {given} right.</b> {right === given ? 'Every answer was right.' : <>Look again at {ts.filter((_, k) => got[k]! < ls[k].quiz.length).map((t, k) => <span key={t.code}>{k ? ', ' : ''}<Link className="lnk" to={`/learn/${t.code}`}>{t.title}</Link></span>)}.</>}</span></p>}</div></div>}
    </>
  )
}
