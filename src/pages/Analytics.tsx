import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { moduleRows, niceDay, perDay, period, split } from '../lib/stats'
import { addDays, dayKey, streak, useStore } from '../store'
import { Head, Radar, Tile, Trend } from '../ui/bits'
import { delta, Period } from './Overview'

export default function Analytics() {
  const [days, setDays] = useState(30), s = useStore(), { now, before } = period(s.log, days), pts = perDay(s.log, days), rows = moduleRows(s), sp = split(s), today = dayKey(), [y, m, d] = today.split('-').map(Number), wd = (new Date(y, m - 1, d).getDay() + 6) % 7, start = addDays(today, -wd - 7 * 25), cal = Array.from({ length: 26 * 7 }, (_, i) => addDays(start, i))
  useEffect(() => { document.title = 'Analytics | SD Visualizer' }, [])
  const [a, au] = delta(now.actions, before.actions, days), [w, wu] = delta(now.watched, before.watched, days), [r, ru] = delta(now.read, before.read, days), [q, qu] = delta(now.answers, before.answers, days)
  return (
    <>
      <Head title="Analytics" sub="How much you study and how well it stays"><Period days={days} set={setDays} /></Head>
      <div className="tiles4"><Tile tone="azure" icon="chart" label="Study steps" value={now.actions} note={a} up={au} /><Tile tone="violet" icon="play" label="Simulations watched" value={now.watched} note={w} up={wu} /><Tile tone="mint" icon="book" label="Lessons read" value={now.read} note={r} up={ru} /><Tile tone="gold" icon="badge" label="Questions answered" value={now.answers} note={q} up={qu} /></div>
      <section className="card pad mt"><h2 className="h3">Steps and right answers</h2><Trend height={250} label="Study per day" lines={[{ name: 'Study steps', color: '#f7b52c', pts: pts.map(p => p.actions) }, { name: 'Right answers', color: '#38b0ff', pts: pts.map(p => p.right) }]} labels={pts.map(p => niceDay(p.day))} /></section>
      <div className="an"><section className="card pad"><h2 className="h3">Skill profile</h2><Radar rows={rows.map(x => ({ label: x.short, v: x.percent }))} /><p className="soft sm">{sp.mastered} mastered, {sp.learning} in progress, {sp.fresh} new. {streak(s.activity)} days in a row.</p></section>
        <section className="card pad"><h2 className="h3">Modules</h2><ul className="gb wide">{rows.map(x => <li key={x.id}><Link to={`/topics?m=${x.id}`}>{x.name}</Link><span><i style={{ width: `${x.percent}%` }} /></span><b>{x.percent}%</b></li>)}</ul></section></div>
      <section className="card pad mt"><h2 className="h3">Study days in the last 26 weeks</h2><div className="cal" role="img" aria-label={`${cal.filter(k => s.activity[k]).length} study days in the last 26 weeks`}>{cal.map(k => { const n = s.activity[k] ?? 0; return <i key={k} title={`${k}: ${n} step${n === 1 ? '' : 's'}`} className={k > today ? 'fut' : n > 7 ? 'l3' : n > 2 ? 'l2' : n ? 'l1' : ''} /> })}</div></section>
    </>
  )
}
