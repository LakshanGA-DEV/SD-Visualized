// Built-in functions, the methods of text, lists, dicts, sets, and iteration.
import { asInt, Bound, Bytes, clsOf, NOTIMPL, setItems, View, Static, chars, Deque, Dict, eq, err, F, format, hooks, isInt, isNum, Iter, key, lt, Native, norm, num, Obj, fixed, PyClass, PyErr, PySet, raise, Range, repr, special, str, Tup, truth, Type, typeName, WIDE, EXC, find, identity } from './values'

const call = (f: any, args: any[]) => hooks.call(f, args)

// ---------------------------------------------------------------- iteration
export function iterate(v: any): Iterator<any> {
  if (typeof v === 'object' && v !== null && v.pycls) { const h = special(v, '__iter__'); if (h) return iterate(call(h, [v])) }
  if (Array.isArray(v)) return listIter(v)
  if (v instanceof Tup || v instanceof Bytes) return v.a[Symbol.iterator]()
  if (v instanceof View) return guard(v.d, v.list())
  if (v instanceof PyClass && v.members) return v.members[Symbol.iterator]()
  if (typeof v === 'string') return v[Symbol.iterator]()
  if (v instanceof Range) return rangeIter(v)
  if (v instanceof Dict) return guard(v, [...v.m.values()].map(e => e[0]))
  if (v instanceof PySet) return guard(v, setItems(v))
  if (v instanceof Deque) return [...v.a][Symbol.iterator]()
  if (v instanceof Iter) return v
  if (v instanceof Obj) {
    const h = special(v, '__iter__')
    if (h) { const it = call(h, [v]); return it instanceof Obj && special(it, '__next__') ? steps(it) : it instanceof Iter ? it : raise('TypeError', `iter() returned non-iterator of type '${typeName(it)}'`) }
    if (special(v, '__next__')) return raise('TypeError', `'${typeName(v)}' object is not iterable`)
    if (special(v, '__getitem__')) return (function* () { for (let i = 0; ; i++) { let x: any; try { x = call(special(v, '__getitem__'), [v, i]) } catch (e) { if (e instanceof PyErr && e.exc.cls.mro.includes(EXC.IndexError)) return; throw e } yield x } })()
  }
  return raise('TypeError', `'${typeName(v)}' object is not iterable`)
}
/** Follows an object of the learner that has __next__. */
const steps = (o: Obj): Iterator<any> => ({ next() { try { return { done: false, value: call(special(o, '__next__'), [o]) } } catch (e) { if (e instanceof PyErr && e.exc.cls.mro.includes(EXC.StopIteration)) return { done: true, value: null }; throw e } } })
function* rangeIter(r: Range) { if (r.s > 0) for (let i = r.a; i < r.b; i += r.s) yield i; else for (let i = r.a; i > r.b; i += r.s) yield i }
function* listIter(a: any[]) { for (let i = 0; i < a.length; i++) yield a[i] }
/** Changing the size of a dict or set while looping over it is an error in Python too. */
function* guard(o: Dict | PySet, items: any[]) { const n = o.m.size; for (const x of items) { if (o.m.size !== n) changed(o); yield x } if (o.m.size !== n) changed(o) }
const changed = (o: Dict | PySet) => raise('RuntimeError', `${o instanceof Dict ? 'dictionary' : 'Set'} changed size during iteration`)
export function toArray(v: any): any[] {
  if (Array.isArray(v) && !(v as any).pycls) return v.slice()
  if (v instanceof Tup || v instanceof Deque || v instanceof Bytes) return v.a.slice()
  if (v instanceof View) return v.list()
  const out: any[] = [], it = iterate(v)
  for (let r = it.next(); !r.done; r = it.next()) { out.push(r.value); if (out.length > 5e6) raise('MemoryError', 'the list became too long') }
  return out
}
export const asIter = (it: Iterator<any>, name: string) => new Iter(it, name)

// ---------------------------------------------------------------- containers
export const dictOf = (pairs: [any, any][] = [], kind = '') => { const d = new Dict(); d.kind = kind; for (const [k, v] of pairs) dset(d, k, v); return d }
export const setOf = (items: any[], lit = false) => { const s = new PySet(); s.lit = lit; for (const x of items) sadd(s, x); return s }
export const sadd = (s: PySet, x: any) => { const k = key(x); if (!s.m.has(k)) s.m.set(k, x) }
export const dset = (d: Dict, k: any, v: any) => { const h = key(k), e = d.m.get(h); if (e) e[1] = v; else d.m.set(h, [k, v]) }
export function dget(d: Dict, k: any): any {
  const e = d.m.get(key(k))
  if (e) return e[1]
  if (d.kind === 'Counter') return 0
  const miss = special(d, '__missing__')
  if (miss) return call(miss, [d, k])
  if (d.kind === 'defaultdict' && d.def) { const v = call(d.def, []); d.m.set(key(k), [k, v]); return v }
  throw err('KeyError', k)
}
export function len(v: any): number {
  if (typeof v === 'string') return WIDE.test(v) ? Array.from(v).length : v.length
  const own = special(v, '__len__')
  if (own) return call(own, [v])
  if (Array.isArray(v)) return v.length
  if (v instanceof View) return v.d.m.size
  if (v instanceof PyClass && v.members) return v.members.length
  if (v instanceof Tup || v instanceof Deque || v instanceof Bytes) return v.a.length
  if (v instanceof Dict || v instanceof PySet) return v.m.size
  if (v instanceof Range) return v.n
  return raise('TypeError', `object of type '${typeName(v)}' has no len()`)
}
export function contains(c: any, x: any): boolean {
  const own = special(c, '__contains__')
  if (own) return truth(call(own, [c, x]))
  if (c instanceof View && c.kind === 'dict_keys') return c.d.m.has(key(x))
  if (c instanceof PyClass && c.members) return c.members.some(m => m === x || eq(m.d.get('value'), x))
  if (c instanceof Dict || c instanceof PySet) return c.m.has(key(x))
  if (typeof c === 'string') return typeof x === 'string' ? c.includes(x) : raise('TypeError', `'in <string>' requires string as left operand, not ${typeName(x)}`)
  if (c instanceof Range) { if (!isInt(x)) return false; const n = Number(x); return (c.s > 0 ? n >= c.a && n < c.b : n <= c.a && n > c.b) && (n - c.a) % c.s === 0 }
  if (!(c instanceof Obj) && !Array.isArray(c) && !(c instanceof Tup) && !(c instanceof Deque) && !(c instanceof Bytes) && !(c instanceof Iter) && !(c instanceof View)) raise('TypeError', `argument of type '${typeName(c)}' is not iterable`)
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
const index = (i: any): any => { const h = i instanceof Obj && special(i, '__index__'); return h ? call(h, [i]) : i }
export function getItem(o: any, i: any, raw = false): any {
  if (Array.isArray(o) && typeof i === 'number' && (o as any).pycls === undefined) { const k = i < 0 ? i + o.length : i; return k >= 0 && k < o.length ? o[k] : raise('IndexError', 'list index out of range') }
  const own = raw ? undefined : special(o, '__getitem__')
  if (own) return call(own, [o, i])
  if (i instanceof Obj && !(o instanceof Dict)) i = index(i)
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
  if (o instanceof PyClass && o.members) return o.members.find(m => m.d.get('name') === i) ?? (o as any).alias?.get(i) ?? (() => { throw err('KeyError', i) })()
  const cg = o instanceof PyClass ? find(o, '__class_getitem__') : undefined
  if (cg) return call(cg instanceof Static ? cg.fn : cg, [o, i])
  if (o instanceof Type || o instanceof PyClass) return o // type hints such as list[int]
  return raise('TypeError', `'${typeName(o)}' object is not subscriptable`)
}
function sliceFast(o: any[], s: Slice) { const n = o.length, f = (v: any, d: number) => { if (v === null) return d; const k = asInt(v); return Math.min(n, Math.max(0, k < 0 ? k + n : k)) }; return o.slice(f(s.a, 0), Math.max(f(s.a, 0), f(s.b, n))) }
export function setItem(o: any, i: any, v: any, raw = false): void {
  if (Array.isArray(o) && typeof i === 'number' && (o as any).pycls === undefined) { const k = i < 0 ? i + o.length : i; if (k < 0 || k >= o.length) raise('IndexError', 'list assignment index out of range'); o[k] = v; return }
  const own = raw ? undefined : special(o, '__setitem__')
  if (own) { call(own, [o, i, v]); return }
  if (o instanceof Bytes && o.mut) { o.a[idx(i, o.a.length, 'bytearray')] = asInt(v); return }
  if (Array.isArray(o)) {
    if (i instanceof Slice) { const r = sliceRange(i, o.length), st = i.c === null ? 1 : asInt(i.c), src = toArray(v); if (st !== 1) { if (src.length !== r.length) raise('ValueError', `attempt to assign sequence of size ${src.length} to extended slice of size ${r.length}`); r.forEach((k, j) => { o[k] = src[j] }) } else { const from = r.length ? r[0] : Math.min(o.length, Math.max(0, i.a === null ? 0 : asInt(i.a) < 0 ? asInt(i.a) + o.length : asInt(i.a))); o.splice(from, r.length, ...src) } return }
    if (!isInt(i)) raise('TypeError', `list indices must be integers or slices, not ${typeName(i)}`)
    o[idx(i, o.length, 'list assignment')] = v; return
  }
  if (o instanceof Dict) { dset(o, i, v); return }
  if (o instanceof Deque) { o.a[idx(i, o.a.length, 'deque')] = v; return }
  raise('TypeError', `'${typeName(o)}' object does not support item assignment`)
}
export function delItem(o: any, i: any, raw = false): void {
  const own = raw ? undefined : special(o, '__delitem__')
  if (own) { call(own, [o, i]); return }
  if (o instanceof Deque) { o.a.splice(idx(i, o.a.length, 'deque'), 1); return }
  if (Array.isArray(o)) { if (i instanceof Slice) { const r = new Set(sliceRange(i, o.length)); const kept = o.filter((_, k) => !r.has(k)); o.length = 0; o.push(...kept) } else o.splice(idx(i, o.length, 'list assignment'), 1); return }
  if (o instanceof Dict) { if (!o.m.delete(key(i))) throw err('KeyError', i); return }
  raise('TypeError', `'${typeName(o)}' object doesn't support item deletion`)
}

// ---------------------------------------------------------------- sorting
export function sortBy(a: any[], keyFn: any, reverse: boolean): any[] {
  const ks = keyFn === null || keyFn === undefined ? a : a.map(x => call(keyFn, [x])), order = a.map((_, i) => i)
  const c = (i: number, j: number) => (lt(ks[i], ks[j]) ? -1 : lt(ks[j], ks[i]) ? 1 : 0)
  if (ks.length > 1) order.sort(reverse ? (i, j) => c(j, i) || i - j : (i, j) => c(i, j) || i - j)
  return order.map(i => a[i])
}
/** An unknown name=value is a mistake that Python reports, so it is not ignored here. */
export const onlyKw = (f: string, kw: Map<string, any> | undefined, names: string[]) => { if (kw) for (const k of kw.keys()) if (!names.includes(k)) raise('TypeError', `${f}() got an unexpected keyword argument '${k}'`) }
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
  const h = special(a, '__add__'), r = special(b, '__radd__')
  if (h) { const v = call(h, [a, b]); if (v !== NOTIMPL) return v }
  if (r) { const v = call(r, [b, a]); if (v !== NOTIMPL) return v }
  if (a instanceof Obj && a.cls.members && a.cls.base) return add(a.d.get('value'), b)
  if (b instanceof Obj && b.cls.members && b.cls.base) return add(a, b.d.get('value'))
  if (a instanceof Deque && b instanceof Deque) return new Deque([...a.a, ...b.a], a.max)
  if (Array.isArray(a)) return raise('TypeError', `can only concatenate list (not "${typeName(b)}") to list`)
  if (a instanceof Tup) return raise('TypeError', `can only concatenate tuple (not "${typeName(b)}") to tuple`)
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
  if (sep !== null && sep !== undefined && typeof sep !== 'string') raise('TypeError', `must be str or None, not ${typeName(sep)}`)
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
  rsplit: (s, [sep, m], kw) => { m ??= kwOf(kw, 'maxsplit', undefined); sep ??= kwOf(kw, 'sep', undefined); if ((sep ?? null) === null) { const p = split(s, null, undefined); if (m === undefined || p.length <= m + 1) return p; const keep = split(Array.from(s).reverse().join(''), null, m).map(x => Array.from(x).reverse().join('')).reverse(); return keep } const p = split(s, sep, undefined), k = m === undefined ? p.length : asInt(m); return p.length <= k + 1 ? p : [p.slice(0, p.length - k).join(sep), ...p.slice(p.length - k)] },
  strip: (s, [c]) => strip(s, c, true, true), lstrip: (s, [c]) => strip(s, c, true, false), rstrip: (s, [c]) => strip(s, c, false, true),
  upper: s => s.toUpperCase(), lower: s => s.toLowerCase(), casefold: s => s.toLowerCase(), title: s => s.toLowerCase().replace(/\p{L}+/gu, (w: string) => w[0].toUpperCase() + w.slice(1)), istitle: s => /\p{L}/u.test(s) && s === STR.title(s, []), capitalize: s => s.slice(0, 1).toUpperCase() + s.slice(1).toLowerCase(), swapcase: s => code(s).map(c => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join(''),
  replace: (s, [a, b, n], kw) => { n ??= kwOf(kw, 'count', undefined); text(a, 'must be str, not'); if (a === '') { const c = code(s), k = n === undefined || n < 0 ? c.length + 1 : n; return c.map((x, i) => (i < k ? b : '') + x).join('') + (c.length < k ? b : '') } if (n !== undefined && n < 0) n = undefined; if (n === undefined) return s.split(a).join(b); const p = s.split(a), k = Math.min(asInt(n), p.length - 1); return p.slice(0, k + 1).join(b) + (p.length > k + 1 ? a + p.slice(k + 1).join(a) : '') },
  startswith: (s, [p, i, j]) => (p instanceof Tup ? p.a : [p]).some((x: any) => cutTo(s, i, j).startsWith(text(x, 'startswith first arg'))), endswith: (s, [p, i, j]) => (p instanceof Tup ? p.a : [p]).some((x: any) => cutTo(s, i, j).endsWith(text(x, 'endswith first arg'))),
  find: (s, a) => locate(s, a, false), rfind: (s, a) => locate(s, a, true), index: (s, a) => { const i = locate(s, a, false); return i < 0 ? raise('ValueError', 'substring not found') : i }, rindex: (s, a) => { const i = locate(s, a, true); return i < 0 ? raise('ValueError', 'substring not found') : i },
  count: (s, [x, i, j]) => { const t = cutTo(s, i, j); return x === '' ? len(t) + 1 : t.split(text(x)).length - 1 },
  translate: (s, [t]) => code(s).map(c => { const e = t.m.get(c.codePointAt(0)); return !e ? c : e[1] === null ? '' : typeof e[1] === 'number' ? String.fromCodePoint(e[1]) : e[1] }).join(''),
  isascii: s => code(s).every(c => c.codePointAt(0)! < 128), isprintable: s => !/[\p{C}\p{Zl}\p{Zp}]/u.test(s) && !/[^\S ]/.test(s),
  expandtabs: (s, [n]) => { const k = asInt(n ?? 8); let col = 0; return code(s).map(c => { if (c === '\t') { const w = k > 0 ? k - (col % k) : 0; col += w; return ' '.repeat(w) } col = c === '\n' ? 0 : col + 1; return c }).join('') },
  format_map: (s, [d]) => STR.format(s, [], new Map([...d.m.values()] as [any, any][])),
  isdigit: every(/^[\p{Nd}¹²³⁰-⁹₀-₉]+$/u), isnumeric: every(/^\p{N}+$/u), isdecimal: every(/^\p{Nd}+$/u), isalpha: every(/^\p{L}+$/u), isalnum: every(/^[\p{L}\p{N}]+$/u), isspace: every(/^\s+$/), isupper: s => s !== s.toLowerCase() && s === s.toUpperCase(), islower: s => s !== s.toUpperCase() && s === s.toLowerCase(), isidentifier: every(/^[\p{L}_][\p{L}\p{N}_]*$/u),
  ljust: (s, [n, c]) => pad(s, n, c ?? ' ', false), rjust: (s, [n, c]) => pad(s, n, c ?? ' ', true), center: (s, [n, c]) => { const k = Math.max(0, n - len(s)), l = (k >> 1) + (k & n & 1); return (c ?? ' ').repeat(l) + s + (c ?? ' ').repeat(k - l) },
  zfill: (s, [n]) => (/^[+-]/.test(s) ? s[0] + pad(s.slice(1), n - 1, '0', true) : pad(s, n, '0', true)),
  splitlines: (s, [keep], kw) => { const k = truth(keep ?? kwOf(kw, 'keepends', false)), p = (s.match(/[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+$/g) ?? []) as string[]; return k ? p : p.map(x => x.replace(/\r?\n$|\r$/, '')) },
  partition: (s, [x]) => { const i = s.indexOf(x); return new Tup(i < 0 ? [s, '', ''] : [s.slice(0, i), x, s.slice(i + x.length)]) },
  rpartition: (s, [x]) => { const i = s.lastIndexOf(x); return new Tup(i < 0 ? ['', '', s] : [s.slice(0, i), x, s.slice(i + x.length)]) },
  removeprefix: (s, [x]) => (s.startsWith(x) ? s.slice(x.length) : s), removesuffix: (s, [x]) => (x && s.endsWith(x) ? s.slice(0, -x.length) : s),
  encode: (s, [enc], kw) => { enc ??= kwOf(kw, 'encoding', undefined); if (enc && /^(ascii|latin-1)$/i.test(enc)) { const lim = /ascii/i.test(enc) ? 128 : 256; return new Bytes(code(s).map(c => { const n = c.codePointAt(0)!; return n < lim ? n : raise('UnicodeEncodeError', `'${enc}' codec can't encode character ${repr(c)}`) })) } return new Bytes(Array.from(encoder.encode(s))) },
  format: (s, a, kw) => {
    let n = 0
    const fill = (t: string): string => t.replace(/\{\{|\}\}|\{(\w*)((?:\.\w+|\[[^\]]*\])*)(?:!([rsa]))?(?::((?:[^{}]|\{[^{}]*\})*))?\}/g, (all: string, k: string | undefined, path: string, conv: string, spec: string) => {
      if (all === '{{') return '{'
      if (all === '}}') return '}'
      let v: any
      if (!k || /^\d+$/.test(k)) { const i = k ? +k : n++; if (i >= a.length) raise('IndexError', `Replacement index ${i} out of range for positional args tuple`); v = a[i] } else { if (!kw?.has(k)) throw err('KeyError', k); v = kw.get(k) }
      for (const p of path.match(/\.\w+|\[[^\]]*\]/g) ?? []) v = p[0] === '.' ? (hooks as any).attr(v, p.slice(1)) : getItem(v, /^\[\d+\]$/.test(p) ? +p.slice(1, -1) : p.slice(1, -1))
      return format(conv === 'r' ? repr(v) : conv === 's' ? str(v) : v, spec ? fill(spec) : '')
    })
    return fill(s)
  },
}
/** The part of a text that find(x, start, end) looks at. Positions count characters, also when the text has emoji. */
const cutTo = (s: string, i: any, j: any) => ((i === undefined || i === null) && (j === undefined || j === null) ? s : getItem(s, new Slice(i ?? null, j ?? null, null)) as string)
const text = (x: any, what = 'must be str, not') => (typeof x === 'string' ? x : raise('TypeError', what.startsWith('must') ? `${what} ${typeName(x)}` : `${what} must be str or a tuple of str, not ${typeName(x)}`))
function locate(s: string, [x, i, j]: any[], last: boolean): number { const t = cutTo(s, i, j), n = len(s), from = i === undefined || i === null ? 0 : Math.max(0, asInt(i) < 0 ? asInt(i) + n : asInt(i)), p = last ? t.lastIndexOf(text(x)) : t.indexOf(text(x)); return p < 0 || from > n ? -1 : from + (WIDE.test(t) ? Array.from(t.slice(0, p)).length : p) }
const at = (a: any[], i: any) => { const k = asInt(i); return Math.max(0, Math.min(a.length, k < 0 ? k + a.length : k)) }
const LIST: Record<string, M> = {
  append: (a, [x]) => { a.push(x); return null }, extend: (a, [x]) => { for (const v of toArray(x)) a.push(v); return null },
  pop: (a, [i]) => { if (!a.length) raise('IndexError', 'pop from empty list'); if (i === undefined) return a.pop(); return a.splice(idx(i, a.length, 'pop'), 1)[0] },
  insert: (a, [i, x]) => { a.splice(at(a, i), 0, x); return null }, remove: (a, [x]) => { const i = a.findIndex((v: any) => eq(v, x)); if (i < 0) raise('ValueError', 'list.remove(x): x not in list'); a.splice(i, 1); return null },
  index: (a, [x, s, e]) => { for (let i = s === undefined ? 0 : at(a, s); i < (e === undefined ? a.length : at(a, e)); i++) if (eq(a[i], x)) return i; return raise('ValueError', `${repr(x)} is not in list`) },
  count: (a, [x]) => a.filter((v: any) => eq(v, x)).length, reverse: a => { a.reverse(); return null }, clear: a => { a.length = 0; return null }, copy: a => a.slice(),
  sort: (a, _, kw) => { onlyKw('sort', kw, ['key', 'reverse']); const s = sortBy(a.slice(), kwOf(kw, 'key', null), truth(kwOf(kw, 'reverse', false))); for (let i = 0; i < s.length; i++) a[i] = s[i]; return null },
}
const pairs = (x: any): [any, any][] => (x instanceof Dict ? [...x.m.values()].map(e => [e[0], e[1]]) : toArray(x).map((p, i) => { let q: any[]; try { q = toArray(p) } catch { return raise('TypeError', `cannot convert dictionary update sequence element #${i} to a sequence`) } if (q.length !== 2) raise('ValueError', `dictionary update sequence element #${i} has length ${q.length}; 2 is required`); return [q[0], q[1]] }))
const DICT: Record<string, M> = {
  get: (d, [k, v]) => { const e = d.m.get(key(k)); return e ? e[1] : v ?? null },
  items: d => new View(d, 'dict_items'), keys: d => new View(d, 'dict_keys'), values: d => new View(d, 'dict_values'),
  pop: (d, a) => { const e = d.m.get(key(a[0])); if (e) { d.m.delete(key(a[0])); return e[1] } if (a.length > 1) return a[1]; throw err('KeyError', a[0]) },
  setdefault: (d, [k, v]) => { const e = d.m.get(key(k)); if (e) return e[1]; dset(d, k, v ?? null); return v ?? null },
  update: (d, [x], kw) => { if (x !== undefined) { if (d.kind === 'Counter') { for (const [k, n] of x instanceof Dict ? pairs(x) : toArray(x).map(v => [v, 1])) dset(d, k, add(dget(d, k), n)) } else for (const [k, v] of pairs(x)) dset(d, k, v) } kw?.forEach((v, k) => dset(d, k, v)); return null },
  popitem: (d, [last], kw) => { if (!d.m.size) throw err('KeyError', 'popitem(): dictionary is empty'); const es = [...d.m.entries()], [k, e] = truth(last ?? kwOf(kw, 'last', true)) ? es[es.length - 1] : es[0]; d.m.delete(k); return new Tup([e[0], e[1]]) },
  clear: d => { d.m.clear(); return null }, copy: d => { const n = dictOf(pairs(d), d.kind); n.def = d.def; return n },
  move_to_end: (d, [k, last], kw) => { const h = key(k), e = d.m.get(h); if (!e) throw err('KeyError', k); d.m.delete(h); if (truth(last ?? kwOf(kw, 'last', true))) d.m.set(h, e); else { const rest = [...d.m.entries()]; d.m.clear(); d.m.set(h, e); for (const [a, b] of rest) d.m.set(a, b) } return null },
  most_common: (d, [n]) => sortBy(pairs(d).map(p => new Tup(p)), new Native('count', ([t]) => t.a[1]), true).slice(0, n ?? undefined),
  subtract: (d, [x], kw) => { for (const [k, n] of x === undefined ? [] : x instanceof Dict ? pairs(x) : toArray(x).map(v => [v, 1])) dset(d, k, num(dget(d, k)) - num(n)); kw?.forEach((n, k) => dset(d, k, num(dget(d, k)) - num(n))); return null },
  elements: d => pairs(d).flatMap(([k, n]) => Array(Math.max(0, n)).fill(k)), total: d => pairs(d).reduce((s, p) => s + p[1], 0),
}
const frozen = (s: PySet, f: boolean) => { s.frozen = f; return s }
export const setOp = (op: string, a: PySet, b: PySet): PySet => {
  const A = setItems(a), B = setItems(b), has = (s: PySet, x: any) => s.m.has(key(x))
  return frozen(setOf(op === '|' ? [...A, ...B] : op === '&' ? (B.length > A.length ? A.filter(x => has(b, x)) : B.filter(x => has(a, x))) : op === '-' ? A.filter(x => !has(b, x)) : [...A.filter(x => !has(b, x)), ...B.filter(x => !has(a, x))]), a.frozen)
}
const keep = (s: PySet, r: PySet) => { s.m = r.m; return null }
const asSet = (x: any) => (x instanceof PySet ? x : setOf(toArray(x)))
const SET: Record<string, M> = {
  add: (s, [x]) => { sadd(s, x); return null }, discard: (s, [x]) => { s.m.delete(key(x)); return null }, remove: (s, [x]) => { if (!s.m.delete(key(x))) throw err('KeyError', x); return null },
  pop: s => { if (!s.m.size) throw err('KeyError', 'pop from an empty set'); const v = s.m.size <= 500 ? setItems(s)[0] : s.m.values().next().value; s.m.delete(key(v)); return v }, clear: s => { s.m.clear(); return null }, copy: s => frozen(setOf([...s.m.values()]), s.frozen),
  intersection_update: (s, xs) => keep(s, SET.intersection(s, xs)), difference_update: (s, xs) => keep(s, SET.difference(s, xs)), symmetric_difference_update: (s, xs) => keep(s, SET.symmetric_difference(s, xs)),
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
const BYTES: Record<string, M> = {
  append: (b, [x]) => { b.a.push(asInt(x)); return null }, extend: (b, [x]) => { b.a.push(...toArray(x)); return null }, startswith: (b, [x]) => x.a.every((v: number, i: number) => b.a[i] === v), join: (b, [x]) => new Bytes(toArray(x).flatMap((v, i) => (i ? [...b.a, ...v.a] : v.a))),
  decode: (b, [e]) => (e && !/utf-?8/i.test(e) ? String.fromCharCode(...b.a) : decode(b)), hex: b => b.a.map((x: number) => x.toString(16).padStart(2, '0')).join('') }
const TUP: Record<string, M> = {
  index: (t, a) => { try { return LIST.index(t.a, a) } catch (e) { if (e instanceof PyErr) return raise('ValueError', 'tuple.index(x): x not in tuple'); throw e } }, count: (t, a) => LIST.count(t.a, a),
  _replace: (t, _, kw) => { const n = new Tup(t.a.map((v: any, i: number) => kwOf(kw, t.names[i], v))); n.names = t.names; n.tname = t.tname; return n }, _asdict: t => dictOf(t.a.map((v: any, i: number) => [t.names[i], v])),
}
const INT: Record<string, M> = { is_integer: () => true, as_integer_ratio: n => new Tup([n, 1]), bit_length: n => (Number(n) === 0 ? 0 : (BigInt(n) < 0n ? -BigInt(n) : BigInt(n)).toString(2).length), bit_count: n => (BigInt(n) < 0n ? -BigInt(n) : BigInt(n)).toString(2).replace(/0/g, '').length, to_bytes: (n, a, kw) => { const L = a[0] ?? kwOf(kw, 'length', 1), out: number[] = []; let b = BigInt(n); for (let i = 0; i < L; i++) { out.unshift(Number(b & 255n)); b >>= 8n } if (b) raise('OverflowError', 'int too big to convert'); return new Bytes((a[1] ?? kwOf(kw, 'byteorder', 'big')) === 'little' ? out.reverse() : out) } }
const FLOAT: Record<string, M> = { is_integer: x => Number.isInteger(x.f), as_integer_ratio: x => { let d = 1n, f = x.f; while (!Number.isInteger(f)) { f *= 2; d *= 2n } let a = BigInt(f), b = d; const g = (p: bigint, q: bigint): bigint => (q ? g(q, p % q) : p < 0n ? -p : p), k = g(a, b); a /= k; b /= k; return new Tup([norm(a), norm(b)]) } }
const ITER: Record<string, M> = {
  send: (g, [v]) => { const r = g.done ? { done: true, value: null } : g.send ? g.send(v) : g.next(); if (r.done) { g.done = true; throw stop(r.value) } return r.value },
  __next__: g => FUNCS.next.fn([g]), __iter__: g => g,
  throw: (g, [x]) => { const e = x instanceof PyClass ? (hooks.call(x, []) as Obj) : x; if (g.done || !g.it.throw) throw new PyErr(e); const r = g.it.throw(new PyErr(e)); if (r.done) { g.done = true; throw stop(r.value) } return r.value },
  close: g => { g.done = true; g.it.return?.(); return null },
}
export const stop = (v: any) => err('StopIteration', ...(v === null || v === undefined ? [] : [v]))
const VIEW: Record<string, M> = { isdisjoint: (v, [x]) => SET.isdisjoint(setOf(v.list()), [x]) }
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
  if (o instanceof View) return VIEW
  return null
}

// ---------------------------------------------------------------- built-in types and functions
const T = (name: string, fn: Type['fn']) => new Type(name, fn)
export const parseNumber = (s: string): F | null => { const t = s.trim().replace(/_/g, '').toLowerCase(); if (/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(t)) return new F(Number(t)); const m = /^([+-]?)(inf|infinity|nan)$/.exec(t); return m ? new F(m[2] === 'nan' ? NaN : m[1] === '-' ? -Infinity : Infinity) : null }
export const TYPES: Record<string, Type> = {
  int: T('int', ([x, base], kw) => {
    base ??= kwOf(kw, 'base', undefined)
    if (x === undefined) return 0
    if (typeof x === 'string') {
      const b = base === undefined ? 10 : asInt(base), t = x.trim().replace(/_/g, '').toLowerCase(), body = t.replace(/^[+-]/, '').replace(b === 16 ? /^0x/ : b === 2 ? /^0b/ : b === 8 ? /^0o/ : /(?!)/, '')
      if (!body || [...body].some(c => { const d = parseInt(c, 36); return Number.isNaN(d) || d >= b })) return raise('ValueError', `invalid literal for int() with base ${b}: ${repr(x)}`)
      if (body.length > 4300 && b === 10) raise('ValueError', `Exceeds the limit (4300 digits) for integer string conversion: value has ${body.length} digits; use sys.set_int_max_str_digits() to increase the limit`)
      let v = 0n
      for (const c of body) v = v * BigInt(b) + BigInt(parseInt(c, 36))
      return norm(t[0] === '-' ? -v : v)
    }
    if (x instanceof F) { if (!Number.isFinite(x.f)) raise(Number.isNaN(x.f) ? 'ValueError' : 'OverflowError', Number.isNaN(x.f) ? 'cannot convert float NaN to integer' : 'cannot convert float infinity to integer'); const t = Math.trunc(x.f); return Number.isSafeInteger(t) ? t + 0 : norm(BigInt(t)) }
    if (typeof x === 'boolean') return +x
    if (isInt(x)) return x
    if (x instanceof Bytes) return TYPES.int.fn([String.fromCharCode(...x.a), base])
    if (x instanceof Obj && x.cls.members && x.cls.base === 'int') return x.d.get('value')
    const h = special(x, '__int__') ?? special(x, '__index__') ?? special(x, '__trunc__')
    return h ? call(h, [x]) : raise('TypeError', `int() argument must be a string, a bytes-like object or a real number, not '${typeName(x)}'`)
  }),
  float: T('float', ([x]) => (x === undefined ? new F(0) : typeof x === 'string' ? parseNumber(x) ?? raise('ValueError', `could not convert string to float: ${repr(x)}`) : isNum(x) ? (Number.isFinite(num(x)) || x instanceof F ? new F(num(x)) : raise('OverflowError', 'int too large to convert to float')) : special(x, '__float__') ? call(special(x, '__float__'), [x]) : raise('TypeError', `float() argument must be a string or a real number, not '${typeName(x)}'`))),
  str: T('str', ([x, enc]) => (x === undefined ? '' : enc !== undefined && x instanceof Bytes ? BYTES.decode(x, [enc]) : str(x))), bool: T('bool', ([x]) => truth(x)),
  list: T('list', ([x]) => (x === undefined ? [] : toArray(x))), tuple: T('tuple', ([x]) => (x === undefined ? new Tup([]) : x instanceof Tup && !x.names ? x : new Tup(toArray(x)))),
  dict: T('dict', ([x], kw) => { const d = dictOf(x === undefined ? [] : pairs(x)); kw?.forEach((v, k) => dset(d, k, v)); return d }),
  set: T('set', ([x]) => (x === undefined ? new PySet() : setOf(toArray(x)))), frozenset: T('frozenset', ([x]) => frozen(setOf(x === undefined ? [] : toArray(x)), true)),
  bytes: T('bytes', ([x, e]) => (typeof x === 'string' ? STR.encode(x, [e]) : isInt(x) ? new Bytes(Array(asInt(x)).fill(0)) : new Bytes(x === undefined ? [] : toArray(x)))),
  bytearray: T('bytearray', ([x, e]) => new Bytes(x === undefined ? [] : typeof x === 'string' ? STR.encode(x, [e]).a : isInt(x) ? Array(asInt(x)).fill(0) : toArray(x), true)),
  range: T('range', a => { const n = a.map(x => asInt(x)); if (n[2] === 0) raise('ValueError', 'range() arg 3 must not be zero'); return n.length === 1 ? new Range(0, n[0], 1) : new Range(n[0], n[1], n[2] ?? 1) }),
  type: T('type', a => { if (a.length < 3) return classOf(a[0]); const c = new PyClass(a[0], a[1].a.filter((b: any) => b instanceof PyClass)); for (const [k, v] of a[2].m.values()) c.d.set(k, v); return c }), object: T('object', () => new Obj(OBJECT)),
}
export const OBJECT = new PyClass('object', [])
;(OBJECT as any).module = ''
export function classOf(x: any): any { const own = clsOf(x); if (own) return own; if (x instanceof PyClass || x instanceof Type) return TYPES.type; const n = typeName(x); return TYPES[n] ?? EXTRA[n] ?? new Type(n, () => null) }
/** Types that live in modules, such as deque and Counter. */
export const EXTRA: Record<string, Type> = {}
export function isInstance(x: any, c: any): boolean {
  if (c instanceof Tup) return c.a.some(k => isInstance(x, k))
  if (c instanceof PyClass) return c === OBJECT || !!clsOf(x)?.mro.includes(c)
  if (x instanceof Obj && x.cls.members && x.cls.base === (c as any).name) return true
  if (c === null) return x === null
  if (c instanceof Type) { const n = typeName(x); return c.name === 'object' || n === c.name || (c.name === 'int' && n === 'bool') || (c.name === 'dict' && x instanceof Dict) || (c.name === 'tuple' && x instanceof Tup) || (c.name === 'list' && Array.isArray(x)) || (c.name === 'set' && x instanceof PySet && !x.frozen) || (c.name === 'type' && (x instanceof PyClass || x instanceof Type)) || (c as any).test?.(x) === true }
  return raise('TypeError', 'isinstance() arg 2 must be a type, a tuple of types, or a union')
}
const best = (name: string, better: (a: any, b: any) => boolean) => new Native(name, (args, kw) => {
  onlyKw(name, kw, ['key', 'default'])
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
  if (isInt(x)) { if (d === undefined || d === null || d >= 0) return typeof x === 'boolean' ? +x : x; const p = 10n ** BigInt(-asInt(d)), b = BigInt(x), m = ((b % p) + p) % p, f = (b - m) / p; return norm((m * 2n > p || (m * 2n === p && f % 2n !== 0n) ? f + 1n : f) * p) }
  const own = special(x, '__round__')
  if (own) return call(own, d === undefined || d === null ? [x] : [x, d])
  if (!(x instanceof F)) return raise('TypeError', `type ${typeName(x)} doesn't define __round__ method`)
  if (d === undefined || d === null) { if (!Number.isFinite(x.f)) return raise('ValueError', 'cannot convert float NaN or infinity to integer'); return norm(BigInt(fixed(x.f, 0))) }
  if (d < 0) { const p = 10 ** -d; return new F(Number(fixed(x.f / p, 0)) * p) }
  return new F(Number.isFinite(x.f) ? Number(fixed(x.f, asInt(d))) : x.f)
}
export const FUNCS: Record<string, Native> = {
  len: N('len', ([x]) => len(x)), repr: N('repr', ([x]) => repr(x)), abs: N('abs', ([x]) => (x instanceof F ? new F(Math.abs(x.f)) : typeof x === 'bigint' ? (x < 0n ? -x : x) : isNum(x) ? Math.abs(Number(x)) : special(x, '__abs__') ? call(special(x, '__abs__'), [x]) : raise('TypeError', `bad operand type for abs(): '${typeName(x)}'`))),
  round: N('round', ([x, d], kw) => round(x, d ?? kwOf(kw, 'ndigits', undefined))), min: best('min', (a, b) => lt(a, b)), max: best('max', (a, b) => lt(b, a, '>')),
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
  sorted: N('sorted', ([x], kw) => (onlyKw('sort', kw, ['key', 'reverse']), sortBy)(toArray(x), kwOf(kw, 'key', null), truth(kwOf(kw, 'reverse', false)))),
  reversed: N('reversed', ([x]) => { const h = special(x, '__reversed__'); if (x instanceof PySet || x instanceof Iter) raise('TypeError', `'${typeName(x)}' object is not reversible`); if (!h && x instanceof Obj) return asIter(Array.from({ length: len(x) }, (_, i) => len(x) - 1 - i).map(i => getItem(x, i))[Symbol.iterator](), 'reversed'); return h ? call(h, [x]) : asIter((typeof x === 'string' ? Array.from(x) : toArray(x)).reverse()[Symbol.iterator](), 'reversed') }),
  enumerate: N('enumerate', ([x, s], kw) => asIter(enumIter(iterate(x), s ?? kwOf(kw, 'start', 0)), 'enumerate')), zip: N('zip', (xs, kw) => asIter(zipIter(xs.map(iterate), truth(kwOf(kw, 'strict', false))), 'zip')),
  map: N('map', ([f, ...xs]) => asIter(mapIter(f, xs.map(iterate)), 'map')), filter: N('filter', ([f, x]) => asIter(filterIter(f, iterate(x)), 'filter')),
  any: N('any', ([x]) => { const it = iterate(x); for (let r = it.next(); !r.done; r = it.next()) if (truth(r.value)) return true; return false }), all: N('all', ([x]) => { const it = iterate(x); for (let r = it.next(); !r.done; r = it.next()) if (!truth(r.value)) return false; return true }),
  ord: N('ord', ([c]) => (typeof c === 'string' && len(c) === 1 ? c.codePointAt(0)! : raise('TypeError', typeof c === 'string' ? `ord() expected a character, but string of length ${len(c)} found` : `ord() expected string of length 1, but ${typeName(c)} found`))), chr: N('chr', ([n]) => (asInt(n) < 0 || asInt(n) > 0x10ffff ? raise('ValueError', 'chr() arg not in range(0x110000)') : String.fromCodePoint(asInt(n)))),
  ascii: N('ascii', ([x]) => repr(x).replace(/[^\x20-\x7e]/gu, c => { const n = c.codePointAt(0)!; return n < 256 ? `\\x${n.toString(16).padStart(2, '0')}` : n < 65536 ? `\\u${n.toString(16).padStart(4, '0')}` : `\\U${n.toString(16).padStart(8, '0')}` })),
  bin: N('bin', ([n]) => format(n, '#b')), hex: N('hex', ([n]) => format(n, '#x')), oct: N('oct', ([n]) => format(n, '#o')), format: N('format', ([v, s]) => format(v, s ?? '')),
  iter: N('iter', ([x, end]) => { if (end !== undefined) return asIter((function* () { for (;;) { const v = call(x, []); if (eq(v, end)) return; yield v } })(), 'callable_iterator'); if (x instanceof Obj && special(x, '__iter__')) return call(special(x, '__iter__'), [x]); return x instanceof Iter ? x : asIter(iterate(x), `${typeName(x)}_iterator`) }),
  next: N('next', a => { const [x] = a; if (x instanceof Obj) { const h = special(x, '__next__') ?? raise('TypeError', `'${typeName(x)}' object is not an iterator`); try { return call(h, [x]) } catch (e) { if (a.length > 1 && e instanceof PyErr && e.exc.cls === EXC.StopIteration) return a[1]; throw e } } if (!(x instanceof Iter)) raise('TypeError', `'${typeName(x)}' object is not an iterator`); const r = x.next(); if (!r.done) return r.value; if (a.length > 1) return a[1]; throw stop(r.value) }),
  isinstance: N('isinstance', ([x, c]) => isInstance(x, c)), issubclass: N('issubclass', ([a, b]) => (b instanceof Tup ? b.a : [b]).some((c: any) => a === c || c === OBJECT || c?.name === 'object' || (a instanceof PyClass && (a.mro.includes(c) || a.base === c?.name)) || (a?.name === 'bool' && c?.name === 'int') || (c?.name === 'dict' && ['OrderedDict', 'defaultdict', 'Counter'].includes(a?.name)))), callable: N('callable', ([x]) => x instanceof Native || x instanceof Type || x instanceof PyClass || x instanceof Bound || typeName(x) === 'function' || !!special(x, '__call__')),
  id: N('id', ([x]) => (typeof x === 'object' && x ? 140000000000000 + identity(x) * 48 : 9000000 + (typeof x === 'number' ? x * 32 : 0))),
  hash: N('hash', ([x]) => { const h = special(x, '__hash__'); if (h) return call(h, [x]); const k = key(x); if (typeof k === 'number' && Number.isInteger(k)) return k === -1 ? -2 : k; let n = 7; for (const c of String(k)) n = (n * 31 + c.charCodeAt(0)) % 2147483647; return n }),
}
export { find }
