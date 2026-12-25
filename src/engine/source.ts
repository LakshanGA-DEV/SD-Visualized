// Lessons are ordinary Python files. Comments that start with a sign tell the app what to show:
//   #@ array nums; at=lo,hi      a picture of a value          #: text with {values}   the note for a step
//   #? Label 1..20               an input you can change       #- (after a def)        do not step into this function
//   #% name ; n log n ; f(n)     measure steps against n       #~ rate=1,2,4 ; x       run again for several inputs
//   #$ O(n) ; O(1)               time and memory cost
import { parse, parseExpr, parseF, type FPart } from '../py/parse'
import type { Bench, Input, Sweep } from './types'

export interface NoteSpec { yes: FPart[]; no: FPart[] | null; yesAt: FPart[] | null; noAt: FPart[] | null }
export interface ViewSpec { kind: string; main: string; opts: Record<string, string>; line: number }
export interface Source {
  text: string
  /** the code without directives, as the learner sees it */
  shown: string[]
  /** source line → shown line */
  map: number[]
  notes: Map<number, NoteSpec>
  quiet: Set<number>
  views: ViewSpec[]
  inputs: Input[]
  benches: Bench[]
  sweep: Sweep | null
  cost: { time: string; space: string } | null
}

/** Splits on a character that is not inside brackets or quotes. */
export function splitTop(s: string, sep: string): string[] {
  const out: string[] = []
  let depth = 0, q = '', cur = ''
  for (const c of s) {
    if (q) { if (c === q) q = '' } else if (c === '"' || c === "'") q = c
    else if ('([{'.includes(c)) depth++
    else if (')]}'.includes(c)) depth--
    else if (c === sep && !depth) { out.push(cur); cur = ''; continue }
    cur += c
  }
  out.push(cur)
  return out.map(x => x.trim()).filter(Boolean)
}
function noteOf(raw: string, line: number): NoteSpec {
  const one = (t: string): [FPart[], FPart[] | null] => { const m = /^(.*?)(?:^|\s)@([\w{][^@]*)$/.exec(t.trim()); return m ? [parseF(m[1].trim(), true, line), parseF(m[2].trim(), true, line)] : [parseF(t.trim(), true, line), null] }
  const k = raw.indexOf(' || '), [yes, yesAt] = one(k < 0 ? raw : raw.slice(0, k)), alt = k < 0 ? null : one(raw.slice(k + 4))
  return { yes, yesAt, no: alt?.[0] ?? null, noAt: alt?.[1] ?? null }
}
const DEFAULT_SIZES = [8, 16, 32, 64, 128]
function inputOf(code: string, spec: string, line: number): Input | null {
  const m = /^(\w+)\s*=\s*(.+?)\s*$/.exec(code)
  if (!m) return null
  const base = { name: m[1], line, value: m[2] }
  const r = /^(.*?)\s*(-?[\d.]+)\.\.(-?[\d.]+?)(?:\s+by\s+([\d.]+))?$/.exec(spec)
  if (r) return { ...base, label: r[1].trim() || m[1], type: 'range', min: +r[2], max: +r[3], step: r[4] ? +r[4] : 1 }
  const c = /^(.*?)\s*:\s*([^|]+(?:\|[^|]+)+)$/.exec(spec)
  if (c) return { ...base, label: c[1], type: 'choice', options: c[2].split('|').map(x => x.trim()) }
  return { ...base, label: spec || m[1], type: 'text' }
}

export function readSource(text: string): Source {
  const src: Source = { text, shown: [], map: [0], notes: new Map(), quiet: new Set(), views: [], inputs: [], benches: [], sweep: null, cost: null }
  const lines = text.replace(/\r\n?/g, '\n').replace(/\s+$/, '').split('\n')
  let comments = new Map<number, string>()
  try { comments = parse(text).comments } catch { lines.forEach((l, i) => { const m = /#[@:?\-%~$].*$/.exec(l); if (m) comments.set(i + 1, m[0]) }) }
  lines.forEach((l, i) => {
    const line = i + 1, c = comments.get(line) ?? '', at = c ? l.lastIndexOf(c) : -1, code = at >= 0 ? l.slice(0, at).trimEnd() : l, sign = c.slice(0, 2), body = c.slice(2).trim()
    const directive = /^#[@:?\-%~$]/.test(c) && (sign !== '#-' || /^#-\s*$/.test(c))
    if (directive) {
      if (sign === '#@') { const [head, ...rest] = splitTop(body, ';'), k = head.search(/\s|$/); src.views.push({ kind: head.slice(0, k), main: head.slice(k).trim(), line, opts: Object.fromEntries(rest.map(o => { const e = o.indexOf('='); return [o.slice(0, e).trim(), o.slice(e + 1).trim()] })) }) }
      else if (sign === '#:') src.notes.set(line, noteOf(body, line))
      else if (sign === '#-') src.quiet.add(line)
      else if (sign === '#?') { const n = inputOf(code.trim(), body, line); if (n) src.inputs.push(n) }
      else if (sign === '#$') { const [time, space] = splitTop(body, ';'); src.cost = { time, space: space ?? '' } }
      else if (sign === '#%') { const p = splitTop(body, ';'); src.benches.push({ label: p[0], theory: p[1], expr: p[2], sizes: p[3] ? p[3].split(',').map(Number) : DEFAULT_SIZES }) }
      else if (sign === '#~') { const [a, b] = splitTop(body, ';'), e = a.indexOf('='); src.sweep = { input: a.slice(0, e).trim(), values: a.slice(e + 1).split(',').map(Number), outputs: splitTop(b, ',').map(o => { const k = o.indexOf(':'); return k < 0 ? { label: o, expr: o } : { label: o.slice(0, k).trim(), expr: o.slice(k + 1).trim() } }) } }
      if (!code.trim()) { src.map[line] = src.shown.length; return }
    }
    src.shown.push(directive ? code : l)
    src.map[line] = src.shown.length
  })
  while (src.shown.length && !src.shown[0].trim()) { src.shown.shift(); src.map = src.map.map(v => Math.max(0, v - 1)) }
  return src
}

/** True for values such as 5, -2.5, "text", [1, 2] or {"a": 1}: nothing that could run code. */
export function isLiteral(text: string): boolean {
  const ok = (e: any): boolean => e.t === 'num' || e.t === 'str' || e.t === 'const' || (e.t === 'un' && e.op === '-' && e.e.t === 'num') || ((e.t === 'list' || e.t === 'tuple' || e.t === 'set') && e.items.every(ok)) || (e.t === 'dict' && e.items.every(([k, v]: any) => k && ok(k) && ok(v)))
  try { return ok(parseExpr(text)) } catch { return false }
}
/** Puts the learner's values into the source. */
export function withInputs(text: string, values: Record<string, string>): string {
  const src = readSource(text)
  if (!src.inputs.some(i => values[i.name] !== undefined)) return text
  const lines = text.split('\n')
  for (const i of src.inputs) { const v = values[i.name]; if (v !== undefined && !v.includes('\n') && isLiteral(v)) lines[i.line - 1] = lines[i.line - 1].replace(/^(\s*\w+\s*=\s*)(.+?)(\s*#\?.*)$/, (_, a: string, _b: string, c: string) => a + v + c) }
  return lines.join('\n')
}
