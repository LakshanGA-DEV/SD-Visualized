import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { TOPIC_BY_CODE } from '../content/topics'
import { niceDay } from '../lib/stats'
import { dayKey, REVIEW_GAPS, useStore } from '../store'
import { Glyph, Head, MODULE_LOOK, Pill } from '../ui/bits'

export default function Reviews() {
  const [sp, setSp] = useSearchParams(), study = useStore(s => s.study), remind = useStore(s => s.remind), set = useStore(s => s.set), today = dayKey()
  useEffect(() => { document.title = 'Reviews | SD Visualizer' }, [])
  const all = Object.entries(study).filter(([c, s]) => s.due && TOPIC_BY_CODE[c]).sort((a, b) => (a[1].due! < b[1].due! ? -1 : 1)), top = REVIEW_GAPS.length - 1, sets = { due: all.filter(x => x[1].due! <= today), planned: all.filter(x => x[1].due! > today && x[1].box !== top), strong: all.filter(x => x[1].due! > today && x[1].box === top) }
  const tab = (['due', 'planned', 'strong'] as const).find(t => t === sp.get('tab')) ?? 'due', list = sets[tab]
  return (
    <>
      <Head title="Reviews" sub="Repeat a quiz when you want to know whether it stayed with you"><button className="btn" role="switch" aria-checked={remind} onClick={() => set({ remind: !remind })}>Badge in the menu: {remind ? 'on' : 'off'}</button></Head>
      <div className="tabs" role="group" aria-label="View">{([['due', 'Ready'], ['planned', 'Later'], ['strong', 'Long-term']] as const).map(([id, l]) => <button key={id} aria-pressed={tab === id} onClick={() => setSp(id === 'due' ? {} : { tab: id })}>{l} <i>{sets[id].length}</i></button>)}</div>
      <div className="fails">{list.map(([c, s]) => { const t = TOPIC_BY_CODE[c], [tone, icon] = MODULE_LOOK[t.module], level = (s.box ?? 0) + 1; return <article key={c} className="card fail"><header><Glyph tone={tone} icon={icon} /><div className="grow"><h2>{t.title}</h2><p className="soft">{c}, best result {s.best ?? 0} of {s.of}</p></div><span className="lv"><Pill tone={level < 3 ? 'crimson' : level < 5 ? 'gold' : 'mint'}>Level {level}</Pill><small>{s.due! <= today ? 'since' : 'on'} {niceDay(s.due!)}</small></span><Link className="btn red" to={`/learn/${c}#quiz`}>Review</Link></header></article> })}</div>
      {!list.length && <p className="card pad soft">{tab === 'due' ? 'Nothing is ready for a review.' : tab === 'planned' ? 'No topic is waiting.' : 'Topics land here when you still knew them after three weeks.'} After a quiz, a topic comes back after 1, 3, 7, 21 and 60 days. A weak result starts again at one day.</p>}
    </>
  )
}
