// Practice with the lesson's own script: some lines are missing, you write them, and the program itself checks the result.
import { useEffect, useMemo, useState } from 'react'
import { explain } from '../engine/explain'
import type { Filled } from '../engine/practice'
import { readSource } from '../engine/source'
import { useStore } from '../store'
import { lab, Superseded } from '../worker/client'
import { paint } from './Code'
import { Inline } from './Markdown'

export default function Fill({ code, script }: { code: string; script: string }) {
  const [n, setN] = useState(3), [round, setRound] = useState(() => 1 + (useStore.getState().study[code]?.filled ?? 0)), [gaps, setGaps] = useState<number[] | null>(null), [typed, setTyped] = useState<string[]>([]), [hint, setHint] = useState<number[]>([]), [shown, setShown] = useState<number[]>([]), [res, setRes] = useState<Filled | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const { lines, words, painted } = useMemo(() => { const lines = readSource(script).shown; return { lines, words: explain(lines.join('\n')), painted: lines.map(l => paint(l)) } }, [script]), solved = useStore(s => s.study[code]?.filled ?? 0)
  useEffect(() => {
    let on = true
    setGaps(null); setTyped([]); setHint([]); setShown([]); setRes(null); setErr('')
    lab.gaps(script, n, round).then(g => { if (on) { setGaps(g); setTyped(g.map(() => '')) } }, (e: Error) => { if (on && !(e instanceof Superseded)) setErr(e.message) })
    return () => { on = false }
  }, [script, n, round])
  const put = (k: number, v: string) => { setTyped(typed.map((t, i) => (i === k ? v : t))); setRes(null) }
  const check = () => { if (!gaps || busy) return; setBusy(true); lab.fill(script, gaps, typed).then(r => { setBusy(false); setErr(''); setRes(r); if (r.ok && !res?.ok) useStore.getState().finishPractice(code, gaps.length, shown.length) }, (e: Error) => { setBusy(false); if (!(e instanceof Superseded)) setErr(e.message) }) }
  const wide = (g: number) => Math.min(60, Math.max(22, lines[g - 1].trim().length + 6))
  return (
    <div className="fill">
      <div className="row between"><p className="soft">Some lines are missing. Write them so that the program prints the same as before. Any solution that works counts.</p><div className="row"><label className="row">Missing lines<select value={n} onChange={e => setN(+e.target.value)}>{[1, 2, 3, 5, 8].map(x => <option key={x}>{x}</option>)}</select></label><button className="btn" onClick={() => setRound(round + 1)}>Other lines</button></div></div>
      {err && <p className="note bad" role="alert">{err}</p>}
      {!gaps && !err && <span className="loading" role="status" aria-label="Choosing the lines" />}
      {gaps && gaps.length === 0 && <p className="card pad">This script has no line that can be hidden.</p>}
      {gaps && gaps.length > 0 && <form className="fill-grid" onSubmit={e => { e.preventDefault(); check() }}>
        <div className="card fill-code" tabIndex={0} role="region" aria-label="Code with missing lines">{lines.map((l, i) => { const k = gaps.indexOf(i + 1), r = res?.each[k]; return <div key={i} className={k < 0 ? '' : r ? (r.ok ? 'gap ok' : 'gap no') : 'gap'}><i>{i + 1}</i>{k < 0 ? <span>{painted[i]}</span> : <span>{/^\s*/.exec(l)![0]}<input type="text" size={wide(i + 1)} aria-label={`Line ${i + 1}`} aria-invalid={!!r && !r.ok} spellCheck={false} autoCapitalize="off" autoCorrect="off" autoComplete="off" value={typed[k] ?? ''} onChange={e => put(k, e.target.value)} /></span>}</div> })}</div>
        <div className="fill-side">
          {gaps.map((g, k) => { const r = res?.each[k]; return <div key={g} className="card pad"><b>Line {g}</b>{r && <span className={r.ok ? 'up' : 'dn'}>{r.ok ? '✓ Right' : '✕ Not yet'}</span>}
            {r?.why && <p>{r.why}</p>}{hint.includes(g) && <p className="soft"><Inline text={words.get(g) ?? ''} /></p>}{shown.includes(g) && <code className="sol">{lines[g - 1].trim()}</code>}
            {!r?.ok && <div className="row">{!hint.includes(g) ? <button type="button" className="btn sm" onClick={() => setHint([...hint, g])}>Say it in words</button> : !shown.includes(g) && <button type="button" className="btn sm ghost" onClick={() => setShown([...shown, g])}>Show the line</button>}</div>}</div> })}
          <div className="row"><button className="btn primary" disabled={busy || typed.every(t => !t.trim())}>{busy ? 'Running…' : 'Check my lines'}</button>{solved > 0 && <span className="soft">{solved} round{solved === 1 ? '' : 's'} solved without looking</span>}</div>
          {res && <div role="status">{res.ok ? <p className="note"><span><b>It works.</b> The program prints exactly what it should.{shown.length > 0 && ' Try other lines without looking.'}</span></p> : <>{res.error ? <p className="dn">{res.error}</p> : res.each.every(e => e.ok) && <p className="dn">Each line works alone, but not together. Check the names you used.</p>}{!res.error && res.out !== res.want && <details><summary>Compare the output</summary><p className="soft">Yours</p><pre className="out card">{res.out || ' '}</pre><p className="soft">Expected</p><pre className="out card">{res.want}</pre></details>}</>}</div>}
        </div>
      </form>}
    </div>
  )
}
