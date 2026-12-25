// Questions with instant feedback. The result decides when the topic comes back for review.
import { useState } from 'react'
import type { Question } from '../content/lessons'
import { dayKey, REVIEW_GAPS, useStore } from '../store'
import { Inline } from './Markdown'

export default function Quiz({ code, quiz, onDone }: { code: string; quiz: Question[]; onDone?: (score: number) => void }) {
  const [picked, setPicked] = useState<number[]>(() => quiz.map(() => -1)), finish = useStore(s => s.finishQuiz), st = useStore(s => s.study[code])
  const score = picked.filter((p, i) => p >= 0 && quiz[i].options[p].right).length, done = picked.every(p => p >= 0)
  const choose = (i: number, j: number) => {
    if (picked[i] >= 0) return
    const next = picked.map((p, k) => (k === i ? j : p))
    setPicked(next)
    if (next.every(p => p >= 0)) { const n = next.filter((p, k) => quiz[k].options[p].right).length; finish(code, n, quiz.length); onDone?.(n) }
  }
  return (
    <div className="quiz">
      {quiz.map((q, i) => { const p = picked[i]; return (
        <fieldset key={i} className="card q">
          <legend><i>{i + 1}</i><Inline text={q.q} /></legend>
          {q.options.map((o, j) => <button key={j} className={`opt${p < 0 ? '' : o.right ? ' right' : j === p ? ' wrong' : ' off'}`} disabled={p >= 0} aria-pressed={j === p} onClick={() => choose(i, j)}><b aria-hidden="true">{p >= 0 && o.right ? '✓' : p >= 0 && j === p ? '✕' : 'ABC'[j]}</b><span><Inline text={o.text} /></span></button>)}
          <div role="status">{p >= 0 && <p className={q.options[p].right ? 'why ok' : 'why no'}><strong>{q.options[p].right ? 'Right. ' : 'Not quite. '}</strong><Inline text={q.why} /></p>}</div>
        </fieldset>) })}
      {done && <div className="card q-end" role="status"><b>{score} of {quiz.length} right</b><span>{st?.due && (st.due <= dayKey() ? 'Review it today.' : `Comes back for review on ${st.due}${st.box !== undefined ? ` (level ${st.box + 1} of ${REVIEW_GAPS.length})` : ''}.`)}</span><button className="btn" onClick={() => setPicked(quiz.map(() => -1))}>Try again</button></div>}
    </div>
  )
}
