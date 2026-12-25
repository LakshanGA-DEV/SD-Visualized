// Turns the syntax tree into JavaScript functions and runs them. An optional tracer is told about every step.
import { add, asIter, classOf, contains, delItem, dictOf, dset, FUNCS, getItem, isInstance, iterate, methodsOf, sadd, setItem, setOp, Slice, toArray, TYPES } from './builtins'
import { loadModule, setGetter } from './modules'
import { parse, parseExpr, PySyntaxError, type Comp, type Expr, type FPart, type Param, type Stmt } from './parse'
import { Bound, Bytes, Deque, Dict, eq, err, EXC, F, find, format, hooks, isInt, isNum, Iter, lt, Module, Native, norm, num, Obj, Prop, PyClass, PyErr, PySet, raise, repr, special, state, Static, Stop, str, Super, truth, Tup, Type, typeName, type Range } from './values'

export class Env {
  vars = new Map<string, any>()
  ret: any = null
  fn: PyFn | null = null
  constructor(public up: Env | null, public g: Env | null) {}
}
export class PyFn {
  cls: PyClass | null = null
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
function percent(s: string, v: any): string { const a = v instanceof Tup ? v.a.slice() : [v]; return s.replace(/%([-+0]*)(\d*)(?:\.(\d+))?([sdfrxg%])/g, (_, f: string, w: string, p: string | undefined, t: string) => (t === '%' ? '%' : format(t === 'r' ? repr(a.shift()) : t === 's' ? str(a.shift()) : t === 'd' ? TYPES.int.fn([a.shift()]) : a.shift(), `${f.includes('-') ? '<' : t === 's' || t === 'r' ? '>' : ''}${f.includes('+') ? '+' : ''}${f.includes('0') ? '0' : ''}${w}${p ? '.' + p : ''}${t === 'r' ? 's' : t}`))) }
export function binop(op: string, a: any, b: any): any {
  if (op === '+') return add(a, b)
  if (typeof a === 'number' && typeof b === 'number') {
    switch (op) {
      case '-': { const r = a - b; return Number.isSafeInteger(r) ? r : norm(BigInt(a) - BigInt(b)) }
      case '*': { const r = a * b; return Number.isSafeInteger(r) ? r + 0 : norm(BigInt(a) * BigInt(b)) }
      case '/': return b === 0 ? raise('ZeroDivisionError', 'division by zero') : new F(a / b)
      case '//': return b === 0 ? raise('ZeroDivisionError', 'integer division or modulo by zero') : Math.floor(a / b) + 0
      case '%': { if (b === 0) return raise('ZeroDivisionError', 'integer modulo by zero'); const r = a % b; return (r !== 0 && (r < 0) !== (b < 0) ? r + b : r) + 0 }
      case '&': if (a >= 0 && b >= 0 && a <= 0x7fffffff && b <= 0x7fffffff) return a & b; break
      case '|': if (a >= 0 && b >= 0 && a <= 0x7fffffff && b <= 0x7fffffff) return a | b; break
      case '^': if (a >= 0 && b >= 0 && a <= 0x7fffffff && b <= 0x7fffffff) return a ^ b; break
      case '>>': if (a >= 0 && a <= 0x7fffffff && b >= 0 && b < 32) return a >> b; break
    }
  }
  if (isNum(a) && isNum(b)) {
    if (a instanceof F || b instanceof F) {
      const x = num(a), y = num(b)
      switch (op) {
        case '-': return new F(x - y)
        case '*': return new F(x * y)
        case '/': return y === 0 ? raise('ZeroDivisionError', 'float division by zero') : new F(x / y)
        case '//': return y === 0 ? raise('ZeroDivisionError', 'float floor division by zero') : new F(Math.floor(x / y))
        case '%': { if (y === 0) return raise('ZeroDivisionError', 'float modulo'); const r = x % y; return new F(r !== 0 && r < 0 !== y < 0 ? r + y : r) }
        case '**': return x === 0 && y < 0 ? raise('ZeroDivisionError', '0.0 cannot be raised to a negative power') : new F(x ** y)
      }
      return badOp(op, a, b)
    }
    if (typeof a === 'boolean' && typeof b === 'boolean' && '&|^'.includes(op)) return op === '&' ? a && b : op === '|' ? a || b : a !== b
    const [x, y] = bigs(a, b)
    switch (op) {
      case '-': return norm(x - y)
      case '*': return norm(x * y)
      case '/': return y === 0n ? raise('ZeroDivisionError', 'division by zero') : new F(Number(x) / Number(y))
      case '//': { if (y === 0n) return raise('ZeroDivisionError', 'integer division or modulo by zero'); const q = x / y; return norm(x % y !== 0n && x < 0n !== y < 0n ? q - 1n : q) }
      case '%': { if (y === 0n) return raise('ZeroDivisionError', 'integer modulo by zero'); const r = x % y; return norm(r !== 0n && r < 0n !== y < 0n ? r + y : r) }
      case '**': if (y < 0n) return x === 0n ? raise('ZeroDivisionError', 'zero to a negative power') : new F(Number(x) ** Number(y)); if (y * BigInt(x.toString(2).length) > 200000n) raise('MemoryError', 'the number became too large'); return norm(x ** y)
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
  if (a instanceof PySet && b instanceof PySet && '&|-^'.includes(op)) return setOp(op, a, b)
  if (a instanceof Dict && b instanceof Dict) {
    if (op === '|') { const d = dictOf([...a.m.values()].map(e => [e[0], e[1]]), a.kind); for (const [k, v] of b.m.values()) dset(d, k, v); return d }
    if (op === '-' && a.kind === 'Counter') return dictOf([...a.m.entries()].map(([h, [k, v]]) => [k, v - (b.m.get(h)?.[1] ?? 0)] as [any, any]).filter(p => p[1] > 0), 'Counter')
    if (op === '&' && a.kind === 'Counter') return dictOf([...a.m.entries()].map(([h, [k, v]]) => [k, Math.min(v, b.m.get(h)?.[1] ?? 0)] as [any, any]).filter(p => p[1] > 0), 'Counter')
  }
  if (a instanceof Iter && a.name === 'dict_keys' && '&|-^'.includes(op)) return setOp(op, TYPES.set.fn([a]), TYPES.set.fn([b]))
  const h = special(a, `__${DUNDER[op]}__`)
  if (h) return call(h, [a, b])
  const r = special(b, `__r${DUNDER[op]}__`)
  return r ? call(r, [b, a]) : badOp(op, a, b)
}
const same = (a: any, b: any) => a === b || (a === undefined && b === null)
function compare(op: string, a: any, b: any): boolean {
  if (typeof a === 'number' && typeof b === 'number') switch (op) { case '<': return a < b; case '>': return a > b; case '<=': return a <= b; case '>=': return a >= b; case '==': return a === b; case '!=': return a !== b }
  const nan = (a instanceof F && Number.isNaN(a.f)) || (b instanceof F && Number.isNaN(b.f))
  switch (op) {
    case '==': return eq(a, b) && !nan
    case '!=': return nan || !eq(a, b)
    case '<': return !nan && lt(a, b)
    case '>': { const h = special(a, '__gt__'); return !nan && (h ? truth(call(h, [a, b])) : lt(b, a, '>')) }
    case '<=': { const h = special(a, '__le__'); return !nan && (h ? truth(call(h, [a, b])) : a instanceof PySet ? lt(a, b) || eq(a, b) : isNum(a) && isNum(b) ? num(a) <= num(b) : eq(a, b) || lt(a, b, '<=')) }
    case '>=': { const h = special(a, '__ge__'); return !nan && (h ? truth(call(h, [a, b])) : a instanceof PySet ? lt(b, a) || eq(a, b) : isNum(a) && isNum(b) ? num(a) >= num(b) : eq(a, b) || lt(b, a, '>=')) }
    case 'in': return contains(b, a)
    case 'not in': return !contains(b, a)
    case 'is': return same(a, b)
    default: return !same(a, b)
  }
}

// ---------------------------------------------------------------- calls and attributes
let tracer: Tracer | null = null
let depth = 0
const MAX_DEPTH = 960
export function call(f: any, args: any[], kw?: Map<string, any>): any {
  if (f instanceof PyFn) return callFn(f, args, kw)
  if (f instanceof Native) return f.fn(args, kw) ?? null
  if (f instanceof Bound) return call(f.fn, [f.self, ...args], kw)
  if (f instanceof Type) return f.fn(args, kw)
  if (f instanceof PyClass) return create(f, args, kw)
  const h = special(f, '__call__')
  return h ? call(h, [f, ...args], kw) : raise('TypeError', `'${typeName(f)}' object is not callable`)
}
hooks.call = call
;(hooks as any).callKw = call
function create(c: PyClass, args: any[], kw?: Map<string, any>): Obj {
  const abstract = [...new Set(c.mro.flatMap(k => [...k.d.keys()]))].filter(n => (find(c, n) as any)?.abstract)
  if (abstract.length) raise('TypeError', `Can't instantiate abstract class ${c.name} without an implementation for abstract method${abstract.length > 1 ? 's' : ''} ${abstract.sort().map(n => repr(n)).join(', ')}`)
  const o = new Obj(c), init = find(c, '__init__'), isExc = c.mro.includes(EXC.BaseException)
  if (isExc) o.d.set('args', new Tup(args))
  if (init) call(init, [o, ...args], kw)
  else if (!isExc && (args.length || kw?.size)) raise('TypeError', `${c.name}() takes no arguments`)
  return o
}
function bind(f: PyFn, env: Env, args: any[], kw?: Map<string, any>) {
  const v = env.vars, ps = f.params, full = f.cls ? `${f.cls.name}.${f.name}` : f.name
  let i = 0, used = 0, star = false
  for (const p of ps) {
    if (p.kind === 'pos') {
      if (i < args.length) { if (kw?.has(p.name)) raise('TypeError', `${full}() got multiple values for argument '${p.name}'`); v.set(p.name, args[i++]) }
      else if (kw?.has(p.name)) { v.set(p.name, kw.get(p.name)); used++ }
      else if (p.def !== undefined) v.set(p.name, p.def)
      else { const miss = ps.filter((q, k) => q.kind === 'pos' && k >= args.length && q.def === undefined && !kw?.has(q.name)).map(q => `'${q.name}'`); raise('TypeError', `${full}() missing ${miss.length} required positional argument${miss.length > 1 ? 's' : ''}: ${miss.length > 1 ? miss.slice(0, -1).join(', ') + ' and ' + miss[miss.length - 1] : miss[0]}`) }
    } else if (p.kind === 'star') { v.set(p.name, new Tup(args.slice(i))); star = true }
    else if (p.kind === 'kw') { if (kw?.has(p.name)) { v.set(p.name, kw.get(p.name)); used++ } else if (p.def !== undefined) v.set(p.name, p.def); else raise('TypeError', `${full}() missing 1 required keyword-only argument: '${p.name}'`) }
    else { const rest = [...(kw ?? [])].filter(([k]) => !ps.some(q => q.name === k && q.kind !== 'star')); used += rest.length; v.set(p.name, dictOf(rest)) }
  }
  if (i < args.length && !star) { const n = ps.filter(p => p.kind === 'pos').length; raise('TypeError', `${full}() takes ${n} positional argument${n === 1 ? '' : 's'} but ${args.length} ${args.length === 1 ? 'was' : 'were'} given`) }
  if (kw && used < kw.size) { const bad = [...kw.keys()].find(k => !ps.some(p => p.name === k)); raise('TypeError', `${full}() got an unexpected keyword argument '${bad}'`) }
}
const tooDeep = () => raise('RecursionError', 'maximum recursion depth exceeded')
function callFn(f: PyFn, args: any[], kw?: Map<string, any>): any {
  const env = new Env(f.env, f.env.g ?? f.env)
  env.fn = f
  const n = args.length
  if (!kw && n === f.params.length && f.params.every(p => p.kind === 'pos')) for (let i = 0; i < n; i++) env.vars.set(f.params[i].name, args[i])
  else bind(f, env, args, kw)
  if (f.gbody) return generator(f, env)
  if (depth >= MAX_DEPTH) tooDeep()
  const line = state.line
  depth++
  let failed = true
  tracer?.enter(f, env)
  try {
    if (f.value) env.ret = f.value(env)
    else f.body!(env)
    failed = false
    return env.ret
  } catch (e) {
    if (e instanceof RangeError && /call stack/i.test(e.message)) return tooDeep()
    throw e
  } finally { depth--; tracer?.leave(env.ret, failed); if (!failed) state.line = line }
}
function generator(f: PyFn, env: Env): Iter {
  const g = f.gbody!(env)
  let busy = false
  const resume = (v: any): IteratorResult<any> => {
    if (busy) return raise('ValueError', 'generator already executing')
    if (depth >= MAX_DEPTH) tooDeep()
    const line = state.line
    depth++; busy = true
    tracer?.enter(f, env)
    let failed = true
    try { const r = g.next(v); failed = false; return r.done ? { done: true, value: env.ret } : r } finally { busy = false; depth--; tracer?.leave(null, failed); if (!failed) state.line = line }
  }
  const it = new Iter({ next: () => resume(null), return: v => { g.return(0); return { done: true, value: v } } }, 'generator')
  it.send = resume
  return it
}
const wrap = (o: any, v: any) => (v instanceof PyFn || v instanceof Native ? new Bound(o, v) : v instanceof Static ? (v.cls ? new Bound(o instanceof Obj ? o.cls : o, v.fn) : v.fn) : v instanceof Prop ? call(v.get, [o]) : v)
const noInit = new Native('__init__', ([self, ...a]) => { if (self instanceof Obj && self.cls.mro.includes(EXC.BaseException)) self.d.set('args', new Tup(a)); return null })
export function getAttr(o: any, n: string): any {
  if (o instanceof Obj) {
    const v = o.d.get(n)
    if (v !== undefined) return v
    const c = find(o.cls, n)
    if (c !== undefined) return wrap(o, c)
    if (n === '__class__') return o.cls
    if (n === '__dict__') return dictOf([...o.d.entries()])
    const g = find(o.cls, '__getattr__')
    if (g) return call(g, [o, n])
    return raise('AttributeError', `'${o.cls.name}' object has no attribute '${n}'`)
  }
  if (o instanceof Module) return n in o.d ? o.d[n] : raise('AttributeError', `module '${o.name}' has no attribute '${n}'`)
  if (o instanceof Super) {
    const mro = (o.self instanceof Obj ? o.self.cls : o.self).mro as PyClass[]
    for (const c of mro.slice(mro.indexOf(o.after) + 1)) if (c.d.has(n)) return wrap(o.self, c.d.get(n))
    return n === '__init__' ? new Bound(o.self, noInit) : raise('AttributeError', `'super' object has no attribute '${n}'`)
  }
  if (o instanceof PyClass) { const v = find(o, n); if (v !== undefined) return v instanceof Static ? wrap(o, v) : v; if (n === '__name__') return o.name; if (n === '__init__') return noInit; return raise('AttributeError', `type object '${o.name}' has no attribute '${n}'`) }
  if (n === '__name__' && (o instanceof PyFn || o instanceof Type || o instanceof Native)) return o.name
  if ((o instanceof PyFn || o instanceof Native) && o.attrs && n in o.attrs) return o.attrs[n]
  if (o instanceof Bound) return getAttr(o.fn, n)
  if (o instanceof Tup && o.names?.includes(n)) return o.a[o.names.indexOf(n)]
  if (o instanceof Deque && n === 'maxlen') return o.max
  if (o instanceof Prop && n === 'setter') return new Native('setter', ([f]) => new Prop(o.get, f))
  if (n === '__class__') return classOf(o)
  if (o instanceof Type) {
    if (n === 'fromkeys') return new Native(n, ([x, v]) => dictOf(toArray(x).map(k => [k, v ?? null]), o.name === 'dict' ? '' : o.name))
    if (n === 'from_bytes') return new Native(n, ([b, order], kw) => { const a = (order ?? kw?.get('byteorder') ?? 'big') === 'little' ? b.a.slice().reverse() : b.a; return norm(a.reduce((s: bigint, x: number) => s * 256n + BigInt(x), 0n)) })
    if (n === 'fromhex') return new Native(n, ([s]) => new Bytes((s.replace(/\s/g, '').match(/../g) ?? []).map((h: string) => parseInt(h, 16))))
    if (n === 'from_iterable') return new Native(n, ([x]) => o.fn(toArray(x)))
    const m = methodsOf(o.name === 'str' ? '' : o.name === 'list' ? [] : o.name === 'dict' ? new Dict() : o.name === 'set' ? new PySet() : null)
    if (m && n in m) return new Native(n, ([self, ...a], kw) => m[n](self, a, kw))
  }
  const m = methodsOf(o)
  if (m && Object.hasOwn(m, n)) return new Native(n, (a, kw) => m[n](o, a, kw))
  return raise('AttributeError', `'${typeName(o)}' object has no attribute '${n}'`)
}
function setAttr(o: any, n: string, v: any) {
  if (o instanceof Obj) {
    const p = find(o.cls, n)
    if (p instanceof Prop) { if (!p.set) raise('AttributeError', `property '${n}' of '${o.cls.name}' object has no setter`); call(p.set, [o, v]); return }
    if (find(o.cls, '__frozen__')) raise('AttributeError', `cannot assign to field '${n}'`)
    o.d.set(n, v)
  } else if (o instanceof PyClass) o.d.set(n, v)
  else if (o instanceof PyFn) (o.attrs ??= {})[n] = v
  else raise('AttributeError', `'${typeName(o)}' object has no attribute '${n}'`)
}
setGetter((o, k) => getItem(o, k))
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
  constructor(private trace: boolean, private builtins: Record<string, any>, private modules: Map<string, Module>, private dyn: Lookup | null = null) {}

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
    const glob: Ev = e => { const v = (e.g ?? e).vars.get(id); return v !== undefined ? v : id in B ? B[id] : raise('NameError', `name '${id}' is not defined`) }
    if (c.kind === 'class') { const outer = c.up ? this.place(id, c.up) : 'global'; return e => { const v = e.vars.get(id); if (v !== undefined) return v; if (outer === 'global') return glob(e); let k = e.up!; for (let i = 0; i < outer.hops; i++) k = k.up!; return k.vars.get(id) } }
    const p = this.place(id, c)
    if (p === 'global') return glob
    const lost = () => raise('NameError', `cannot access local variable '${id}' where it is not associated with a value`)
    if (p.hops === 0) return e => { const v = e.vars.get(id); return v === undefined ? lost() : v }
    return e => { let k = e; for (let i = 0; i < p.hops; i++) k = k.up!; const v = k.vars.get(id); return v === undefined ? lost() : v }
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
      case 'set': { const f = this.items(x.items, c); return e => { const s = new PySet(); for (const v of f(e)) sadd(s, v); return s } }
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
        return e => { const v = f(e); if (!isNum(v)) { const h = special(v, x.op === '-' ? '__neg__' : '__pos__'); if (h) return call(h, [v]); if (v instanceof Dict && v.kind === 'Counter') return dictOf([...v.m.values()].filter(p => p[1] > 0).map(p => [p[0], p[1]]), 'Counter'); return raise('TypeError', `bad operand type for unary ${x.op}: '${typeName(v)}'`) } if (x.op === '+') return typeof v === 'boolean' ? +v : v; if (x.op === '~') return v instanceof F ? raise('TypeError', "bad operand type for unary ~: 'float'") : norm(~BigInt(v)); return v instanceof F ? new F(-v.f) : typeof v === 'bigint' ? norm(-v) : 0 - Number(v) }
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
    const fs = parts.map(p => { if (typeof p === 'string') return () => p; const f = this.expr(p.e, c), spec = p.spec ? this.fstr(p.spec, c) : null; return (e: Env) => { let v = f(e); if (p.conv === 'r') v = repr(v); else if (p.conv === 's') v = str(v); return format(v, spec ? spec(e) : '') } })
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
        if (self instanceof Obj && !self.d.has(n)) { const f = find(self.cls, n); if (f instanceof PyFn) { const a = args(e); a.unshift(self); const k = kwOf(e); state.line = line; return callFn(f, a, k) } }
        const m = self instanceof Obj || self instanceof Module ? null : methodsOf(self)
        if (m && Object.hasOwn(m, n) && !(self instanceof Tup && self.names?.includes(n))) { const a = args(e), k = kwOf(e); state.line = line; return m[n](self, a, k) ?? null }
        const f = getAttr(self, n), a = args(e), k = kwOf(e)
        state.line = line
        return call(f, a, k)
      }
    }
    const f = this.expr(x.f, c)
    return e => { const g = f(e), a = args(e), k = kwOf(e); state.line = line; return call(g, a, k) }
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
        return e => { tick(line); const k = iterate(it(e)); for (;;) { state.line = line; const n = k.next(); if (n.done) break; tick(line); t(e, n.value); if (on) tracer!.step(line, e, 'loop', n.value); const r = a(e); if (r === BREAK) return OK; if (r === RETURN) return r } if (on) tracer!.step(line, e, 'end', null); return b ? b(e) : OK }
      }
      case 'return': { const f = s.e ? this.expr(s.e, c) : () => null; return e => { tick(line); e.ret = f(e); if (on) tracer!.step(line, e, 'return', e.ret); return RETURN } }
      case 'pass': return e => { tick(line); done(e, null); return OK }
      case 'break': return e => { tick(line); done(e, null); return BREAK }
      case 'continue': return e => { tick(line); done(e, null); return CONTINUE }
      case 'global': case 'nonlocal': return () => OK
      case 'def': { const make = this.func(s, c), set = this.setName(s.name, c); return e => { tick(line); set(e, make(e)); return OK } }
      case 'class': return this.klass(s, c)
      case 'raise': { const f = s.e ? this.expr(s.e, c) : null; return e => { tick(line); if (!f) { const cur = active[active.length - 1]; if (!cur) return raise('RuntimeError', 'No active exception to reraise'); throw cur } let v = f(e); if (v instanceof PyClass) v = create(v, []); if (!(v instanceof Obj) || !v.cls.mro.includes(EXC.BaseException)) return raise('TypeError', 'exceptions must derive from BaseException'); done(e, v); state.line = line; throw new PyErr(v) } }
      case 'assert': { const q = this.expr(s.c, c), m = s.m ? this.expr(s.m, c) : null; return e => { tick(line); if (!truth(q(e))) throw m ? err('AssertionError', m(e)) : err('AssertionError'); done(e, true); return OK } }
      case 'del': { const fs = s.targets.map(t => { if (t.t === 'index') { const o = this.expr(t.o, c), i = this.expr(t.i, c); return (e: Env) => delItem(o(e), i(e)) } if (t.t === 'attr') { const o = this.expr(t.o, c); return (e: Env) => { if (!o(e).d.delete(t.n)) raise('AttributeError', t.n) } } const n = t.t === 'name' ? t.id : ''; return (e: Env) => { if (!e.vars.delete(n)) raise('NameError', `name '${n}' is not defined`) } }); return e => { tick(line); fs.forEach(f => f(e)); done(e, null); return OK } }
      case 'import': { const sets = s.names.map(([m, as]) => [m, this.setName(as, c)] as const); return e => { tick(line); for (const [m, set] of sets) set(e, loadModule(m, this.modules)); return OK } }
      case 'from': { const sets = s.names.map(([n, as]) => [n, this.setName(as, c)] as const); if (s.mod === '__future__') return () => OK; return e => { tick(line); const m = loadModule(s.mod, this.modules); for (const [n, set] of sets) set(e, n in m.d ? m.d[n] : raise('ImportError', `cannot import name '${n}' from '${s.mod}'`)); return OK } }
      case 'try': {
        const body = this.block(s.body, c), hs = this.handlers(s, c).map((h, i) => ({ ...h, run: this.block(s.handlers[i].body, c) })), other = s.orelse.length ? this.block(s.orelse, c) : null, fin = s.final.length ? this.block(s.final, c) : null
        return e => {
          let r = OK
          try {
            try { r = body(e); if (r === OK && other) r = other(e) } catch (x) {
              const p = asPy(x), h = hs.find(k => k.match(e, p))
              if (!h) throw p
              h.bind?.(e, p.exc); state.line = h.line; if (on) tracer!.step(h.line, e, 'do', p.exc)
              active.push(p)
              try { r = h.run(e) } finally { active.pop() }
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
  private handlers(s: Extract<Stmt, { t: 'try' }>, c: Ctx) { return s.handlers.map(h => { const f = h.type ? this.expr(h.type, c) : null, bindTo = h.name ? this.setName(h.name, c) : null; return { line: h.line, bind: bindTo, match: (e: Env, p: PyErr) => { if (!f) return true; const t = f(e); return isInstance(p.exc, t) } } }) }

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
        else { if (on) tracer!.step(line, e, 'return', v); got = (yield v) ?? null; state.line = line }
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
      return function* (e) { let r = OK; try { try { r = yield* body(e); if (r === OK) r = yield* other(e) } catch (x) { const p = asPy(x), h = hs.find(k => k.match(e, p)); if (!h) throw p; h.bind?.(e, p.exc); r = yield* h.run(e) } } finally { const q = yield* fin(e); if (q !== OK) return q } return r } // oxlint-disable-line no-unsafe-finally
    }
    if (s.t === 'with') { const items = this.withItems(s, c), body = this.gblock(s.body, c); return function* (e) { const open: any[] = []; try { for (const i of items) open.push(i.open(e)); return yield* body(e) } finally { for (const m of open.reverse()) call(getAttr(m, '__exit__'), [null, null, null]) } } }
    throw new PySyntaxError('here, yield must stand alone on its line or be assigned to a name', line)
  }
  private func(s: Extract<Stmt, { t: 'def' }>, c: Ctx): Ev {
    const k = ctxOf('func', c.kind === 'class' ? c.up : c), ps = this.params(s.params, c), decos = s.decos.map(d => this.expr(d, c)).reverse()
    collect(s.body, k)
    s.params.forEach(p => k.names.add(p.name))
    const body = s.gen ? null : this.block(s.body, k), gbody = s.gen ? this.gblock(s.body, k) : null
    return e => { let f: any = new PyFn(s.name, ps(e), c.kind === 'class' ? e.up! : e, body, gbody, null, s.line); if (c.kind === 'class') (f as PyFn).cls = (e as any).cls; for (const d of decos) f = call(d(e), [f]); return f }
  }
  private klass(s: Extract<Stmt, { t: 'class' }>, c: Ctx): Run {
    const k = ctxOf('class', c.kind === 'class' ? c.up : c), bases = s.bases.map(b => this.expr(b, c)), decos = s.decos.map(d => this.expr(d, c)).reverse()
    collect(s.body, k)
    const body = this.block(s.body, k), set = this.setName(s.name, c)
    return e => {
      tick(s.line)
      const bs = bases.map(b => b(e)).filter(b => b instanceof PyClass || raise('TypeError', `a class cannot extend ${repr(b)} here`)), cls = new PyClass(s.name, bs), env = new Env(e, e.g ?? e)
      ;(env as any).cls = cls
      const saved = tracer
      if (saved) tracer = QUIET
      try { body(env) } finally { tracer = saved }
      env.vars.forEach((v, n) => { if (v instanceof PyFn) v.cls = cls; else if ((v instanceof Static || v instanceof Prop) && ((v as any).fn ?? (v as any).get) instanceof PyFn) { ((v as any).fn ?? (v as any).get).cls = cls } cls.d.set(n, v) })
      ;(cls as any).ann = (env as any).ann
      let out: any = cls
      for (const d of decos) out = call(d(e), [out])
      set(e, out)
      return OK
    }
  }
}
const QUIET: Tracer = { step() {}, enter() {}, leave() {} }
const active: PyErr[] = []
const tick = (line?: number) => { if (line) state.line = line; if (++state.ops > state.limit) throw new Stop(`Stopped after ${state.limit.toLocaleString('en')} steps. Is there an endless loop?`) }
/** JavaScript's own stack limit counts as Python's RecursionError. */
function asPy(x: unknown): PyErr {
  if (x instanceof PyErr) return x
  if (x instanceof RangeError && /call stack/i.test(x.message)) return err('RecursionError', 'maximum recursion depth exceeded')
  throw x
}

// ---------------------------------------------------------------- running a program
export interface ErrorInfo { type: string; message: string; line: number }
export class Program {
  out = ''
  globals = new Env(null, null)
  private modules = new Map<string, Module>()
  private builtins: Record<string, any>
  constructor() {
    const print = new Native('print', (a, kw) => {
      this.out += a.map(str).join(kw?.get('sep') ?? ' ') + (kw?.get('end') ?? '\n')
      if (this.out.length > 60000) throw new Stop('Stopped because the program printed too much.')
      return null
    })
    this.builtins = {
      ...FUNCS, ...TYPES, ...EXC, print, __name__: '__main__', Ellipsis: null, NotImplemented: null,
      input: new Native('input', () => raise('RuntimeError', 'input() is not available. Put the value in a variable instead.')), open: new Native('open', () => raise('PermissionError', 'files are not available here')),
      property: new Native('property', ([f]) => new Prop(f)), staticmethod: new Native('staticmethod', ([f]) => new Static(f, false)), classmethod: new Native('classmethod', ([f]) => new Static(f, true)),
      super: new Native('super', ([c, o]) => new Super(o, c)), pow: new Native('pow', ([a, b, m]) => { if (m === undefined || m === null) return binop('**', a, b); let r = 1n, x = ((BigInt(a) % BigInt(m)) + BigInt(m)) % BigInt(m); for (let e = BigInt(b); e > 0n; e >>= 1n) { if (e & 1n) r = (r * x) % BigInt(m); x = (x * x) % BigInt(m) } return norm(r) }),
      divmod: new Native('divmod', ([a, b]) => new Tup([binop('//', a, b), binop('%', a, b)])),
      getattr: new Native('getattr', a => (a.length > 2 ? attrDefault(a[0], a[1], a[2]) : getAttr(a[0], a[1]))), setattr: new Native('setattr', ([o, n, v]) => { setAttr(o, n, v); return null }), hasattr: new Native('hasattr', ([o, n]) => attrDefault(o, n, undefined) !== undefined), vars: new Native('vars', ([o]) => getAttr(o, '__dict__')),
    }
    this.globals.vars.set('__name__', '__main__')
  }
  /** Runs source text in this program's global scope. Returns null, or what went wrong. */
  run(src: string | Stmt[], trace: Tracer | null, limit = 3e6): ErrorInfo | null {
    state.ops = 0; state.limit = limit; state.line = 1; depth = 0; active.length = 0
    tracer = trace
    try {
      const body = typeof src === 'string' ? parse(src).body : src
      new Compiler(!!trace, this.builtins, this.modules).block(body, ctxOf('module', null))(this.globals)
      return null
    } catch (e) { return errorOf(e) } finally { tracer = null }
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
  if (e instanceof PySyntaxError) return { type: 'SyntaxError', message: e.message, line: e.line }
  if (e instanceof Stop) return { type: 'Stopped', message: e.message, line: state.line }
  if (e instanceof RangeError && /call stack/i.test(e.message)) return { type: 'RecursionError', message: 'maximum recursion depth exceeded', line: state.line }
  return { type: 'EngineError', message: e instanceof Error ? e.message : String(e), line: state.line }
}
export type { Range }
