// Runs a Python script in the worker and plays it step by step: picture, note, code, variables, call stack and output.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { explain } from '../engine/explain'
import { nextValue, sameValue } from '../engine/practice'
import { readSource, isLiteral } from '../engine/source'
import type { Frame, Input, Mode, Trace } from '../engine/types'
import type { World } from '../py/interp'
import { useStore } from '../store'
import { PanelView } from '../viz/Panels'
import { engine, Superseded } from '../worker/client'
import { Running } from './Code'
import { Inline } from './Markdown'

export function useRun(text: string, values: Record<string, string>, mode: Mode, world?: World) {
  const [trace, setTrace] = useState<Trace | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(true), key = JSON.stringify([values, world])
  useEffect(() => {
    if (!text) return
    let live = true
    setBusy(true)
    const [v, w] = JSON.parse(key)
    engine.run(text, v, mode, w ?? undefined).then(t => { if (live) { setTrace(t); setError(''); setBusy(false) } }, (e: Error) => { if (live && !(e instanceof Superseded)) { setError(e.message); setBusy(false) } })
    return () => { live = false }
  }, [text, key, mode])
  return { trace, error, busy }
}
const reduced = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
/** `fromRef`: after an answer to input() the program runs again, and the player goes on where it stopped. */
export function usePlayer(trace: Trace | null, auto: boolean, fromRef?: { current: number }) {
  const n = trace?.frames.length ?? 0, [i, setI] = useState(0), [on, setOn] = useState(false), speed = useStore(s => s.speed), first = useRef(true)
  useEffect(() => { if (!trace) return; const back = fromRef?.current ?? -1; if (fromRef) fromRef.current = -1; setI(Math.max(0, Math.min(back, trace.frames.length - 1))); setOn((back >= 0 || (auto && first.current)) && !reduced()); first.current = false }, [trace, auto, fromRef])
  useEffect(() => { if (!on) return; if (i >= n - 1) { setOn(false); return } const t = setTimeout(() => setI(v => Math.min(n - 1, v + 1)), 1700 / speed); return () => clearTimeout(t) }, [on, i, n, speed])
  const go = useCallback((v: number) => { setOn(false); setI(Math.max(0, Math.min(n - 1, v))) }, [n])
  const toggle = useCallback(() => setOn(o => { if (!o && i >= n - 1) setI(0); return !o }), [i, n])
  return { i: Math.min(i, Math.max(0, n - 1)), n, on, go, toggle }
}
type Player = ReturnType<typeof usePlayer>
const P = { first: 'M4 3h2v12H4zM15 3v12L7 9z', back: 'M13 3v12L5 9z', play: 'M5 2.500v13L15.500 9z', pause: 'M4.500 3H8v12H4.500zM10 3h3.500v12H10z', next: 'M5 3v12l8-6z', last: 'M12 3h2v12h-2zM3 3v12l8-6z' }
const G = ({ d }: { d: string }) => <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true"><path d={d} /></svg>
export function Bar({ pl }: { pl: Player }) {
  const speed = useStore(s => s.speed), set = useStore(s => s.set)
  return (
    <div className="player" role="group" aria-label="Playback">
      <button className="btn icon" onClick={() => pl.go(0)} disabled={pl.i === 0} aria-label="First step" title="First step (Home)"><G d={P.first} /></button>
      <button className="btn icon" onClick={() => pl.go(pl.i - 1)} disabled={pl.i === 0} aria-label="Previous step" title="Previous step (←)"><G d={P.back} /></button>
      <button className="btn primary play" onClick={pl.toggle} title="Space"><G d={pl.on ? P.pause : P.play} />{pl.on ? 'Pause' : 'Play'}</button>
      <button className="btn icon" onClick={() => pl.go(pl.i + 1)} disabled={pl.i >= pl.n - 1} aria-label="Next step" title="Next step (→)"><G d={P.next} /></button>
      <button className="btn icon" onClick={() => pl.go(pl.n - 1)} disabled={pl.i >= pl.n - 1} aria-label="Last step" title="Last step (End)"><G d={P.last} /></button>
      <input type="range" min={0} max={Math.max(0, pl.n - 1)} value={pl.i} style={{ '--v': `${pl.n > 1 ? (100 * pl.i) / (pl.n - 1) : 0}%` } as CSSProperties} onChange={e => pl.go(+e.target.value)} aria-label="Step" />
      <span className="count">{pl.i + 1} / {pl.n}</span>
      <select value={speed} onChange={e => set({ speed: +e.target.value })} aria-label="Speed">{[0.5, 1, 2, 4, 8].map(s => <option key={s} value={s}>{s}×</option>)}</select>
    </div>
  )
}

export function Inputs({ inputs, values, onChange }: { inputs: Input[]; values: Record<string, string>; onChange: (v: Record<string, string>) => void }) {
  if (!inputs.length) return null
  const set = (k: string, v: string) => onChange({ ...values, [k]: v }), changed = Object.keys(values).length > 0
  return (
    <div className="inputs card"><b className="in-title">Try your own values</b>
      {inputs.map(i => { const v = values[i.name] ?? i.value, id = `in-${i.name}`; return i.type === 'range'
        ? <label key={i.name} className="in" htmlFor={id}><span>{i.label} <output>{v}</output></span><input id={id} type="range" min={i.min} max={i.max} step={i.step} value={v} style={{ '--v': `${(100 * (Number(v) - i.min)) / (i.max - i.min || 1)}%` } as CSSProperties} onChange={e => set(i.name, e.target.value)} /></label>
        : i.type === 'choice' ? <label key={i.name} className="in" htmlFor={id}><span>{i.label}</span><select id={id} value={v} onChange={e => set(i.name, e.target.value)}>{i.options.map(o => <option key={o} value={o}>{o === 'True' ? 'yes' : o === 'False' ? 'no' : o.replace(/^"|"$/g, '')}</option>)}</select></label>
          : <TextIn key={i.name} id={id} label={i.label} value={v} onSet={t => set(i.name, t)} /> })}
      {changed && <button className="btn ghost sm" onClick={() => onChange({})}>Reset</button>}
    </div>
  )
}
/** Lists and texts: quotes and brackets may be left out, 5, 3, 8 becomes [5, 3, 8]. */
export function literalFor(typed: string, like: string): string | null {
  const t = typed.trim()
  if (like.startsWith('"') || like.startsWith("'")) { if (/^(["']).*\1$/.test(t) && isLiteral(t)) return t; return t.length <= 200 ? JSON.stringify(t).replace(/\\u([0-9a-f]{4})/g, '\\u$1') : null }
  if (like.startsWith('[')) { const words = /^\[\s*["']/.test(like); let b = t.startsWith('[') ? t : `[${t}]`; if (words && !isLiteral(b)) b = `[${t.replace(/^\[|\]$/g, '').split(',').map(x => JSON.stringify(x.trim().replace(/^["']|["']$/g, ''))).join(', ')}]`; return b.length <= 400 && isLiteral(b) && (words || !/["']/.test(b)) ? b : null }
  return isLiteral(t) && t.length <= 200 ? t : null
}
function TextIn({ id, label, value, onSet }: { id: string; label: string; value: string; onSet: (v: string) => void }) {
  const show = (v: string) => (/^"[^"\\]*"$/.test(v) ? v.slice(1, -1) : v), [t, setT] = useState(show(value)), [bad, setBad] = useState(false)
  useEffect(() => { setT(show(value)); setBad(false) }, [value])
  const done = () => { const v = literalFor(t, value); if (v === null) setBad(true); else { setBad(false); if (v !== value) onSet(v) } }
  return <label className="in text" htmlFor={id}><span>{label}</span><input id={id} type="text" value={t} aria-invalid={bad} aria-describedby={bad ? `${id}-e` : undefined} onChange={e => setT(e.target.value)} onBlur={done} onKeyDown={e => { if (e.key === 'Enter') done() }} />{bad && <em id={`${id}-e`} role="alert">Write it like this: {show(value)}</em>}</label>
}

/** The program has reached input(). */
function Ask({ text, busy, onAnswer }: { text: string; busy: boolean; onAnswer: (t: string) => void }) {
  const [t, setT] = useState('')
  return <form className="askin" onSubmit={e => { e.preventDefault(); if (!busy) onAnswer(t) }}><label>{text.trim() || 'The program waits for a line from you'}<input type="text" autoComplete="off" autoCapitalize="off" value={t} onChange={e => setT(e.target.value)} /></label><button className="btn primary" disabled={busy}>Send</button></form>
}
/** Asks for the next value before it is shown. */
function Guess({ trace, pl }: { trace: Trace; pl: Player }) {
  const [on, setOn] = useState(false), [t, setT] = useState(''), [score, setScore] = useState([0, 0]), [last, setLast] = useState<{ ok: boolean; name: string; answer: string; said: string; at: number } | null>(null), now: Frame | undefined = trace.frames[pl.i], next = trace.frames[pl.i + 1], q = on && !pl.on ? nextValue(now, next) : null
  useEffect(() => { setScore([0, 0]); setLast(null) }, [trace])
  useEffect(() => setT(''), [pl.i])
  if (trace.frames.length < 4) return null
  const check = () => { if (!q || !t.trim()) return; const ok = sameValue(t, q.answer); setScore([score[0] + +ok, score[1] + 1]); setLast({ ok, ...q, said: t.trim(), at: pl.i + 1 }); pl.go(pl.i + 1) }
  return (
    <div className="guess">
      <div className="row between"><button className="btn ghost sm" role="switch" aria-checked={on} onClick={() => setOn(!on)}>Guess the next value: {on ? 'on' : 'off'}</button>{on && score[1] > 0 && <span className="soft">{score[0]} of {score[1]} right</span>}</div>
      {on && last && last.at === pl.i && <p role="status" className={last.ok ? 'up' : 'dn'}>{last.ok ? `Right, ${last.name} is ${last.answer}.` : `${last.name} is ${last.answer}. You said ${last.said}.`}</p>}
      {on && (q ? <form className="askin" onSubmit={e => { e.preventDefault(); check() }}><label><span>The next step is line {next.line}: <code>{trace.code[next.line - 1]?.trim()}</code>. What will <code>{q.name}</code> be?</span><input type="text" autoComplete="off" autoCapitalize="off" spellCheck={false} value={t} onChange={e => setT(e.target.value)} /></label><button className="btn primary" disabled={!t.trim()}>Check</button></form> : <p className="soft">{pl.on ? 'Pause to guess.' : pl.i >= pl.n - 1 ? 'That was the last step.' : 'No single value changes in the next step. Go one step further.'}</p>)}
    </div>
  )
}

const SIZES: Record<number, string> = { 1: 'n1', 2: 'n2', 3: 'n3', 4: 'n4' }
export interface WorkspaceProps { title: string; script: string; values: Record<string, string>; onValues?: (v: Record<string, string>) => void; auto?: boolean; onEnd?: () => void; keys?: boolean; stacked?: boolean; /** your own program: input() works, and random numbers differ from run to run */ own?: boolean }
export default function Workspace({ title, script, values, onValues, auto = true, onEnd, keys = true, stacked, own }: WorkspaceProps) {
  const [typed, setTyped] = useState<string[]>([]), [entropy] = useState(() => Math.floor(Math.random() * 2 ** 31)), fromRef = useRef(-1), world = useMemo(() => (own ? { stdin: typed, entropy } : undefined), [own, typed, entropy])
  const mode = useStore(s => s.mode), set = useStore(s => s.set), { trace, error, busy } = useRun(script, values, mode, world), pl = usePlayer(trace, auto, fromRef), inputs = useMemo(() => readSource(script).inputs, [script]), hasNotes = useMemo(() => /#: /.test(script), [script])
  const box = useRef<HTMLElement>(null), [full, setFull] = useState(false), f = trace?.frames[pl.i], prev = trace?.frames[pl.i - 1], end = useRef(onEnd)
  useEffect(() => { end.current = onEnd })
  useEffect(() => { if (trace && !trace.error && trace.frames.length > 3 && pl.i === trace.frames.length - 1) end.current?.() }, [trace, pl.i])
  useEffect(() => { const h = () => setFull(document.fullscreenElement === box.current); document.addEventListener('fullscreenchange', h); return () => document.removeEventListener('fullscreenchange', h) }, [])
  useEffect(() => {
    if (!keys) return
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || t.closest('input, textarea, select, [role=tab], dialog')) return
      if (e.key === ' ' && !t.closest('button, a')) { e.preventDefault(); pl.toggle() } else if (e.key === 'ArrowRight') { e.preventDefault(); pl.go(pl.i + 1) } else if (e.key === 'ArrowLeft') { e.preventDefault(); pl.go(pl.i - 1) } else if (e.key === 'Home') { e.preventDefault(); pl.go(0) } else if (e.key === 'End') { e.preventDefault(); pl.go(pl.n - 1) }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [keys, pl])
  const words = useMemo(() => explain(trace?.code.join('\n') ?? ''), [trace?.code]), say = f && words.get(f.line), was = new Map(prev?.vars ?? [])
  const answer = (t: string) => { fromRef.current = pl.n - 1; setTyped([...typed, t]) }, again = () => { fromRef.current = -1; setTyped([]) }
  return (
    <div className={`work${stacked ? ' stacked' : ''}`}>
      {onValues && <Inputs inputs={inputs} values={values} onChange={onValues} />}
      <div className="work-grid">
        <section className="stage" ref={box} aria-label="Step by step">
          <header><span className={`live${pl.on ? ' on' : ''}`} aria-hidden="true" /><h2>{title}</h2>
            <span className="st" role="status">{error ? '' : busy && !trace ? 'Running…' : trace ? `${trace.frames.length} steps${trace.truncated ? ' (shortened)' : ''}` : ''}</span>
            {hasNotes && <div className="seg" role="group" aria-label="Detail"><button aria-pressed={mode === 'key'} onClick={() => set({ mode: 'key' })}>Key steps</button><button aria-pressed={mode === 'all'} onClick={() => set({ mode: 'all' })}>Every line</button></div>}
            {typeof document !== 'undefined' && document.fullscreenEnabled && <button className="btn ghost sm" onClick={() => { if (document.fullscreenElement) void document.exitFullscreen(); else void box.current?.requestFullscreen?.().catch(() => undefined) }}>{full ? 'Exit full screen' : 'Full screen'}</button>}
          </header>
          {error ? <p className="note bad" role="alert">{error}</p> : f && trace ? <>
            <p className={`note${f.kind === 'error' ? ' bad' : ''}`} aria-live={pl.on ? 'off' : 'polite'}><i>{pl.i + 1}</i><span><Inline text={f.note || ' '} /></span></p>
            <div className={`panels ${SIZES[Math.min(4, f.panels.length)] ?? ''}`}>{f.panels.length ? f.panels.map((p, k) => <PanelView key={k} p={p} />) : <div className="nopic"><p>This program has no picture. Follow the code, the variables and the output.</p></div>}</div>
            {trace.ask !== undefined && pl.i === pl.n - 1 && <Ask key={typed.length} text={trace.ask} busy={busy} onAnswer={answer} />}
            <Guess trace={trace} pl={pl} />
            <Bar pl={pl} />
            {typed.length > 0 && <p className="typed">You typed: {typed.map((t, k) => <code key={k}>{t || 'an empty line'}</code>)}<button className="btn ghost sm" onClick={again}>Start again</button></p>}
          </> : <div className="wait" aria-hidden="true"><span className="loading" /></div>}
        </section>
        <aside className="side" aria-label="Code and variables">
          <div className="card codecard"><div className="card-h"><b>Code</b><span>gold = the line that just ran</span></div>{trace && f ? <Running code={trace.code} line={f.line} bad={f.kind === 'error'} /> : <div className="wait" />}{say && <p className="words"><b>In plain words</b> <Inline text={say} /></p>}</div>
          <div className="card varcard" tabIndex={0} role="region" aria-label="Variables"><div className="card-h"><b>Variables</b><span>{f && f.stack.length ? <>in {f.stack.length > 4 ? '… ' : ''}{f.stack.slice(-4).map((s, i) => <code key={i}>{s}()</code>)}</> : 'main program'}</span></div>
            {f?.vars.length ? <table className="vars"><tbody>{f.vars.map(([k, v]) => <tr key={k} className={was.get(k) !== v ? 'new' : ''}><th scope="row">{k}</th><td>{v}</td></tr>)}</tbody></table> : <p className="empty">No variables yet.</p>}</div>
          <div className="card outcard"><div className="card-h"><b>Output</b><span>what print() wrote so far</span></div><pre className="out" tabIndex={0}>{trace && f ? trace.out.slice(0, f.out) || ' ' : ' '}</pre></div>
        </aside>
      </div>
    </div>
  )
}
