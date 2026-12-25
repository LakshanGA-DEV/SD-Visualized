// Two exercises made from the lesson's own code: fill in missing lines, and guess the next value.
import { parse, type Expr, type Stmt } from '../py/parse'
import { explain } from './explain'
import { runPlain } from './run'
import { readSource } from './source'
import { state } from '../py/values'
import type { Frame } from './types'

// ---------------------------------------------------------------- missing lines
const pad = (l: string) => /^\s*/.exec(l)![0]
/** Data such as a list of numbers cannot be guessed, so it is never hidden. */
const isData = (e: Expr | null): boolean => !!e && (e.t === 'str' || e.t === 'fstr' || (['list', 'tuple', 'dict', 'set'].includes(e.t) && (e as { items: unknown[] }).items.length > 0) || (e.t === 'un' && isData(e.e)))
/** What the line becomes to find out whether the program needs it. Null when the line should stay visible. */
function without(s: Stmt, line: string): string | null {
  const p = pad(line), t = line.trim()
  switch (s.t) {
    case 'assign': return isData(s.e) || (!p && s.e.t === 'num') || s.e.t === 'lambda' ? null : `${p}pass`
    case 'aug': case 'return': return s.t === 'return' && !s.e ? null : `${p}pass`
    case 'expr': return s.e.t === 'call' && s.e.f.t === 'attr' ? `${p}pass` : null
    case 'if': return t.startsWith('if ') && t.endsWith(':') ? t.replace(/^if (.*):$/, `${p}if not ($1):`) : null
    case 'while': return t.endsWith(':') ? `${p}while False:` : null
    case 'for': return t.endsWith(':') ? t.replace(/^for (.*?) in .*$/, `${p}for $1 in []:`) : null
    default: return null
  }
}
/** Every statement that fills exactly one line. */
function single(code: string, lines: string[]): [number, Stmt][] {
  const out: [number, Stmt][] = [], walk = (b: Stmt[]) => b.forEach(s => {
    const t = (lines[s.line - 1] ?? '').trim()
    if (!/^(elif|else|case|@)/.test(t)) try { parse(`def _():\n while True:\n  ${t}${t.endsWith(':') ? ' pass' : ''}\n`); out.push([s.line, s]) } catch { /* it goes on in the next line */ }
    if (s.t === 'if' || s.t === 'while' || s.t === 'for') { walk(s.a); walk(s.b) } else if (s.t === 'def' || s.t === 'class' || s.t === 'with') walk(s.body)
    else if (s.t === 'try') { walk(s.body); s.handlers.forEach(h => walk(h.body)); walk(s.orelse); walk(s.final) } else if (s.t === 'match') s.cases.forEach(c => walk(c.body))
  })
  walk(parse(code).body)
  return out
}
function shuffled<T>(xs: T[], seed: number): T[] { const a = [...xs]; let s = seed * 2654435761 + 1 >>> 0; for (let i = a.length - 1; i > 0; i--) { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 >>> 0; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]] } return a }
/** Chooses up to n lines the output depends on. The same seed gives the same lines. */
export function pickGaps(text: string, n: number, seed: number): number[] {
  const lines = readSource(text).shown, code = lines.join('\n'), ref = runPlain(code), limit = Math.max(20_000, state.ops * 3), words = explain(code), got: number[] = []
  if (ref.error) return []
  for (const [line, s] of shuffled(single(code, lines), seed)) {
    const now = lines[line - 1], bare = without(s, now)
    if (bare === null || now.trim().length > 74 || !words.has(line) || got.some(g => Math.abs(g - line) < 2)) continue
    const r = runPlain(lines.map((l, i) => (i === line - 1 ? bare : l)).join('\n'), limit)
    if (r.error || r.out !== ref.out) got.push(line)
    if (got.length === n) break
  }
  return got.sort((a, b) => a - b)
}
export interface Filled { ok: boolean; each: { ok: boolean; why: string }[]; error: string | null; out: string; want: string }
/** Runs the script with the learner's lines. A different line is right too, as long as the program prints the same. */
export function checkGaps(text: string, gaps: number[], answers: string[]): Filled {
  const lines = readSource(text).shown, ref = runPlain(lines.join('\n')), limit = Math.max(50_000, state.ops * 5)
  const put = (use: (k: number) => boolean) => lines.map((l, i) => { const k = gaps.indexOf(i + 1); return k >= 0 && use(k) ? pad(l) + (answers[k]?.trim() || 'pass') : l }).join('\n')
  const each = gaps.map((g, k) => {
    if (!answers[k]?.trim()) return { ok: false, why: 'This line is still empty.' }
    if (answers[k].trim() === lines[g - 1].trim()) return { ok: true, why: '' }
    const r = runPlain(put(x => x === k), limit)
    return r.error ? { ok: false, why: `${r.error.type}: ${r.error.message}` } : { ok: r.out === ref.out, why: r.out === ref.out ? 'Written differently, and it works.' : 'It runs, but the program prints something else.' }
  })
  const all = runPlain(put(() => true), limit)
  return { ok: !all.error && all.out === ref.out && each.every(e => e.ok), each, error: all.error && `Line ${all.error.line}: ${all.error.type}: ${all.error.message}`, out: all.out.slice(0, 4000), want: ref.out.slice(0, 4000) }
}

// ---------------------------------------------------------------- guess the next value
const SIMPLE = /^(-?\d[\d.]*|True|False|None|'[^'\\]{1,14}')$/
/** A variable that gets a new short value in the next step. */
export function nextValue(now: Frame | undefined, next: Frame | undefined): { name: string; answer: string } | null {
  if (!now || !next || next.kind !== 'step' || now.stack.join() !== next.stack.join()) return null
  const was = new Map(now.vars), v = next.vars.find(([k, x]) => was.get(k) !== x && SIMPLE.test(x))
  return v ? { name: v[0], answer: v[1] } : null
}
/** Quotes may be left out, and 2.0 equals 2. */
export function sameValue(typed: string, answer: string): boolean {
  const t = typed.trim(), bare = (s: string) => s.replace(/^(["'])(.*)\1$/, '$2')
  if (t === answer || bare(t) === bare(answer)) return true
  return /^-?[\d.]+$/.test(t) && /^-?[\d.]+$/.test(answer) ? Number(t) === Number(answer) : /^(true|false|none)$/i.test(answer) && t.toLowerCase() === answer.toLowerCase()
}
