// Python values and the rules they share: equality, order, hashing, repr() and format().
// int → number (or bigint when large), float → F, str → string, bool → boolean, None → null, list → array.
export class F { constructor(public f: number) {} }
export class Tup { names?: string[]; tname?: string; constructor(public a: any[]) {} }
export class Bytes { constructor(public a: number[], public mut = false) {} }
/** What d.keys(), d.values() and d.items() return: a window onto the dict, not a copy. */
export class View { constructor(public d: Dict, public kind: 'dict_keys' | 'dict_values' | 'dict_items') {} list(): any[] { return [...this.d.m.values()].map(e => (this.kind === 'dict_keys' ? e[0] : this.kind === 'dict_values' ? e[1] : new Tup([e[0], e[1]]))) } }
export class Range { constructor(public a: number, public b: number, public s: number) {} get n() { return Math.max(0, Math.ceil((this.b - this.a) / this.s)) } }
export class PySet { m = new Map<any, any>(); frozen = false; /** written as {1, 2, 3} in the code */ lit = false }
export class Dict { m = new Map<any, [any, any]>(); kind = ''; def: any = undefined }
export class Deque { constructor(public a: any[], public max: number | null) {} }
export class PyClass { members?: Obj[]; base = ''; mro: PyClass[]; d = new Map<string, any>(); data?: { name: string; def: any }[]; constructor(public name: string, public bases: PyClass[]) { this.mro = [this, ...linear(bases)]; this.base = bases.find(b => b.base)?.base ?? '' } }
export class Obj { d = new Map<string, any>(); constructor(public cls: PyClass) {} }
export class Native { attrs?: Record<string, any>; constructor(public name: string, public fn: (args: any[], kw?: Map<string, any>) => any) {} }
export class Type { constructor(public name: string, public fn: (args: any[], kw?: Map<string, any>) => any) {} }
export class Bound { constructor(public self: any, public fn: any) {} }
export class Prop { constructor(public get: any, public set: any = null) {} }
export class Static { constructor(public fn: any, public cls: boolean) {} }
export class Super { constructor(public self: any, public after: PyClass) {} }
export class Module { constructor(public name: string, public d: Record<string, any>) {} }
/** Any lazy iterator: generators, map, zip, enumerate, iter(...). */
export class Iter { done = false; send?: (v: any) => IteratorResult<any>; constructor(public it: Iterator<any>, public name = 'generator') {} next(): IteratorResult<any> { if (this.done) return { done: true, value: null }; const r = this.it.next(); if (r.done) this.done = true; return r } }

function linear(bases: PyClass[]): PyClass[] {
  const out: PyClass[] = []
  for (const b of bases) for (const c of b.mro) { const i = out.indexOf(c); if (i >= 0) out.splice(i, 1); out.push(c) }
  return out
}

/** The line that runs now, and how many statements have run. */
export const state = { line: 0, ops: 0, limit: 3e6, depth: 999 }
/** A Python exception on its way up. */
export class PyErr extends Error {
  line = state.line
  constructor(public exc: Obj) { super(exc.cls.name) }
}
/** Stops the whole run. Python code cannot catch it. */
export class Stop extends Error {}
export const EXC: Record<string, PyClass> = {}
const exc = (name: string, base?: string) => { EXC[name] = new PyClass(name, base ? [EXC[base]] : []) }
exc('BaseException'); exc('Exception', 'BaseException')
for (const n of ['ArithmeticError', 'LookupError', 'ValueError', 'TypeError', 'NameError', 'AttributeError', 'RuntimeError', 'AssertionError', 'StopIteration', 'StopAsyncIteration', 'OSError', 'MemoryError', 'ImportError', 'EOFError', 'SyntaxError', 'BufferError', 'ReferenceError', 'Warning']) exc(n, 'Exception')
exc('FrozenInstanceError', 'AttributeError'); exc('JSONDecodeError', 'ValueError'); exc('SystemExit', 'BaseException'); exc('KeyboardInterrupt', 'BaseException'); exc('UnboundLocalError', 'NameError'); exc('ModuleNotFoundError', 'ImportError'); exc('IndentationError', 'SyntaxError'); exc('FloatingPointError', 'ArithmeticError'); exc('UnicodeError', 'ValueError')
for (const n of ['UserWarning', 'DeprecationWarning', 'RuntimeWarning', 'FutureWarning']) exc(n, 'Warning')
for (const n of ['FileExistsError', 'IsADirectoryError', 'NotADirectoryError', 'InterruptedError', 'BlockingIOError', 'ProcessLookupError']) exc(n, 'OSError')
exc('ZeroDivisionError', 'ArithmeticError'); exc('OverflowError', 'ArithmeticError'); exc('IndexError', 'LookupError'); exc('KeyError', 'LookupError'); exc('RecursionError', 'RuntimeError'); exc('NotImplementedError', 'RuntimeError')
exc('TimeoutError', 'OSError'); exc('ConnectionError', 'OSError'); exc('PermissionError', 'OSError'); exc('FileNotFoundError', 'OSError'); exc('UnicodeDecodeError', 'UnicodeError'); exc('UnicodeEncodeError', 'UnicodeError'); exc('ConnectionResetError', 'ConnectionError'); exc('ConnectionRefusedError', 'ConnectionError'); exc('BrokenPipeError', 'ConnectionError'); exc('GeneratorExit', 'BaseException')
export function err(kind: string, ...args: any[]): PyErr { const o = new Obj(EXC[kind]); o.d.set('args', new Tup(args)); if (kind === 'StopIteration') o.d.set('value', args[0] ?? null); return new PyErr(o) }
export const raise = (kind: string, msg: string): never => { throw err(kind, msg) }

/** Lets user classes take part in ==, <, len(), repr() and so on. Set by the interpreter. */
export const hooks: { call: (f: any, args: any[]) => any } = { call: () => null }
export const find = (c: PyClass, n: string) => { for (const k of c.mro) if (k.d.has(n)) return k.d.get(n); return undefined }
/** A list, dict, set, deque or tuple made by a class of the learner, such as `class Stack(list)`, carries that class. */
export const clsOf = (o: any): PyClass | undefined => (o instanceof Obj ? o.cls : typeof o === 'object' && o !== null ? o.pycls : undefined)
export const special = (o: any, n: string) => { const c = clsOf(o); return c ? find(c, n) : undefined }
/** What a method returns to say "ask the other side". */
export const NOTIMPL = new Native('NotImplemented', () => null)

export const isNum = (v: any) => typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint' || v instanceof F
export const isInt = (v: any) => typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint'
export const num = (v: any): number => (v instanceof F ? v.f : Number(v))
export const norm = (b: bigint): number | bigint => (b >= -9007199254740991n && b <= 9007199254740991n ? Number(b) : b)
export const asInt = (v: any, what = 'an integer'): number => { if (typeof v === 'number') return v; if (typeof v === 'boolean') return +v; if (typeof v === 'bigint') return Number(v); return raise('TypeError', `'${typeName(v)}' object cannot be interpreted as ${what}`) }

export function typeName(v: any): string {
  if (v === null || v === undefined) return 'NoneType'
  if (typeof v === 'boolean') return 'bool'
  if (typeof v === 'number' || typeof v === 'bigint') return 'int'
  if (typeof v === 'string') return 'str'
  if (typeof v === 'object' && (v as any).pycls) return (v as any).pycls.name
  if (Array.isArray(v)) return 'list'
  if (v instanceof F) return 'float'
  if (v instanceof View) return v.kind
  if (v instanceof Tup) return v.tname ?? 'tuple'
  if (v instanceof Dict) return v.kind || 'dict'
  if (v instanceof PySet) return v.frozen ? 'frozenset' : 'set'
  if (v instanceof Deque) return 'deque'
  if (v instanceof Bytes) return v.mut ? 'bytearray' : 'bytes'
  if (v instanceof Range) return 'range'
  if (v instanceof Obj) return v.cls.name
  if (v instanceof PyClass || v instanceof Type) return 'type'
  if (v instanceof Iter) return v.name
  if (v instanceof Module) return 'module'
  if (v instanceof Native) return 'builtin_function_or_method'
  if (v instanceof Bound) return 'method'
  return 'function'
}

export function truth(v: any): boolean {
  if (typeof v === 'boolean') return v
  if (v === null || v === undefined) return false
  if (typeof v === 'number') return v !== 0
  if (typeof v === 'object' && (v as any).pycls) { const b = special(v, '__bool__') ?? special(v, '__len__'); if (b) return truth(hooks.call(b, [v])) }
  if (v instanceof View) return v.d.m.size > 0
  if (typeof v === 'string' || Array.isArray(v)) return v.length > 0
  if (v instanceof F) return v.f !== 0
  if (typeof v === 'bigint') return v !== 0n
  if (v instanceof Tup || v instanceof Deque || v instanceof Bytes) return v.a.length > 0
  if (v instanceof Dict || v instanceof PySet) return v.m.size > 0
  if (v instanceof Range) return v.n > 0
  if (v instanceof Obj) { const b = special(v, '__bool__'); if (b) return truth(hooks.call(b, [v])); const l = special(v, '__len__'); if (l) return hooks.call(l, [v]) !== 0 }
  return true
}

export function eq(a: any, b: any): boolean {
  if (a === b) return true
  if (isNum(a) && isNum(b)) return typeof a === 'bigint' || typeof b === 'bigint' ? cmpBig(a, b) === 0 : num(a) === num(b)
  if (special(a, '__eq__') || special(b, '__eq__')) {
    for (const [x, y] of [[a, b], [b, a]]) { const h = special(x, '__eq__'); if (h) { const r = hooks.call(h, [x, y]); if (r !== NOTIMPL) return truth(r) } }
    return false
  }
  if (a instanceof Obj && a.cls.members && a.cls.base) return eq(a.d.get('value'), b instanceof Obj && b.cls.members ? b.d.get('value') : b)
  if (b instanceof Obj && b.cls.members && b.cls.base) return eq(b, a)
  if (a === null || b === null || typeof a === 'string' || typeof b === 'string') return false
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => eq(x, b[i]))
  if (a instanceof Tup) return b instanceof Tup && a.a.length === b.a.length && a.a.every((x, i) => eq(x, b.a[i]))
  if (a instanceof Bytes) return b instanceof Bytes && a.a.length === b.a.length && a.a.every((x, i) => x === b.a[i])
  if (a instanceof Deque) return b instanceof Deque && eq(a.a, b.a)
  if (a instanceof Range) return b instanceof Range && a.a === b.a && a.n === b.n && a.s === b.s
  if (a instanceof Dict) { if (!(b instanceof Dict) || a.m.size !== b.m.size) return false; for (const [k, e] of a.m) { const o = b.m.get(k); if (!o || !eq(e[1], o[1])) return false } return true }
  if (a instanceof PySet) { if (!(b instanceof PySet) || a.m.size !== b.m.size) return false; for (const k of a.m.keys()) if (!b.m.has(k)) return false; return true }
  if (a instanceof View && b instanceof View && a.kind !== 'dict_values') { const x = a.list(), y = new Set(b.list().map(key)); return x.length === y.size && x.every(v => y.has(key(v))) }
  if (a instanceof Obj && b instanceof Obj && a.cls === b.cls && a.cls.data && !(a.cls as any).noEq) return a.cls.data.every(f => f.def?.cmp === false || eq(a.d.get(f.name), b.d.get(f.name)))
  return false
}

/** Compares exactly, also when one number is too large for a float. NaN is never equal and never smaller. */
export function cmpBig(a: any, b: any): number {
  const x = num(a), y = num(b)
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN
  if (!Number.isFinite(x) && a instanceof F) return x === y && b instanceof F ? 0 : x
  if (!Number.isFinite(y) && b instanceof F) return -y
  const whole = (v: any) => (v instanceof F ? BigInt(Math.floor(v.f)) : BigInt(v)), p = whole(a), q = whole(b)
  if (p !== q) return p < q ? -1 : 1
  const fa = a instanceof F ? a.f - Math.floor(a.f) : 0, fb = b instanceof F ? b.f - Math.floor(b.f) : 0
  return fa - fb
}
export function lt(a: any, b: any, op = '<'): boolean {
  if (isNum(a) && isNum(b)) return typeof a === 'bigint' || typeof b === 'bigint' ? cmpBig(a, b) < 0 : num(a) < num(b)
  if (typeof a === 'string' && typeof b === 'string') return cmpStr(a, b) < 0
  const x = Array.isArray(a) ? a : a instanceof Tup || a instanceof Bytes ? a.a : null, y = Array.isArray(b) ? b : b instanceof Tup || b instanceof Bytes ? b.a : null
  if (x && y && Array.isArray(a) === Array.isArray(b)) {
    for (let i = 0; i < x.length && i < y.length; i++) if (!eq(x[i], y[i])) return lt(x[i], y[i], op)
    return x.length < y.length
  }
  if (a instanceof PySet && b instanceof PySet) { if (a.m.size >= b.m.size) return false; for (const k of a.m.keys()) if (!b.m.has(k)) return false; return true }
  const [mine, theirs] = ({ '<': ['__lt__', '__gt__'], '>': ['__gt__', '__lt__'], '<=': ['__le__', '__ge__'], '>=': ['__ge__', '__le__'] } as Record<string, string[]>)[op], [l, r] = op[0] === '<' ? [a, b] : [b, a]
  const h = special(l, mine), g = special(r, theirs)
  if (h) { const v = hooks.call(h, [l, r]); if (v !== NOTIMPL) return truth(v) }
  if (g) { const v = hooks.call(g, [r, l]); if (v !== NOTIMPL) return truth(v) }
  if (a instanceof Obj && a.cls.members && a.cls.base === 'int') return lt(a.d.get('value'), b instanceof Obj ? b.d.get('value') : b, op)
  if (b instanceof Obj && b.cls.members && b.cls.base === 'int') return lt(a, b.d.get('value'), op)
  if (a instanceof Obj && b instanceof Obj && a.cls === b.cls && a.cls.data && a.cls.d.get('__order__')) return lt(new Tup(a.cls.data.filter(f => f.def?.cmp !== false).map(f => a.d.get(f.name))), new Tup(b.cls.data!.filter(f => f.def?.cmp !== false).map(f => b.d.get(f.name))), op)
  return raise('TypeError', `'${op}' not supported between instances of '${typeName(l)}' and '${typeName(r)}'`)
}
/** Python compares text by code point, JavaScript by UTF-16 unit. They differ only for characters such as emoji. */
function cmpStr(a: string, b: string): number {
  if (a === b) return 0
  if (!WIDE.test(a) && !WIDE.test(b)) return a < b ? -1 : 1
  const x = Array.from(a, c => c.codePointAt(0)!), y = Array.from(b, c => c.codePointAt(0)!)
  for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i] - y[i]
  return x.length - y.length
}
export const WIDE = /[\ud800-\udfff]/
export const chars = (s: string): string[] | string => (WIDE.test(s) ? Array.from(s) : s)

let ids = 1
const idOf = new WeakMap<object, number>()
export const identity = (o: object) => { let i = idOf.get(o); if (!i) idOf.set(o, (i = ids++)); return i }
/** Turns a value into a Map key so that equal Python values share a key. */
export function key(v: any): any {
  if (typeof v === 'string' || typeof v === 'number' || v === null || typeof v === 'bigint') return v
  if (typeof v === 'boolean') return +v
  if (v instanceof F) return v.f
  if (v instanceof Tup) return '\u0000(' + v.a.map(x => { const k = key(x); return typeof k === 'string' ? `s${k.length}:${k}` : typeof k === 'object' && k ? `o${identity(k)}` : typeof k + k }).join(',') + ')'
  if (v instanceof PySet && v.frozen) return '\u0000{' + [...v.m.keys()].map(String).sort().join(',') + '}'
  if (v instanceof Bytes) return '\u0000b' + v.a.join(',')
  if (Array.isArray(v) || v instanceof Dict || v instanceof PySet || v instanceof Deque) return raise('TypeError', `unhashable type: '${typeName(v)}'`)
  if ((v as any).pycls && !special(v, '__hash__') && !(v instanceof Tup)) return raise('TypeError', `unhashable type: '${typeName(v)}'`)
  if (v instanceof Obj) {
    if (v.cls.members && v.cls.base) return key(v.d.get('value'))
    const h = special(v, '__hash__')
    if (h) return `\u0000h${v.cls.name}${String(hooks.call(h, [v]))}`
    if (v.cls.data && v.cls.d.get('__frozen__')) return `\u0000d${v.cls.name}${key(new Tup(v.cls.data.map(f => v.d.get(f.name))))}`
    if (v.cls.data || special(v, '__eq__')) return raise('TypeError', `unhashable type: '${v.cls.name}'`)
  }
  return v
}

// ---------------------------------------------------------------- text
export function floatStr(x: number): string {
  if (Number.isNaN(x)) return 'nan'
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : '-inf'
  if (Object.is(x, -0)) return '-0.0'
  const a = Math.abs(x)
  if (a !== 0 && (a < 1e-4 || a >= 1e16)) { const [m, e] = x.toExponential().split('e'); const n = +e; return `${m}e${n < 0 ? '-' : '+'}${String(Math.abs(n)).padStart(2, '0')}` }
  const s = String(x)
  return /[.e]/.test(s) ? s : s + '.0'
}
export function strRepr(s: string): string {
  const q = s.includes("'") && !s.includes('"') ? '"' : "'"
  return q + s.replace(/\\/g, '\\\\').replace(q === "'" ? /'/g : /(?!)/g, "\\'").replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(/\r/g, '\\r').replace(/\p{Cc}/gu, c => `\\x${c.charCodeAt(0).toString(16).padStart(2, '0')}`) + q
}
export function repr(v: any, seen: any[] = []): string {
  if (v === null || v === undefined) return 'None'
  if (v === true) return 'True'
  if (v === false) return 'False'
  if (typeof v === 'number' || typeof v === 'bigint') return String(v)
  if (typeof v === 'string') return strRepr(v)
  if (v instanceof F) return floatStr(v.f)
  if ((v as any).pycls && !v.names) { const h = special(v, '__repr__'); if (h) return hooks.call(h, [v]); if (v instanceof PySet || v instanceof Deque) return `${typeName(v)}(${repr(v instanceof PySet ? setItems(v) : v.a)})`; if (v instanceof Dict && v.kind) return `${typeName(v)}(${repr(plainDict(v), seen)})` }
  if (seen.includes(v)) return Array.isArray(v) ? '[...]' : v instanceof Dict ? '{...}' : '...'
  const s = [...seen, v], r = (x: any) => repr(x, s)
  if (Array.isArray(v)) return `[${v.map(r).join(', ')}]`
  if (v instanceof View) return `${v.kind}(${repr(v.list(), s)})`
  if (v instanceof Tup) return v.names ? `${v.tname}(${v.a.map((x, i) => `${v.names![i]}=${r(x)}`).join(', ')})` : v.a.length === 1 ? `(${r(v.a[0])},)` : `(${v.a.map(r).join(', ')})`
  if (v instanceof Dict) {
    const body = (v.kind === 'Counter' ? [...v.m.values()].sort((a, b) => num(b[1]) - num(a[1])) : [...v.m.values()]).map(([k, x]) => `${r(k)}: ${r(x)}`).join(', ')
    return v.kind === 'defaultdict' ? `defaultdict(${v.def ? repr(v.def) : 'None'}, {${body}})` : v.kind ? (body ? `${v.kind}({${body}})` : `${v.kind}()`) : `{${body}}`
  }
  if (v instanceof PySet) { const b = setItems(v).map(r).join(', '); return v.frozen ? (b ? `frozenset({${b}})` : 'frozenset()') : b ? `{${b}}` : 'set()' }
  if (v instanceof Deque) return `deque([${v.a.map(r).join(', ')}]${v.max === null ? '' : `, maxlen=${v.max}`})`
  if (v instanceof Range) return v.s === 1 ? `range(${v.a}, ${v.b})` : `range(${v.a}, ${v.b}, ${v.s})`
  if (v instanceof Bytes && v.mut) return `bytearray(${repr(new Bytes(v.a))})`
  if (v instanceof Bytes) return "b'" + v.a.map(c => (c === 92 ? '\\\\' : c === 39 ? "\\'" : c === 10 ? '\\n' : c === 9 ? '\\t' : c === 13 ? '\\r' : c >= 32 && c < 127 ? String.fromCharCode(c) : `\\x${c.toString(16).padStart(2, '0')}`)).join('') + "'"
  if (v instanceof Obj) {
    const h = special(v, '__repr__')
    if (h) return hooks.call(h, [v])
    if (v.cls.mro.includes(EXC.BaseException)) { const a = v.d.get('args') as Tup; return `${v.cls.name}(${a.a.map(r).join(', ')})` }
    if (v.cls.data) return `${v.cls.name}(${v.cls.data.filter(f => f.def?.show !== false).map(f => `${f.name}=${r(v.d.get(f.name))}`).join(', ')})`
    if (v.cls.members) return `<${v.cls.name}.${v.d.get('name')}: ${r(v.d.get('value'))}>`
    return `<${home(v.cls)}${v.cls.name} object at ${address(v)}>`
  }
  if (v instanceof PyClass || v instanceof Type) return v instanceof PyClass && v.members ? `<enum '${v.name}'>` : `<class '${home(v)}${v.name}'>`
  if (v instanceof Module) return `<module '${v.name}'>`
  if (v instanceof Iter) return `<${v.name} object at ${address(v)}>`
  if (v === NOTIMPL) return 'NotImplemented'
  if (v instanceof Native) return `<built-in function ${v.name}>`
  if (v instanceof Bound) return `<bound method ${(v.fn as any).cls ? `${(v.fn as any).cls.name}.` : ''}${(v.fn as any).name} of ${repr(v.self, s)}>`
  if (typeof v === 'object' && 'env' in v) return `<function ${(v as any).cls ? `${(v as any).cls.name}.` : ''}${(v as any).name ?? 'lambda'} at ${address(v)}>`
  return `<${typeName(v)} object at ${address(v)}>`
}
const MODULE: Record<string, string> = { Counter: 'collections.', defaultdict: 'collections.', OrderedDict: 'collections.', deque: 'collections.', ABC: 'abc.' }
const home = (c: PyClass | Type) => (c instanceof PyClass ? (EXC[c.name] === c ? '' : (c as any).module ? `${(c as any).module}.` : '__main__.') : MODULE[c.name] ?? '')
const address = (v: any) => `0x${(0x7f0000001000 + identity(v) * 48).toString(16)}`
const plainDict = (d: Dict) => { const n = new Dict(); n.m = d.m; return n }
/** The items of a set in the order in which Python would show them. Only whole numbers have a fixed order there. */
export function setItems(s: PySet): any[] {
  const vals = [...s.m.values()], n = vals.length
  if (n < 2 || n > 20000 || !vals.every(v => typeof v === 'number' || typeof v === 'boolean')) return vals
  // the same table as CPython: open addressing, nine linear probes, then a jump
  let mask = 7, fill = 0, table: any[] = new Array(8)
  const put = (t: any[], v: any) => { const h0 = Number(v) === -1 ? -2 : Number(v), h = h0 < 0 ? BigInt.asUintN(64, BigInt(h0)) : BigInt(h0), m = BigInt(mask); let per = h, i = Number(h & m); for (;;) { const lin = i + 9 <= mask ? 9 : 0; for (let k = 0; k <= lin; k++) if (t[i + k] === undefined) { t[i + k] = v; return } per >>= 5n; i = Number((BigInt(i) * 5n + 1n + per) & m) } }
  for (const v of vals) { put(table, v); fill++; if (fill * 5 >= mask * 3) { const want = fill > 50000 ? fill * 2 : fill * 4; let size = 8; while (size <= want) size *= 2; const old = table; mask = size - 1; table = new Array(size); for (const x of old) if (x !== undefined) put(table, x) } }
  let out = table.filter(x => x !== undefined)
  if (s.lit && n > 2) { let size = 8; if (n * 5 >= 21) while (size <= 2 * n) size *= 2; mask = size - 1; table = new Array(size); for (const v of out) put(table, v); out = table.filter(x => x !== undefined) }
  return out
}
export function str(v: any): string {
  if (typeof v === 'string') return v
  if (v instanceof Obj) {
    const h = special(v, '__str__')
    if (h) return hooks.call(h, [v])
    if (v.cls.members) return v.cls.mro.some(k => k.name === 'IntEnum' || k.name === 'StrEnum') ? str(v.d.get('value')) : `${v.cls.name}.${v.d.get('name')}`
    if (v.cls.mro.includes(EXC.BaseException)) { const a = v.d.get('args') as Tup; return a.a.length === 0 ? '' : a.a.length === 1 ? (v.cls === EXC.KeyError ? repr(a.a[0]) : str(a.a[0])) : repr(a) }
  }
  const h = special(v, '__str__')
  if (h) return hooks.call(h, [v])
  return repr(v)
}

/** Decimal text with exactly `d` digits, ties to even, as Python rounds. */
export function fixed(x: number, d: number): string {
  if (!Number.isFinite(x)) return floatStr(x)
  if (Math.abs(x) >= 1e21) return BigInt(x).toString() + (d ? '.' + '0'.repeat(d) : '')
  let s = (Object.is(x, -0) || (x < 0 && Number(x.toFixed(Math.min(100, d))) === 0) ? '-' : '') + x.toFixed(Math.min(100, d)).replace(/^-(?=[0.]+$)/, '')
  if (d < 40) {
    const long = Math.abs(x).toFixed(Math.min(100, d + 55)), dot = long.indexOf('.'), rest = long.slice(dot + 1 + d)
    if (/^50*$/.test(rest)) { // an exact tie: keep the even digit
      const kept = (d ? long.slice(0, dot + 1 + d) : long.slice(0, dot)), last = +kept[kept.length - 1]
      if (last % 2 === 0) s = (x < 0 ? '-' : '') + kept
      else { const up = (BigInt(kept.replace('.', '')) + 1n).toString().padStart(d + 1, '0'); s = (x < 0 ? '-' : '') + (d ? `${up.slice(0, -d)}.${up.slice(-d)}` : up) }
    }
  }
  return s
}
const commas = (s: string, c: string) => { const [, sign, int, rest] = /^([-+ ]?)(\d+)(.*)$/.exec(s) ?? ['', '', s, '']; return sign + int!.replace(/\B(?=(\d{3})+$)/g, c) + rest }
const expo = (x: number, p: number) => (Object.is(x, -0) ? '-' : '') + x.toExponential(p).replace(/e([+-])(\d)$/, 'e$10$2')
export function format(v: any, spec: string): string {
  const own = special(v, '__format__')
  if (own) return hooks.call(own, [v, spec])
  if (!spec) return str(v)
  if (v instanceof Obj && v.cls.members) return format(v.cls.mro.some(k => k.name === 'IntEnum' || k.name === 'StrEnum') ? v.d.get('value') : str(v), spec)
  const m = /^(?:(.)?([<>^=]))?([-+ ])?(#)?(0)?(\d+)?([,_])?(?:\.(\d+))?([a-zA-Z%])?$/u.exec(spec)
  if (!m) return raise('ValueError', `Invalid format specifier '${spec}' for object of type '${typeName(v)}'`)
  const sign = m[3], alt = m[4], zero = m[5], w = m[6], comma = m[7], prec = m[8], type = m[9]
  if (comma && type && ('sc'.includes(type) || (comma === ',' && 'bxXo'.includes(type)))) return raise('ValueError', `Cannot specify '${comma}' with '${type}'.`)
  if (comma && !isNum(v)) return raise('ValueError', type ? `Unknown format code '${type}' for object of type '${typeName(v)}'` : `Cannot specify '${comma}' with 's'.`)
  let fill = m[1] ?? ' ', align = m[2] ?? ''
  if (zero && !align) { fill = '0'; align = isNum(v) ? '=' : '<' }
  let s: string
  if (typeof v === 'boolean' && !type && prec !== undefined) return raise('ValueError', 'Precision not allowed in integer format specifier')
  if (isNum(v) && !(typeof v === 'boolean' && !type)) {
    const t = type ?? ''
    if (t === 's') return raise('ValueError', `Unknown format code 's' for object of type '${typeName(v)}'`)
    if (prec !== undefined && !(v instanceof F) && (!t || 'bxXodc'.includes(t))) return raise('ValueError', 'Precision not allowed in integer format specifier')
    if ('bxXod'.includes(t) && t && v instanceof F) return raise('ValueError', `Unknown format code '${t}' for object of type 'float'`)
    if (t === 'b' || t === 'x' || t === 'X' || t === 'o') { const r = t === 'b' ? 2 : t === 'o' ? 8 : 16, b = BigInt(v as any), a = (b < 0n ? -b : b).toString(r); s = (b < 0n ? '-' : '') + (alt ? `0${t.toLowerCase()}` : '') + (t === 'X' ? a.toUpperCase() : a) }
    else if (t === 'c') s = String.fromCodePoint(num(v))
    else if (t === 'f' || t === 'F') s = fixed(num(v), prec === undefined ? 6 : +prec)
    else if (t === '%') s = fixed(num(v) * 100, prec === undefined ? 6 : +prec) + '%'
    else if (t === 'e') s = expo(num(v), prec === undefined ? 6 : +prec)
    else if (t === 'g' || (prec !== undefined && !t)) {
      const p = Math.max(1, prec === undefined ? 6 : +prec), x = num(v), e = x === 0 ? 0 : +x.toExponential(p - 1).split('e')[1]
      s = e < -4 || e >= (t ? p : Math.max(0, p - 1)) ? expo(x, p - 1).replace(/\.?0+e/, 'e') : fixed(x, Math.max(0, p - 1 - e)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
      if (!t && v instanceof F && !/[.e]/.test(s)) s += '.0'
    } else s = str(typeof v === 'boolean' ? +v : v)
    if (comma) {
      const four = !!t && 'bxXo'.includes(t), group = (x: string) => (four ? x.replace(/[0-9a-fA-F]+$/, d => d.replace(/\B(?=(.{4})+$)/g, comma)) : commas(x, comma)), plus = sign && sign !== '-' && !s.startsWith('-') ? 1 : 0
      let g = group(s)
      if (fill === '0' && align === '=' && w) for (let k = 1; g.length + plus < +w; k++) { const z = group(s.replace(/^(-?)/, `$1${'0'.repeat(k)}`)); if (z.length + plus > +w && z.replace('-', '')[0] !== '0') break; g = z }
      s = g
    }
    if (sign && !s.startsWith('-') && sign !== '-') s = sign + s
    align ||= '>'
  } else {
    if (type && type !== 's') return raise('ValueError', `Unknown format code '${type}' for object of type '${typeName(v)}'`)
    if (v instanceof Tup || Array.isArray(v) || v === null || v instanceof Dict || v instanceof Obj || v instanceof PySet || v instanceof Range) return raise('TypeError', `unsupported format string passed to ${typeName(v)}.__format__`)
    s = str(v)
    if (prec !== undefined) s = Array.from(s).slice(0, +prec).join('')
    align ||= '<'
  }
  const len = WIDE.test(s) ? Array.from(s).length : s.length, pad = Math.max(0, (w ? +w : 0) - len)
  if (!pad) return s
  if (align === '=') { const [, a, b] = /^([-+ ]?(?:0[xbo])?)(.*)$/s.exec(s)!; return a + fill.repeat(pad) + b }
  if (align === '^') return fill.repeat(pad >> 1) + s + fill.repeat(pad - (pad >> 1))
  return align === '<' ? s + fill.repeat(pad) : fill.repeat(pad) + s
}
