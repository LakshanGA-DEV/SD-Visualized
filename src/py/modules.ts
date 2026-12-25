// The parts of Python's standard library that the lessons use. Random numbers match real Python for the same seed.
import { add, asIter, classOf, dictOf, dset, EXTRA, iterate, sortBy, toArray } from './builtins'
import { asInt, Bytes, Deque, Dict, eq, err, F, hooks, isInt, isNum, key, lt, Module, Native, norm, num, Obj, PyClass, PyErr, PySet, raise, Static, repr, special, str, strRepr, floatStr, Tup, truth, Type, typeName, EXC } from './values'

const N = (name: string, fn: Native['fn']) => new Native(name, fn)
const call = (f: any, a: any[]) => hooks.call(f, a)
const f1 = (name: string, fn: (x: number) => number) => N(name, ([x]) => { if (!isNum(x)) raise('TypeError', `must be real number, not ${typeName(x)}`); return new F(fn(num(x))) })
const kwv = (kw: Map<string, any> | undefined, n: string, d: any) => (kw?.has(n) ? kw.get(n) : d)
const big = (x: number) => (Number.isFinite(x) ? (Number.isSafeInteger(x) ? x + 0 : norm(BigInt(x))) : raise(Number.isNaN(x) ? 'ValueError' : 'OverflowError', 'cannot convert float to integer'))
const domain = (ok: boolean) => { if (!ok) raise('ValueError', 'math domain error') }
const comb = (n: number, k: number) => { if (k < 0 || k > n) return 0; let r = 1n; for (let i = 1; i <= Math.min(k, n - k); i++) r = (r * BigInt(n - Math.min(k, n - k) + i)) / BigInt(i); return norm(r) }
const gcd = (a: bigint, b: bigint): bigint => { while (b) [a, b] = [b, a % b]; return a < 0n ? -a : a }
const isqrt = (v: any) => { const n = BigInt(v); if (n < 0n) raise('ValueError', 'isqrt() argument must be nonnegative'); if (n < 2n) return norm(n); let x = BigInt(Math.floor(Math.sqrt(Number(n)))); while (x * x > n) x--; while ((x + 1n) * (x + 1n) <= n) x++; return norm(x) }
const logOf = (x: any) => { domain(num(x) > 0); return typeof x === 'bigint' ? Math.log(Number(x)) : Math.log(num(x)) }
const math: Record<string, any> = {
  pi: new F(Math.PI), e: new F(Math.E), inf: new F(Infinity), nan: new F(NaN), tau: new F(2 * Math.PI),
  sqrt: N('sqrt', ([x]) => { domain(num(x) >= 0); return new F(Math.sqrt(num(x))) }), log: N('log', ([x, b]) => new F(b === undefined ? logOf(x) : logOf(x) / logOf(b))), log2: N('log2', ([x]) => { domain(num(x) > 0); return new F(Math.log2(num(x))) }), log10: N('log10', ([x]) => { domain(num(x) > 0); return new F(Math.log10(num(x))) }), log1p: f1('log1p', Math.log1p),
  exp: f1('exp', Math.exp), sin: f1('sin', Math.sin), cos: f1('cos', Math.cos), tan: f1('tan', Math.tan), atan2: N('atan2', ([a, b]) => new F(Math.atan2(num(a), num(b)))), tanh: f1('tanh', Math.tanh), fabs: f1('fabs', Math.abs),
  floor: N('floor', ([x]) => (isInt(x) ? x : big(Math.floor(num(x))))), ceil: N('ceil', ([x]) => (isInt(x) ? x : big(Math.ceil(num(x))))), trunc: N('trunc', ([x]) => (isInt(x) ? x : big(Math.trunc(num(x))))),
  hypot: N('hypot', a => new F(Math.hypot(...a.map(num)))), dist: N('dist', ([a, b]) => { const p = toArray(a).map(num), q = toArray(b).map(num); return new F(Math.hypot(...p.map((x, i) => x - q[i]))) }), pow: N('pow', ([a, b]) => new F(num(a) ** num(b))),
  gcd: N('gcd', a => norm(a.reduce((x: bigint, y) => gcd(x, BigInt(y)), 0n))), lcm: N('lcm', a => norm(a.reduce((x: bigint, y) => (x * BigInt(y)) / gcd(x, BigInt(y)), 1n))), comb: N('comb', ([n, k]) => comb(asInt(n), asInt(k))), perm: N('perm', ([n, k]) => { let r = 1n; for (let i = 0; i < (k ?? n); i++) r *= BigInt(n - i); return norm(r) }),
  factorial: N('factorial', ([n]) => { let r = 1n; for (let i = 2n; i <= BigInt(n); i++) r *= i; return norm(r) }), isqrt: N('isqrt', ([n]) => isqrt(n)), prod: N('prod', ([x]) => toArray(x).reduce((a, b) => (a instanceof F || b instanceof F ? new F(num(a) * num(b)) : norm(BigInt(a) * BigInt(b))), 1)),
  isclose: N('isclose', ([a, b], kw) => { const x = num(a), y = num(b); return x === y || Math.abs(x - y) <= Math.max(num(kwv(kw, 'rel_tol', new F(1e-9))) * Math.max(Math.abs(x), Math.abs(y)), num(kwv(kw, 'abs_tol', 0))) }), isinf: N('isinf', ([x]) => Math.abs(num(x)) === Infinity), isnan: N('isnan', ([x]) => Number.isNaN(num(x))),
}

// ---------------------------------------------------------------- random: the Mersenne Twister, seeded the way Python does it
class Random {
  mt = new Uint32Array(624); i = 625; gaussNext: number | null = null
  constructor() { this.seed(5489) }
  private init(s: number) { this.mt[0] = s >>> 0; for (let i = 1; i < 624; i++) { const x = this.mt[i - 1] ^ (this.mt[i - 1] >>> 30); this.mt[i] = (Math.imul(1812433253, x) + i) >>> 0 } this.i = 624 }
  seed(n: any) {
    let b = BigInt(n)
    if (b < 0n) b = -b
    const k: number[] = []
    do { k.push(Number(b & 0xffffffffn)); b >>= 32n } while (b)
    this.init(19650218)
    const m = this.mt
    let i = 1, j = 0
    for (let c = Math.max(624, k.length); c; c--) { m[i] = ((m[i] ^ Math.imul(m[i - 1] ^ (m[i - 1] >>> 30), 1664525)) + k[j] + j) >>> 0; i++; j++; if (i >= 624) { m[0] = m[623]; i = 1 } if (j >= k.length) j = 0 }
    for (let c = 623; c; c--) { m[i] = ((m[i] ^ Math.imul(m[i - 1] ^ (m[i - 1] >>> 30), 1566083941)) - i) >>> 0; i++; if (i >= 624) { m[0] = m[623]; i = 1 } }
    m[0] = 0x80000000; this.gaussNext = null
  }
  int32(): number {
    const m = this.mt
    if (this.i >= 624) { for (let k = 0; k < 624; k++) { const y = (m[k] & 0x80000000) | (m[(k + 1) % 624] & 0x7fffffff); m[k] = m[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0) } this.i = 0 }
    let y = m[this.i++]
    y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18
    return y >>> 0
  }
  random(): number { const a = this.int32() >>> 5, b = this.int32() >>> 6; return (a * 67108864 + b) / 9007199254740992 }
  bits(k: number): number | bigint { if (k <= 32) return k === 0 ? 0 : this.int32() >>> (32 - k); let r = 0n, s = 0n; for (; k > 0; k -= 32) { let w = this.int32(); if (k < 32) w >>>= 32 - k; r |= BigInt(w) << s; s += 32n } return norm(r) }
  below(n: number): number { if (n <= 0) return raise('ValueError', 'empty range for random'); const k = n.toString(2).length; let r = this.bits(k); while (r >= n) r = this.bits(k); return Number(r) }
}
export function randomModule(): Record<string, any> {
  const r = new Random()
  const range = (a: any[]) => { const [lo, hi, st] = a.length === 1 ? [0, asInt(a[0]), 1] : [asInt(a[0]), asInt(a[1]), a[2] ?? 1]; return lo + st * r.below(Math.ceil((hi - lo) / st)) }
  const fns = (r: Random): Record<string, any> => ({
    seed: N('seed', ([n]) => { r.seed(typeof n === 'string' ? raise('TypeError', 'use a whole number as the seed here') : n ?? 0); return null }), random: N('random', () => new F(r.random())), getrandbits: N('getrandbits', ([k]) => r.bits(asInt(k))),
    randrange: N('randrange', range), randint: N('randint', ([a, b]) => asInt(a) + r.below(asInt(b) - asInt(a) + 1)), uniform: N('uniform', ([a, b]) => new F(num(a) + (num(b) - num(a)) * r.random())),
    choice: N('choice', ([x]) => { const a = toArray(x); if (!a.length) raise('IndexError', 'Cannot choose from an empty sequence'); return a[r.below(a.length)] }),
    shuffle: N('shuffle', ([a]) => { for (let i = a.length - 1; i > 0; i--) { const j = r.below(i + 1); [a[i], a[j]] = [a[j], a[i]] } return null }),
    sample: N('sample', ([x, k]) => {
      const a = toArray(x), n = a.length
      if (k > n || k < 0) raise('ValueError', 'Sample larger than population or is negative')
      const size = 21 + (k > 5 ? 4 ** Math.ceil(Math.log(k * 3) / Math.log(4)) : 0), out: any[] = []
      if (n <= size) { const pool = a.slice(); for (let i = 0; i < k; i++) { const j = r.below(n - i); out.push(pool[j]); pool[j] = pool[n - i - 1] } } else { const seen = new Set<number>(); for (let i = 0; i < k; i++) { let j = r.below(n); while (seen.has(j)) j = r.below(n); seen.add(j); out.push(a[j]) } }
      return out
    }),
    choices: N('choices', ([x, w], kw) => { const a = toArray(x), W = w ?? kwv(kw, 'weights', null), k = asInt(kwv(kw, 'k', 1)); if (W === null) return Array.from({ length: k }, () => a[Math.floor(r.random() * a.length)]); const cum: number[] = []; toArray(W).forEach(v => cum.push((cum[cum.length - 1] ?? 0) + num(v))); const total = cum[cum.length - 1]; return Array.from({ length: k }, () => { const t = r.random() * total; let i = 0; while (i < a.length - 1 && !(t < cum[i])) i++; return a[i] }) }),
    expovariate: N('expovariate', ([l]) => new F(-Math.log(1 - r.random()) / num(l ?? 1))),
    gauss: N('gauss', ([mu, sigma]) => { let z = r.gaussNext; r.gaussNext = null; if (z === null) { const x = r.random() * 2 * Math.PI, g = Math.sqrt(-2 * Math.log(1 - r.random())); z = Math.cos(x) * g; r.gaussNext = Math.sin(x) * g } return new F(num(mu ?? 0) + z * num(sigma ?? 1)) }),
  })
  return { ...fns(r), Random: new Type('Random', ([s]) => { const q = randomModule(); if (s !== undefined) q.seed.fn([s]); return new Module('Random', q) }) }
}

// ---------------------------------------------------------------- hashes
const K = (() => { const out: number[] = [], prime = (n: number) => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true }; for (let n = 2; out.length < 64; n++) if (prime(n)) out.push(Math.floor((Math.cbrt(n) % 1) * 2 ** 32) >>> 0); return out })()
export function sha256(msg: number[]): number[] {
  const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], b = msg.slice(), bits = msg.length * 8
  b.push(0x80); while (b.length % 64 !== 56) b.push(0)
  for (let i = 7; i >= 0; i--) b.push(Math.floor(bits / 2 ** (8 * i)) & 255)
  const w = new Uint32Array(64), rot = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  for (let o = 0; o < b.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3]
    for (let i = 16; i < 64; i++) w[i] = w[i - 16] + (rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10))
    let [A, B, C, D, E, G, H, I] = h
    for (let i = 0; i < 64; i++) { const t1 = (I + (rot(E, 6) ^ rot(E, 11) ^ rot(E, 25)) + ((E & G) ^ (~E & H)) + K[i] + w[i]) | 0, t2 = ((rot(A, 2) ^ rot(A, 13) ^ rot(A, 22)) + ((A & B) ^ (A & C) ^ (B & C))) | 0; I = H; H = G; G = E; E = (D + t1) | 0; D = C; C = B; B = A; A = (t1 + t2) | 0 }
    ;[A, B, C, D, E, G, H, I].forEach((v, i) => { h[i] = (h[i] + v) | 0 })
  }
  return h.flatMap(v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255])
}
const crc = (b: number[]) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1 } return ~c >>> 0 }
const bytesOf = (x: any): number[] => (x instanceof Bytes ? x.a : raise('TypeError', 'Strings must be encoded before hashing'))
const digest = (d: number[], name: string) => new Module(name, { hexdigest: N('hexdigest', () => d.map(x => x.toString(16).padStart(2, '0')).join('')), digest: N('digest', () => new Bytes(d)) })
const sha = N('sha256', ([x]) => digest(sha256(x === undefined ? [] : bytesOf(x)), 'sha256'))
const hmac = (k: number[], m: number[]) => { const p = (k.length > 64 ? sha256(k) : k).concat(Array(64).fill(0)).slice(0, 64); return sha256([...p.map(x => x ^ 0x5c), ...sha256([...p.map(x => x ^ 0x36), ...m])]) }

// ---------------------------------------------------------------- json
function dumps(v: any, sort: boolean, sep: [string, string], ind: number | null, deep = 1): string {
  const nl = ind === null ? '' : '\n' + ' '.repeat(ind * deep), end = ind === null ? '' : '\n' + ' '.repeat(ind * (deep - 1)), sub = (x: any) => dumps(x, sort, sep, ind, deep + 1)
  if (v === null) return 'null'
  if (typeof v === 'boolean') return String(v)
  if (isInt(v)) return String(v)
  if (v instanceof F) return Number.isFinite(v.f) ? floatStr(v.f) : v.f > 0 ? 'Infinity' : Number.isNaN(v.f) ? 'NaN' : '-Infinity'
  if (typeof v === 'string') return JSON.stringify(v).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
  if (Array.isArray(v) || v instanceof Tup) { const a = Array.isArray(v) ? v : v.a; return a.length ? `[${nl}${a.map(sub).join(sep[0] + nl)}${end}]` : '[]' }
  if (v instanceof Dict) { let e = [...v.m.values()]; if (sort) e = sortBy(e, N('k', ([x]) => x[0]), false); return e.length ? `{${nl}${e.map(([k, x]) => `${JSON.stringify(typeof k === 'string' ? k : dumps(k, sort, sep, ind))}${sep[1]}${sub(x)}`).join(sep[0] + nl)}${end}}` : '{}' }
  return raise('TypeError', `Object of type ${typeName(v)} is not JSON serializable`)
}
function loads(s: string): any {
  let i = 0
  const ws = () => { while (/\s/.test(s[i] ?? '')) i++ }, bad = () => raise('ValueError', `Expecting value: line 1 column ${i + 1} (char ${i})`)
  const val = (): any => {
    ws()
    if (s[i] === '{') { const d = new Dict(); i++; ws(); if (s[i] === '}') { i++; return d } for (;;) { ws(); if (s[i] !== '"') bad(); const k = val(); ws(); if (s[i++] !== ':') bad(); dset(d, k, val()); ws(); const c = s[i++]; if (c === '}') return d; if (c !== ',') bad() } }
    if (s[i] === '[') { const a: any[] = []; i++; ws(); if (s[i] === ']') { i++; return a } for (;;) { a.push(val()); ws(); const c = s[i++]; if (c === ']') return a; if (c !== ',') bad() } }
    const m = /^("(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(s.slice(i)) ?? bad()
    i += m[0].length
    const j = JSON.parse(m[0])
    return typeof j === 'number' ? (/[.eE]/.test(m[0]) ? new F(j) : norm(BigInt(m[0]))) : j
  }
  const v = val(); ws()
  if (i < s.length) bad()
  return v
}

// ---------------------------------------------------------------- the rest
const bis = (left: boolean) => N(left ? 'bisect_left' : 'bisect_right', ([a, x, lo, hi], kw) => { const k = kwv(kw, 'key', null); let l = lo ?? 0, h = hi ?? a.length; while (l < h) { const m = (l + h) >> 1, v = k ? call(k, [a[m]]) : a[m]; if (left ? lt(v, x) : !lt(x, v)) l = m + 1; else h = m } return l })
const down = (h: any[], start: number, pos: number) => { const x = h[pos]; while (pos > start) { const p = (pos - 1) >> 1; if (!lt(x, h[p])) break; h[pos] = h[p]; pos = p } h[pos] = x }
const up = (h: any[], pos: number) => { const end = h.length, start = pos, x = h[pos]; let c = 2 * pos + 1; while (c < end) { if (c + 1 < end && !lt(h[c], h[c + 1])) c++; h[pos] = h[c]; pos = c; c = 2 * pos + 1 } h[pos] = x; down(h, start, pos) }
const pop = (h: any[]) => { if (!h.length) return raise('IndexError', 'index out of range'); const last = h.pop(); if (!h.length) return last; const r = h[0]; h[0] = last; up(h, 0); return r }
const heapq = {
  heappush: N('heappush', ([h, x]) => { h.push(x); down(h, 0, h.length - 1); return null }), heappop: N('heappop', ([h]) => pop(h)), heapify: N('heapify', ([h]) => { for (let i = (h.length >> 1) - 1; i >= 0; i--) up(h, i); return null }),
  heapreplace: N('heapreplace', ([h, x]) => { const r = h[0]; h[0] = x; up(h, 0); return r }), heappushpop: N('heappushpop', ([h, x]) => { if (h.length && lt(h[0], x)) { const r = h[0]; h[0] = x; up(h, 0); return r } return x }),
  nlargest: N('nlargest', ([n, x], kw) => sortBy(toArray(x), kwv(kw, 'key', null), true).slice(0, n)), nsmallest: N('nsmallest', ([n, x], kw) => sortBy(toArray(x), kwv(kw, 'key', null), false).slice(0, n)),
}
const X = (name: string, fn: Type['fn']) => (EXTRA[name] = new Type(name, fn))
const collections = {
  deque: X('deque', ([x, m], kw) => { const max = m ?? kwv(kw, 'maxlen', null); let a = x === undefined ? [] : toArray(x); if (max !== null && a.length > max) a = a.slice(a.length - max); return new Deque(a, max) }),
  Counter: X('Counter', ([x]) => { const d = dictOf([], 'Counter'); if (x instanceof Dict) for (const [k, v] of x.m.values()) dset(d, k, v); else if (x !== undefined) for (const v of toArray(x)) { const e = d.m.get(key(v)); if (e) e[1]++; else dset(d, v, 1) } return d }),
  defaultdict: X('defaultdict', ([f, x]) => { const d = dictOf(x instanceof Dict ? [...x.m.values()].map(e => [e[0], e[1]]) : [], 'defaultdict'); d.def = f ?? null; return d }),
  OrderedDict: X('OrderedDict', ([x], kw) => dictOf(kw ? [...kw] : x === undefined ? [] : x instanceof Dict ? [...x.m.values()].map(e => [e[0], e[1]]) : toArray(x).map(p => toArray(p) as [any, any]), 'OrderedDict')),
  namedtuple: N('namedtuple', ([name, f]) => { const names = typeof f === 'string' ? f.split(/[\s,]+/).filter(Boolean) : toArray(f); return new Type(name, (a, kw) => { const t = new Tup(names.map((n, i) => (i < a.length ? a[i] : kw?.has(n) ? kw.get(n) : raise('TypeError', `${name} is missing the field '${n}'`)))); t.names = names; t.tname = name; return t }) }),
}
function* chain(xs: any[]) { for (const x of xs) { const it = iterate(x); for (let r = it.next(); !r.done; r = it.next()) yield r.value } }
function* countUp(a: number, s: number) { for (let i = a; ; i += s) yield i }
function* cyc(x: any) { const a = toArray(x); if (a.length) for (;;) yield* a }
function* islice(it: Iterator<any>, a: number, b: number, s: number) { for (let i = 0; i < b; i++) { const r = it.next(); if (r.done) return; if (i >= a && (i - a) % s === 0) yield r.value } }
function* combos(a: any[], k: number, from = 0, cur: any[] = []): Generator<any> { if (cur.length === k) { yield new Tup(cur.slice()); return } for (let i = from; i < a.length; i++) { cur.push(a[i]); yield* combos(a, k, i + 1, cur); cur.pop() } }
function* perms(a: any[], k: number, used: boolean[] = [], cur: any[] = []): Generator<any> { if (cur.length === k) { yield new Tup(cur.slice()); return } for (let i = 0; i < a.length; i++) { if (used[i]) continue; used[i] = true; cur.push(a[i]); yield* perms(a, k, used, cur); cur.pop(); used[i] = false } }
function* prod(ls: any[][], cur: any[] = []): Generator<any> { if (cur.length === ls.length) { yield new Tup(cur.slice()); return } for (const x of ls[cur.length]) { cur.push(x); yield* prod(ls, cur); cur.pop() } }
function* accum(x: any, f: any, init: any) { let has = init !== undefined, t = init; if (has) yield t; for (const v of toArray(x)) { t = has ? (f ? call(f, [t, v]) : add(t, v)) : v; has = true; yield t } }
function* groups(x: any, f: any) { let cur: any[] = [], k: any, has = false; for (const v of toArray(x)) { const g = f ? call(f, [v]) : v; if (has && !eq(g, k)) { yield new Tup([k, cur]); cur = [] } k = g; has = true; cur.push(v) } if (has) yield new Tup([k, cur]) }
function* pairw(x: any) { const a = toArray(x); for (let i = 1; i < a.length; i++) yield new Tup([a[i - 1], a[i]]) }
const itertools = {
  chain: new Type('chain', xs => asIter(chain(xs), 'chain')), count: N('count', ([a, s]) => asIter(countUp(a ?? 0, s ?? 1), 'count')), cycle: N('cycle', ([x]) => asIter(cyc(x), 'cycle')),
  islice: N('islice', ([x, a, b, s]) => asIter(islice(iterate(x), b === undefined ? 0 : a ?? 0, (b === undefined ? a : b) ?? Infinity, s ?? 1), 'islice')),
  combinations: N('combinations', ([x, k]) => asIter(combos(toArray(x), k), 'combinations')), permutations: N('permutations', ([x, k]) => { const a = toArray(x); return asIter(perms(a, k ?? a.length), 'permutations') }),
  product: N('product', (xs, kw) => { const ls = xs.map(toArray), n = kwv(kw, 'repeat', 1); return asIter(prod(Array.from({ length: n }, () => ls).flat()), 'product') }), accumulate: N('accumulate', ([x, f], kw) => asIter(accum(x, f, kwv(kw, 'initial', undefined)), 'accumulate')),
  groupby: N('groupby', ([x, f], kw) => asIter(groups(x, f ?? kwv(kw, 'key', null)), 'groupby')), pairwise: N('pairwise', ([x]) => asIter(pairw(x), 'pairwise')), repeat: N('repeat', ([x, n]) => Array(n).fill(x)),
}
const cached = (f: any, max: number | null) => {
  const m = new Map<any, any>()
  let hits = 0, misses = 0
  const g: any = N(f.name ?? 'cached', a => { const k = key(new Tup(a)); if (m.has(k)) { hits++; const v = m.get(k); if (max !== null) { m.delete(k); m.set(k, v) } return v } misses++; const v = call(f, a); m.set(k, v); if (max !== null && m.size > max) m.delete(m.keys().next().value); return v })
  g.attrs = { cache_info: N('cache_info', () => { const t = new Tup([hits, misses, max, m.size]); t.names = ['hits', 'misses', 'maxsize', 'currsize']; t.tname = 'CacheInfo'; return t }), cache_clear: N('cache_clear', () => { m.clear(); hits = misses = 0; return null }) }
  return g
}
const functools = {
  lru_cache: N('lru_cache', ([f], kw) => { if (f !== undefined && f !== null && !isInt(f)) return cached(f, 128); const max = f ?? kwv(kw, 'maxsize', 128); return N('decorator', ([g]) => cached(g, max)) }), cache: N('cache', ([f]) => cached(f, null)),
  reduce: N('reduce', ([f, x, i]) => { const a = toArray(x); if (i !== undefined) a.unshift(i); if (!a.length) raise('TypeError', 'reduce() of empty iterable with no initial value'); return a.reduce((p, q) => call(f, [p, q])) }),
  partial: N('partial', ([f, ...a], kw) => N('partial', (b, k2) => (hooks as any).callKw(f, [...a, ...b], new Map([...(kw ?? []), ...(k2 ?? [])])))), wraps: N('wraps', () => N('wraps', ([g]) => g)),
  cmp_to_key: N('cmp_to_key', ([f]) => { const c = new PyClass('K', []); c.d.set('__lt__', N('lt', ([a, b]) => Number(num(call(f, [a.d.get('obj'), b.d.get('obj')]))) < 0)); return N('K', ([x]) => { const o = new Obj(c); o.d.set('obj', x); return o }) }),
}
function deepcopy(v: any, memo = new Map<any, any>()): any {
  if (memo.has(v)) return memo.get(v)
  const keep = <T>(n: T) => { memo.set(v, n); return n }
  if (Array.isArray(v)) { const n = keep([] as any[]); for (const x of v) n.push(deepcopy(x, memo)); return n }
  if (v instanceof Tup) { const t = new Tup(v.a.map(x => deepcopy(x, memo))); t.names = v.names; t.tname = v.tname; return keep(t) }
  if (v instanceof Dict) { const d = keep(new Dict()); d.kind = v.kind; d.def = v.def; for (const [k, x] of v.m.values()) dset(d, k, deepcopy(x, memo)); return d }
  if (v instanceof PySet) { const s = keep(new PySet()); for (const [k, x] of v.m) s.m.set(k, x); return s }
  if (v instanceof Deque) return keep(new Deque(v.a.map(x => deepcopy(x, memo)), v.max))
  if (v instanceof Obj) { const o = keep(new Obj(v.cls)); for (const [k, x] of v.d) o.d.set(k, deepcopy(x, memo)); return o }
  return v
}
const shallow = (v: any) => { if (Array.isArray(v)) return v.slice(); if (v instanceof Dict) { const d = dictOf([...v.m.values()].map(e => [e[0], e[1]]), v.kind); d.def = v.def; return d } if (v instanceof PySet) { const s = new PySet(); for (const [k, x] of v.m) s.m.set(k, x); return s } if (v instanceof Obj) { const o = new Obj(v.cls); for (const [k, x] of v.d) o.d.set(k, x); return o } return v }
const dataclass = (c: PyClass, kw?: Map<string, any>) => {
  const own = (c as any).ann as { name: string; def: any }[] | undefined, base = c.bases.flatMap(b => b.data ?? [])
  const fields = [...base.filter(f => !own?.some(o => o.name === f.name)), ...(own ?? [])]
  c.data = fields
  if (truth(kwv(kw, 'frozen', false))) c.d.set('__frozen__', true)
  if (truth(kwv(kw, 'order', false))) c.d.set('__order__', true)
  if (!c.d.has('__init__')) c.d.set('__init__', N('__init__', ([self, ...a], k2) => {
    if (a.length > fields.length) raise('TypeError', `${c.name}.__init__() takes ${fields.length + 1} positional arguments but ${a.length + 1} were given`)
    const missing: string[] = []
    fields.forEach((f, i) => { const v = i < a.length ? a[i] : k2?.has(f.name) ? k2.get(f.name) : f.def instanceof FieldDef ? (f.def.factory ? call(f.def.factory, []) : f.def.def) : f.def; if (v === undefined) missing.push(f.name); else self.d.set(f.name, v) })
    k2?.forEach((_, n) => { if (!fields.some(f => f.name === n)) raise('TypeError', `${c.name}.__init__() got an unexpected keyword argument '${n}'`) })
    if (missing.length) raise('TypeError', `${c.name}.__init__() missing ${missing.length} required positional argument${missing.length > 1 ? 's' : ''}: ${missing.map(strRepr).join(' and ')}`)
    const post = special(self, '__post_init__')
    if (post) call(post, [self])
    return null
  }))
  return c
}
class FieldDef { constructor(public def: any, public factory: any) {} }

const any = new Type('Any', () => null)
const FIXED: Record<string, Record<string, any>> = {
  math, heapq, collections, itertools, functools,
  bisect: { bisect_left: bis(true), bisect_right: bis(false), bisect: bis(false), insort: N('insort', ([a, x]) => { a.splice(bis(false).fn([a, x]), 0, x); return null }), insort_left: N('insort_left', ([a, x]) => { a.splice(bis(true).fn([a, x]), 0, x); return null }) },
  hashlib: { sha256: sha }, hmac: { new: N('new', ([k, m]) => digest(hmac(bytesOf(k), bytesOf(m)), 'hmac')), compare_digest: N('compare_digest', ([a, b]) => eq(a, b)) }, zlib: { crc32: N('crc32', ([b]) => crc(bytesOf(b))) },
  json: { dumps: N('dumps', ([v], kw) => { const s = kwv(kw, 'separators', null), ind = kwv(kw, 'indent', null); return dumps(v, truth(kwv(kw, 'sort_keys', false)), s ? s.a : [ind === null ? ', ' : ',', ': '], ind) }), loads: N('loads', ([s]) => loads(s)) },
  copy: { deepcopy: N('deepcopy', ([v]) => deepcopy(v)), copy: N('copy', ([v]) => shallow(v)) },
  dataclasses: { dataclass: N('dataclass', ([c], kw) => (c instanceof PyClass ? dataclass(c, kw) : N('dataclass', ([k]) => dataclass(k, kw)))), field: N('field', (_, kw) => new FieldDef(kwv(kw, 'default', undefined), kwv(kw, 'default_factory', undefined))), asdict: N('asdict', ([o]) => dictOf(o.cls.data.map((f: any) => [f.name, o.d.get(f.name)]))), replace: N('replace', ([o], kw) => { const n = shallow(o); kw?.forEach((v, k) => n.d.set(k, v)); return n }) },
  abc: { ABC: new PyClass('ABC', []), abstractmethod: N('abstractmethod', ([f]) => { if (f && typeof f === 'object') f.abstract = true; return f }) },
  typing: Object.fromEntries(['Any', 'Callable', 'Optional', 'Iterable', 'Iterator', 'NamedTuple', 'Protocol'].map(n => [n, any])),
  statistics: { mean: N('mean', ([x]) => { const a = toArray(x), s = a.reduce((p, q) => p + num(q), 0) / a.length; return a.every(isInt) && Number.isInteger(s) ? s : new F(s) }), median: N('median', ([x]) => { const a = sortBy(toArray(x), null, false), m = a.length >> 1; return a.length % 2 ? a[m] : new F((num(a[m - 1]) + num(a[m])) / 2) }) },
  string: { ascii_lowercase: 'abcdefghijklmnopqrstuvwxyz', ascii_uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789' },
  sys: { maxsize: 9223372036854775807n, setrecursionlimit: N('setrecursionlimit', () => null), getsizeof: N('getsizeof', () => raise('NotImplementedError', 'memory sizes differ per computer, so they are not simulated')) },
  operator: { itemgetter: N('itemgetter', ks => N('get', ([o]) => (ks.length === 1 ? hooks.call(getter, [o, ks[0]]) : new Tup(ks.map(k => hooks.call(getter, [o, k])))))), attrgetter: N('attrgetter', ([n]) => N('get', ([o]) => o.d.get(n))) },
}
let getter: any
export const setGetter = (g: (o: any, k: any) => any) => { getter = N('getitem', ([o, k]) => g(o, k)) }
export function loadModule(name: string, cache: Map<string, Module>): Module {
  let m = cache.get(name)
  if (!m) {
    const d = name === 'random' ? randomModule() : FIXED[name]
    if (!d) return raise('ImportError', name === 'time' || name === 'os' || name === 'asyncio' || name === 'threading' ? `'${name}' needs a real computer. It is not available in this Python.` : `No module named '${name}' here. Available: ${[...Object.keys(FIXED), 'random'].sort().join(', ')}`)
    cache.set(name, (m = new Module(name, d)))
  }
  return m
}
export { classOf, err, PyErr, repr, str, Static, EXC }
