import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MODULES, TOPIC_BY_CODE, TOPICS } from '../content/topics'
import { ago, change, moduleRows, niceDay, perDay, period, split } from '../lib/stats'
import { streak, useStore, type LogItem } from '../store'
import { Donut, Head, Mark, MODULE_LOOK, Tile, Trend } from '../ui/bits'
import Globe from '../ui/Globe'
import { Icon, type IconName } from '../ui/icons'

export const KIND: Record<LogItem['what'], [IconName, string]> = { read: ['book', 'Read'], watched: ['play', 'Watched'], quiz: ['badge', 'Quiz'], check: ['check', 'Step'], interview: ['mic', 'Interview'], practice: ['target', 'Gaps'] }
export const delta = (now: number, before: number, days: number): [string, boolean | null] => { const c = change(now, before); return c === null ? [now ? `first in ${days} days` : 'no data yet', null] : [`${c > 0 ? '+' : ''}${c}%`, c === 0 ? null : c > 0] }
export function Period({ days, set }: { days: number; set: (n: number) => void }) { return <label><span className="sr-only">Period</span><select value={days} onChange={e => set(+e.target.value)}><option value={7}>Last 7 Days</option><option value={14}>Last 14 Days</option><option value={30}>Last 30 Days</option></select></label> }

export default function Overview() {
  const [days, setDays] = useState(7), s = useStore(), { now, before } = period(s.log, days), rows = moduleRows(s), sp = split(s), pts = perDay(s.log, days), last = s.last ? TOPIC_BY_CODE[s.last] : TOPICS[0]
  useEffect(() => { document.title = 'Overview | SD Visualizer' }, [])
  const rate = now.answers ? Math.round((100 * now.right) / now.answers) : null, was = before.answers ? Math.round((100 * before.right) / before.answers) : null, shown = [...rows].sort((a, b) => b.percent - a.percent).slice(0, 4), scored = rows.filter(r => r.score !== null).sort((a, b) => b.score! - a.score!).slice(0, 5)
  const [a, au] = delta(now.actions, before.actions, days), [w, wu] = delta(now.watched, before.watched, days), [m, mu] = delta(now.missed, before.missed, days), run = streak(s.activity)
  return (
    <>
      <Head title="Overview" sub="Your system design study at a glance"><Period days={days} set={setDays} /><Link className="btn primary" to={`/learn/${last?.code ?? 'SD001'}`}>{s.last ? 'Continue' : 'Start with SD001'}</Link></Head>
      <div className="tiles6">
        <Tile tone="azure" icon="chart" label="Study steps" value={now.actions} note={a} up={au} /><Tile tone="mint" icon="heart" label="Quiz success" value={rate === null ? '–' : `${rate}%`} note={rate === null ? 'no quiz yet' : was === null ? `${now.right} of ${now.answers}` : `${rate >= was ? '+' : ''}${rate - was} points`} up={rate === null || was === null || rate === was ? null : rate > was} />
        <Tile tone="crimson" icon="x" label="Missed answers" value={now.missed} note={m} up={mu === null ? null : !mu} /><Tile tone="violet" icon="play" label="Simulations" value={now.watched} note={w} up={wu} />
        <Tile tone="gold" icon="star" label="Mastered" value={<>{sp.mastered}<small>/90</small></>} note={`${sp.learning} in progress`} /><Tile tone="ember" icon="flame" label="Days in a row" value={run} note={run ? 'keep your own pace' : 'no study day yet'} />
      </div>
      <div className="ov-mid">
        <Globe><Mark size={66} />{shown.map((r, i) => { const [tone, icon] = MODULE_LOOK[r.id]; return <Link key={r.id} to={`/topics?m=${r.id}`} className={`gcard g${i} n-${tone}`}><Icon name={icon} size={27} /><span><b>{r.short}</b><small><em>{r.percent}%</em> {r.mastered === 10 ? 'Mastered' : r.started ? 'In progress' : 'New'}</small></span></Link> })}<p className="glegend"><span><i className="m" />mastered</span><span><i className="l" />in progress</span><span><i />new</span></p></Globe>
        <section className="card live-a"><div className="row between"><h2 className="h3">Live Activity</h2><span className="live-on"><i />Live</span></div>
          {s.log.length ? <ul>{s.log.slice(0, 6).map(x => <li key={x.at + x.code + x.what}><Link to={`/learn/${x.code}`}><span className={`dotic ${x.ok ? '' : 'no'}`}><Icon name={KIND[x.what][0]} size={15} /></span><span className="nm">{TOPIC_BY_CODE[x.code]?.title ?? x.code}</span><span className={x.ok ? 'up' : 'dn'}>{x.ok ? '✓' : '✕'} {x.what === 'quiz' ? x.detail.replace('Quiz ', '') : KIND[x.what][1]}</span><time>{ago(x.at)}</time></Link></li>)}</ul> : <p className="soft">Everything you read, watch and answer appears here. <Link className="lnk" to="/simulator/SD041">Watch a cache at work</Link></p>}</section>
      </div>
      <div className="ov-low">
        <section className="card pad"><h2 className="h3">Answer Trends</h2><Trend label="Quiz answers per day" lines={[{ name: 'Right', color: '#f7c12c', pts: pts.map(p => p.right) }, { name: 'Missed', color: '#ff3b52', pts: pts.map(p => p.missed) }]} labels={pts.map(p => niceDay(p.day))} /></section>
        <section className="card pad"><h2 className="h3">Module Performance <small>(quiz success)</small></h2>{scored.length ? <ul className="gb">{scored.map(r => <li key={r.id}><Link to={`/topics?m=${r.id}`}>{r.short}</Link><span><i style={{ width: `${r.score}%` }} /></span><b>{r.score}%</b></li>)}</ul> : <p className="soft">Answer a quiz to see which of the {MODULES.length} modules you know best.</p>}</section>
        <section className="card pad"><h2 className="h3">Topic Breakdown</h2><Donut big={`${Math.round((100 * sp.mastered) / 90)}%`} small="mastered" parts={[{ label: 'Mastered', n: sp.mastered, color: '#f7b52c' }, { label: 'In progress', n: sp.learning, color: '#38b0ff' }, { label: 'New', n: sp.fresh, color: '#6b4a9e' }]} /></section>
      </div>
    </>
  )
}
