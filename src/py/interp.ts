// Turns the syntax tree into JavaScript functions and runs them. An optional tracer is told about every step.
import { add, asIter, onlyKw, classOf, OBJECT, len, round, FUNCS as BUILTINS, contains, delItem, dictOf, dset, FUNCS, getItem, isInstance, iterate, methodsOf, sadd, setItem, setOp, Slice, toArray, TYPES } from './builtins'
import { loadModule, startWorld, tupleType } from './modules'
import { parse, parseExpr, PySyntaxError, type Comp, type Expr, type FPart, type Param, type Pat, type Stmt } from './parse'
import { Bound, Bytes, clsOf, cmpBig, Deque, Dict, eq, err, EXC, F, find, format, hooks, key, NOTIMPL, View, isInt, isNum, Iter, lt, Module, Native, norm, num, Obj, Prop, PyClass, PyErr, PySet, raise, repr, special, state, Static, Stop, str, Super, truth, Tup, Type, typeName, Range } from './values'

export class Env {
  vars = new Map<string, any>()
  ret: any = null
  fn: PyFn | null = null
  constructor(public up: Env | null, public g: Env | null) {}
}
export class PyFn {
  cls: PyClass | null = null
  doc: string | null = null
  pos = 0
  /** part of a library: not shown in the steps */
  lib = false
  attrs?: Record<string, any>
  constructor(public name: string, public params: { name: string; def: any; kind: Param['kind'] }[], public env: Env, public body: Run | null, public gbody: GenRun | null, public value: Ev | null, public line: number) {}
}
type Ev = (e: Env) => any
type Run = (e: Env) => number
type GenRun = (e: Env) => Generator<any, number, any>
const OK = 0, BREAK = 1, CONTINUE = 2, RETURN = 3

export type StepKind = 'do' | 'test' | 'loop' | 'end' | 'return'
export interface Tracer {
  step(line: number, env: Env, kind: StepKind, value: any): void
  enter(fn: PyFn, env: Env): void
  leave(value: any, failed: boolean): void
}

// ---------------------------------------------------------------- scopes
interface Ctx { kind: 'module' | 'func' | 'class' | 'comp' | 'dyn'; names: Set<string>; globals: Set<string>; free: Set<string>; up: Ctx | null }
const ctxOf = (kind: Ctx['kind'], up: Ctx | null): Ctx => ({ kind, names: new Set(), globals: new Set(), free: new Set(), up })
function eachNode(n: any, f: (x: any) => void) {
  if (Array.isArray(n)) { for (const x of n) eachNode(x, f); return }
  if (!n || typeof n !== 'object') return
  if (n.t) { f(n); if (n.t === 'def' || n.t === 'lambda' || n.t === 'class') return }
  for (const k in n) if (k !== 't') eachNode(n[k], f)
}
function bindNames(t: Expr, out: Set<string>) { if (t.t === 'name') out.add(t.id); else if (t.t === 'tuple' || t.t === 'list') t.items.forEach(x => bindNames(x, out)); else if (t.t === 'star') bindNames(t.e, out) }
function collect(body: Stmt[], c: Ctx) {
  eachNode(body, n => {
    if (n.t === 'assign') n.targets.forEach((t: Expr) => bindNames(t, c.names))
    else if (n.t === 'aug' || n.t === 'ann' || n.t === 'for') bindNames(n.target, c.names)
    else if (n.t === 'def' || n.t === 'class') c.names.add(n.name)
    else if (n.t === 'import' || n.t === 'from') n.names.forEach((x: [string, string]) => c.names.add(x[1].split('.')[0]))
    else if ((n.t === 'pcap' || n.t === 'pstar' || n.t === 'pas') && n.id) c.names.add(n.id)
    else if (n.t === 'pmap' && n.rest) c.names.add(n.rest)
    else if (n.t === 'with') n.items.forEach((i: any) => i.as && bindNames(i.as, c.names))
    else if (n.t === 'try') n.handlers.forEach((h: any) => h.name && c.names.add(h.name))
    else if (n.t === 'walrus') c.names.add(n.id)
    else if (n.t === 'global') n.names.forEach((x: string) => c.globals.add(x))
    else if (n.t === 'nonlocal') n.names.forEach((x: string) => c.free.add(x))
  })
  c.globals.forEach(n => c.names.delete(n)); c.free.forEach(n => c.names.delete(n))
}
const hasYield = (n: any) => { let y = false; eachNode(n, x => { if (x.t === 'yield') y = true }); return y }

// ---------------------------------------------------------------- operators
const bigs = (a: any, b: any): [bigint, bigint] => [BigInt(a), BigInt(b)]
const DUNDER: Record<string, string> = { '-': 'sub', '*': 'mul', '/': 'truediv', '//': 'floordiv', '%': 'mod', '**': 'pow', '&': 'and', '|': 'or', '^': 'xor', '@': 'matmul', '<<': 'lshift', '>>': 'rshift' }
const badOp = (op: string, a: any, b: any) => raise('TypeError', `unsupported operand type(s) for ${op === '**' ? '** or pow()' : op}: '${typeName(a)}' and '${typeName(b)}'`)
function repeat(a: any, n: number): any {
  const k = Math.max(0, n)
  if (typeof a === 'string') { if (a.length * k > 5e6) raise('MemoryError', 'the text became too long'); return a.repeat(k) }
  const src = Array.isArray(a) ? a : a.a, out: any[] = []
  if (src.length * k > 5e6) raise('MemoryError', 'the list became too long')
  for (let i = 0; i < k; i++) for (const x of src) out.push(x)
  return Array.isArray(a) ? out : a instanceof Bytes ? new Bytes(out) : new Tup(out)
}
function percent(s: string, v: any): string {
  const a = v instanceof Tup ? v.a.slice() : [v]
  let used = 0
  const next = () => (used < a.length ? a[used++] : raise('TypeError', 'not enough arguments for format string'))
  const out = s.replace(/%(?:\((\w+)\))?([-+0 #]*)(\d+|\*)?(?:\.(\d+))?([a-zA-Z%])/g, (_, name: string | undefined, f: string, w: string | undefined, p: string | undefined, t: string) => {
    if (t === '%') return '%'
    if (!'sdifFeEgGrxXoc'.includes(t)) raise('ValueError', `unsupported format character '${t}'`)
    const wide = w === '*' ? String(next()) : w ?? '', x = name ? (used = a.length, getItem(v, name)) : next(), left = f.includes('-') ? '<' : '>', sign = f.includes('+') ? '+' : f.includes(' ') ? ' ' : ''
    if (t === 's' || t === 'r') return format(t === 'r' ? repr(x) : str(x), `${left}${wide}${p ? '.' + p : ''}`)
    if (t === 'c') return format(typeof x === 'string' ? x : String.fromCodePoint(x), `${left}${wide}`)
    if ('xXo'.includes(t) && !isInt(x)) raise('TypeError', `%${t} format: an integer is required, not ${typeName(x)}`)
    if (!isNum(x)) raise('TypeError', t === 'd' || t === 'i' ? `%${t} format: a real number is required, not ${typeName(x)}` : `must be real number, not ${typeName(x)}`)
    const zero = f.includes('0') && left === '>' ? '0' : ''
    if ('dixXo'.includes(t)) { let s = format(TYPES.int.fn([x]), `${f.includes('#') ? '#' : ''}${t === 'i' ? 'd' : t}`); if (p) s = s.replace(/^(-?(?:0[xXo])?)(.*)$/, (_, a, b) => a + b.padStart(+p, '0')); if (sign && s[0] !== '-') s = sign + s; return zero ? s.replace(/^([-+ ]?(?:0[xXo])?)(.*)$/, (_, a, b) => a + b.padStart(+wide - a.length, '0')) : format(s, `${left}${wide}`) }
    return format(t === 'd' || t === 'i' ? TYPES.int.fn([x]) : x, `${zero ? '' : left}${sign}${f.includes('#') ? '#' : ''}${zero}${wide}${p ? '.' + p : ''}${t === 'i' ? 'd' : t}`)
  })
  if (used < a.length && !(v instanceof Dict) && !Array.isArray(v)) raise('TypeError', 'not all arguments converted during string formatting')
  return out
}
const abs = (x: bigint) => (x < 0n ? -x : x)
/** a / b for whole numbers of any size, rounded once like Python does. */
function divide(a: bigint, b: bigint): F {
  if (abs(a) <= 9007199254740991n && abs(b) <= 9007199254740991n) return new F(Number(a) / Number(b))
  const neg = a < 0n !== b < 0n, x = abs(a), y = abs(b), sh = x.toString(2).length - y.toString(2).length - 66
  const [p, q] = sh > 0 ? [x, y << BigInt(sh)] : [x << BigInt(-sh), y]
  const m = Number((p / q) | (p % q ? 1n : 0n)), r = sh > 960 ? m * 2 ** 900 * 2 ** (sh - 900) : m * 2 ** Math.max(sh, -1000) * 2 ** Math.min(0, sh + 1000)
  if (!Number.isFinite(r)) raise('OverflowError', 'integer division result too large for a float')
  return new F(neg ? -r : r)
}
/** x // y and x % y for floats, step by step as CPython does it: 1.0 // 0.1 is 9.0, not 10.0. */
function floatDiv(x: number, y: number): [number, number] {
  let mod = x % y, div = (x - mod) / y
  if (mod) { if (y < 0 !== mod < 0) { mod += y; div -= 1 } } else mod = Object.is(y, -0) || y < 0 ? -0 : 0
  let q = 0
  if (div) { q = Math.floor(div); if (div - q > 0.5) q += 1 } else q = Object.is(x / y, -0) || x / y < 0 ? -0 : 0
  return [q, mod]
}
/** x ** y. Whole powers and square roots are rounded exactly, where the browser may be off in the last digit. */
function power(x: number, y: number): number {
  const r = x ** y
  if (y === 2) return x * x
  if (y === 0.5 && x > 0) return Math.sqrt(x)
  if (!Number.isInteger(y) || Math.abs(y) > 64 || !Number.isFinite(r) || Math.abs(r) < 1e-290 || Math.abs(r) > 1e290 || Math.abs(x) < 1e-290) return r
  let e = 0, m = Math.abs(x)
  while (!Number.isInteger(m)) { m *= 2; e-- }
  while (m > 9007199254740991 && m % 2 === 0) { m /= 2; e++ }
  const n = Math.abs(y), top = BigInt(m) ** BigInt(n), k = e * n, a = k > 0 ? top << BigInt(k) : top, b = k < 0 ? 1n << BigInt(-k) : 1n, v = divide(y > 0 ? a : b, y > 0 ? b : a).f
  return x < 0 && n % 2 ? -v : v
}
const toF = (v: any) => { const x = num(v); return Number.isFinite(x) || v instanceof F ? x : raise('OverflowError', 'int too large to convert to float') }
export function binop(op: string, a: any, b: any): any {
  if (op === '+') return add(a, b)
  if (typeof a === 'number' && typeof b === 'number') {
    switch (op) {
      case '-': { const r = a - b; return Number.isSafeInteger(r) ? r : norm(BigInt(a) - BigInt(b)) }
      case '*': { const r = a * b; return Number.isSafeInteger(r) ? r + 0 : norm(BigInt(a) * BigInt(b)) }
      case '/': return b === 0 ? raise('ZeroDivisionError', 'division by zero') : new F(a / b)
      case '//': { if (b === 0) return raise('ZeroDivisionError', 'integer division or modulo by zero'); const r = a % b; return (a - r) / b - (r !== 0 && r < 0 !== b < 0 ? 1 : 0) + 0 }
      case '%': { if (b === 0) return raise('ZeroDivisionError', 'integer modulo by zero'); const r = a % b; return (r !== 0 && (r < 0) !== (b < 0) ? r + b : r) + 0 }
      case '&': if (a >= 0 && b >= 0 && a <= 0x7fffffff && b <= 0x7fffffff) return a & b; break
      case '|': if (a >= 0 && b >= 0 && a <= 0x7fffffff && b <= 0x7fffffff) return a | b; break
      case '^': if (a >= 0 && b >= 0 && a <= 0x7fffffff && b <= 0x7fffffff) return a ^ b; break
      case '>>': if (a >= 0 && a <= 0x7fffffff && b >= 0 && b < 32) return a >> b; break
    }
  }
  if (isNum(a) && isNum(b)) {
    if (a instanceof F || b instanceof F) {
      const x = toF(a), y = toF(b)
      switch (op) {
        case '-': return new F(x - y)
        case '*': return new F(x * y)
        case '/': return y === 0 ? raise('ZeroDivisionError', 'float division by zero') : new F(x / y)
        case '//': return y === 0 ? raise('ZeroDivisionError', 'float floor division by zero') : new F(floatDiv(x, y)[0])
        case '%': return y === 0 ? raise('ZeroDivisionError', 'float modulo by zero') : new F(floatDiv(x, y)[1])
        case '**': { if (x === 0 && y < 0) return raise('ZeroDivisionError', '0.0 cannot be raised to a negative power'); if (x < 0 && !Number.isInteger(y) && Number.isFinite(x) && Number.isFinite(y)) return raise('ValueError', 'the result would be a complex number, which is not available here'); const r = x === 1 || y === 0 ? 1 : power(x, y); if (!Number.isFinite(r) && Number.isFinite(x) && Number.isFinite(y)) return raise('OverflowError', "(34, 'Numerical result out of range')"); return new F(r) }
      }
      return badOp(op, a, b)
    }
    if (typeof a === 'boolean' && typeof b === 'boolean' && '&|^'.includes(op)) return op === '&' ? a && b : op === '|' ? a || b : a !== b
    const [x, y] = bigs(a, b)
    switch (op) {
      case '-': return norm(x - y)
      case '*': return norm(x * y)
      case '/': return y === 0n ? raise('ZeroDivisionError', 'division by zero') : divide(x, y)
      case '//': { if (y === 0n) return raise('ZeroDivisionError', 'integer division or modulo by zero'); const q = x / y; return norm(x % y !== 0n && x < 0n !== y < 0n ? q - 1n : q) }
      case '%': { if (y === 0n) return raise('ZeroDivisionError', 'integer modulo by zero'); const r = x % y; return norm(r !== 0n && r < 0n !== y < 0n ? r + y : r) }
      case '**': if (y < 0n) return x === 0n ? raise('ZeroDivisionError', '0.0 cannot be raised to a negative power') : new F(Number(x) ** Number(y)); if (y * BigInt(x.toString(2).length) > 200000n) raise('MemoryError', 'the number became too large'); return norm(x ** y)
      case '&': return norm(x & y)
      case '|': return norm(x | y)
      case '^': return norm(x ^ y)
      case '<<': if (y > 100000n) raise('MemoryError', 'the number became too large'); return y < 0n ? raise('ValueError', 'negative shift count') : norm(x << y)
      case '>>': return y < 0n ? raise('ValueError', 'negative shift count') : norm(x >> y)
    }
    return badOp(op, a, b)
  }
  if (op === '*') {
    if (isInt(b) && (typeof a === 'string' || Array.isArray(a) || a instanceof Tup || a instanceof Bytes)) return repeat(a, Number(b))
    if (isInt(a) && (typeof b === 'string' || Array.isArray(b) || b instanceof Tup || b instanceof Bytes)) return repeat(b, Number(a))
  }
  if (op === '%' && typeof a === 'string') return percent(a, b)
  if (op === '*' && ((typeof a === 'string' || Array.isArray(a) || a instanceof Tup) && !special(b, '__rmul__') || (typeof b === 'string' || Array.isArray(b) || b instanceof Tup) && isNum(a))) return raise('TypeError', `can't multiply sequence by non-int of type '${typeName(typeof a === 'string' || Array.isArray(a) || a instanceof Tup ? b : a)}'`)
  if (op === '|' && isType(a) && isType(b)) { const u = new Tup([a, b].flatMap(x => (x instanceof Tup ? x.a : [x]))); u.tname = 'UnionType'; return u }
  if (a instanceof PySet && b instanceof PySet && '&|-^'.includes(op)) return setOp(op, a, b)
  if (a instanceof Dict && b instanceof Dict) {
    if (op === '|' && a.kind === 'Counter') { const d = dictOf([], 'Counter'); for (const k of [...a.m.values(), ...b.m.values()].map(e => e[0])) { const n = Math.max(num(a.m.get(key(k))?.[1] ?? 0), num(b.m.get(key(k))?.[1] ?? 0)); if (n > 0) dset(d, k, n) } return d }
    if (op === '|') { const d = dictOf([...a.m.values()].map(e => [e[0], e[1]]), a.kind); for (const [k, v] of b.m.values()) dset(d, k, v); return d }
    if (op === '-' && a.kind === 'Counter') return dictOf([...a.m.entries()].map(([h, [k, v]]) => [k, v - (b.m.get(h)?.[1] ?? 0)] as [any, any]).filter(p => p[1] > 0), 'Counter')
    if (op === '|' && a.kind === 'Counter') return raise('TypeError', 'unreachable')
    if (op === '&' && a.kind === 'Counter') return dictOf([...a.m.entries()].map(([h, [k, v]]) => [k, Math.min(v, b.m.get(h)?.[1] ?? 0)] as [any, any]).filter(p => p[1] > 0), 'Counter')
  }
  if ((a instanceof View && a.kind !== 'dict_values') || (b instanceof View && b.kind !== 'dict_values' && a instanceof PySet)) if ('&|-^'.includes(op)) return setOp(op, TYPES.set.fn([a]), TYPES.set.fn([b]))
  const h = special(a, `__${DUNDER[op]}__`), r = special(b, `__r${DUNDER[op]}__`)
  if (h) { const v = call(h, [a, b]); if (v !== NOTIMPL) return v }
  if (r) { const v = call(r, [b, a]); if (v !== NOTIMPL) return v }
  if (a instanceof Obj && a.cls.members && a.cls.base) return binop(op, a.d.get('value'), b)
  if (b instanceof Obj && b.cls.members && b.cls.base) return binop(op, a, b.d.get('value'))
  return badOp(op, a, b)
}
const isType = (x: any): boolean => x === null || x instanceof PyClass || x instanceof Type || (x instanceof Tup && x.tname === 'UnionType')
const same = (a: any, b: any) => a === b || (a === undefined && b === null)
/** Has its own rules for <= and >=, so == must not answer for it. */
const mine = (v: any) => v instanceof Obj && !v.cls.data && !v.cls.members
function compare(op: string, a: any, b: any): boolean {
  if (typeof a === 'number' && typeof b === 'number') switch (op) { case '<': return a < b; case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b; case '==': return a === b; case '!=': return a !== b }
  const nan = (a instanceof F && Number.isNaN(a.f)) || (b instanceof F && Number.isNaN(b.f))
  switch (op) {
    case '==': return eq(a, b) && !nan
    case '!=': { const h = special(a, '__ne__'); if (h) { const v = call(h, [a, b]); if (v !== NOTIMPL) return truth(v) } return nan || !eq(a, b) }
    case '<': return !nan && lt(a, b)
    case '>': return !nan && lt(b, a, '>')
    case '<=': return !nan && (mine(a) || mine(b) ? lt(a, b, '<=') : a instanceof PySet && b instanceof PySet ? lt(a, b) || eq(a, b) : isNum(a) && isNum(b) ? cmpBig(a, b) <= 0 : eq(a, b) || lt(a, b, '<='))
    case '>=': return !nan && (mine(a) || mine(b) ? lt(b, a, '>=') : a instanceof PySet && b instanceof PySet ? lt(b, a) || eq(a, b) : isNum(a) && isNum(b) ? cmpBig(a, b) >= 0 : eq(a, b) || lt(b, a, '>='))
    case 'in': return contains(b, a)
    case 'not in': return !contains(b, a)
    case 'is': return same(a, b)
    default: return !same(a, b)
  }
}

// ---------------------------------------------------------------- calls and attributes
let tracer: Tracer | null = null
let depth = 0
export function call(f: any, args: any[], kw?: Map<string, any>): any {
  if (f instanceof PyFn) return callFn(f, args, kw)
  if (f instanceof Native) return f.fn(args, kw) ?? null
  if (f instanceof Bound) return call(f.fn, [f.self, ...args], kw)
  if (f instanceof Type) return f.fn(args, kw)
  if (f instanceof PyClass) return create(f, args, kw)
  if (f instanceof Static) return call(f.fn, args, kw)
  const h = special(f, '__call__')
  return h ? call(h, [f, ...args], kw) : raise('TypeError', `'${typeName(f)}' object is not callable`)
}
hooks.call = call
;(hooks as any).callKw = call
;(hooks as any).attr = (o: any, n: string) => getAttr(o, n)
/** Puts the values that the class was called with into a list, dict, set … made by a class of the learner. */
function fill(o: any, args: any[], kw?: Map<string, any>) {
  if (o instanceof Tup) return
  if (Array.isArray(o)) { o.length = 0; if (args.length) for (const v of toArray(args[0])) o.push(v); return }
  if (o instanceof Dict) { if (o.kind === 'defaultdict') { o.def = args[0] ?? null; args = args.slice(1) } methodsOf(o)!.update(o, args, kw); return }
  if (o instanceof PySet) { if (args.length) methodsOf(o)!.update(o, args); return }
  if (o instanceof Deque) { const m = args[1] ?? kw?.get('maxlen'); if (m !== undefined) o.max = m; if (args.length) methodsOf(o)!.extend(o, [args[0]]) }
}
function blank(c: PyClass, args: any[], kw?: Map<string, any>): any {
  if (!c.base || c.members) return new Obj(c)
  const make = c.mro.map(k => (k as any).make).find(Boolean) as Type, v = make.fn(c.base === 'tuple' ? args : [], c.base === 'tuple' ? kw : undefined), o = c.base === 'tuple' ? Object.assign(new Tup(v.a.slice()), { names: v.names, tname: c.name }) : v
  o.pycls = c
  return o
}
function create(c: PyClass, args: any[], kw?: Map<string, any>): any {
  if (c.members?.length) return c.members.find(m => eq(m.d.get('value'), args[0])) ?? raise('ValueError', `${repr(args[0])} is not a valid ${c.name}`)
  if (c.mro.some(k => k.name === 'ABC')) {
    const abstract = [...new Set(c.mro.flatMap(k => [...k.d.keys()]))].filter(n => { const f = find(c, n) as any; return f?.abstract || f?.fn?.abstract || f?.get?.abstract })
    if (abstract.length) raise('TypeError', `Can't instantiate abstract class ${c.name} without an implementation for abstract method${abstract.length > 1 ? 's' : ''} ${abstract.sort().map(n => `'${n}'`).join(', ')}`)
  }
  const maker = find(c, '__new__'), init = find(c, '__init__'), isExc = c.mro.includes(EXC.BaseException)
  const o = maker ? call(maker instanceof Static ? maker.fn : maker, [c, ...args], kw) : blank(c, args, kw)
  if (maker && !clsOf(o)?.mro.includes(c)) return o
  if (isExc) { o.d.set('args', new Tup(args)); if (c.mro.includes(EXC.StopIteration)) o.d.set('value', args[0] ?? null); if (c.mro.includes(EXC.SystemExit)) o.d.set('code', args[0] ?? null) }
  if (init) { if (call(init, [o, ...args], kw) !== null) raise('TypeError', `__init__() should return None, not '${typeName(o)}'`) }
  else if (c.base && !c.members) fill(o, args, kw)
  else if (!isExc && !maker && (args.length || kw?.size)) raise('TypeError', `${c.name}() takes no arguments`)
  return o
}
function bind(f: PyFn, env: Env, args: any[], kw?: Map<string, any>) {
  const v = env.vars, ps = f.params, full = f.cls ? `${f.cls.name}.${f.name}` : f.name
  let i = 0, used = 0
  if (f.pos && kw) { const bad = ps.slice(0, f.pos).filter(p => kw.has(p.name)); if (bad.length && !ps.some(p => p.kind === 'dstar')) raise('TypeError', `${full}() got some positional-only arguments passed as keyword arguments: '${bad.map(p => p.name).join(', ')}'`) }
  const posn = ps.filter(p => p.kind === 'pos')
  if (args.length > posn.length && !ps.some(p => p.kind === 'star')) { const least = posn.filter(p => p.def === undefined).length, kwo = ps.filter(p => p.kind === 'kw' && kw?.has(p.name)).length; raise('TypeError', `${full}() takes ${least < posn.length ? `from ${least} to ` : ''}${posn.length} positional argument${posn.length === 1 ? '' : 's'} but ${args.length}${kwo ? ` positional argument${args.length === 1 ? '' : 's'} (and ${kwo} keyword-only argument${kwo === 1 ? '' : 's'})` : ''} ${args.length === 1 && !kwo ? 'was' : 'were'} given`) }
  for (const p of ps) {
    if (p.kind === 'pos') {
      if (i < args.length) { if (kw?.has(p.name)) raise('TypeError', `${full}() got multiple values for argument '${p.name}'`); v.set(p.name, args[i++]) }
      else if (kw?.has(p.name)) { v.set(p.name, kw.get(p.name)); used++ }
      else if (p.def !== undefined) v.set(p.name, p.def)
      else { const miss = ps.filter((q, k) => q.kind === 'pos' && k >= args.length && q.def === undefined && !kw?.has(q.name)).map(q => `'${q.name}'`); raise('TypeError', `${full}() missing ${miss.length} required positional argument${miss.length > 1 ? 's' : ''}: ${miss.length > 2 ? miss.slice(0, -1).join(', ') + ', and ' + miss[miss.length - 1] : miss.join(' and ')}`) }
    } else if (p.kind === 'star') { v.set(p.name, new Tup(args.slice(i))) }
    else if (p.kind === 'kw') { if (kw?.has(p.name)) { v.set(p.name, kw.get(p.name)); used++ } else if (p.def !== undefined) v.set(p.name, p.def); else raise('TypeError', `${full}() missing 1 required keyword-only argument: '${p.name}'`) }
    else { const rest = [...(kw ?? [])].filter(([k]) => !ps.some(q => q.name === k && q.kind !== 'star')); used += rest.length; v.set(p.name, dictOf(rest)) }
  }
  if (kw && used < kw.size) { const bad = [...kw.keys()].find(k => !ps.some(p => p.name === k)); raise('TypeError', `${full}() got an unexpected keyword argument '${bad}'`) }
}
/** The browser ran out of stack. Chrome and Safari throw a RangeError, Firefox an InternalError. */
const isDeep = (e: any) => (e instanceof RangeError || e?.name === 'InternalError') && (e.message.includes('call stack') || e.message.includes('recursion'))
const tooDeep = () => raise('RecursionError', 'maximum recursion depth exceeded')
function callFn(f: PyFn, args: any[], kw?: Map<string, any>): any {
  const env = new Env(f.env, f.env.g ?? f.env)
  env.fn = f
  const n = args.length
  if (!kw && n === f.params.length && f.params.every(p => p.kind === 'pos')) for (let i = 0; i < n; i++) env.vars.set(f.params[i].name, args[i])
  else bind(f, env, args, kw)
  if (f.gbody) return generator(f, env)
  if (depth >= state.depth) tooDeep()
  const line = state.line
  depth++
  let failed = true
  const told = f.lib ? null : tracer
  told?.enter(f, env)
  try {
    if (f.value) env.ret = f.value(env)
    else f.body!(env)
    failed = false
    return env.ret
  } catch (e) {
    if (isDeep(e)) return tooDeep()
    throw e
  } finally { depth--; told?.leave(env.ret, failed); if (!failed) state.line = line }
}
function generator(f: PyFn, env: Env): Iter {
  const g = f.gbody!(env)
  let busy = false
  const resume = (v: any, thrown?: any): IteratorResult<any> => {
    if (busy) return raise('ValueError', 'generator already executing')
    if (depth >= state.depth) tooDeep()
    const line = state.line
    depth++; busy = true
    const told = f.lib ? null : tracer
    told?.enter(f, env)
    let failed = true
    try { const r = thrown ? g.throw(thrown) : g.next(v); failed = false; return r.done ? { done: true, value: env.ret } : r } finally { busy = false; depth--; told?.leave(null, failed); if (!failed) state.line = line }
  }
  const it = new Iter({ next: () => resume(null), return: v => { g.return(0); return { done: true, value: v } }, throw: x => resume(null, x) }, 'generator')
  it.send = v => resume(v)
  return it
}
const wrap = (o: any, v: any): any => (v instanceof PyFn || v instanceof Native ? new Bound(o, v) : v instanceof Obj && special(v, '__get__') ? call(special(v, '__get__'), [v, o, clsOf(o) ?? null]) : v instanceof Static ? (v.cls ? new Bound(clsOf(o) ?? o, v.fn) : v.fn) : v instanceof Prop ? call(v.get, [o]) : v)
const noInit = new Native('__init__', ([self, ...a], kw) => { if (self?.pycls) fill(self, a, kw); if (self instanceof Obj && self.cls.mro.includes(EXC.BaseException)) self.d.set('args', new Tup(a)); return null })
/** len, [], in, == … as methods. The class of the learner is set aside, so super().__setitem__(k, v) reaches the plain dict. */
const RAW: Record<string, (o: any, a: any[], kw?: Map<string, any>) => any> = {
  __len__: o => len(o), __getitem__: (o, [i]) => getItem(o, i), __setitem__: (o, [i, v]) => { setItem(o, i, v); return null }, __delitem__: (o, [i]) => { delItem(o, i); return null }, __contains__: (o, [x]) => contains(o, x), __iter__: o => BUILTINS.iter.fn([o]),
  __repr__: o => repr(o), __str__: o => str(o), __format__: (o, [s]) => format(o, s), __bool__: o => truth(o), __hash__: o => BUILTINS.hash.fn([o]), __abs__: o => BUILTINS.abs.fn([o]), __round__: (o, [d]) => round(o, d), __int__: o => TYPES.int.fn([o]), __float__: o => TYPES.float.fn([o]), __neg__: o => binop('-', 0, o), __init__: (o, a, kw) => { fill(o, a, kw); return null },
  __eq__: (o, [x]) => compare('==', o, x), __ne__: (o, [x]) => compare('!=', o, x), __lt__: (o, [x]) => compare('<', o, x), __le__: (o, [x]) => compare('<=', o, x), __gt__: (o, [x]) => compare('>', o, x), __ge__: (o, [x]) => compare('>=', o, x), __add__: (o, [x]) => add(o, x), __radd__: (o, [x]) => add(x, o),
  ...Object.fromEntries(Object.entries(DUNDER).flatMap(([op, n]) => [[`__${n}__`, (o: any, [x]: any[]) => binop(op, o, x)], [`__r${n}__`, (o: any, [x]: any[]) => binop(op, x, o)]])),
}
const raw = (o: any, n: string) => (Object.hasOwn(RAW, n) ? new Native(n, (a, kw) => { const c = o?.pycls; if (!c) return RAW[n](o, a, kw); o.pycls = undefined; try { return RAW[n](o, a, kw) } finally { o.pycls = c } }) : undefined)
const newObject = new Native('__new__', ([c, ...a], kw) => (c instanceof PyClass ? blank(c, a, kw) : raise('TypeError', 'object.__new__(X): X is not a type object')))
/** What every object has. */
const PLAIN: Record<string, (o: any, a: any[]) => any> = {
  __setattr__: (o, [n, v]) => { setAttr(o, n, v, true); return null }, __getattribute__: (o, [n]) => getAttr(o, n), __eq__: (o, [x]) => (o === x ? true : NOTIMPL), __ne__: (o, [x]) => !compare('==', o, x), __hash__: o => BUILTINS.hash.fn([o]), __repr__: o => `<${typeName(o)} object at 0x7f0000001000>`, __str__: o => repr(o), __init_subclass__: () => null,
}
export function getAttr(o: any, n: string): any {
  if (typeof o === 'object' && o !== null && o.pycls) {
    const own = o.attrs?.get(n), c = own === undefined ? find(o.pycls, n) : undefined
    if (own !== undefined) return own
    if (c !== undefined) return wrap(o, c)
    if (n === '__class__') return o.pycls
    if (n === '__dict__') return dictOf([...(o.attrs?.entries() ?? [])])
    const m = methodsOf(o), g = find(o.pycls, '__getattr__')
    if (g && !(m && Object.hasOwn(m, n)) && !(o.names?.includes(n)) && !Object.hasOwn(RAW, n)) return call(g, [o, n])
  }
  if (o instanceof Obj) {
    const v = o.d.get(n)
    if (v !== undefined) return v
    const c = find(o.cls, n)
    if (c !== undefined) return wrap(o, c)
    if (n === '__class__') return o.cls
    if (n === '__dict__') return dictOf([...o.d.entries()])
    if (n === '__doc__') return (o.cls as any).doc ?? null
    if (n === '__module__') return '__main__'
    if ((n === '__cause__' || n === '__context__' || n === '__traceback__') && o.cls.mro.includes(EXC.BaseException)) return null
    if (n === 'add_note' && o.cls.mro.includes(EXC.BaseException)) return new Native(n, () => null)
    if (n === 'with_traceback') return new Native(n, () => o)
    if (o.cls.base === 'str' || o.cls.base === 'int') { const m = methodsOf(o.d.get('value')); if (m && Object.hasOwn(m, n)) return new Native(n, (a, kw) => m[n](o.d.get('value'), a, kw)) }
    if (o.cls.data && n === '__eq__') return new Native(n, ([x]) => eq(o, x))
    if (Object.hasOwn(PLAIN, n)) return new Native(n, a => PLAIN[n](o, a))
    const g = find(o.cls, '__getattr__')
    if (g) return call(g, [o, n])
    return raise('AttributeError', `'${o.cls.name}' object has no attribute '${n}'`)
  }
  if (o instanceof Module) return n in o.d ? o.d[n] : raise('AttributeError', `module '${o.name}' has no attribute '${n}'`)
  if (o instanceof Super) {
    const mro = (clsOf(o.self) ?? o.self).mro as PyClass[]
    for (const c of mro.slice(mro.indexOf(o.after) + 1)) if (c.d.has(n)) return n === '__new__' ? c.d.get(n).fn ?? c.d.get(n) : wrap(o.self, c.d.get(n))
    if (n === '__new__') return newObject
    if (o.self?.pycls) { const r = raw(o.self, n); if (r) return r; const m = methodsOf(o.self); if (m && Object.hasOwn(m, n)) return new Native(n, (a, kw) => m[n](o.self, a, kw)) }
    if (n === '__str__' && o.self instanceof Obj && mro.includes(EXC.BaseException)) return new Native(n, () => { const a = o.self.d.get('args') as Tup; return a.a.length === 0 ? '' : a.a.length === 1 ? str(a.a[0]) : repr(a) })
    if (n !== '__init__' && Object.hasOwn(PLAIN, n)) return new Native(n, a => PLAIN[n](o.self, a))
    return n === '__init__' ? new Bound(o.self, noInit) : raise('AttributeError', `'super' object has no attribute '${n}'`)
  }
  if (o instanceof PyClass) { const v = find(o, n); if (o.members) { const m = o.members.find(k => k.d.get('name') === n); if (m) return m; if (n === '__members__') return dictOf(o.members.map(k => [k.d.get('name'), k])) } if (v !== undefined) return v instanceof Static ? wrap(o, v) : v instanceof Obj && special(v, '__get__') ? call(special(v, '__get__'), [v, null, o]) : v; if (n === '__name__' || n === '__qualname__') return o.name; if (n === '__doc__') return (o as any).doc ?? null; if (n === '__module__') return '__main__'; if (n === '__mro__') return new Tup([...o.mro.filter(k => k !== OBJECT), TYPES.object]); if (n === '__bases__') return new Tup(o.bases.length ? o.bases : [TYPES.object]); if (n === '__dict__') return dictOf([...o.d.entries()]); if (n === '__new__') return newObject; if (n === '__annotations__') return dictOf(((o as any).ann ?? []).map((a: any) => [a.name, a.name])); if (n === 'mro') return new Native(n, () => [...o.mro, TYPES.object]); if (o.base && !o.members) { const m = getAttr((o.mro.map(k => (k as any).make).find(Boolean)), n); if (m) return m } if (Object.hasOwn(PLAIN, n)) return new Native(n, ([self, ...a]) => PLAIN[n](self, a)); if (n === '__init__') return noInit; return raise('AttributeError', `type object '${o.name}' has no attribute '${n}'`) }
  if (n === '__name__' && (o instanceof PyFn || o instanceof Type || o instanceof Native)) return o.name
  if ((o instanceof PyFn || o instanceof Native) && o.attrs && Object.hasOwn(o.attrs, n)) return o.attrs[n]
  if (o instanceof PyFn) { if (n === '__doc__') return o.doc; if (n === '__qualname__') return o.cls ? `${o.cls.name}.${o.name}` : o.name; if (n === '__module__') return '__main__'; if (n === '__defaults__') { const d = o.params.filter(p => p.kind === 'pos' && p.def !== undefined).map(p => p.def); return d.length ? new Tup(d) : null } if (n === '__annotations__' || n === '__dict__') return new Dict() }
  if (n === '__doc__' && (o instanceof Native || o instanceof Type)) return null
  if (o instanceof Bound && n === '__self__') return o.self
  if (o instanceof Bound && n === '__func__') return o.fn
  if (o instanceof Bound) return getAttr(o.fn, n)
  if (o instanceof Tup && o.names?.includes(n)) return o.a[o.names.indexOf(n)]
  if (o instanceof Deque && n === 'maxlen') return o.max
  if (o instanceof Prop && (n === 'setter' || n === 'getter' || n === 'deleter')) return new Native(n, ([f]) => (n === 'setter' ? new Prop(o.get, f) : n === 'getter' ? new Prop(f, o.set) : o))
  if (o instanceof Prop && n === 'fget') return o.get
  if (n === '__class__') return classOf(o)
  if (o instanceof Type) {
    if (o.name === 'object' && n === '__new__') return newObject
    if (o.name === 'object' && Object.hasOwn(PLAIN, n)) return new Native(n, ([self, ...a]) => PLAIN[n](self, a))
    if (o.name === 'object' && n === '__init__') return new Native(n, () => null)
    if (o.name === 'str' && n === 'maketrans') return new Native(n, ([a, b, c]) => { const at = (s: string, i: number) => Array.from(s)[i].codePointAt(0)!, d = new Dict(); if (a instanceof Dict) for (const [k, v] of a.m.values()) dset(d, typeof k === 'string' ? k.codePointAt(0) : k, v); else { if (len(a) !== len(b)) raise('ValueError', 'the first two maketrans arguments must have equal length'); for (let i = 0; i < len(a); i++) dset(d, at(a, i), at(b, i)) } for (const x of Array.from((c ?? '') as string)) dset(d, x.codePointAt(0), null); return d })
    if (n === 'fromkeys') return new Native(n, ([x, v]) => dictOf(toArray(x).map(k => [k, v ?? null]), o.name === 'dict' ? '' : o.name))
    if (n === 'from_bytes') return new Native(n, ([b, order], kw) => { const a = (order ?? kw?.get('byteorder') ?? 'big') === 'little' ? b.a.slice().reverse() : b.a; return norm(a.reduce((s: bigint, x: number) => s * 256n + BigInt(x), 0n)) })
    if (n === 'fromhex') return new Native(n, ([s]) => new Bytes((s.replace(/\s/g, '').match(/../g) ?? []).map((h: string) => parseInt(h, 16))))
    if (n === 'from_iterable') return new Native(n, ([x]) => o.fn(toArray(x)))
    const m = methodsOf(o.name === 'str' ? '' : o.name === 'list' ? [] : ['dict', 'OrderedDict', 'defaultdict', 'Counter'].includes(o.name) ? new Dict() : o.name === 'set' || o.name === 'frozenset' ? new PySet() : o.name === 'deque' ? new Deque([], null) : o.name === 'tuple' ? new Tup([]) : o.name === 'int' ? 0 : o.name === 'float' ? new F(0) : o.name === 'bytes' ? new Bytes([]) : null)
    if (m && Object.hasOwn(m, n)) return new Native(n, ([self, ...a], kw) => m[n](self, a, kw))
    if (Object.hasOwn(RAW, n)) return new Native(n, ([self, ...a], kw) => { const r = raw(self, n)!; return r.fn(a, kw) })
    if ((o as any).statics && Object.hasOwn((o as any).statics, n)) return (o as any).statics[n]
  }
  const m = methodsOf(o)
  if (m && Object.hasOwn(m, n)) return new Native(n, (a, kw) => m[n](o, a, kw))
  if (isNum(o) && (n === 'real' || n === 'numerator')) return o
  if (isNum(o) && n === 'imag') return o instanceof F ? new F(0) : 0
  if (isInt(o) && n === 'denominator') return 1
  if (!(o instanceof Type) && o !== null) { const r = raw(o, n); if (r) return r }
  return raise('AttributeError', o instanceof Type ? `type object '${o.name}' has no attribute '${n}'` : `'${typeName(o)}' object has no attribute '${n}'`)
}
function setAttr(o: any, n: string, v: any, plain = false) {
  const own = plain ? undefined : special(o, '__setattr__')
  if (own) { call(own, [o, n, v]); return }
  if (o instanceof Tup && o.names?.includes(n)) raise('AttributeError', "can't set attribute")
  if (typeof o === 'object' && o?.pycls) { (o.attrs ??= new Map()).set(n, v); return }
  if (o instanceof Obj) {
    const p = find(o.cls, n)
    if (p instanceof Obj && special(p, '__set__')) { call(special(p, '__set__'), [p, o, v]); return }
    if (p instanceof Prop) { if (!p.set) raise('AttributeError', `property '${n}' of '${o.cls.name}' object has no setter`); call(p.set, [o, v]); return }
    if (find(o.cls, '__frozen__') && !plain) throw err('FrozenInstanceError', `cannot assign to field '${n}'`)
    const slots = o.cls.mro.every(k => k === OBJECT || k.d.has('__slots__')) ? o.cls.mro.flatMap(k => { const s = k.d.get('__slots__'); return s === undefined ? [] : typeof s === 'string' ? [s] : toArray(s) }) : null
    if (slots && !slots.includes(n)) raise('AttributeError', `'${o.cls.name}' object has no attribute '${n}' and no __dict__ for setting new attributes`)
    o.d.set(n, v)
  } else if (o instanceof PyClass) o.d.set(n, v)
  else if (o instanceof PyFn) (o.attrs ??= {})[n] = v
  else raise('AttributeError', `'${typeName(o)}' object has no attribute '${n}'`)
}
;(hooks as any).op = new Native('op', ([op, a, b]) => (/^([<>=!]|is)/.test(op) && op !== '<<' && op !== '>>' ? compare(op, a, b) : binop(op, a, b)))
const attrDefault = (o: any, n: string, d: any) => { try { return getAttr(o, n) } catch (e) { if (e instanceof PyErr && e.exc.cls === EXC.AttributeError) return d; throw e } }

function unpack(v: any, n: number, star: number): any[] {
  const a = v instanceof Tup ? v.a : Array.isArray(v) ? v : toArray(v)
  if (star < 0) { if (a.length !== n) raise('ValueError', a.length > n ? `too many values to unpack (expected ${n})` : `not enough values to unpack (expected ${n}, got ${a.length})`); return a }
  if (a.length < n - 1) raise('ValueError', `not enough values to unpack (expected at least ${n - 1}, got ${a.length})`)
  const k = a.length - (n - 1)
  return [...a.slice(0, star), a.slice(star, star + k), ...a.slice(star + k)]
}

// ---------------------------------------------------------------- compiler
export type Lookup = (name: string) => any
class Compiler {
  constructor(private trace: boolean, private builtins: Record<string, any>, private modules: Map<string, Module>, private dyn: Lookup | null = null, private lib = false) {}

  // ---- names
  private place(id: string, c: Ctx): { hops: number } | 'global' {
    if (c.kind === 'module' || c.globals.has(id)) return 'global'
    let hops = 0
    for (let k: Ctx | null = c; k && k.kind !== 'module'; k = k.up) { if (k.names.has(id)) return { hops }; if (k.globals.has(id)) return 'global'; hops++ }
    return 'global'
  }
  private getName(id: string, c: Ctx): Ev {
    if (c.kind === 'dyn' || this.dyn) { const here = c.kind === 'comp' ? this.place(id, c) : 'global'; if (here === 'global') return () => this.dyn!(id); return e => { let k = e; for (let i = 0; i < here.hops; i++) k = k.up!; return k.vars.get(id) } }
    const B = this.builtins
    const glob: Ev = e => { const v = (e.g ?? e).vars.get(id); return v !== undefined ? v : B[id] !== undefined || (id === 'Ellipsis') ? B[id] : raise('NameError', `name '${id}' is not defined`) }
    if (c.kind === 'class') { const outer = c.up ? this.place(id, c.up) : 'global'; return e => { const v = e.vars.get(id); if (v !== undefined) return v; if (outer === 'global') return glob(e); let k = e.up!; for (let i = 0; i < outer.hops; i++) k = k.up!; return k.vars.get(id) } }
    const p = this.place(id, c)
    if (p === 'global') return glob
    const lost = () => raise('UnboundLocalError', `cannot access local variable '${id}' where it is not associated with a value`)
    if (p.hops === 0) return e => { const v = e.vars.get(id); return v === undefined ? lost() : v }
    const free = () => raise('NameError', `cannot access free variable '${id}' where it is not associated with a value in enclosing scope`)
    return e => { let k = e; for (let i = 0; i < p.hops; i++) k = k.up!; const v = k.vars.get(id); return v === undefined ? free() : v }
  }
  private setName(id: string, c: Ctx): (e: Env, v: any) => void {
    if (c.kind === 'module') return (e, v) => { e.vars.set(id, v) }
    if (c.globals.has(id)) return (e, v) => { (e.g ?? e).vars.set(id, v) }
    if (c.free.has(id)) { const p = this.place(id, c); if (p === 'global') throw new PySyntaxError(`no binding for nonlocal '${id}' found`, state.line); return (e, v) => { let k = e; for (let i = 0; i < p.hops; i++) k = k.up!; k.vars.set(id, v) } }
    return (e, v) => { e.vars.set(id, v) }
  }

  // ---- expressions
  expr(x: Expr, c: Ctx): Ev {
    switch (x.t) {
      case 'num': { const v = x.float ? new F(x.v as number) : x.v; return () => v }
      case 'str': case 'const': { const v = x.v; return () => v }
      case 'bytes': { const v = new Bytes(x.v); return () => v }
      case 'fstr': return this.fstr(x.parts, c)
      case 'name': return this.getName(x.id, c)
      case 'list': { const f = this.items(x.items, c); return f }
      case 'tuple': { const f = this.items(x.items, c); return e => new Tup(f(e)) }
      case 'set': { const f = this.items(x.items, c), lit = x.items.every(i => i.t === 'num'); return e => { const s = new PySet(); s.lit = lit; for (const v of f(e)) sadd(s, v); return s } }
      case 'dict': { const items = x.items.map(([k, v]) => [k && this.expr(k, c), this.expr(v, c)] as [Ev | null, Ev]); return e => { const d = new Dict(); for (const [k, v] of items) { if (k) { const kk = k(e); dset(d, kk, v(e)) } else for (const p of (v(e) as Dict).m.values()) dset(d, p[0], p[1]) } return d } }
      case 'comp': return this.comp(x, c)
      case 'attr': { const o = this.expr(x.o, c), n = x.n; return e => getAttr(o(e), n) }
      case 'index': { const o = this.expr(x.o, c), i = this.expr(x.i, c); return e => { const a = o(e); return getItem(a, i(e)) } }
      case 'slice': { const [a, b, s] = [x.a, x.b, x.c].map(k => (k ? this.expr(k, c) : () => null)); return e => new Slice(a(e), b(e), s(e)) }
      case 'call': return this.callExpr(x, c)
      case 'star': throw new PySyntaxError("can't use starred expression here", state.line)
      case 'un': {
        const f = this.expr(x.e, c)
        if (x.op === 'not') return e => !truth(f(e))
        return e => { const v = f(e); if (!isNum(v)) { const h = special(v, x.op === '-' ? '__neg__' : x.op === '+' ? '__pos__' : '__invert__'); if (h) return call(h, [v]); if (v instanceof Dict && v.kind === 'Counter') return dictOf([...v.m.values()].filter(p => p[1] > 0).map(p => [p[0], p[1]]), 'Counter'); return raise('TypeError', `bad operand type for unary ${x.op}: '${typeName(v)}'`) } if (x.op === '+') return typeof v === 'boolean' ? +v : v; if (x.op === '~') return v instanceof F ? raise('TypeError', "bad operand type for unary ~: 'float'") : norm(~BigInt(v)); return v instanceof F ? new F(-v.f) : typeof v === 'bigint' ? norm(-v) : 0 - Number(v) }
      }
      case 'bin': { const a = this.expr(x.a, c), b = this.expr(x.b, c), op = x.op; return op === '+' ? e => { const l = a(e); return add(l, b(e)) } : e => { const l = a(e); return binop(op, l, b(e)) } }
      case 'cmp': {
        const first = this.expr(x.first, c), rest = x.rest.map(([op, r]) => [op, this.expr(r, c)] as [string, Ev])
        if (rest.length === 1) { const [op, r] = rest[0]; return e => { const l = first(e); return compare(op, l, r(e)) } }
        return e => { let l = first(e); for (const [op, r] of rest) { const v = r(e); if (!compare(op, l, v)) return false; l = v } return true }
      }
      case 'bool': { const a = this.expr(x.a, c), b = this.expr(x.b, c); return x.op === 'and' ? e => { const l = a(e); return truth(l) ? b(e) : l } : e => { const l = a(e); return truth(l) ? l : b(e) } }
      case 'if': { const q = this.expr(x.c, c), a = this.expr(x.a, c), b = this.expr(x.b, c); return e => (truth(q(e)) ? a(e) : b(e)) }
      case 'lambda': {
        const k = ctxOf('func', c.kind === 'class' ? c.up : c), ps = this.params(x.params, c)
        x.params.forEach(p => k.names.add(p.name))
        const line = state.line, body = this.expr(x.body, k)
        return e => new PyFn('<lambda>', ps(e), c.kind === 'class' ? e.up! : e, null, null, body, line)
      }
      case 'walrus': { let k = c, hops = 0; while (k.kind === 'comp' && k.up) { k = k.up; hops++ } const f = this.expr(x.e, c), set = this.setName(x.id, k); return e => { const v = f(e); let t = e; for (let i = 0; i < hops; i++) t = t.up!; set(t, v); return v } }
      case 'yield': throw new PySyntaxError('here, yield must stand alone on its line or be assigned to a name', state.line)
    }
  }
  private items(xs: Expr[], c: Ctx): Ev {
    if (!xs.some(x => x.t === 'star')) { const fs = xs.map(x => this.expr(x, c)); return e => { const out = new Array(fs.length); for (let i = 0; i < fs.length; i++) out[i] = fs[i](e); return out } }
    const fs = xs.map(x => (x.t === 'star' ? { s: true, f: this.expr(x.e, c) } : { s: false, f: this.expr(x, c) }))
    return e => { const out: any[] = []; for (const { s, f } of fs) { if (s) for (const v of toArray(f(e))) out.push(v); else out.push(f(e)) } return out }
  }
  fstr(parts: FPart[], c: Ctx): Ev {
    const fs = parts.map(p => { if (typeof p === 'string') return () => p; const f = this.expr(p.e, c), spec = p.spec ? this.fstr(p.spec, c) : null; return (e: Env) => { let v = f(e); if (p.conv === 'r') v = repr(v); else if (p.conv === 's') v = str(v); else if (p.conv === 'a') v = BUILTINS.ascii.fn([v]); return format(v, spec ? spec(e) : '') } })
    return e => { let s = ''; for (const f of fs) s += f(e); return s }
  }
  private comp(x: Extract<Expr, { t: 'comp' }>, c: Ctx): Ev {
    const k = ctxOf('comp', c.kind === 'class' ? c.up : c), first = this.expr(x.gens[0].iter, c)
    x.gens.forEach(g => bindNames(g.target, k.names))
    const gens = x.gens.map((g: Comp, i) => ({ set: this.target(g.target, k), iter: i ? this.expr(g.iter, k) : null, ifs: g.ifs.map(q => this.expr(q, k)) })), el = this.expr(x.el, k), val = x.val ? this.expr(x.val, k) : null
    const env = (e: Env) => new Env(c.kind === 'class' ? e.up : e, e.g ?? e)
    if (x.kind === 'gen') {
      const walk = function* (i: number, it: Iterator<any>, e: Env): Generator<any> {
        for (let r = it.next(); !r.done; r = it.next()) { tick(); gens[i].set(e, r.value); if (!gens[i].ifs.every(q => truth(q(e)))) continue; if (i + 1 < gens.length) yield* walk(i + 1, iterate(gens[i + 1].iter!(e)), e); else yield el(e) }
      }
      return e => { const n = env(e); return asIter(walk(0, iterate(first(e)), n), 'generator') }
    }
    return e => {
      const n = env(e), list: any[] = [], set = new PySet(), dict = new Dict()
      const walk = (i: number, it: Iterator<any>) => {
        const g = gens[i], last = i + 1 === gens.length
        for (let r = it.next(); !r.done; r = it.next()) {
          tick(); g.set(n, r.value)
          let ok = true
          for (const q of g.ifs) if (!truth(q(n))) { ok = false; break }
          if (!ok) continue
          if (!last) walk(i + 1, iterate(gens[i + 1].iter!(n)))
          else if (x.kind === 'list') list.push(el(n))
          else if (x.kind === 'set') sadd(set, el(n))
          else { const kk = el(n); dset(dict, kk, val!(n)) }
        }
      }
      walk(0, iterate(first(e)))
      return x.kind === 'list' ? list : x.kind === 'set' ? set : dict
    }
  }
  private callExpr(x: Extract<Expr, { t: 'call' }>, c: Ctx): Ev {
    if (x.f.t === 'name' && x.f.id === 'super' && !x.args.length) return e => { let k: Env | null = e; while (k && !k.fn) k = k.up; const f = k?.fn; return f?.cls ? new Super(k!.vars.get(f.params[0].name), f.cls) : raise('RuntimeError', 'super(): no arguments') }
    const args = this.items(x.args, c), kws = x.kw.map(([n, v]) => [n, this.expr(v, c)] as [string | null, Ev]), line = x.line
    const kwOf = (e: Env) => { if (!kws.length) return undefined; const m = new Map<string, any>(); for (const [n, f] of kws) { if (n) m.set(n, f(e)); else for (const p of (f(e) as Dict).m.values()) m.set(p[0], p[1]) } return m }
    if (x.f.t === 'attr') {
      const o = this.expr(x.f.o, c), n = x.f.n
      return e => { // skips building a method object for the common case obj.method(...)
        const self = o(e)
        if (self instanceof Obj && !self.d.has(n)) { const f = find(self.cls, n); if (f instanceof PyFn) { const a = args(e); a.unshift(self); const k = kwOf(e); at(line); return callFn(f, a, k) } }
        const m = self instanceof Obj || self instanceof Module || (typeof self === 'object' && self?.pycls) ? null : methodsOf(self)
        if (m && Object.hasOwn(m, n) && !(self instanceof Tup && self.names?.includes(n))) { const a = args(e), k = kwOf(e); at(line); return m[n](self, a, k) ?? null }
        const f = getAttr(self, n), a = args(e), k = kwOf(e)
        at(line)
        return call(f, a, k)
      }
    }
    const f = this.expr(x.f, c)
    return e => { const g = f(e), a = args(e), k = kwOf(e); at(line); return call(g, a, k) }
  }
  private params(ps: Param[], c: Ctx) { const ds = ps.map(p => (p.def ? this.expr(p.def, c) : null)); return (e: Env) => ps.map((p, i) => ({ name: p.name, kind: p.kind, def: ds[i] ? ds[i]!(e) : undefined })) }

  // ---- targets
  target(t: Expr, c: Ctx): (e: Env, v: any) => void {
    if (t.t === 'name') return this.setName(t.id, c)
    if (t.t === 'attr') { const o = this.expr(t.o, c), n = t.n; return (e, v) => setAttr(o(e), n, v) }
    if (t.t === 'index') { const o = this.expr(t.o, c), i = this.expr(t.i, c); return (e, v) => { const a = o(e); setItem(a, i(e), v) } }
    if (t.t === 'tuple' || t.t === 'list') { const star = t.items.findIndex(x => x.t === 'star'), ts = t.items.map(x => this.target(x.t === 'star' ? x.e : x, c)), n = ts.length; return (e, v) => { const a = unpack(v, n, star); for (let i = 0; i < n; i++) ts[i](e, a[i]) } }
    throw new PySyntaxError('cannot assign to this expression', state.line)
  }

  // ---- statements
  block(body: Stmt[], c: Ctx): Run {
    const fs = body.map(s => this.stmt(s, c)), n = fs.length
    if (n === 1) return fs[0]
    return e => { for (let i = 0; i < n; i++) { const r = fs[i](e); if (r !== OK) return r } return OK }
  }
  stmt(s: Stmt, c: Ctx): Run {
    state.line = s.line
    const line = s.line, on = this.trace
    const done = (e: Env, v: any) => { if (on) tracer!.step(line, e, 'do', v) }
    switch (s.t) {
      case 'expr': { const doc = s.e.t === 'str', f = this.expr(s.e, c); return e => { tick(line); const v = f(e); if (!doc) done(e, v); return OK } }
      case 'assign': { const f = this.expr(s.e, c), ts = s.targets.map(t => this.target(t, c)); if (ts.length === 1) { const t = ts[0]; return e => { tick(line); const v = f(e); t(e, v); done(e, v); return OK } } return e => { tick(line); const v = f(e); for (const t of ts) t(e, v); done(e, v); return OK } }
      case 'ann': {
        const f = s.e ? this.expr(s.e, c) : null, name = s.target.t === 'name' ? s.target.id : ''
        if (c.kind === 'class') return e => { const v = f ? f(e) : undefined; if (v !== undefined) e.vars.set(name, v); ((e as any).ann ??= []).push({ name, def: v }); return OK }
        if (!f) return () => OK
        const t = this.target(s.target, c)
        return e => { tick(line); const v = f(e); t(e, v); done(e, v); return OK }
      }
      case 'aug': {
        const f = this.expr(s.e, c), op = s.op, t = s.target
        const inplace = (a: any, b: any) => {
          if (op === '+' && Array.isArray(a)) { for (const v of toArray(b)) a.push(v); return a }
          if (a instanceof PySet && b instanceof PySet) { const r = setOp(op, a, b); a.m = r.m; return a }
          const h = special(a, op === '+' ? '__iadd__' : `__i${DUNDER[op]}__`)
          return h ? call(h, [a, b]) : binop(op, a, b)
        }
        if (t.t === 'index') { const o = this.expr(t.o, c), i = this.expr(t.i, c); return e => { tick(line); const a = o(e), k = i(e), v = inplace(getItem(a, k), f(e)); setItem(a, k, v); done(e, v); return OK } }
        if (t.t === 'attr') { const o = this.expr(t.o, c); return e => { tick(line); const a = o(e), v = inplace(getAttr(a, t.n), f(e)); setAttr(a, t.n, v); done(e, v); return OK } }
        const get = this.expr(t, c), set = this.target(t, c)
        return e => { tick(line); const v = inplace(get(e), f(e)); set(e, v); done(e, v); return OK }
      }
      case 'if': { const q = this.expr(s.c, c), a = this.block(s.a, c), b = s.b.length ? this.block(s.b, c) : null; return e => { tick(line); const v = truth(q(e)); if (on) tracer!.step(line, e, 'test', v); return v ? a(e) : b ? b(e) : OK } }
      case 'while': {
        const q = this.expr(s.c, c), a = this.block(s.a, c), b = s.b.length ? this.block(s.b, c) : null
        return e => { for (;;) { tick(line); const v = truth(q(e)); if (on) tracer!.step(line, e, 'test', v); if (!v) return b ? b(e) : OK; const r = a(e); if (r === BREAK) return OK; if (r === RETURN) return r } }
      }
      case 'for': {
        const it = this.expr(s.iter, c), t = this.target(s.target, c), a = this.block(s.a, c), b = s.b.length ? this.block(s.b, c) : null
        return e => { tick(line); const k = iterate(it(e)); for (;;) { at(line); const n = k.next(); if (n.done) break; tick(line); t(e, n.value); if (on) tracer!.step(line, e, 'loop', n.value); const r = a(e); if (r === BREAK) return OK; if (r === RETURN) return r } if (on) tracer!.step(line, e, 'end', null); return b ? b(e) : OK }
      }
      case 'return': { const f = s.e ? this.expr(s.e, c) : () => null; return e => { tick(line); e.ret = f(e); if (on) tracer!.step(line, e, 'return', e.ret); return RETURN } }
      case 'pass': return e => { tick(line); done(e, null); return OK }
      case 'break': return e => { tick(line); done(e, null); return BREAK }
      case 'continue': return e => { tick(line); done(e, null); return CONTINUE }
      case 'global': case 'nonlocal': return () => OK
      case 'def': { const make = this.func(s, c), set = this.setName(s.name, c); return e => { tick(line); set(e, make(e)); return OK } }
      case 'class': return this.klass(s, c)
      case 'raise': { const f = s.e ? this.expr(s.e, c) : null, from = s.from ? this.expr(s.from, c) : null; return e => { tick(line); if (!f) { const cur = active[active.length - 1]; if (!cur) return raise('RuntimeError', 'No active exception to reraise'); throw cur } let v = f(e); if (v instanceof PyClass) v = create(v, []); if (!(v instanceof Obj) || !v.cls.mro.includes(EXC.BaseException)) return raise('TypeError', 'exceptions must derive from BaseException'); if (from) { const w = from(e); v.d.set('__cause__', w instanceof PyClass ? create(w, []) : w) } const cur = active[active.length - 1]; if (cur && cur.exc !== v) v.d.set('__context__', cur.exc); done(e, v); at(line); throw new PyErr(v) } }
      case 'assert': { const q = this.expr(s.c, c), m = s.m ? this.expr(s.m, c) : null; return e => { tick(line); if (!truth(q(e))) throw m ? err('AssertionError', m(e)) : err('AssertionError'); done(e, true); return OK } }
      case 'del': { const flat = (t: Expr): Expr[] => (t.t === 'tuple' || t.t === 'list' ? t.items.flatMap(flat) : [t]), fs = s.targets.flatMap(flat).map(t => { if (t.t === 'index') { const o = this.expr(t.o, c), i = this.expr(t.i, c); return (e: Env) => delItem(o(e), i(e)) } if (t.t === 'attr') { const o = this.expr(t.o, c); return (e: Env) => { const x = o(e); if (!(x?.pycls ? x.attrs : x.d)?.delete(t.n)) raise('AttributeError', `'${typeName(x)}' object has no attribute '${t.n}'`) } } const n = t.t === 'name' ? t.id : ''; return (e: Env) => { if (!(c.globals.has(n) ? e.g ?? e : e).vars.delete(n)) raise(c.kind === 'func' ? 'UnboundLocalError' : 'NameError', c.kind === 'func' ? `cannot access local variable '${n}' where it is not associated with a value` : `name '${n}' is not defined`) } }); return e => { tick(line); fs.forEach(f => f(e)); done(e, null); return OK } }
      case 'import': { const sets = s.names.map(([m, as]) => [m, as === m && m.includes('.') ? m.split('.')[0] : '', this.setName(as.split('.')[0], c)] as const); return e => { tick(line); for (const [m, root, set] of sets) { const mod = loadModule(m, this.modules); if (root) { const top = loadModule(root, this.modules); top.d[m.split('.')[1]] = mod; set(e, top) } else set(e, mod) } return OK } }
      case 'match': { const f = this.expr(s.e, c), arms = s.cases.map(k => ({ line: k.line, test: this.arm(k, c), run: this.block(k.body, c) })); return e => { tick(line); const v = f(e); done(e, v); for (const a of arms) { tick(a.line); const ok = a.test(e, v); if (on) tracer!.step(a.line, e, 'test', ok); if (ok) return a.run(e) } return OK } }
      case 'from': { const sets = s.names.map(([n, as]) => [n, this.setName(as, c)] as const); if (s.mod === '__future__') return () => OK; return e => { tick(line); const m = loadModule(s.mod, this.modules); if (s.names[0][0] === '*') { for (const n in m.d) if (n[0] !== '_') e.vars.set(n, m.d[n]); return OK } for (const [n, set] of sets) set(e, Object.hasOwn(m.d, n) ? m.d[n] : raise('ImportError', `cannot import name '${n}' from '${s.mod}' (unknown location)`)); return OK } }
      case 'try': {
        const body = this.block(s.body, c), hs = this.handlers(s, c).map((h, i) => ({ ...h, run: this.block(s.handlers[i].body, c) })), other = s.orelse.length ? this.block(s.orelse, c) : null, fin = s.final.length ? this.block(s.final, c) : null
        return e => {
          let r = OK
          try {
            try { r = body(e); if (r === OK && other) r = other(e) } catch (x) {
              const p = asPy(x), h = hs.find(k => k.match(e, p))
              if (!h) throw p
              h.bind?.(e, p.exc); at(h.line); if (on) tracer!.step(h.line, e, 'do', p.exc)
              active.push(p)
              try { r = h.run(e) } finally { active.pop(); h.unbind?.(e) }
            }
          } finally { if (fin) { const saved = e.ret, q = fin(e); if (q !== OK) return q; e.ret = saved } } // oxlint-disable-line no-unsafe-finally -- Python: a return in finally wins
          return r
        }
      }
      case 'with': {
        const items = this.withItems(s, c), body = this.block(s.body, c)
        const go = (i: number, e: Env): number => { if (i === items.length) return body(e); tick(line); const m = items[i].open(e); done(e, m); let r: number; try { r = go(i + 1, e) } catch (x) { const p = asPy(x); if (truth(call(getAttr(m, '__exit__'), [p.exc.cls, p.exc, null]))) return OK; throw p } call(getAttr(m, '__exit__'), [null, null, null]); return r }
        return e => go(0, e)
      }
    }
  }
  private withItems(s: Extract<Stmt, { t: 'with' }>, c: Ctx) { return s.items.map(i => { const f = this.expr(i.e, c), t = i.as ? this.target(i.as, c) : null; return { open: (e: Env) => { const m = f(e), v = call(getAttr(m, '__enter__'), []); t?.(e, v); return m } } }) }
  private handlers(s: Extract<Stmt, { t: 'try' }>, c: Ctx) { return s.handlers.map(h => { const f = h.type ? this.expr(h.type, c) : null, bindTo = h.name ? this.setName(h.name, c) : null; const drop = h.name; return { line: h.line, bind: bindTo, unbind: drop ? (e: Env) => { (c.globals.has(drop) ? e.g ?? e : e).vars.delete(drop) } : null, match: (e: Env, p: PyErr) => { if (!f) return true; const t = f(e); return isInstance(p.exc, t) } } }) }

  // ---- match: every pattern becomes a test that also fills in the names
  private arm(k: Extract<Stmt, { t: 'match' }>['cases'][number], c: Ctx): (e: Env, v: any) => boolean { const p = this.pattern(k.pat, c), g = k.guard ? this.expr(k.guard, c) : null; return (e, v) => p(e, v) && (!g || truth(g(e))) }
  private pattern(p: Pat, c: Ctx): (e: Env, v: any) => boolean {
    switch (p.t) {
      case 'plit': { const f = this.expr(p.e, c), only = p.e.t === 'const'; return (e, v) => (only ? v === f(e) : eq(v, f(e)) && !(typeof v === 'boolean' && p.e.t === 'num' && false)) }
      case 'pcap': { if (p.id === null) return () => true; const set = this.setName(p.id, c); return (e, v) => { set(e, v); return true } }
      case 'pstar': throw new PySyntaxError('a starred name must be inside [...] in a pattern', state.line)
      case 'por': { const alts = p.alts.map(a => this.pattern(a, c)); return (e, v) => alts.some(a => a(e, v)) }
      case 'pas': { const q = this.pattern(p.p, c), set = this.setName(p.id, c); return (e, v) => { if (!q(e, v)) return false; set(e, v); return true } }
      case 'pseq': {
        const at = p.items.findIndex(i => i.t === 'pstar'), star = at < 0 ? null : (p.items[at] as Extract<Pat, { t: 'pstar' }>), set = star?.id ? this.setName(star.id, c) : null, before = p.items.slice(0, at < 0 ? undefined : at).map(i => this.pattern(i, c)), after = at < 0 ? [] : p.items.slice(at + 1).map(i => this.pattern(i, c))
        return (e, v) => {
          if (!(Array.isArray(v) || v instanceof Tup || v instanceof Deque || v instanceof Range)) return false
          const a = toArray(v)
          if (star ? a.length < before.length + after.length : a.length !== before.length) return false
          if (!before.every((q, i) => q(e, a[i])) || !after.every((q, i) => q(e, a[a.length - after.length + i]))) return false
          set?.(e, a.slice(before.length, a.length - after.length))
          return true
        }
      }
      case 'pmap': {
        const items = p.items.map(([k, q]) => [this.expr(k, c), this.pattern(q, c)] as const), rest = p.rest ? this.setName(p.rest, c) : null
        return (e, v) => {
          if (!(v instanceof Dict)) return false
          const used = new Set<any>()
          for (const [k, q] of items) { const h = key(k(e)), x = v.m.get(h); used.add(h); if (!x || !q(e, x[1])) return false }
          rest?.(e, dictOf([...v.m.entries()].filter(([h]) => !used.has(h)).map(([, x]) => [x[0], x[1]])))
          return true
        }
      }
      case 'pcls': {
        const f = this.expr(p.f, c), args = p.args.map(a => this.pattern(a, c)), kw = p.kw.map(([n, q]) => [n, this.pattern(q, c)] as const)
        return (e, v) => {
          const k = f(e)
          if (!isInstance(v, k)) return false
          if (k instanceof Type && args.length) return args[0](e, v)
          const names = args.length ? toArray(find(k, '__match_args__') ?? k.data?.map((d: any) => d.name) ?? raise('TypeError', `${k.name}() accepts 0 positional sub-patterns (${args.length} given)`)) : []
          const none = {}
          return args.every((q, i) => q(e, getAttr(v, names[i]))) && kw.every(([n, q]) => { const x = attrDefault(v, n, none); return x !== none && q(e, x) })
        }
      }
    }
  }

  // ---- generator functions: the same statements, able to pause at yield
  private gblock(body: Stmt[], c: Ctx): GenRun {
    const fs = body.map(s => (hasYield(s) ? { g: this.gstmt(s, c), f: null } : { g: null, f: this.stmt(s, c) }))
    return function* (e) { for (const { g, f } of fs) { const r = g ? yield* g(e) : f!(e); if (r !== OK) return r } return OK }
  }
  private gstmt(s: Stmt, c: Ctx): GenRun {
    state.line = s.line
    const line = s.line, on = this.trace
    if ((s.t === 'expr' || s.t === 'assign' || s.t === 'return') && s.e?.t === 'yield') {
      const y = s.e, f = y.e ? this.expr(y.e, c) : () => null, t = s.t === 'assign' ? s.targets.map(k => this.target(k, c)) : []
      return function* (e) {
        tick(line)
        const v = f(e)
        let got: any = null
        if (y.from) { const it = iterate(v); for (;;) { const n = it.next(); if (n.done) { got = v instanceof Iter ? n.value ?? null : null; break } if (on) tracer!.step(line, e, 'return', n.value); yield n.value } }
        else { if (on) tracer!.step(line, e, 'return', v); got = (yield v) ?? null; at(line) }
        for (const k of t) k(e, got)
        if (t.length && on) tracer!.step(line, e, 'do', got)
        if (s.t === 'return') { e.ret = got; return RETURN }
        return OK
      }
    }
    if (s.t === 'if') { const q = this.expr(s.c, c), a = this.gblock(s.a, c), b = this.gblock(s.b, c); return function* (e) { tick(line); const v = truth(q(e)); if (on) tracer!.step(line, e, 'test', v); return yield* v ? a(e) : b(e) } }
    if (s.t === 'while') { const q = this.expr(s.c, c), a = this.gblock(s.a, c), b = this.gblock(s.b, c); return function* (e) { for (;;) { tick(line); const v = truth(q(e)); if (on) tracer!.step(line, e, 'test', v); if (!v) return yield* b(e); const r = yield* a(e); if (r === BREAK) return OK; if (r === RETURN) return r } } }
    if (s.t === 'for') { const it = this.expr(s.iter, c), t = this.target(s.target, c), a = this.gblock(s.a, c), b = this.gblock(s.b, c); return function* (e) { tick(line); const k = iterate(it(e)); for (let n = k.next(); !n.done; n = k.next()) { tick(line); t(e, n.value); if (on) tracer!.step(line, e, 'loop', n.value); const r = yield* a(e); if (r === BREAK) return OK; if (r === RETURN) return r } if (on) tracer!.step(line, e, 'end', null); return yield* b(e) } }
    if (s.t === 'try') {
      const body = this.gblock(s.body, c), hs = this.handlers(s, c).map((h, i) => ({ ...h, run: this.gblock(s.handlers[i].body, c) })), other = this.gblock(s.orelse, c), fin = this.gblock(s.final, c)
      return function* (e) { let r = OK; try { try { r = yield* body(e); if (r === OK) r = yield* other(e) } catch (x) { const p = asPy(x), h = hs.find(k => k.match(e, p)); if (!h) throw p; h.bind?.(e, p.exc); active.push(p); try { r = yield* h.run(e) } finally { const k = active.lastIndexOf(p); if (k >= 0) active.splice(k, 1); h.unbind?.(e) } } } finally { const q = yield* fin(e); if (q !== OK) return q } return r } // oxlint-disable-line no-unsafe-finally
    }
    if (s.t === 'with') { const items = this.withItems(s, c), body = this.gblock(s.body, c); const go = function* (i: number, e: Env): Generator<any, number, any> { if (i === items.length) return yield* body(e); tick(line); const m = items[i].open(e); if (on) tracer!.step(line, e, 'do', m); let r: number, ended = false; try { r = yield* go(i + 1, e); ended = true } catch (x) { ended = true; const p = asPy(x); if (truth(call(getAttr(m, '__exit__'), [p.exc.cls, p.exc, null]))) return OK; throw p } finally { if (!ended) call(getAttr(m, '__exit__'), [null, null, null]) } call(getAttr(m, '__exit__'), [null, null, null]); return r }; return e => go(0, e) }
    if (s.t === 'match') { const f = this.expr(s.e, c), arms = s.cases.map(k => ({ line: k.line, test: this.arm(k, c), run: this.gblock(k.body, c) })); return function* (e) { tick(line); const v = f(e); if (on) tracer!.step(line, e, 'do', v); for (const a of arms) { const ok = a.test(e, v); if (on) tracer!.step(a.line, e, 'test', ok); if (ok) return yield* a.run(e) } return OK } }
    throw new PySyntaxError('here, yield must stand alone on its line or be assigned to a name', line)
  }
  private func(s: Extract<Stmt, { t: 'def' }>, c: Ctx): Ev {
    const k = ctxOf('func', c.kind === 'class' ? c.up : c), ps = this.params(s.params, c), decos = s.decos.map(d => this.expr(d, c)).reverse()
    collect(s.body, k)
    s.params.forEach(p => k.names.add(p.name))
    const doc = docOf(s.body)
    const body = s.gen ? null : this.block(s.body, k), gbody = s.gen ? this.gblock(s.body, k) : null
    return e => { let f: any = new PyFn(s.name, ps(e), c.kind === 'class' ? e.up! : e, body, gbody, null, s.line); f.doc = doc; f.pos = s.pos; f.lib = this.lib; if (c.kind === 'class') (f as PyFn).cls = (e as any).cls; for (const d of decos) f = call(d(e), [f]); return f }
  }
  private klass(s: Extract<Stmt, { t: 'class' }>, c: Ctx): Run {
    const k = ctxOf('class', c.kind === 'class' ? c.up : c), bases = s.bases.map(b => this.expr(b, c)), decos = s.decos.map(d => this.expr(d, c)).reverse()
    collect(s.body, k)
    const body = this.block(s.body, k), set = this.setName(s.name, c)
    return e => {
      tick(s.line)
      const bs: PyClass[] = []
      let base = '', make: any = null
      for (const f of bases) { const b = f(e); if (b instanceof PyClass) { if (b !== OBJECT) bs.push(b) } else if (b instanceof Type && b.name === 'object') continue; else if (b instanceof Type && BASES.has(b.name)) { base = b.name; make = b } else if (b instanceof Type && (b as any).names) { base = 'tuple'; make = b } else if (b instanceof Type && (b.name === 'str' || b.name === 'int')) base = b.name; else raise('TypeError', `a class cannot extend ${repr(b)} here`) }
      const cls = new PyClass(s.name, bs), env = new Env(e, e.g ?? e)
      if (base) cls.base = base
      if ((base === 'str' || base === 'int') && !cls.mro.some(k => k.members)) raise('TypeError', `a class cannot extend ${base} here`)
      if (make) (cls as any).make = make
      ;(cls as any).doc = docOf(s.body)
      ;(env as any).cls = cls
      const saved = tracer
      if (saved) tracer = QUIET
      try { body(env) } finally { tracer = saved }
      env.vars.forEach((v, n) => { if (v instanceof PyFn) v.cls = cls; else if ((v instanceof Static || v instanceof Prop) && ((v as any).fn ?? (v as any).get) instanceof PyFn) { ((v as any).fn ?? (v as any).get).cls = cls } cls.d.set(n, v) })
      ;(cls as any).ann = (env as any).ann
      if (cls.mro.some((k, i) => i && k.members)) enumerate(cls)
      else if (bs.some(b => b.name === 'NamedTuple')) namedTuple(cls)
      cls.d.forEach((v, n) => { if (v instanceof Obj && special(v, '__set_name__')) call(special(v, '__set_name__'), [v, cls, n]) })
      for (const b of cls.mro.slice(1)) if (b.d.has('__init_subclass__')) { const h = b.d.get('__init_subclass__'); call(h instanceof Static ? h.fn : h, [cls]); break }
      let out: any = cls
      for (const d of decos) out = call(d(e), [out])
      set(e, out)
      return OK
    }
  }
}
const BASES = new Set(['list', 'dict', 'set', 'deque', 'OrderedDict', 'defaultdict', 'Counter', 'tuple'])
const docOf = (b: Stmt[]) => (b[0]?.t === 'expr' && b[0].e.t === 'str' ? cleanDoc(b[0].e.v) : null)
/** Python removes the common indentation of a docstring. */
function cleanDoc(s: string): string { const [a, ...rest] = s.split('\n'), w = Math.min(...rest.filter(l => l.trim()).map(l => l.length - l.trimStart().length)); return [a, ...rest.map(l => (Number.isFinite(w) ? l.slice(Math.min(w, l.length - l.trimStart().length || w)) : l))].join('\n') }
/** Turns the plain values of an Enum class into its members. */
function enumerate(c: PyClass) {
  const ms: Obj[] = [], alias = new Map<string, Obj>()
  let last: any = 0
  for (const [n, raw] of Array.from(c.d)) { // members are added while it runs
    if (n.startsWith('_') || raw instanceof PyFn || raw instanceof Static || raw instanceof Prop || raw instanceof Native || raw instanceof PyClass) continue
    const v = raw instanceof Module && raw.name === 'auto' ? (c.base === 'str' ? n.toLowerCase() : typeof last === 'number' ? last + 1 : 1) : raw, twin = ms.find(m => eq(m.d.get('value'), v))
    last = v
    c.d.delete(n)
    if (twin) { alias.set(n, twin); c.d.set(n, twin); continue }
    const m = new Obj(c), init = find(c, '__init__')
    m.d.set('name', n); m.d.set('value', v); m.d.set('_name_', n); m.d.set('_value_', v)
    if (init) call(init, [m, ...(v instanceof Tup ? v.a : [v])])
    ms.push(m)
  }
  c.members = ms
  ;(c as any).alias = alias
}
function namedTuple(c: PyClass) {
  const ann = ((c as any).ann ?? []) as { name: string; def: any }[], names = ann.map(a => a.name)
  c.base = 'tuple'
  ;(c as any).make = tupleType(c.name, names, ann.filter(a => a.def !== undefined).map(a => a.def))
  names.forEach(n => c.d.delete(n))
}
const QUIET: Tracer = { step() {}, enter() {}, leave() {} }
const active: PyErr[] = []
const at = (line: number) => { if (line) state.line = line }
const tick = (line?: number) => { if (line) state.line = line; if (++state.ops > state.limit) throw new Stop(`Stopped after ${state.limit.toLocaleString('en')} steps. Is there an endless loop?`) }
/** JavaScript's own stack limit counts as Python's RecursionError. */
function asPy(x: unknown): PyErr {
  if (x instanceof PyErr) return x
  if (isDeep(x)) return err('RecursionError', 'maximum recursion depth exceeded')
  throw x
}

// ---------------------------------------------------------------- running a program
/** What a program may use besides its own code: the lines it reads with input(), its files, and a start value for random. */
export interface World { stdin?: string[]; files?: Record<string, string>; entropy?: number }
/** The program wants a line from the keyboard and there is none left. */
export class NeedInput extends Stop { constructor(public prompt: string) { super('The program waits for your input.') } }
/** Runs a library that is written in Python. It leaves no trace: no steps, no line numbers. */
;(hooks as any).lib = (src: string, name: string, modules: Map<string, Module>, start: Record<string, any>) => {
  const p = new Program({}, true), body = parse(src).body, line = state.line, saved = tracer
  eachDeep(body, n => { if ('line' in n) n.line = 0 })
  for (const k in start) p.globals.vars.set(k, start[k])
  tracer = null
  try { new Compiler(false, (p as any).builtins, modules, null, true).block(body, ctxOf('module', null))(p.globals) } finally { state.line = line; tracer = saved }
  return Object.fromEntries([...p.globals.vars].filter(([n]) => n[0] !== '_').map(([n, v]) => { if (v instanceof PyClass && name[0] !== '_') (v as any).module = name; return [n, v] }))
}
const eachDeep = (n: any, f: (x: any) => void) => { if (Array.isArray(n)) n.forEach(x => eachDeep(x, f)); else if (n && typeof n === 'object') { f(n); for (const k in n) eachDeep(n[k], f) } }
export interface ErrorInfo { type: string; message: string; line: number; ask?: string }
export class Program {
  out = ''
  globals = new Env(null, null)
  private modules = new Map<string, Module>()
  private builtins: Record<string, any>
  private read = 0
  constructor(readonly world: World = {}, part = false) {
    if (!part) startWorld(world)
    const print = new Native('print', (a, kw) => {
      onlyKw('print', kw, ['sep', 'end', 'file', 'flush'])
      const text = a.map(str).join(kw?.get('sep') ?? ' ') + (kw?.get('end') ?? '\n'), file = kw?.get('file')
      if (file instanceof Obj) { call(getAttr(file, 'write'), [text]); return null }
      this.out += text
      if (this.out.length > 60000) throw new Stop('Stopped because the program printed too much.')
      return null
    })
    this.builtins = Object.assign(Object.create(null), {
      ...FUNCS, ...TYPES, object: TYPES.object, ...EXC, FrozenInstanceError: undefined, JSONDecodeError: undefined, RegexError: undefined, print, __name__: '__main__', Ellipsis: null, NotImplemented: NOTIMPL, IOError: EXC.OSError,
      input: new Native('input', ([q]) => {
        const ask = q === undefined ? '' : str(q), line = this.world.stdin?.[this.read]
        if (!this.world.stdin) raise('EOFError', 'EOF when reading a line')
        if (line === undefined) { this.out += ask; throw new NeedInput(ask) }
        this.read++; this.out += `${ask}${line}\n` // as a terminal shows it
        return line
      }),
      open: new Native('open', (a, kw) => call(loadModule('_files', this.modules).d.open, a, kw)),
      globals: new Native('globals', () => dictOf([...this.globals.vars.entries()])), locals: new Native('locals', () => dictOf([...this.globals.vars.entries()])), exit: new Native('exit', a => { throw err('SystemExit', ...a) }), quit: new Native('quit', a => { throw err('SystemExit', ...a) }),
      dir: new Native('dir', ([o]) => { const names = o === undefined ? [...this.globals.vars.keys()] : o instanceof Module ? Object.keys(o.d) : o instanceof PyClass ? o.mro.flatMap(k => [...k.d.keys()]) : [...(o instanceof Obj ? o.d.keys() : []), ...(clsOf(o)?.mro.flatMap(k => [...k.d.keys()]) ?? []), ...Object.keys(methodsOf(o) ?? {})]; return [...new Set(names)].sort() }),
      delattr: new Native('delattr', ([o, n]) => { if (!o.d?.delete(n)) raise('AttributeError', `'${typeName(o)}' object has no attribute '${n}'`); return null }),
      property: new Native('property', ([f, g]) => new Prop(f, g ?? null)), staticmethod: new Native('staticmethod', ([f]) => new Static(f, false)), classmethod: new Native('classmethod', ([f]) => new Static(f, true)),
      super: new Native('super', ([c, o]) => new Super(o, c)), pow: new Native('pow', ([a, b, m]) => { if (m === undefined || m === null) return binop('**', a, b); if (BigInt(m) === 0n) raise('ValueError', 'pow() 3rd argument cannot be 0'); if (BigInt(b) < 0n) { const inv = (p: bigint, q: bigint): bigint => { let [r0, r1, s0, s1] = [((p % q) + q) % q, q, 1n, 0n]; while (r1) { const k = r0 / r1; [r0, r1, s0, s1] = [r1, r0 - k * r1, s1, s0 - k * s1] } return r0 === 1n ? ((s0 % q) + q) % q : raise('ValueError', 'base is not invertible for the given modulus') }; a = inv(BigInt(a), BigInt(m)); b = -BigInt(b) } let r = 1n, x = ((BigInt(a) % BigInt(m)) + BigInt(m)) % BigInt(m); for (let e = BigInt(b); e > 0n; e >>= 1n) { if (e & 1n) r = (r * x) % BigInt(m); x = (x * x) % BigInt(m) } return norm(r) }),
      divmod: new Native('divmod', ([a, b]) => new Tup([binop('//', a, b), binop('%', a, b)])),
      getattr: new Native('getattr', a => (a.length > 2 ? attrDefault(a[0], a[1], a[2]) : getAttr(a[0], a[1]))), setattr: new Native('setattr', ([o, n, v]) => { setAttr(o, n, v); return null }), hasattr: new Native('hasattr', ([o, n]) => attrDefault(o, n, undefined) !== undefined), vars: new Native('vars', ([o]) => (o === undefined ? dictOf([...this.globals.vars.entries()]) : getAttr(o, '__dict__'))),
    })
    this.globals.vars.set('__name__', '__main__')
  }
  /** Runs source text in this program's global scope. Returns null, or what went wrong. */
  run(src: string | Stmt[], trace: Tracer | null, limit = 3e6): ErrorInfo | null {
    state.ops = 0; state.limit = limit; state.line = 1; state.depth = 999; depth = 0; active.length = 0
    tracer = trace
    try {
      const body = typeof src === 'string' ? parse(src).body : src
      new Compiler(!!trace, this.builtins, this.modules).block(body, ctxOf('module', null))(this.globals)
      return null
    } catch (e) {
      if (e instanceof PyErr && e.exc.cls.mro.includes(EXC.SystemExit)) { const c = (e.exc.d.get('args') as Tup).a[0]; if (typeof c === 'string') this.out += `${c}\n`; return null } // sys.exit() is a normal end
      return errorOf(e)
    } finally { tracer = null }
  }
  /** Compiles an expression whose names are looked up by `find`, for pictures and notes. */
  watch(src: string, look: Lookup): () => any {
    const f = new Compiler(false, this.builtins, this.modules, look).expr(parseExpr(src), ctxOf('dyn', null)), env = new Env(null, null)
    return () => f(env)
  }
  watchText(parts: FPart[], look: Lookup): () => string {
    const f = new Compiler(false, this.builtins, this.modules, look).fstr(parts, ctxOf('dyn', null)), env = new Env(null, null)
    return () => f(env)
  }
  builtin(n: string) { return this.builtins[n] }
  eval(src: string): any { return this.watch(src, n => { const v = this.globals.vars.get(n); return v !== undefined ? v : n in this.builtins ? this.builtins[n] : raise('NameError', `name '${n}' is not defined`) })() }
}
export function errorOf(e: unknown): ErrorInfo {
  if (e instanceof PyErr) return { type: e.exc.cls.name, message: str(e.exc), line: e.line }
  if (e instanceof PySyntaxError) return { type: e.kind, message: e.message, line: e.line }
  if (e instanceof NeedInput) return { type: 'Stopped', message: e.message, line: state.line, ask: e.prompt }
  if (e instanceof Stop) return { type: 'Stopped', message: e.message, line: state.line }
  if (isDeep(e)) return { type: 'RecursionError', message: 'maximum recursion depth exceeded', line: state.line }
  return { type: 'EngineError', message: e instanceof Error ? e.message : String(e), line: state.line }
}
