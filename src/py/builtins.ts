// Built-in functions, the methods of text, lists, dicts, sets, and iteration.
import { asInt, Bound, Bytes, chars, Deque, Dict, eq, err, F, format, hooks, isInt, isNum, Iter, key, lt, Native, norm, num, Obj, fixed, PyClass, PyErr, PySet, raise, Range, repr, special, str, Tup, truth, Type, typeName, WIDE, EXC, find, identity } from './values'

const call = (f: any, args: any[]) => hooks.call(f, args)

// ---------------------------------------------------------------- iteration
export function iterate(v: any): Iterator<any> {
  if (Array.isArray(v)) return listIter(v)
  if (v instanceof Tup || v instanceof Bytes) return v.a[Symbol.iterator]()
  if (typeof v === 'string') return v[Symbol.iterator]()
  if (v instanceof Range) return rangeIter(v)
  if (v instanceof Dict) return guard(v, [...v.m.values()].map(e => e[0]))
  if (v instanceof PySet) return guard(v, [...v.m.values()])
  if (v instanceof Deque) return [...v.a][Symbol.iterator]()
  if (v instanceof Iter) return v
  if (v instanceof Obj) {
    const h = special(v, '__iter__')
    if (h) return iterate(call(h, [v]))
    if (special(v, '__next__')) return { next() { try { return { done: false, value: call(special(v, '__next__'), [v]) } } catch (e) { if (e instanceof PyErr && e.exc.cls === EXC.StopIteration) return { done: true, value: null }; throw e } } }
  }
  return raise('TypeError', `'${typeName(v)}' object is not iterable`)
}
function* rangeIter(r: Range) { if (r.s > 0) for (let i = r.a; i < r.b; i += r.s) yield i; else for (let i = r.a; i > r.b; i += r.s) yield i }
function* listIter(a: any[]) { for (let i = 0; i < a.length; i++) yield a[i] }
/** Changing the size of a dict or set while looping over it is an error in Python too. */
function* guard(o: Dict | PySet, items: any[]) { const n = o.m.size; for (const x of items) { if (o.m.size !== n) raise('RuntimeError', `${o instanceof Dict ? 'dictionary' : 'Set'} changed size during iteration`); yield x } }
export function toArray(v: any): any[] {
  if (Array.isArray(v)) return v.slice()
  if (v instanceof Tup || v instanceof Deque || v instanceof Bytes) return v.a.slice()
  const out: any[] = [], it = iterate(v)
  for (let r = it.next(); !r.done; r = it.next()) { out.push(r.value); if (out.length > 5e6) raise('MemoryError', 'the list became too long') }
  return out
}
export const asIter = (it: Iterator<any>, name: string) => new Iter(it, name)

// ---------------------------------------------------------------- containers
export const dictOf = (pairs: [any, any][] = [], kind = '') => { const d = new Dict(); d.kind = kind; for (const [k, v] of pairs) dset(d, k, v); return d }
export const setOf = (items: any[]) => { const s = new PySet(); for (const x of items) sadd(s, x); return s }
export const sadd = (s: PySet, x: any) => { const k = key(x); if (!s.m.has(k)) s.m.set(k, x) }
export const dset = (d: Dict, k: any, v: any) => { const h = key(k), e = d.m.get(h); if (e) e[1] = v; else d.m.set(h, [k, v]) }
export function dget(d: Dict, k: any): any {
  const e = d.m.get(key(k))
  if (e) return e[1]
  if (d.kind === 'Counter') return 0
  if (d.kind === 'defaultdict' && d.def) { const v = call(d.def, []); d.m.set(key(k), [k, v]); return v }
  throw err('KeyError', k)
}
export function len(v: any): number {
  if (typeof v === 'string') return WIDE.test(v) ? Array.from(v).length : v.length
  if (Array.isArray(v)) return v.length
  if (v instanceof Tup || v instanceof Deque || v instanceof Bytes) return v.a.length
  if (v instanceof Dict || v instanceof PySet) return v.m.size
  if (v instanceof Range) return v.n
  const h = special(v, '__len__')
  return h ? call(h, [v]) : raise('TypeError', `object of type '${typeName(v)}' has no len()`)
}
export function contains(c: any, x: any): boolean {
  if (c instanceof Dict || c instanceof PySet) return c.m.has(key(x))
  if (typeof c === 'string') return typeof x === 'string' ? c.includes(x) : raise('TypeError', `'in <string>' requires string as left operand, not ${typeName(x)}`)
  if (c instanceof Range) { if (!isInt(x)) return false; const n = Number(x); return (c.s > 0 ? n >= c.a && n < c.b : n <= c.a && n > c.b) && (n - c.a) % c.s === 0 }
  const h = special(c, '__contains__')
  if (h) return truth(call(h, [c, x]))
  const it = iterate(c)
  for (let r = it.next(); !r.done; r = it.next()) if (eq(r.value, x)) return true
  return false
}
const idx = (i: any, n: number, what: string): number => { const k = asInt(i, 'an index'), j = k < 0 ? k + n : k; if (j < 0 || j >= n) raise('IndexError', `${what} index out of range`); return j }
export class Slice { constructor(public a: any, public b: any, public c: any) {} }
export function sliceRange(s: Slice, n: number): number[] {
  const st = s.c === null ? 1 : asInt(s.c)
  if (st === 0) raise('ValueError', 'slice step cannot be zero')
  const lim = (v: any, d: number, lo: number, hi: number) => { if (v === null) return d; let k = asInt(v); if (k < 0) k += n; return Math.min(hi, Math.max(lo, k)) }
  const out: number[] = []
  if (st > 0) for (let i = lim(s.a, 0, 0, n), b = lim(s.b, n, 0, n); i < b; i += st) out.push(i)
  else for (let i = lim(s.a, n - 1, -1, n - 1), b = lim(s.b, -1, -1, n - 1); i > b; i += st) out.push(i)
  return out
}
export function getItem(o: any, i: any): any {
  if (i instanceof Slice) {
    if (typeof o === 'string') { const c = chars(o); return sliceRange(i, c.length).map(k => c[k]).join('') }
    if (Array.isArray(o)) return (i.c === null || i.c === 1) ? sliceFast(o, i) : sliceRange(i, o.length).map(k => o[k])
    if (o instanceof Tup) return new Tup(sliceRange(i, o.a.length).map(k => o.a[k]))
    if (o instanceof Bytes) return new Bytes(sliceRange(i, o.a.length).map(k => o.a[k]))
    if (o instanceof Range) { const r = sliceRange(i, o.n), st = i.c === null ? 1 : asInt(i.c); return r.length ? new Range(o.a + r[0] * o.s, o.a + (r[r.length - 1] + st) * o.s, o.s * st) : new Range(0, 0, 1) }
  } else {
    if (Array.isArray(o)) { if (!isInt(i)) raise('TypeError', `list indices must be integers or slices, not ${typeName(i)}`); return o[idx(i, o.length, 'list')] }
    if (o instanceof Dict) return dget(o, i)
    if (typeof o === 'string') { if (!isInt(i)) raise('TypeError', `string indices must be integers, not '${typeName(i)}'`); const c = chars(o); return c[idx(i, c.length, 'string')] }
    if (o instanceof Tup) { if (!isInt(i)) raise('TypeError', `tuple indices must be integers or slices, not ${typeName(i)}`); return o.a[idx(i, o.a.length, 'tuple')] }
    if (o instanceof Deque) return o.a[idx(i, o.a.length, 'deque')]
    if (o instanceof Bytes) return o.a[idx(i, o.a.length, 'index')]
    if (o instanceof Range) return o.a + idx(i, o.n, 'range object') * o.s
  }
  const h = special(o, '__getitem__')
  if (h) return call(h, [o, i])
  if (o instanceof Type || o instanceof PyClass) return o // type hints such as list[int]
  return raise('TypeError', `'${typeName(o)}' object is not subscriptable`)
}
function sliceFast(o: any[], s: Slice) { const n = o.length, f = (v: any, d: number) => { if (v === null) return d; const k = asInt(v); return Math.min(n, Math.max(0, k < 0 ? k + n : k)) }; return o.slice(f(s.a, 0), Math.max(f(s.a, 0), f(s.b, n))) }
export function setItem(o: any, i: any, v: any): void {
  if (Array.isArray(o)) {
    if (i instanceof Slice) { const r = sliceRange(i, o.length), st = i.c === null ? 1 : asInt(i.c), src = toArray(v); if (st !== 1) { if (src.length !== r.length) raise('ValueError', `attempt to assign sequence of size ${src.length} to extended slice of size ${r.length}`); r.forEach((k, j) => { o[k] = src[j] }) } else { const from = r.length ? r[0] : Math.min(o.length, Math.max(0, i.a === null ? 0 : asInt(i.a) < 0 ? asInt(i.a) + o.length : asInt(i.a))); o.splice(from, r.length, ...src) } return }
    if (!isInt(i)) raise('TypeError', `list indices must be integers or slices, not ${typeName(i)}`)
    o[idx(i, o.length, 'list assignment')] = v; return
  }
  if (o instanceof Dict) { dset(o, i, v); return }
  if (o instanceof Deque) { o.a[idx(i, o.a.length, 'deque')] = v; return }
  const h = special(o, '__setitem__')
  if (h) { call(h, [o, i, v]); return }
  raise('TypeError', `'${typeName(o)}' object does not support item assignment`)
}
export function delItem(o: any, i: any): void {
  if (Array.isArray(o)) { if (i instanceof Slice) { const r = new Set(sliceRange(i, o.length)); const kept = o.filter((_, k) => !r.has(k)); o.length = 0; o.push(...kept) } else o.splice(idx(i, o.length, 'list assignment'), 1); return }
  if (o instanceof Dict) { if (!o.m.delete(key(i))) throw err('KeyError', i); return }
  const h = special(o, '__delitem__')
  if (h) { call(h, [o, i]); return }
  raise('TypeError', `'${typeName(o)}' object doesn't support item deletion`)
}

// ---------------------------------------------------------------- sorting
export function sortBy(a: any[], keyFn: any, reverse: boolean): any[] {
  const ks = keyFn === null || keyFn === undefined ? a : a.map(x => call(keyFn, [x])), order = a.map((_, i) => i)
  const c = (i: number, j: number) => (lt(ks[i], ks[j]) ? -1 : lt(ks[j], ks[i]) ? 1 : 0)
  if (ks.length > 1) order.sort(reverse ? (i, j) => c(j, i) || i - j : (i, j) => c(i, j) || i - j)
  return order.map(i => a[i])
}
const kwOf = (kw: Map<string, any> | undefined, n: string, d: any) => (kw?.has(n) ? kw.get(n) : d)

// ---------------------------------------------------------------- arithmetic used by sum()
export function add(a: any, b: any): any {
  if (typeof a === 'number' && typeof b === 'number') { const r = a + b; return Number.isSafeInteger(r) ? r : norm(BigInt(a) + BigInt(b)) }
  if (typeof a === 'string' && typeof b === 'string') return a + b
  if (isNum(a) && isNum(b)) return a instanceof F || b instanceof F ? new F(num(a) + num(b)) : norm(BigInt(a) + BigInt(b))
  if (Array.isArray(a) && Array.isArray(b)) return a.concat(b)
  if (a instanceof Tup && b instanceof Tup) return new Tup(a.a.concat(b.a))
  if (a instanceof Bytes && b instanceof Bytes) return new Bytes(a.a.concat(b.a))
  if (a instanceof Dict && b instanceof Dict && a.kind === 'Counter') { const d = dictOf([...a.m.values()], 'Counter'); for (const [k, v] of b.m.values()) dset(d, k, add(dget(d, k), v)); return d }
  const h = special(a, '__add__')
  if (h) return call(h, [a, b])
  const r = special(b, '__radd__')
  if (r) return call(r, [b, a])
  if (typeof a === 'string') return raise('TypeError', `can only concatenate str (not "${typeName(b)}") to str`)
  return raise('TypeError', `unsupported operand type(s) for +: '${typeName(a)}' and '${typeName(b)}'`)
}

// ---------------------------------------------------------------- methods
type M = (o: any, a: any[], kw?: Map<string, any>) => any
const code = (s: string) => Array.from(s)
const every = (re: RegExp) => (s: string) => s.length > 0 && re.test(s)
const strip = (s: string, set: any, l: boolean, r: boolean) => { const ok = typeof set === 'string' ? (c: string) => set.includes(c) : (c: string) => /\s/.test(c); let a = 0, b = s.length; if (l) while (a < b && ok(s[a])) a++; if (r) while (b > a && ok(s[b - 1])) b--; return s.slice(a, b) }
const pad = (s: string, n: number, c: string, left: boolean) => { const k = Math.max(0, n - len(s)); return left ? c.repeat(k) + s : s + c.repeat(k) }
function split(s: string, sep: any, max: any): string[] {
  const m = max === undefined ? -1 : asInt(max)
  if (sep === null || sep === undefined) { const t = s.trimStart(); if (!t.trim()) return []; if (m < 0) return t.trimEnd().split(/\s+/); const out: string[] = []; let rest = t; while (out.length < m) { const k = /\s+/.exec(rest); if (!k) break; out.push(rest.slice(0, k.index)); rest = rest.slice(k.index + k[0].length) } if (rest) out.push(rest); return out }
  if (sep === '') raise('ValueError', 'empty separator')
  const p = s.split(sep)
  return m < 0 || p.length <= m + 1 ? p : [...p.slice(0, m), p.slice(m).join(sep)]
}
const encoder = new TextEncoder()
const STR: Record<string, M> = {
  join: (s, [x]) => toArray(x).map((v, i) => (typeof v === 'string' ? v : raise('TypeError', `sequence item ${i}: expected str instance, ${typeName(v)} found`))).join(s),
  split: (s, a, kw) => split(s, a[0] ?? kwOf(kw, 'sep', null), a[1] ?? kwOf(kw, 'maxsplit', undefined)),
  rsplit: (s, [sep, m]) => { const p = split(s, sep, undefined), k = m === undefined ? p.length : asInt(m); return p.length <= k + 1 ? p : [p.slice(0, p.length - k).join(sep), ...p.slice(p.length - k)] },
  strip: (s, [c]) => strip(s, c, true, true), lstrip: (s, [c]) => strip(s, c, true, false), rstrip: (s, [c]) => strip(s, c, false, true),
  upper: s => s.toUpperCase(), lower: s => s.toLowerCase(), casefold: s => s.toLowerCase(), title: s => s.toLowerCase().replace(/[a-z]+/g, (w: string) => w[0].toUpperCase() + w.slice(1)), capitalize: s => s.slice(0, 1).toUpperCase() + s.slice(1).toLowerCase(), swapcase: s => code(s).map(c => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join(''),
  replace: (s, [a, b, n]) => { if (n === undefined) return s.split(a).join(b); const p = s.split(a), k = Math.min(asInt(n), p.length - 1); return p.slice(0, k + 1).join(b) + (p.length > k + 1 ? a + p.slice(k + 1).join(a) : '') },
  startswith: (s, [p, i]) => (p instanceof Tup ? p.a : [p]).some((x: string) => s.startsWith(x, i ?? 0)), endswith: (s, [p]) => (p instanceof Tup ? p.a : [p]).some((x: string) => s.endsWith(x)),
  find: (s, [x, a]) => s.indexOf(x, a ?? 0), rfind: (s, [x]) => s.lastIndexOf(x), index: (s, [x, a]) => { const i = s.indexOf(x, a ?? 0); return i < 0 ? raise('ValueError', 'substring not found') : i },
  count: (s, [x]) => (x === '' ? s.length + 1 : s.split(x).length - 1),
  isdigit: every(/^\d+$/), isnumeric: every(/^\d+$/), isdecimal: every(/^\d+$/), isalpha: every(/^\p{L}+$/u), isalnum: every(/^[\p{L}\p{N}]+$/u), isspace: every(/^\s+$/), isupper: s => s !== s.toLowerCase() && s === s.toUpperCase(), islower: s => s !== s.toUpperCase() && s === s.toLowerCase(), isidentifier: every(/^[\p{L}_][\p{L}\p{N}_]*$/u),
  ljust: (s, [n, c]) => pad(s, n, c ?? ' ', false), rjust: (s, [n, c]) => pad(s, n, c ?? ' ', true), center: (s, [n, c]) => { const k = Math.max(0, n - len(s)), l = (k >> 1) + (k & n & 1); return (c ?? ' ').repeat(l) + s + (c ?? ' ').repeat(k - l) },
  zfill: (s, [n]) => (/^[+-]/.test(s) ? s[0] + pad(s.slice(1), n - 1, '0', true) : pad(s, n, '0', true)),
  splitlines: s => { const p = s.split(/\r?\n/); if (p[p.length - 1] === '') p.pop(); return p },
  partition: (s, [x]) => { const i = s.indexOf(x); return new Tup(i < 0 ? [s, '', ''] : [s.slice(0, i), x, s.slice(i + x.length)]) },
  rpartition: (s, [x]) => { const i = s.lastIndexOf(x); return new Tup(i < 0 ? ['', '', s] : [s.slice(0, i), x, s.slice(i + x.length)]) },
  removeprefix: (s, [x]) => (s.startsWith(x) ? s.slice(x.length) : s), removesuffix: (s, [x]) => (x && s.endsWith(x) ? s.slice(0, -x.length) : s),
  encode: (s, [enc]) => { if (enc && /^(ascii|latin-1)$/i.test(enc)) { const lim = /ascii/i.test(enc) ? 128 : 256; return new Bytes(code(s).map(c => { const n = c.codePointAt(0)!; return n < lim ? n : raise('UnicodeEncodeError', `'${enc}' codec can't encode character ${repr(c)}`) })) } return new Bytes(Array.from(encoder.encode(s))) },
  format: (s, a, kw) => { let n = 0; return s.replace(/\{(\w*)(?::([^{}]*))?\}/g, (_: string, k: string, spec: string) => format(k === '' ? a[n++] : /^\d+$/.test(k) ? a[+k] : kw?.get(k), spec ?? '')) },
}
const at = (a: any[], i: any) => { const k = asInt(i); return Math.max(0, Math.min(a.length, k < 0 ? k + a.length : k)) }
const LIST: Record<string, M> = {
  append: (a, [x]) => { a.push(x); return null }, extend: (a, [x]) => { for (const v of toArray(x)) a.push(v); return null },
  pop: (a, [i]) => { if (!a.length) raise('IndexError', 'pop from empty list'); if (i === undefined) return a.pop(); return a.splice(idx(i, a.length, 'pop'), 1)[0] },
  insert: (a, [i, x]) => { a.splice(at(a, i), 0, x); return null }, remove: (a, [x]) => { const i = a.findIndex((v: any) => eq(v, x)); if (i < 0) raise('ValueError', 'list.remove(x): x not in list'); a.splice(i, 1); return null },
  index: (a, [x, s, e]) => { for (let i = s === undefined ? 0 : at(a, s); i < (e === undefined ? a.length : at(a, e)); i++) if (eq(a[i], x)) return i; return raise('ValueError', `${repr(x)} is not in list`) },
  count: (a, [x]) => a.filter((v: any) => eq(v, x)).length, reverse: a => { a.reverse(); return null }, clear: a => { a.length = 0; return null }, copy: a => a.slice(),
  sort: (a, _, kw) => { const s = sortBy(a.slice(), kwOf(kw, 'key', null), truth(kwOf(kw, 'reverse', false))); for (let i = 0; i < s.length; i++) a[i] = s[i]; return null },
}
const pairs = (x: any): [any, any][] => (x instanceof Dict ? [...x.m.values()].map(e => [e[0], e[1]]) : toArray(x).map(p => { const q = toArray(p); return [q[0], q[1]] }))
const view = (name: string, d: Dict, f: (e: [any, any]) => any) => { const v = new Iter(iterateView(d, f), name); return v }
function* iterateView(d: Dict, f: (e: [any, any]) => any) { const n = d.m.size; for (const e of Array.from(d.m.values())) { if (d.m.size !== n) raise('RuntimeError', 'dictionary changed size during iteration'); yield f(e) } }
const DICT: Record<string, M> = {
  get: (d, [k, v]) => { const e = d.m.get(key(k)); return e ? e[1] : v ?? null },
  items: d => view('dict_items', d, e => new Tup([e[0], e[1]])), keys: d => view('dict_keys', d, e => e[0]), values: d => view('dict_values', d, e => e[1]),
  pop: (d, a) => { const e = d.m.get(key(a[0])); if (e) { d.m.delete(key(a[0])); return e[1] } if (a.length > 1) return a[1]; throw err('KeyError', a[0]) },
  setdefault: (d, [k, v]) => { const e = d.m.get(key(k)); if (e) return e[1]; dset(d, k, v ?? null); return v ?? null },
  update: (d, [x], kw) => { if (x !== undefined) { if (d.kind === 'Counter') { for (const [k, n] of x instanceof Dict ? pairs(x) : toArray(x).map(v => [v, 1])) dset(d, k, add(dget(d, k), n)) } else for (const [k, v] of pairs(x)) dset(d, k, v) } kw?.forEach((v, k) => dset(d, k, v)); return null },
  popitem: (d, [last], kw) => { if (!d.m.size) throw err('KeyError', 'popitem(): dictionary is empty'); const es = [...d.m.entries()], [k, e] = truth(last ?? kwOf(kw, 'last', true)) ? es[es.length - 1] : es[0]; d.m.delete(k); return new Tup([e[0], e[1]]) },
  clear: d => { d.m.clear(); return null }, copy: d => { const n = dictOf(pairs(d), d.kind); n.def = d.def; return n },
  move_to_end: (d, [k, last], kw) => { const h = key(k), e = d.m.get(h); if (!e) throw err('KeyError', k); d.m.delete(h); if (truth(last ?? kwOf(kw, 'last', true))) d.m.set(h, e); else { const rest = [...d.m.entries()]; d.m.clear(); d.m.set(h, e); for (const [a, b] of rest) d.m.set(a, b) } return null },
  most_common: (d, [n]) => sortBy(pairs(d).map(p => new Tup(p)), new Native('count', ([t]) => t.a[1]), true).slice(0, n ?? undefined),
  elements: d => pairs(d).flatMap(([k, n]) => Array(Math.max(0, n)).fill(k)), total: d => pairs(d).reduce((s, p) => s + p[1], 0),
}
const frozen = (s: PySet, f: boolean) => { s.frozen = f; return s }
export const setOp = (op: string, a: PySet, b: PySet): PySet => {
  const A = [...a.m.values()], B = [...b.m.values()], has = (s: PySet, x: any) => s.m.has(key(x))
  return frozen(setOf(op === '|' ? [...A, ...B] : op === '&' ? A.filter(x => has(b, x)) : op === '-' ? A.filter(x => !has(b, x)) : [...A.filter(x => !has(b, x)), ...B.filter(x => !has(a, x))]), a.frozen)
}
const asSet = (x: any) => (x instanceof PySet ? x : setOf(toArray(x)))
const SET: Record<string, M> = {
  add: (s, [x]) => { sadd(s, x); return null }, discard: (s, [x]) => { s.m.delete(key(x)); return null }, remove: (s, [x]) => { if (!s.m.delete(key(x))) throw err('KeyError', x); return null },
  pop: s => { if (!s.m.size) throw err('KeyError', 'pop from an empty set'); const [k, v] = s.m.entries().next().value; s.m.delete(k); return v }, clear: s => { s.m.clear(); return null }, copy: s => setOf([...s.m.values()]),
  update: (s, xs) => { for (const x of xs) for (const v of toArray(x)) sadd(s, v); return null },
  union: (s, xs) => xs.reduce((a, x) => setOp('|', a, asSet(x)), s), intersection: (s, xs) => xs.reduce((a, x) => setOp('&', a, asSet(x)), s), difference: (s, xs) => xs.reduce((a, x) => setOp('-', a, asSet(x)), s), symmetric_difference: (s, [x]) => setOp('^', s, asSet(x)),
  issubset: (s, [x]) => { const o = asSet(x); return [...s.m.keys()].every(k => o.m.has(k)) }, issuperset: (s, [x]) => [...asSet(x).m.keys()].every(k => s.m.has(k)), isdisjoint: (s, [x]) => ![...asSet(x).m.keys()].some(k => s.m.has(k)),
}
const DEQUE: Record<string, M> = {
  append: (d, [x]) => { d.a.push(x); if (d.max !== null && d.a.length > d.max) d.a.shift(); return null }, appendleft: (d, [x]) => { d.a.unshift(x); if (d.max !== null && d.a.length > d.max) d.a.pop(); return null },
  pop: d => (d.a.length ? d.a.pop() : raise('IndexError', 'pop from an empty deque')), popleft: d => (d.a.length ? d.a.shift() : raise('IndexError', 'pop from an empty deque')),
  extend: (d, [x]) => { for (const v of toArray(x)) DEQUE.append(d, [v]); return null }, extendleft: (d, [x]) => { for (const v of toArray(x)) DEQUE.appendleft(d, [v]); return null },
  rotate: (d, [n]) => { const L = d.a.length; if (L) { const k = (((n ?? 1) % L) + L) % L; d.a = [...d.a.slice(L - k), ...d.a.slice(0, L - k)] } return null }, clear: d => { d.a.length = 0; return null }, copy: d => new Deque(d.a.slice(), d.max),
  remove: (d, a) => LIST.remove(d.a, a), count: (d, a) => LIST.count(d.a, a), index: (d, a) => LIST.index(d.a, a), reverse: d => { d.a.reverse(); return null }, insert: (d, a) => LIST.insert(d.a, a),
}
const decode = (b: Bytes) => { try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(new Uint8Array(b.a)) } catch { return raise('UnicodeDecodeError', "'utf-8' codec can't decode the bytes") } }
const BYTES: Record<string, M> = { decode: (b, [e]) => (e && !/utf-?8/i.test(e) ? String.fromCharCode(...b.a) : decode(b)), hex: b => b.a.map((x: number) => x.toString(16).padStart(2, '0')).join('') }
const TUP: Record<string, M> = {
  index: (t, a) => LIST.index(t.a, a), count: (t, a) => LIST.count(t.a, a),
  _replace: (t, _, kw) => { const n = new Tup(t.a.map((v: any, i: number) => kwOf(kw, t.names[i], v))); n.names = t.names; n.tname = t.tname; return n }, _asdict: t => dictOf(t.a.map((v: any, i: number) => [t.names[i], v])),
}
const INT: Record<string, M> = { bit_length: n => (Number(n) === 0 ? 0 : (BigInt(n) < 0n ? -BigInt(n) : BigInt(n)).toString(2).length), bit_count: n => (BigInt(n) < 0n ? -BigInt(n) : BigInt(n)).toString(2).replace(/0/g, '').length, to_bytes: (n, a, kw) => { const L = a[0] ?? kwOf(kw, 'length', 1), out: number[] = []; let b = BigInt(n); for (let i = 0; i < L; i++) { out.unshift(Number(b & 255n)); b >>= 8n } if (b) raise('OverflowError', 'int too big to convert'); return new Bytes((a[1] ?? kwOf(kw, 'byteorder', 'big')) === 'little' ? out.reverse() : out) } }
const FLOAT: Record<string, M> = { is_integer: x => Number.isInteger(x.f) }
const ITER: Record<string, M> = {
  send: (g, [v]) => { const r = g.done ? { done: true, value: null } : g.send ? g.send(v) : g.next(); if (r.done) { g.done = true; throw err('StopIteration', ...(r.value === null || r.value === undefined ? [] : [r.value])) } return r.value },
  close: g => { g.done = true; g.it.return?.(); return null },
}
export function methodsOf(o: any): Record<string, M> | null {
  if (typeof o === 'string') return STR
  if (Array.isArray(o)) return LIST
  if (o instanceof Dict) return DICT
  if (o instanceof PySet) return SET
  if (o instanceof Deque) return DEQUE
  if (o instanceof Tup) return TUP
  if (o instanceof Bytes) return BYTES
  if (o instanceof F) return FLOAT
  if (isInt(o)) return INT
  if (o instanceof Iter) return ITER
  return null
}

// ---------------------------------------------------------------- built-in types and functions
const T = (name: string, fn: Type['fn']) => new Type(name, fn)
export const parseNumber = (s: string): F | null => { const t = s.trim().replace(/_/g, '').toLowerCase(); if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(t)) return new F(Number(t)); const m = /^([+-]?)(inf|infinity|nan)$/.exec(t); return m ? new F(m[2] === 'nan' ? NaN : m[1] === '-' ? -Infinity : Infinity) : null }
export const TYPES: Record<string, Type> = {
  int: T('int', ([x, base]) => {
    if (x === undefined) return 0
    if (typeof x === 'string') {
      const b = base === undefined ? 10 : asInt(base), t = x.trim().replace(/_/g, '').toLowerCase(), body = t.replace(/^[+-]/, '').replace(b === 16 ? /^0x/ : b === 2 ? /^0b/ : b === 8 ? /^0o/ : /(?!)/, '')
      if (!body || [...body].some(c => { const d = parseInt(c, 36); return Number.isNaN(d) || d >= b })) return raise('ValueError', `invalid literal for int() with base ${b}: ${repr(x)}`)
      let v = 0n
      for (const c of body) v = v * BigInt(b) + BigInt(parseInt(c, 36))
      return norm(t[0] === '-' ? -v : v)
    }
    if (x instanceof F) { if (!Number.isFinite(x.f)) raise(Number.isNaN(x.f) ? 'ValueError' : 'OverflowError', Number.isNaN(x.f) ? 'cannot convert float NaN to integer' : 'cannot convert float infinity to integer'); const t = Math.trunc(x.f); return Number.isSafeInteger(t) ? t + 0 : norm(BigInt(t)) }
    if (typeof x === 'boolean') return +x
    if (isInt(x)) return x
    const h = special(x, '__int__')
    return h ? call(h, [x]) : raise('TypeError', `int() argument must be a string, a bytes-like object or a real number, not '${typeName(x)}'`)
  }),
  float: T('float', ([x]) => (x === undefined ? new F(0) : typeof x === 'string' ? parseNumber(x) ?? raise('ValueError', `could not convert string to float: ${repr(x)}`) : isNum(x) ? new F(num(x)) : raise('TypeError', `float() argument must be a string or a real number, not '${typeName(x)}'`))),
  str: T('str', ([x]) => (x === undefined ? '' : str(x))), bool: T('bool', ([x]) => truth(x)),
  list: T('list', ([x]) => (x === undefined ? [] : toArray(x))), tuple: T('tuple', ([x]) => (x === undefined ? new Tup([]) : x instanceof Tup && !x.names ? x : new Tup(toArray(x)))),
  dict: T('dict', ([x], kw) => { const d = dictOf(x === undefined ? [] : pairs(x)); kw?.forEach((v, k) => dset(d, k, v)); return d }),
  set: T('set', ([x]) => (x === undefined ? new PySet() : setOf(toArray(x)))), frozenset: T('frozenset', ([x]) => frozen(setOf(x === undefined ? [] : toArray(x)), true)),
  bytes: T('bytes', ([x, e]) => (typeof x === 'string' ? STR.encode(x, [e]) : isInt(x) ? new Bytes(Array(asInt(x)).fill(0)) : new Bytes(x === undefined ? [] : toArray(x)))),
  range: T('range', a => { const n = a.map(x => asInt(x)); if (n[2] === 0) raise('ValueError', 'range() arg 3 must not be zero'); return n.length === 1 ? new Range(0, n[0], 1) : new Range(n[0], n[1], n[2] ?? 1) }),
  type: T('type', ([x]) => classOf(x)), object: T('object', () => new Obj(new PyClass('object', []))),
}
export function classOf(x: any): any { if (x instanceof Obj) return x.cls; const n = typeName(x); return TYPES[n] ?? EXTRA[n] ?? new Type(n, () => null) }
/** Types that live in modules, such as deque and Counter. */
export const EXTRA: Record<string, Type> = {}
export function isInstance(x: any, c: any): boolean {
  if (c instanceof Tup) return c.a.some(k => isInstance(x, k))
  if (c instanceof PyClass) return x instanceof Obj && x.cls.mro.includes(c)
  if (c instanceof Type) { const n = typeName(x); return c.name === 'object' || n === c.name || (c.name === 'int' && n === 'bool') || (c.name === 'dict' && x instanceof Dict) || (c.name === 'tuple' && x instanceof Tup) }
  return raise('TypeError', 'isinstance() arg 2 must be a type, a tuple of types, or a union')
}
const best = (name: string, better: (a: any, b: any) => boolean) => new Native(name, (args, kw) => {
  const xs = args.length === 1 ? toArray(args[0]) : args, k = kwOf(kw, 'key', null)
  if (!xs.length) { if (kw?.has('default')) return kw.get('default'); raise('ValueError', `${name}() iterable argument is empty`) }
  let b = xs[0], bk = k ? call(k, [b]) : b
  for (let i = 1; i < xs.length; i++) { const v = k ? call(k, [xs[i]]) : xs[i]; if (better(v, bk)) { b = xs[i]; bk = v } }
  return b
})
const N = (name: string, fn: Native['fn']) => new Native(name, fn)
function* mapIter(f: any, its: Iterator<any>[]) { for (;;) { const r = its.map(i => i.next()); if (r.some(x => x.done)) return; yield call(f, r.map(x => x.value)) } }
function* zipIter(its: Iterator<any>[], strict: boolean): Generator<any> { if (!its.length) return; for (;;) { const row: any[] = []; for (const [k, i] of its.entries()) { const r = i.next(); if (r.done) { if (strict && (k > 0 || its.slice(1).some(j => !j.next().done))) raise('ValueError', 'zip() arguments have different lengths'); return } row.push(r.value) } yield new Tup(row) } }
function* enumIter(it: Iterator<any>, n: number) { for (let r = it.next(); !r.done; r = it.next()) yield new Tup([n++, r.value]) }
function* filterIter(f: any, it: Iterator<any>) { for (let r = it.next(); !r.done; r = it.next()) if (truth(f === null ? r.value : call(f, [r.value]))) yield r.value }
export function round(x: any, d: any): any {
  if (isInt(x)) { if (d === undefined || d === null || d >= 0) return typeof x === 'boolean' ? +x : x; const p = 10 ** -d, q = Number(x) / p, f = Math.floor(q), r = q - f; return (r > 0.5 || (r === 0.5 && f % 2) ? f + 1 : f) * p }
  if (!(x instanceof F)) return raise('TypeError', `type ${typeName(x)} doesn't define __round__ method`)
  if (d === undefined || d === null) { if (!Number.isFinite(x.f)) return raise('ValueError', 'cannot convert float NaN or infinity to integer'); return norm(BigInt(fixed(x.f, 0))) }
  if (d < 0) { const p = 10 ** -d; return new F(Number(fixed(x.f / p, 0)) * p) }
  return new F(Number.isFinite(x.f) ? Number(fixed(x.f, asInt(d))) : x.f)
}
export const FUNCS: Record<string, Native> = {
  len: N('len', ([x]) => len(x)), repr: N('repr', ([x]) => repr(x)), abs: N('abs', ([x]) => (x instanceof F ? new F(Math.abs(x.f)) : typeof x === 'bigint' ? (x < 0n ? -x : x) : isNum(x) ? Math.abs(Number(x)) : raise('TypeError', `bad operand type for abs(): '${typeName(x)}'`))),
  round: N('round', ([x, d], kw) => round(x, d ?? kwOf(kw, 'ndigits', undefined))), min: best('min', (a, b) => lt(a, b)), max: best('max', (a, b) => lt(b, a)),
  sum: N('sum', ([x, s], kw) => {
    const xs = toArray(x)
    let t = s ?? kwOf(kw, 'start', 0), i = 0
    for (; i < xs.length && isInt(t) && !(xs[i] instanceof F); i++) t = add(t, xs[i])
    if (i < xs.length && isNum(t)) { // Python adds floats with a correction term, so 0.1 * 10 sums to 1.0
      let a = num(t), c = 0
      for (; i < xs.length && isNum(xs[i]); i++) { const v = num(xs[i]), n = a + v; c += Math.abs(a) >= Math.abs(v) ? (a - n) + v : (v - n) + a; a = n }
      t = new F(c && Number.isFinite(c) ? a + c : a)
    }
    for (; i < xs.length; i++) t = add(t, xs[i])
    return t
  }),
  sorted: N('sorted', ([x], kw) => sortBy(toArray(x), kwOf(kw, 'key', null), truth(kwOf(kw, 'reverse', false)))),
  reversed: N('reversed', ([x]) => { const h = special(x, '__reversed__'); return h ? call(h, [x]) : asIter((typeof x === 'string' ? Array.from(x) : toArray(x)).reverse()[Symbol.iterator](), 'reversed') }),
  enumerate: N('enumerate', ([x, s], kw) => asIter(enumIter(iterate(x), s ?? kwOf(kw, 'start', 0)), 'enumerate')), zip: N('zip', (xs, kw) => asIter(zipIter(xs.map(iterate), truth(kwOf(kw, 'strict', false))), 'zip')),
  map: N('map', ([f, ...xs]) => asIter(mapIter(f, xs.map(iterate)), 'map')), filter: N('filter', ([f, x]) => asIter(filterIter(f, iterate(x)), 'filter')),
  any: N('any', ([x]) => { const it = iterate(x); for (let r = it.next(); !r.done; r = it.next()) if (truth(r.value)) return true; return false }), all: N('all', ([x]) => { const it = iterate(x); for (let r = it.next(); !r.done; r = it.next()) if (!truth(r.value)) return false; return true }),
  ord: N('ord', ([c]) => (typeof c === 'string' && len(c) === 1 ? c.codePointAt(0)! : raise('TypeError', 'ord() expected a character'))), chr: N('chr', ([n]) => String.fromCodePoint(asInt(n))),
  bin: N('bin', ([n]) => format(n, '#b')), hex: N('hex', ([n]) => format(n, '#x')), oct: N('oct', ([n]) => format(n, '#o')), format: N('format', ([v, s]) => format(v, s ?? '')),
  iter: N('iter', ([x]) => { if (x instanceof Obj && special(x, '__iter__')) return call(special(x, '__iter__'), [x]); return x instanceof Iter ? x : asIter(iterate(x), `${typeName(x)}_iterator`) }),
  next: N('next', a => { const [x] = a; if (x instanceof Obj) { const h = special(x, '__next__') ?? raise('TypeError', `'${typeName(x)}' object is not an iterator`); try { return call(h, [x]) } catch (e) { if (a.length > 1 && e instanceof PyErr && e.exc.cls === EXC.StopIteration) return a[1]; throw e } } if (!(x instanceof Iter)) raise('TypeError', `'${typeName(x)}' object is not an iterator`); const r = x.next(); if (!r.done) return r.value; if (a.length > 1) return a[1]; throw err('StopIteration') }),
  isinstance: N('isinstance', ([x, c]) => isInstance(x, c)), issubclass: N('issubclass', ([a, b]) => (b instanceof Tup ? b.a : [b]).some((c: any) => a instanceof PyClass && a.mro.includes(c))), callable: N('callable', ([x]) => x instanceof Native || x instanceof Type || x instanceof PyClass || x instanceof Bound || typeName(x) === 'function' || !!special(x, '__call__')),
  id: N('id', ([x]) => (typeof x === 'object' && x ? 140000000000000 + identity(x) * 48 : 9000000 + (typeof x === 'number' ? x * 32 : 0))),
  hash: N('hash', ([x]) => { const h = special(x, '__hash__'); if (h) return call(h, [x]); const k = key(x); if (typeof k === 'number' && Number.isInteger(k)) return k === -1 ? -2 : k; let n = 7; for (const c of String(k)) n = (n * 31 + c.charCodeAt(0)) % 2147483647; return n }),
}
export { find }
