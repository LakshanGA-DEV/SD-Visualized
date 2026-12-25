// Runs a lesson or your own program and records what happens at every step.
import { PyFn, Program, type Env, type Lookup, type StepKind, type Tracer, type World } from '../py/interp'
import type { FPart } from '../py/parse'
import { F, isNum, num, raise, state } from '../py/values'
import { readSource, withInputs, type Source } from './source'
import { makeView, plain, short, variables, type Active, type CallNode, type View } from './views'
import type { Frame, Mode, Panel, Tone, Trace } from './types'

const FRAME_LIMIT = 700
interface Call { fn: PyFn; env: Env; quiet: boolean; node: number }

class Recorder implements Tracer {
  frames: Frame[] = []
  truncated = false
  steps = 0
  calls: CallNode[] = []
  private stack: Call[] = []
  private muted = false
  /** the running functions at the moment something went wrong, before they are all left */
  private broken: Call[] | null = null
  private value: any = null
  private act: Active = { nodes: new Map(), edges: [] }
  private views: View[] = []
  private last: { json: string; panel: Panel }[] = []
  private notes = new Map<number, { yes: () => string; no: (() => string) | null; yesAt: (() => string) | null; noAt: (() => string) | null }>()
  private track: Set<string>
  constructor(private p: Program, private src: Source, private mode: Mode) {
    const text = (f: FPart[] | null) => (f ? p.watchText(f, this.look) : null)
    src.notes.forEach((n, line) => this.notes.set(line, { yes: text(n.yes)!, no: text(n.no), yesAt: text(n.yesAt), noAt: text(n.noAt) }))
    this.views = src.views.map(v => makeView(v, { program: p, look: this.look, active: () => this.act, calls: this.calls }))
    this.track = new Set(src.views.filter(v => v.kind === 'calltree').map(v => v.main))
  }
  /** Finds a name the way a reader would: in the running function, then in its callers, then globally. */
  look: Lookup = name => {
    if (name === '_') return this.value
    for (let i = this.stack.length - 1; i >= 0; i--) for (let e: Env | null = this.stack[i].env; e; e = e.up) { const v = e.vars.get(name); if (v !== undefined) return v }
    const v = this.p.globals.vars.get(name) ?? this.p.builtin(name)
    if (v !== undefined) return v
    return this.p.globals.vars.has(name) ? null : raise('NameError', `name '${name}' is not defined`)
  }
  enter(fn: PyFn, env: Env) {
    if (this.muted) return
    const top = this.stack[this.stack.length - 1], quiet = !!top?.quiet || this.src.quiet.has(fn.line)
    let node = top?.node ?? -1
    if (this.track.has(fn.name) && this.calls.length < 400) { node = this.calls.length; this.calls.push({ id: node, parent: top?.node ?? -1, name: fn.name, args: new Map(env.vars), ret: null, open: true }) }
    this.stack.push({ fn, env, quiet, node })
    if (!quiet && this.src.notes.has(fn.line)) this.step(fn.line, env, 'do', null)
  }
  leave(value: any, failed: boolean) {
    if (this.muted) return
    this.broken = failed ? this.broken ?? [...this.stack] : null
    const c = this.stack.pop()
    if (c && this.track.has(c.fn.name) && c.node >= 0 && this.calls[c.node]) { const n = this.calls[c.node]; n.open = false; n.ret = failed ? 'error' : value === null ? '' : plain(value, 14); if (!n.ret) n.ret = null }
  }
  step(line: number, env: Env, kind: StepKind, value: any) {
    if (this.muted) return
    this.steps++
    this.broken = null
    if (this.stack[this.stack.length - 1]?.quiet) return
    const n = this.notes.get(line), no = (kind === 'test' && !value) || kind === 'end'
    if (n ? no && !n.no && (this.mode === 'key' || kind === 'end') : this.mode === 'key') return
    if (kind === 'end' && !n) return
    if (this.frames.length >= FRAME_LIMIT) { this.truncated = true; return }
    this.value = value
    this.quietly(() => {
      const t = n ? (no ? n.no : n.yes) : null, at = n ? (no ? n.noAt : n.yesAt) : null
      if (n) this.setActive(at)
      const note = t ? safe(t) : this.auto(line, kind, value)
      this.push(line, note, 'step', env.fn || !this.stack.length ? env : this.stack[this.stack.length - 1].env)
    })
  }
  private quietly(f: () => void) { const { line, ops } = state; this.muted = true; try { f() } finally { this.muted = false; state.line = line; state.ops = ops } }
  private setActive(at: (() => string) | null) {
    this.act = { nodes: new Map(), edges: [] }
    if (!at) return
    for (const part of safe(at).split(',').map(s => s.trim()).filter(Boolean)) {
      const mark = /[!?+]$/.exec(part)?.[0], tone: Tone = mark === '!' ? 'bad' : mark === '+' ? 'done' : mark === '?' ? 'dim' : 'cur', chain = part.replace(/[!?+]$/, '').split('>').map(s => s.trim())
      if (chain.length === 1) this.act.nodes.set(chain[0], tone)
      for (let i = 1; i < chain.length; i++) this.act.edges.push({ a: chain[i - 1], b: chain[i], tone })
    }
  }
  private auto(line: number, kind: StepKind, v: any): string {
    const code = (this.src.shown[this.src.map[line] - 1] ?? '').trim()
    if (kind === 'test' && code.startsWith('case')) return `\`${code.replace(/:\s*$/, '')}\` ${v ? '**fits**' : 'does not fit'}`
    if (kind === 'test') return `\`${code.replace(/^(if|elif|while)\s+|:.*$/g, '')}\` is **${v ? 'True' : 'False'}**`
    if (kind === 'loop') return `Next in the loop: \`${/^for\s+(.+?)\s+in\b/.exec(code)?.[1] ?? 'item'}\` = \`${short(v, 40)}\``
    if (kind === 'return') return code.startsWith('yield') ? `Hand out \`${short(v, 50)}\` and pause here` : `Return \`${short(v, 50)}\``
    const m = /^([\w.]+(?:\[[^=]*\])?(?:\s*,\s*[\w.]+)*)\s*(?:[-+*/%&|^]|\/\/|\*\*|<<|>>)?=(?!=)/.exec(code)
    return m ? `\`${m[1]}\` is now \`${short(v, 50)}\`` : `Run \`${code.length > 70 ? code.slice(0, 69) + '…' : code}\``
  }
  private push(line: number, note: string, kind: Frame['kind'], env: Env) {
    const panels: Panel[] = []
    this.views.forEach((v, i) => {
      let p: Panel | null = null
      try { p = v.build() } catch { p = null }
      if (p) { const json = JSON.stringify(p); if (this.last[i]?.json !== json) this.last[i] = { json, panel: p } } // unchanged pictures are shared between frames
      if (this.last[i]) panels.push(this.last[i].panel)
    })
    this.frames.push({ line: this.src.map[line] ?? 0, note, kind, vars: variables(env.vars), stack: this.stack.filter(c => !c.quiet).map(c => c.fn.name), panels, out: this.p.out.length })
  }
  finish(error: Trace['error'], ask?: { line: number; text: string }) {
    this.quietly(() => {
      this.stack = error || ask ? this.broken ?? this.stack : []
      this.act = { nodes: new Map(), edges: [] }
      const g = this.p.globals
      if (ask) this.push(ask.line, ask.text ? `The program asks: **${ask.text.trim()}**` : 'The program waits for your input.', 'end', this.stack[this.stack.length - 1]?.env ?? g)
      else if (error) this.push(error.line, `**${error.type}**: ${error.message}`, 'error', this.stack[this.stack.length - 1]?.env ?? g)
      else this.push(0, this.truncated ? 'The program has finished. The later steps are not shown because there were too many.' : 'The program has finished.', 'end', g)
    })
  }
}
const safe = (f: () => string) => { try { return f() } catch { return '…' } }

export function runSource(text: string, values: Record<string, string> = {}, mode: Mode = 'key', world: World = {}): Trace {
  const t0 = performance.now(), src = readSource(withInputs(text, values)), p = new Program(world)
  const m: Mode = src.notes.size ? mode : 'all'
  let rec: Recorder
  try { rec = new Recorder(p, src, m) } catch (e) {
    const err = { type: 'SyntaxError', message: e instanceof Error ? e.message : String(e), line: 0 }
    return { frames: [{ line: 0, note: `**${err.type}**: ${err.message}`, kind: 'error', vars: [], stack: [], panels: [], out: 0 }], code: src.shown, out: '', error: err, steps: 0, truncated: false, ms: 0 }
  }
  const stop = p.run(src.text, rec, 2e6), ask = stop?.ask, error = ask === undefined ? stop : null
  rec.finish(error, ask === undefined ? undefined : { line: stop!.line, text: ask })
  return { frames: rec.frames, code: src.shown, out: p.out, error: error && { ...error, line: src.map[error.line] ?? 0 }, steps: rec.steps, truncated: rec.truncated, ms: performance.now() - t0, ask }
}
/** Runs without recording: for tests, sweeps and exercises. */
export function runPlain(text: string, limit = 2e6) { const p = new Program(), error = p.run(text, null, limit); return { p, out: p.out, error } }

/** Counts the statements one call needs at growing sizes. */
export function measure(text: string, onPoint: (label: string, n: number, steps: number) => void) {
  const src = readSource(text), p = new Program()
  p.run(src.text, null, 2e6)
  for (const b of src.benches) for (const n of b.sizes) {
    p.globals.vars.set('n', n)
    const e = p.run(`_bench_input = ${b.expr.includes('|') ? b.expr.slice(0, b.expr.indexOf('|')) : 'None'}`, null, 2e6)
    if (e) throw new Error(`${e.type}: ${e.message}`)
    p.globals.vars.set('x', p.globals.vars.get('_bench_input'))
    const err = p.run(b.expr.includes('|') ? b.expr.slice(b.expr.indexOf('|') + 1).trim() : b.expr, null, 6e6)
    if (err) throw new Error(`${err.type}: ${err.message}`)
    onPoint(b.label, n, state.ops)
  }
}
/** Runs a simulation again for several values of one input. */
export function sweep(text: string, onPoint: (label: string, x: number, y: number) => void, over?: { input: string; values: number[] }) {
  const src = readSource(text), s = src.sweep
  if (!s) return
  for (const v of over?.values ?? s.values) {
    const { p, error } = runPlain(withInputs(text, { [over?.input ?? s.input]: String(v) }))
    if (error) throw new Error(`${error.type}: ${error.message}`)
    for (const o of s.outputs) { const y = p.eval(o.expr); if (isNum(y)) onPoint(o.label, v, num(y)) }
  }
}

// ---------------------------------------------------------------- exercises
export interface Check { call: string; want: string; got: string; ok: boolean }
/** Runs the learner's answer against test calls such as "add(2, 3)" == "5". */
export function checkAnswer(code: string, tests: [string, string][]): { checks: Check[]; error: string | null; out: string } {
  const { p, error } = runPlain(code, 1e6)
  if (error) return { checks: [], error: `Line ${error.line}: ${error.type}: ${error.message}`, out: p.out }
  const checks = tests.map(([call, want]) => {
    const e = p.run(`_want = ${want}\n_got = ${call}\n_ok = _got == _want`, null, 1e6)
    return e ? { call, want, got: `${e.type}: ${e.message}`, ok: false } : { call, want, got: short(p.globals.vars.get('_got'), 80), ok: p.globals.vars.get('_ok') === true }
  })
  return { checks, error: null, out: p.out }
}
export { F }
