// The parts of Python's standard library that the lessons use. Random numbers match real Python for the same seed.
import { add, asIter, classOf, dictOf, dset, EXTRA, FUNCS, iterate, sortBy, toArray, TYPES, contains, getItem, delItem, setItem, len } from './builtins'
import { LIB } from './lib'
import { asInt, Bytes, find, Iter, Range, state, Deque, Dict, eq, err, F, hooks, isInt, isNum, key, lt, Module, Native, norm, num, Obj, PyClass, PyErr, PySet, raise, Static, repr, special, str, strRepr, floatStr, Tup, truth, Type, typeName, EXC } from './values'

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
  sqrt: N('sqrt', ([x]) => { if (!isNum(x)) raise('TypeError', `must be real number, not ${typeName(x)}`); domain(num(x) >= 0); return new F(Math.sqrt(num(x))) }), log: N('log', ([x, b]) => new F(b === undefined ? logOf(x) : logOf(x) / logOf(b))), log2: N('log2', ([x]) => { domain(num(x) > 0); return new F(Math.log2(num(x))) }), log10: N('log10', ([x]) => { domain(num(x) > 0); return new F(Math.log10(num(x))) }), log1p: f1('log1p', Math.log1p),
  degrees: f1('degrees', x => x * (180 / Math.PI)), radians: f1('radians', x => x * (Math.PI / 180)), asin: f1('asin', x => { domain(Math.abs(x) <= 1); return Math.asin(x) }), acos: f1('acos', x => { domain(Math.abs(x) <= 1); return Math.acos(x) }), atan: f1('atan', Math.atan), sinh: f1('sinh', Math.sinh), cosh: f1('cosh', Math.cosh), cbrt: f1('cbrt', Math.cbrt), exp2: f1('exp2', x => 2 ** x), expm1: f1('expm1', Math.expm1),
  fmod: N('fmod', ([a, b]) => new F(num(a) % num(b))), copysign: N('copysign', ([a, b]) => new F(Math.abs(num(a)) * (Object.is(num(b), -0) || num(b) < 0 ? -1 : 1))), modf: N('modf', ([x]) => new Tup([new F(num(x) % 1), new F(Math.trunc(num(x)))])), isfinite: N('isfinite', ([x]) => Number.isFinite(num(x))), sumprod: N('sumprod', ([a, b]) => { const q = toArray(b); return toArray(a).reduce((s, x, i) => add(s, x instanceof F || q[i] instanceof F ? new F(num(x) * num(q[i])) : norm(BigInt(x) * BigInt(q[i]))), 0) }),
  fsum: N('fsum', ([x]) => { const p: number[] = []; for (let v of toArray(x).map(num)) { let i = 0; for (let y of p) { if (Math.abs(v) < Math.abs(y)) [v, y] = [y, v]; const h = v + y, l = y - (h - v); if (l) p[i++] = l; v = h } p.length = i; p.push(v) } return new F(p.reduceRight((a, b) => a + b, 0)) }),
  exp: f1('exp', Math.exp), sin: f1('sin', Math.sin), cos: f1('cos', Math.cos), tan: f1('tan', Math.tan), atan2: N('atan2', ([a, b]) => new F(Math.atan2(num(a), num(b)))), tanh: f1('tanh', Math.tanh), fabs: f1('fabs', Math.abs),
  floor: N('floor', ([x]) => (special(x, '__floor__') ? call(special(x, '__floor__'), [x]) : isInt(x) ? x : big(Math.floor(num(x))))), ceil: N('ceil', ([x]) => (special(x, '__ceil__') ? call(special(x, '__ceil__'), [x]) : isInt(x) ? x : big(Math.ceil(num(x))))), trunc: N('trunc', ([x]) => (isInt(x) ? x : big(Math.trunc(num(x))))),
  hypot: N('hypot', a => new F(Math.hypot(...a.map(num)))), dist: N('dist', ([a, b]) => { const p = toArray(a).map(num), q = toArray(b).map(num); return new F(Math.hypot(...p.map((x, i) => x - q[i]))) }), pow: N('pow', ([a, b]) => new F(num(a) ** num(b))),
  gcd: N('gcd', a => norm(a.reduce((x: bigint, y) => gcd(x, BigInt(y)), 0n))), lcm: N('lcm', a => norm(a.reduce((x: bigint, y) => (x * BigInt(y)) / gcd(x, BigInt(y)), 1n))), comb: N('comb', ([n, k]) => comb(asInt(n), asInt(k))), perm: N('perm', ([n, k]) => { let r = 1n; for (let i = 0; i < (k ?? n); i++) r *= BigInt(n - i); return norm(r) }),
  factorial: N('factorial', ([n]) => { if (!isInt(n)) raise('TypeError', `'${typeName(n)}' object cannot be interpreted as an integer`); if (n < 0) raise('ValueError', 'factorial() not defined for negative values'); if (n > 20000) raise('MemoryError', 'the number became too large'); let r = 1n; for (let i = 2n; i <= BigInt(n); i++) r *= i; return norm(r) }), isqrt: N('isqrt', ([n]) => isqrt(n)), prod: N('prod', ([x], kw) => toArray(x).reduce((a, b) => (a instanceof F || b instanceof F ? new F(num(a) * num(b)) : norm(BigInt(a) * BigInt(b))), kwv(kw, 'start', 1))),
  isclose: N('isclose', ([a, b], kw) => { const x = num(a), y = num(b); return x === y || Math.abs(x - y) <= Math.max(num(kwv(kw, 'rel_tol', new F(1e-9))) * Math.max(Math.abs(x), Math.abs(y)), num(kwv(kw, 'abs_tol', 0))) }), isinf: N('isinf', ([x]) => Math.abs(num(x)) === Infinity), isnan: N('isnan', ([x]) => Number.isNaN(num(x))),
}

// ---------------------------------------------------------------- random: the Mersenne Twister, seeded the way Python does it
class Random {
  mt = new Uint32Array(624); i = 625; gaussNext: number | null = null
  constructor() { this.seed(world.entropy ?? 5489) }
  private init(s: number) { this.mt[0] = s >>> 0; for (let i = 1; i < 624; i++) { const x = this.mt[i - 1] ^ (this.mt[i - 1] >>> 30); this.mt[i] = (Math.imul(1812433253, x) + i) >>> 0 } this.i = 624 }
  seed(n: any) {
    let b = BigInt(n instanceof F ? raise('TypeError', 'use a whole number as the seed here') : n)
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
    seed: N('seed', ([n]) => { r.seed(typeof n === 'string' ? raise('TypeError', 'use a whole number as the seed here') : n ?? world.entropy ?? 0); return null }), random: N('random', () => new F(r.random())), getrandbits: N('getrandbits', ([k]) => r.bits(asInt(k))),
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
    normalvariate: N('normalvariate', ([mu, sigma]) => { for (;;) { const u = r.random(), v = 1 - r.random(), z = (4 * Math.exp(-0.5) / Math.sqrt(2)) * (u - 0.5) / v; if (z * z / 4 <= -Math.log(v)) return new F(num(mu ?? 0) + z * num(sigma ?? 1)) } }),
    triangular: N('triangular', ([a, b, m]) => { let u = r.random(), lo = num(a ?? 0), hi = num(b ?? 1), c = m === undefined || m === null ? 0.5 : (num(m) - lo) / (hi - lo); if (u > c) { u = 1 - u; c = 1 - c; [lo, hi] = [hi, lo] } return new F(lo + (hi - lo) * Math.sqrt(u * c)) }),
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
  const ws = () => { while (/\s/.test(s[i] ?? '')) i++ }, bad = () => fail('Expecting value')
  const fail = (m: string, k = i): never => { const before = s.slice(0, k).split('\n'); throw err('JSONDecodeError', `${m}: line ${before.length} column ${before[before.length - 1].length + 1} (char ${k})`) }
  const val = (): any => {
    ws()
    if (s[i] === '{') { const d = new Dict(); i++; ws(); if (s[i] === '}') { i++; return d } for (;;) { ws(); if (s[i] !== '"') fail('Expecting property name enclosed in double quotes'); const k = val(); ws(); if (s[i] !== ':') fail("Expecting ':' delimiter"); i++; dset(d, k, val()); ws(); const c = s[i]; if (c !== '}' && c !== ',') fail("Expecting ',' delimiter"); i++; if (c === '}') return d } }
    if (s[i] === '[') { const a: any[] = []; i++; ws(); if (s[i] === ']') { i++; return a } for (;;) { a.push(val()); ws(); const c = s[i]; if (c !== ']' && c !== ',') fail("Expecting ',' delimiter"); i++; if (c === ']') return a } }
    const m = /^("(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(s.slice(i)) ?? bad()
    i += m[0].length
    const j = JSON.parse(m[0])
    return typeof j === 'number' ? (/[.eE]/.test(m[0]) ? new F(j) : norm(BigInt(m[0]))) : j
  }
  const v = val(); ws()
  if (i < s.length) fail('Extra data')
  return v
}

// ---------------------------------------------------------------- the rest
const bis = (left: boolean) => N(left ? 'bisect_left' : 'bisect_right', ([a, x, lo, hi], kw) => { const k = kwv(kw, 'key', null); let l = lo ?? 0, h = hi ?? a.length; while (l < h) { const m = (l + h) >> 1, v = k ? call(k, [a[m]]) : a[m]; if (left ? lt(v, x) : !lt(x, v)) l = m + 1; else h = m } return l })
const ins = (name: string, left: boolean) => N(name, ([a, x, lo, hi], kw) => { const k = kwv(kw, 'key', null); a.splice(bis(left).fn([a, k ? call(k, [x]) : x, lo, hi], kw), 0, x); return null })
const down = (h: any[], start: number, pos: number) => { const x = h[pos]; while (pos > start) { const p = (pos - 1) >> 1; if (!lt(x, h[p])) break; h[pos] = h[p]; pos = p } h[pos] = x }
const up = (h: any[], pos: number) => { const end = h.length, start = pos, x = h[pos]; let c = 2 * pos + 1; while (c < end) { if (c + 1 < end && !lt(h[c], h[c + 1])) c++; h[pos] = h[c]; pos = c; c = 2 * pos + 1 } h[pos] = x; down(h, start, pos) }
const pop = (h: any[]) => { if (!h.length) return raise('IndexError', 'index out of range'); const last = h.pop(); if (!h.length) return last; const r = h[0]; h[0] = last; up(h, 0); return r }
const heapq = {
  heappush: N('heappush', ([h, x]) => { h.push(x); down(h, 0, h.length - 1); return null }), heappop: N('heappop', ([h]) => pop(h)), heapify: N('heapify', ([h]) => { for (let i = (h.length >> 1) - 1; i >= 0; i--) up(h, i); return null }),
  heapreplace: N('heapreplace', ([h, x]) => { const r = h[0]; h[0] = x; up(h, 0); return r }), heappushpop: N('heappushpop', ([h, x]) => { if (h.length && lt(h[0], x)) { const r = h[0]; h[0] = x; up(h, 0); return r } return x }),
  merge: N('merge', (xs, kw) => { const k = kwv(kw, 'key', null), rev = truth(kwv(kw, 'reverse', false)), its = xs.map(iterate), at = (v: any) => (k ? call(k, [v]) : v); return asIter((function* () { const cur = its.map(i => i.next()); for (;;) { let b = -1; cur.forEach((c, i) => { if (!c.done && (b < 0 || (rev ? lt(at(cur[b].value), at(c.value)) : lt(at(c.value), at(cur[b].value))))) b = i }); if (b < 0) return; yield cur[b].value; cur[b] = its[b].next() } })(), 'generator') }),
  nlargest: N('nlargest', ([n, x], kw) => sortBy(toArray(x), kwv(kw, 'key', null), true).slice(0, n)), nsmallest: N('nsmallest', ([n, x], kw) => sortBy(toArray(x), kwv(kw, 'key', null), false).slice(0, n)),
}
const X = (name: string, fn: Type['fn']) => (EXTRA[name] = new Type(name, fn))
const collections = {
  deque: X('deque', ([x, m], kw) => { const max = m ?? kwv(kw, 'maxlen', null); let a = x === undefined ? [] : toArray(x); if (max !== null && a.length > max) a = a.slice(a.length - max); return new Deque(a, max) }),
  Counter: X('Counter', ([x], kw) => { const d = dictOf([], 'Counter'); if (x instanceof Dict) for (const [k, v] of x.m.values()) dset(d, k, v); else if (x !== undefined) for (const v of toArray(x)) { const e = d.m.get(key(v)); if (e) e[1]++; else dset(d, v, 1) } kw?.forEach((v, k) => dset(d, k, v)); return d }),
  defaultdict: X('defaultdict', ([f, x], kw) => { if (f !== undefined && f !== null && !truth(FUNCS.callable.fn([f]))) raise('TypeError', 'first argument must be callable or None'); const d = dictOf([...(TYPES.dict.fn(x === undefined ? [] : [x], kw) as Dict).m.values()].map(e => [e[0], e[1]]), 'defaultdict'); d.def = f ?? null; return d }),
  OrderedDict: X('OrderedDict', ([x], kw) => dictOf(kw ? [...kw] : x === undefined ? [] : x instanceof Dict ? [...x.m.values()].map(e => [e[0], e[1]]) : toArray(x).map(p => toArray(p) as [any, any]), 'OrderedDict')),
  namedtuple: N('namedtuple', ([name, f], kw) => tupleType(name, typeof f === 'string' ? f.split(/[\s,]+/).filter(Boolean) : toArray(f), kwv(kw, 'defaults', null) === null ? [] : toArray(kwv(kw, 'defaults', null)))),
  ChainMap: N('ChainMap', ds => { const d = new Dict(); for (const x of ds.slice().reverse()) for (const [k, v] of x.m.values()) dset(d, k, v); return d }),
}
export function tupleType(name: string, names: string[], defaults: any[] = []): Type {
  const n0 = names.length - defaults.length, make = (vals: any[]) => { const t = new Tup(vals); t.names = names; t.tname = name; return t }
  const T: any = new Type(name, (a, kw) => {
    if (a.length > names.length) raise('TypeError', `${name}.__new__() takes ${names.length + 1} positional arguments but ${a.length + 1} were given`)
    const bad = [...(kw?.keys() ?? [])].find(k => !names.includes(k)), miss = names.filter((n, i) => i >= a.length && !kw?.has(n) && i < n0)
    if (bad) raise('TypeError', `${name}.__new__() got an unexpected keyword argument '${bad}'`)
    if (miss.length) raise('TypeError', `${name}.__new__() missing ${miss.length} required positional argument${miss.length > 1 ? 's' : ''}: ${miss.length > 2 ? `${miss.slice(0, -1).map(m => `'${m}'`).join(', ')}, and '${miss[miss.length - 1]}'` : miss.map(m => `'${m}'`).join(' and ')}`)
    return make(names.map((n, i) => (i < a.length ? a[i] : kw?.has(n) ? kw.get(n) : defaults[i - n0])))
  })
  T.names = names
  T.statics = { _fields: new Tup(names), _make: N('_make', ([x]) => make(toArray(x))) }
  T.test = (v: any) => v instanceof Tup && v.names === names
  return T
}
function* chain(xs: any[]) { for (const x of xs) { const it = iterate(x); for (let r = it.next(); !r.done; r = it.next()) yield r.value } }
function* countUp(a: any, s: any) { for (let i = a; ; i = add(i, s)) yield i }
function* cyc(x: any) { const a = toArray(x); if (a.length) for (;;) yield* a }
function* islice(it: Iterator<any>, a: number, b: number, s: number) { for (let i = 0; i < b; i++) { const r = it.next(); if (r.done) return; if (i >= a && (i - a) % s === 0) yield r.value } }
function* combos(a: any[], k: number, from = 0, cur: any[] = []): Generator<any> { if (cur.length === k) { yield new Tup(cur.slice()); return } for (let i = from; i < a.length; i++) { cur.push(a[i]); yield* combos(a, k, i + 1, cur); cur.pop() } }
function* perms(a: any[], k: number, used: boolean[] = [], cur: any[] = []): Generator<any> { if (cur.length === k) { yield new Tup(cur.slice()); return } for (let i = 0; i < a.length; i++) { if (used[i]) continue; used[i] = true; cur.push(a[i]); yield* perms(a, k, used, cur); cur.pop(); used[i] = false } }
function* prod(ls: any[][], cur: any[] = []): Generator<any> { if (cur.length === ls.length) { yield new Tup(cur.slice()); return } for (const x of ls[cur.length]) { cur.push(x); yield* prod(ls, cur); cur.pop() } }
function* each(x: any): Generator<any> { const it = iterate(x); for (let r = it.next(); !r.done; r = it.next()) yield r.value }
function* accum(x: any, f: any, init: any) { let has = init !== undefined && init !== null, t = init; if (has) yield t; for (const v of each(x)) { t = has ? (f ? call(f, [t, v]) : add(t, v)) : v; has = true; yield t } }
function* groups(x: any, f: any) { let cur: any[] = [], k: any, has = false; for (const v of each(x)) { const g = f ? call(f, [v]) : v; if (has && !eq(g, k)) { yield new Tup([k, cur]); cur = [] } k = g; has = true; cur.push(v) } if (has) yield new Tup([k, cur]) }
function* pairw(x: any) { let p: any, has = false; for (const v of each(x)) { if (has) yield new Tup([p, v]); p = v; has = true } }
function* longest(xs: any[], fill: any) { const its = xs.map(iterate), open = its.map(() => true); for (;;) { const row = its.map((it, i) => { if (!open[i]) return fill; const r = it.next(); if (r.done) { open[i] = false; return fill } return r.value }); if (!open.some(Boolean)) return; yield new Tup(row) } }
function* takeW(f: any, x: any) { for (const v of each(x)) { if (!truth(call(f, [v]))) return; yield v } }
function* dropW(f: any, x: any) { let on = false; for (const v of each(x)) { if (!on && truth(call(f, [v]))) continue; on = true; yield v } }
function* rep(x: any, n: number) { for (let i = 0; i < n; i++) yield x }
function* batch(x: any, n: number) { let b: any[] = []; for (const v of each(x)) { b.push(v); if (b.length === n) { yield new Tup(b); b = [] } } if (b.length) yield new Tup(b) }
function* combosR(a: any[], k: number, from = 0, cur: any[] = []): Generator<any> { if (cur.length === k) { yield new Tup(cur.slice()); return } for (let i = from; i < a.length; i++) { cur.push(a[i]); yield* combosR(a, k, i, cur); cur.pop() } }
const itertools = {
  chain: new Type('chain', xs => asIter(chain(xs), 'chain')), count: N('count', ([a, s]) => asIter(countUp(a ?? 0, s ?? 1), 'count')), cycle: N('cycle', ([x]) => asIter(cyc(x), 'cycle')),
  islice: N('islice', ([x, a, b, s]) => asIter(islice(iterate(x), b === undefined ? 0 : a ?? 0, (b === undefined ? a : b) ?? Infinity, s ?? 1), 'islice')),
  combinations: N('combinations', ([x, k]) => asIter(combos(toArray(x), k), 'combinations')), permutations: N('permutations', ([x, k]) => { const a = toArray(x); return asIter(perms(a, k ?? a.length), 'permutations') }),
  product: N('product', (xs, kw) => { const ls = xs.map(toArray), n = kwv(kw, 'repeat', 1); return asIter(prod(Array.from({ length: n }, () => ls).flat()), 'product') }), accumulate: N('accumulate', ([x, f], kw) => asIter(accum(x, f, kwv(kw, 'initial', undefined)), 'accumulate')),
  groupby: N('groupby', ([x, f], kw) => asIter(groups(x, f ?? kwv(kw, 'key', null)), 'groupby')), pairwise: N('pairwise', ([x]) => asIter(pairw(x), 'pairwise')), repeat: N('repeat', ([x, n], kw) => asIter(rep(x, n ?? kwv(kw, 'times', Infinity)), 'repeat')),
  zip_longest: N('zip_longest', (xs, kw) => asIter(longest(xs, kwv(kw, 'fillvalue', null)), 'zip_longest')), takewhile: N('takewhile', ([f, x]) => asIter(takeW(f, x), 'takewhile')), dropwhile: N('dropwhile', ([f, x]) => asIter(dropW(f, x), 'dropwhile')), filterfalse: N('filterfalse', ([f, x]) => asIter((function* () { for (const v of each(x)) if (!truth(f === null ? v : call(f, [v]))) yield v })(), 'filterfalse')),
  starmap: N('starmap', ([f, x]) => asIter((function* () { for (const v of each(x)) yield call(f, toArray(v)) })(), 'starmap')), compress: N('compress', ([x, s]) => asIter((function* () { const it = iterate(s); for (const v of each(x)) { const k = it.next(); if (k.done) return; if (truth(k.value)) yield v } })(), 'compress')), batched: N('batched', ([x, n]) => asIter(batch(x, n), 'batched')),
  combinations_with_replacement: N('combinations_with_replacement', ([x, k]) => asIter(combosR(toArray(x), k), 'combinations_with_replacement')), tee: N('tee', ([x, n]) => { const a = toArray(x); return new Tup(Array.from({ length: n ?? 2 }, () => asIter(a[Symbol.iterator](), 'tee'))) }),
}
const cached = (f: any, max: number | null) => {
  const m = new Map<any, any>()
  let hits = 0, misses = 0
  const g: any = N(f.name ?? 'cached', (a, kw) => { const k = key(new Tup(kw?.size ? [...a, new Tup([...kw].flat())] : a)); if (m.has(k)) { hits++; const v = m.get(k); if (max !== null) { m.delete(k); m.set(k, v) } return v } misses++; const v = (hooks as any).callKw(f, a, kw); m.set(k, v); if (max !== null && m.size > max) m.delete(m.keys().next().value); return v })
  g.attrs = { __wrapped__: f, __doc__: f.doc ?? null, cache_info: N('cache_info', () => { const t = new Tup([hits, misses, max, m.size]); t.names = ['hits', 'misses', 'maxsize', 'currsize']; t.tname = 'CacheInfo'; return t }), cache_clear: N('cache_clear', () => { m.clear(); hits = misses = 0; return null }) }
  return g
}
const functools = {
  lru_cache: N('lru_cache', ([f], kw) => { if (f !== undefined && f !== null && !isInt(f)) return cached(f, 128); const max = f ?? kwv(kw, 'maxsize', 128); return N('decorator', ([g]) => cached(g, max)) }), cache: N('cache', ([f]) => cached(f, null)),
  reduce: N('reduce', ([f, x, i], kw) => { i ??= kwv(kw, 'initial', undefined); const a = toArray(x); if (i !== undefined) a.unshift(i); if (!a.length) raise('TypeError', 'reduce() of empty iterable with no initial value'); return a.reduce((p, q) => call(f, [p, q])) }),
  partial: N('partial', ([f, ...a], kw) => N('partial', (b, k2) => (hooks as any).callKw(f, [...a, ...b], new Map([...(kw ?? []), ...(k2 ?? [])])))), wraps: N('wraps', ([f]) => N('wraps', ([g]) => { g.name = f.name ?? g.name; g.doc = f.doc ?? null; (g.attrs ??= {}).__wrapped__ = f; return g })),
  total_ordering: N('total_ordering', ([c]) => { const has = (n: string) => c.d.has(n), op = ['__lt__', '__gt__', '__le__', '__ge__'].find(has) ?? raise('ValueError', 'must define at least one ordering operation: < > <= >='), f = (a: any, b: any) => truth(call(find(c, op), [a, b])), less = (a: any, b: any): boolean => (op === '__lt__' ? f(a, b) : op === '__gt__' ? f(b, a) : op === '__le__' ? f(a, b) && !eq(a, b) : f(b, a) && !eq(a, b)); const add = (n: string, g: (a: any, b: any) => boolean) => { if (!has(n)) c.d.set(n, N(n, ([a, b]) => g(a, b))) }; add('__lt__', less); add('__gt__', (a, b) => !less(a, b) && !eq(a, b)); add('__le__', (a, b) => less(a, b) || eq(a, b)); add('__ge__', (a, b) => !less(a, b)); return c }),
  cached_property: N('cached_property', ([f]) => { const c = new PyClass('cached_property', []), o = new Obj(c); c.d.set('__get__', N('get', ([, self]) => { if (self === null) return o; const v = call(f, [self]); self.d.set(f.name, v); return v })); return o }),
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
  if (v instanceof Obj && v.cls.members) return v
  if (v instanceof Obj && special(v, '__deepcopy__')) return keep(call(special(v, '__deepcopy__'), [v, dictOf()]))
  if (v instanceof Obj) { const o = keep(new Obj(v.cls)); for (const [k, x] of v.d) o.d.set(k, deepcopy(x, memo)); return o }
  return v
}
const shallow = (v: any) => { if (special(v, '__copy__')) return call(special(v, '__copy__'), [v]); if (v instanceof Deque) return new Deque(v.a.slice(), v.max); if (Array.isArray(v)) return v.slice(); if (v instanceof Dict) { const d = dictOf([...v.m.values()].map(e => [e[0], e[1]]), v.kind); d.def = v.def; return d } if (v instanceof PySet) { const s = new PySet(); for (const [k, x] of v.m) s.m.set(k, x); return s } if (v instanceof Obj) { const o = new Obj(v.cls); for (const [k, x] of v.d) o.d.set(k, x); return o } return v }
const dataclass = (c: PyClass, kw?: Map<string, any>) => {
  const own = (c as any).ann as { name: string; def: any }[] | undefined, base = c.bases.flatMap(b => b.data ?? [])
  const fields = [...base.filter(f => !own?.some(o => o.name === f.name)), ...(own ?? [])]
  c.data = fields
  const bad = own?.find(f => Array.isArray(f.def) || f.def instanceof Dict || f.def instanceof PySet)
  if (bad) raise('ValueError', `mutable default ${repr(classOf(bad.def))} for field ${bad.name} is not allowed: use default_factory`)
  let seen = ''
  for (const f of fields) { if (f.def !== undefined && !(f.def instanceof FieldDef && f.def.def === undefined && !f.def.factory)) seen ||= f.name; else if (seen) raise('TypeError', `non-default argument '${f.name}' follows default argument '${seen}'`) }
  if (truth(kwv(kw, 'eq', true)) === false) (c as any).noEq = true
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
class FieldDef { constructor(public def: any, public factory: any, public show = true, public cmp = true) {} }
const asdict = (v: any): any => (v instanceof Obj && v.cls.data ? dictOf(v.cls.data.map(f => [f.name, asdict(v.d.get(f.name))])) : Array.isArray(v) ? v.map(asdict) : v instanceof Dict ? dictOf([...v.m.values()].map(e => [e[0], asdict(e[1])])) : v)

// ---------------------------------------------------------------- the world of one run: clock, files, start value for random
interface Here { slept: number; start: number; entropy?: number; files: Dict; modules: Map<string, Module> }
const world: Here = { slept: 0, start: 0, files: new Dict(), modules: new Map() }
export function startWorld(w: { files?: Record<string, string>; entropy?: number; now?: number }) { world.slept = 0; world.start = w.now ?? Date.now() / 1000; world.entropy = w.entropy; world.files = dictOf(Object.entries(w.files ?? {})) }
/** The clock moves with the steps of the program, so sleep(2) takes two seconds of the program and none of yours. */
const ran = () => state.ops * 1e-7 + world.slept
const now = () => world.start + ran()

const same = N('same', ([x]) => x)
const typed = new PyClass('TypedDict', [])
typed.base = 'dict'; (typed as any).make = TYPES.dict
const enumBase = (n: string, base = '') => { const c = new PyClass(n, []); c.members = []; c.base = base; return c }
const TESTS: Record<string, (v: any) => boolean> = {
  Iterable: v => v instanceof Iter || (typeof v === 'object' && v !== null && !(v instanceof Obj) && !(v instanceof F)) || typeof v === 'string' || !!special(v, '__iter__'), Iterator: v => v instanceof Iter || !!special(v, '__next__'), Generator: v => v instanceof Iter && v.name === 'generator',
  Sequence: v => typeof v === 'string' || Array.isArray(v) || v instanceof Tup || v instanceof Range || v instanceof Bytes, MutableSequence: v => Array.isArray(v), Mapping: v => v instanceof Dict, MutableMapping: v => v instanceof Dict, Set: v => v instanceof PySet, Callable: v => truth(FUNCS.callable.fn([v])), Hashable: v => { try { key(v); return true } catch { return false } }, Sized: v => { try { len(v); return true } catch { return false } }, Container: v => { try { contains(v, null); return true } catch { return false } },
  Collection: v => { try { len(v); return true } catch { return false } },
}
const hints = Object.fromEntries('Any Callable Optional Iterable Iterator Generator Union List Dict Set Tuple FrozenSet Type Sequence MutableSequence Mapping MutableMapping Hashable Sized Container Collection Literal Final ClassVar Self Annotated NoReturn Never LiteralString Concatenate TypeAlias Counter Deque DefaultDict OrderedDict IO TextIO SupportsInt SupportsFloat'.split(' ').map(n => { const t: any = new Type(n, () => null); t.test = TESTS[n]; return [n, t] }))
const cmpN = (n: string, dunder: string) => [n, N(n, ([a, b]) => call((hooks as any).op, [dunder, a, b]))]
const ops: Record<string, any> = Object.fromEntries([...Object.entries({ add: '+', sub: '-', mul: '*', truediv: '/', floordiv: '//', mod: '%', pow: '**', and_: '&', or_: '|', xor: '^', lshift: '<<', rshift: '>>', matmul: '@', eq: '==', ne: '!=', lt: '<', le: '<=', gt: '>', ge: '>=', is_: 'is', is_not: 'is not' }).map(([n, o]) => cmpN(n, o)), ['neg', N('neg', ([a]) => call((hooks as any).op, ['-', 0, a]))], ['not_', N('not_', ([a]) => !truth(a))], ['truth', N('truth', ([a]) => truth(a))], ['abs', FUNCS.abs], ['contains', N('contains', ([a, b]) => contains(a, b))], ['concat', N('concat', ([a, b]) => add(a, b))], ['getitem', N('getitem', ([a, b]) => getItem(a, b))], ['setitem', N('setitem', ([a, b, c]) => { setItem(a, b, c); return null })], ['delitem', N('delitem', ([a, b]) => { delItem(a, b); return null })]])

// ---------------------------------------------------------------- re: Python patterns, matched by the browser
/** Rewrites a Python pattern for JavaScript: named groups, \A \Z $, and \w that knows all letters. */
function toJs(p: string, flags: number): string {
  let out = '', cls = false
  const W = '\\p{L}\\p{N}_'
  for (let i = 0; i < p.length; i++) {
    const c = p[i], n = p[i + 1]
    if (c === '\\') {
      if (n === undefined) throw err('RegexError', `bad escape (end of pattern) at position ${i}`)
      i++
      if (n === 'w') out += cls ? W : `[${W}]`
      else if (n === 'W' && !cls) out += `[^${W}]`
      else if (n === 'd') out += cls ? '\\p{Nd}' : '\\p{Nd}'
      else if (n === 'b' && !cls) out += `(?:(?<=[${W}])(?![${W}])|(?<![${W}])(?=[${W}]))`
      else if (n === 'B' && !cls) out += `(?:(?<=[${W}])(?=[${W}])|(?<![${W}])(?![${W}]))`
      else if (n === 'A') out += '(?<![\\s\\S])'
      else if (n === 'Z') out += '(?![\\s\\S])'
      else if (n === 'a') out += '\\x07'
      else if (/[A-Za-z0-9]/.test(n)) out += '\\' + n
      else out += /[\^$\\.*+?()[\]{}|/-]/.test(n) ? (n === '-' && !cls ? '-' : '\\' + n) : n
      if (cls && /[wdsDSW]/.test(n) && p[i + 1] === '-' && p[i + 2] !== ']') { out += '\\-'; i++ }
      continue
    }
    if (cls) { if (c === ']') { cls = false; out += c } else if (c === '[') out += '\\['; else if (c === '-' && (p[i + 1] === '\\' && /[wds]/i.test(p[i + 2] ?? '') || p[i + 1] === ']')) out += '\\-'; else out += c; continue }
    if (c === '[') { cls = true; out += '['; if (p[i + 1] === '^') { out += '^'; i++ } if (p[i + 1] === ']') { out += '\\]'; i++ } continue }
    if (c === '(' && n === '?' && p[i + 2] === 'P') { if (p[i + 3] === '<') { out += '(?<'; i += 3; continue } if (p[i + 3] === '=') { const e = p.indexOf(')', i); out += `\\k<${p.slice(i + 4, e)}>`; i = e; continue } }
    if (c === '(' && n === '?' && p[i + 2] === '#') { i = p.indexOf(')', i); continue }
    if (c === '$' && !(flags & 8)) { out += '(?=\\n?(?![\\s\\S]))'; continue }
    if (flags & 64) { if (/\s/.test(c)) continue; if (c === '#') { const e = p.indexOf('\n', i); i = e < 0 ? p.length : e; continue } }
    if (c === '{' && !/^\{\d*,?\d*\}/.test(p.slice(i))) { out += '\\{'; continue }
    if (c === '{' && /^\{,\d+\}/.test(p.slice(i))) { out += '{0'; continue }
    if (c === '}' && !/\{\d*,?\d*$/.test(out)) { out += '\\}'; continue }
    if (c === ']') { out += '\\]'; continue }
    out += c
  }
  return out
}
function reModule(): Record<string, any> {
  EXC.RegexError = new PyClass('PatternError', [EXC.Exception]); (EXC.RegexError as any).module = 're'
  const P = new PyClass('Pattern', []), M = new PyClass('Match', [])
  ;(P as any).module = (M as any).module = 're'
  const compile = (p: any, fl: any = 0): Obj => {
    if (p instanceof Obj && p.cls === P) return p
    if (typeof p !== 'string') return raise('TypeError', 'first argument must be string or compiled pattern')
    let flags = Number(fl ?? 0), body = p
    const inline = /^\(\?([imsx]+)\)/.exec(p)
    if (inline) { body = p.slice(inline[0].length); for (const c of inline[1]) flags |= { i: 2, m: 8, s: 16, x: 64 }[c]! }
    const o = new Obj(P), js = toJs(body, flags), f = `du${flags & 2 ? 'i' : ''}${flags & 8 ? 'm' : ''}${flags & 16 ? 's' : ''}`
    try { (o as any).js = { g: new RegExp(js, f + 'g'), y: new RegExp(js, f + 'y'), full: new RegExp(`(?:${js})(?![\\s\\S])`, f + 'y') } } catch (e) { if (e instanceof PyErr) throw e; throw err('RegexError', `this pattern cannot be read: ${p}`) }
    o.d.set('pattern', p); o.d.set('flags', flags)
    return o
  }
  const at = (s: string, i: number) => (len(s) === s.length ? i : Array.from(s.slice(0, i)).length)
  const wrap = (m: RegExpExecArray | null, s: string, o: Obj): any => { if (!m) return null; const x = new Obj(M); (x as any).m = m; x.d.set('string', s); x.d.set('re', o); return x }
  const run = (o: Obj, kind: 'g' | 'y' | 'full', s: any, from = 0) => { if (typeof s !== 'string') raise('TypeError', `expected string or bytes-like object, got '${typeName(s)}'`); const r: RegExp = (o as any).js[kind]; r.lastIndex = from; return r.exec(s) }
  function* all(o: Obj, s: string): Generator<RegExpExecArray> { let i = 0; while (i <= s.length) { const m = run(o, 'g', s, i); if (!m) return; yield m; i = m[0] ? m.index + m[0].length : m.index + (s.codePointAt(m.index)! > 0xffff ? 2 : 1) } }
  const pick = (m: RegExpExecArray, g: any): any => { if (typeof g === 'string' ? !(m.groups && g in m.groups) : g < 0 || g >= m.length) raise('IndexError', 'no such group'); return (typeof g === 'string' ? m.groups![g] : m[g]) ?? null }
  const span = (m: any, g: any) => (typeof g === 'string' ? m.indices.groups[g] : m.indices[g]) ?? null
  const replace = (o: Obj, r: any, s: string, max: number): [string, number] => {
    let out = '', i = 0, n = 0
    for (const m of all(o, s)) {
      if (max && n >= max) break
      out += s.slice(i, m.index) + (typeof r === 'string' ? r.replace(/\\(?:g<(\w+)>|(\d{1,2})|([\s\S]))/g, (a, name, d, c) => (name !== undefined ? pick(m, /^\d+$/.test(name) ? +name : name) ?? '' : d !== undefined ? pick(m, +d) ?? '' : ({ n: '\n', t: '\t', r: '\r', '\\': '\\' } as any)[c] ?? a)) : str(call(r, [wrap(m, s, o)])))
      i = m.index + m[0].length; n++
    }
    return [out + s.slice(i), n]
  }
  const cuts = (o: Obj, s: string, max: number) => { const out: any[] = []; let i = 0, n = 0; for (const m of all(o, s)) { if (max && n >= max) break; out.push(s.slice(i, m.index), ...m.slice(1).map(x => x ?? null)); i = m.index + m[0].length; n++ } out.push(s.slice(i)); return out }
  const find1 = (o: Obj, s: string) => [...all(o, s)].map(m => (m.length === 1 ? m[0] : m.length === 2 ? m[1] ?? '' : new Tup(m.slice(1).map(x => x ?? ''))))
  const F2: Record<string, (o: Obj, a: any[], kw?: Map<string, any>) => any> = {
    search: (o, [s]) => wrap(run(o, 'g', s), s, o), match: (o, [s]) => wrap(run(o, 'y', s), s, o), fullmatch: (o, [s]) => wrap(run(o, 'full', s), s, o),
    findall: (o, [s]) => find1(o, s), finditer: (o, [s]) => asIter((function* () { for (const m of all(o, s)) yield wrap(m, s, o) })(), 'callable_iterator'),
    sub: (o, [r, s, n], kw) => replace(o, r, s, n ?? kwv(kw, 'count', 0))[0], subn: (o, [r, s, n], kw) => new Tup(replace(o, r, s, n ?? kwv(kw, 'count', 0))), split: (o, [s, n], kw) => cuts(o, s, n ?? kwv(kw, 'maxsplit', 0)),
  }
  const many = new Set(['sub', 'subn'])
  for (const n in F2) P.d.set(n, N(n, ([o, ...a], kw) => F2[n](o, a, kw)))
  P.d.set('__repr__', N('repr', ([o]) => `re.compile(${repr(o.d.get('pattern'))}${o.d.get('flags') & 2 ? ', re.IGNORECASE' : ''})`))
  const G: Record<string, (m: any, a: any[], o: Obj) => any> = {
    group: (m, a) => (a.length < 2 ? pick(m, a[0] ?? 0) : new Tup(a.map(g => pick(m, g)))), groups: (m, [d]) => new Tup(m.slice(1).map((x: any) => x ?? d ?? null)), groupdict: (m, [d]) => dictOf(Object.entries(m.groups ?? {}).map(([k, v]) => [k, v ?? d ?? null])),
    start: (m, [g], o) => (span(m, g ?? 0) ? at(o.d.get('string'), span(m, g ?? 0)[0]) : -1), end: (m, [g], o) => (span(m, g ?? 0) ? at(o.d.get('string'), span(m, g ?? 0)[1]) : -1), span: (m, a, o) => new Tup([G.start(m, a, o), G.end(m, a, o)]), __getitem__: (m, [g]) => pick(m, g),
    __repr__: (m, _, o) => `<re.Match object; span=${repr(G.span(m, [], o))}, match=${repr(m[0])}>`,
  }
  for (const n in G) M.d.set(n, N(n, ([o, ...a]) => G[n](o.m, a, o)))
  const flags = { I: 2, IGNORECASE: 2, M: 8, MULTILINE: 8, S: 16, DOTALL: 16, X: 64, VERBOSE: 64, A: 0, ASCII: 0, U: 0, UNICODE: 0 }
  return { ...flags, error: EXC.RegexError, PatternError: EXC.RegexError, Pattern: P, Match: M, compile: N('compile', ([p, f], kw) => compile(p, f ?? kwv(kw, 'flags', 0))), escape: N('escape', ([s]) => s.replace(/[\s#$&()*+\-.?[\\\]^{|}~]/g, (c: string) => '\\' + c)), purge: N('purge', () => null),
    ...Object.fromEntries(Object.keys(F2).map(n => [n, N(n, ([p, ...a], kw) => { const k = many.has(n) ? 3 : n === 'split' ? 2 : 1; return F2[n](compile(p, a[k] ?? kwv(kw, 'flags', 0)), a.slice(0, k), kw) })])) }
}
const FIXED: Record<string, Record<string, any>> = {
  math, heapq, collections, itertools, functools,
  bisect: { bisect_left: bis(true), bisect_right: bis(false), bisect: bis(false), insort: ins('insort', false), insort_right: ins('insort_right', false), insort_left: ins('insort_left', true) },
  hashlib: { sha256: sha }, hmac: { new: N('new', ([k, m]) => digest(hmac(bytesOf(k), bytesOf(m)), 'hmac')), compare_digest: N('compare_digest', ([a, b]) => eq(a, b)) }, zlib: { crc32: N('crc32', ([b]) => crc(bytesOf(b))) },
  json: { dumps: N('dumps', ([v], kw) => { const s = kwv(kw, 'separators', null), ind = kwv(kw, 'indent', null); return dumps(v, truth(kwv(kw, 'sort_keys', false)), s ? s.a : [ind === null ? ', ' : ',', ': '], ind) }), loads: N('loads', ([s]) => (typeof s === 'string' ? loads(s) : raise('TypeError', `the JSON object must be str, bytes or bytearray, not ${typeName(s)}`))), dump: N('dump', ([v, f], kw) => { const ind = kwv(kw, 'indent', null); call((hooks as any).attr(f, 'write'), [dumps(v, truth(kwv(kw, 'sort_keys', false)), [ind === null ? ', ' : ',', ': '], ind)]); return null }), load: N('load', ([f]) => loads(call((hooks as any).attr(f, 'read'), []))), JSONDecodeError: EXC.JSONDecodeError },
  copy: { deepcopy: N('deepcopy', ([v]) => deepcopy(v)), copy: N('copy', ([v]) => shallow(v)) },
  dataclasses: { dataclass: N('dataclass', ([c], kw) => (c instanceof PyClass ? dataclass(c, kw) : N('dataclass', ([k]) => dataclass(k, kw)))), field: N('field', (_, kw) => new FieldDef(kwv(kw, 'default', undefined), kwv(kw, 'default_factory', undefined), truth(kwv(kw, 'repr', true)), truth(kwv(kw, 'compare', true)))), asdict: N('asdict', ([o]) => asdict(o)), astuple: N('astuple', ([o]) => new Tup(o.cls.data.map((f: any) => o.d.get(f.name)))), fields: N('fields', ([o]) => new Tup((o.cls ?? o).data.map((f: any) => new Module('Field', { name: f.name })))), FrozenInstanceError: EXC.FrozenInstanceError, is_dataclass: N('is_dataclass', ([o]) => !!(o?.cls ?? o)?.data), replace: N('replace', ([o], kw) => { const n = shallow(o); kw?.forEach((v, k) => n.d.set(k, v)); return n }) },
  abc: { ABC: new PyClass('ABC', []), ABCMeta: new Type('ABCMeta', () => null), abstractmethod: N('abstractmethod', ([f]) => { if (f && typeof f === 'object') f.abstract = true; return f }) },
  typing: { ...hints, Generic: new PyClass('Generic', []), Protocol: new PyClass('Protocol', []), NamedTuple: new PyClass('NamedTuple', []), TypedDict: typed, TypeVar: N('TypeVar', ([n]) => new Type(n, () => null)), ParamSpec: N('ParamSpec', ([n]) => new Type(n, () => null)), NewType: N('NewType', ([n]) => new Type(n, ([x]) => x)), cast: N('cast', ([, x]) => x), overload: same, final: same, runtime_checkable: same, override: same, TYPE_CHECKING: false },
  'collections.abc': hints,
  enum: { Enum: enumBase('Enum'), IntEnum: enumBase('IntEnum', 'int'), StrEnum: enumBase('StrEnum', 'str'), auto: N('auto', () => new Module('auto', {})), unique: same },
  string: { ascii_lowercase: 'abcdefghijklmnopqrstuvwxyz', ascii_uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ascii_letters: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', hexdigits: '0123456789abcdefABCDEF', octdigits: '01234567', punctuation: '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~', whitespace: ' \t\n\r\v\f', printable: '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~ \t\n\r\v\f', capwords: N('capwords', ([s]) => s.split(/\s+/).filter(Boolean).map((w: string) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ')) },
  sys: { maxsize: 9223372036854775807n, argv: ['program.py'], version: '3.13 (in the browser)', platform: 'browser', float_info: new Module('float_info', { max: new F(Number.MAX_VALUE), min: new F(2.2250738585072014e-308), epsilon: new F(Number.EPSILON) }), version_info: new Tup([3, 13, 0]), exit: N('exit', a => { throw err('SystemExit', ...a) }), setrecursionlimit: N('setrecursionlimit', ([n]) => { state.depth = Math.max(5, asInt(n) - 1); return null }), getrecursionlimit: N('getrecursionlimit', () => state.depth + 1), set_int_max_str_digits: N('set_int_max_str_digits', () => null), getsizeof: N('getsizeof', () => raise('NotImplementedError', 'memory sizes differ per computer, so they are not simulated')) },
  operator: { ...ops, itemgetter: N('itemgetter', ks => N('get', ([o]) => (ks.length === 1 ? getItem(o, ks[0]) : new Tup(ks.map(k => getItem(o, k)))))), attrgetter: N('attrgetter', ns => { const one = (o: any, n: string) => n.split('.').reduce((x, p) => (hooks as any).attr(x, p), o); return N('get', ([o]) => (ns.length === 1 ? one(o, ns[0]) : new Tup(ns.map(n => one(o, n))))) }), methodcaller: N('methodcaller', ([n, ...a], kw) => N('get', ([o]) => (hooks as any).callKw((hooks as any).attr(o, n), a, kw))) },
  time: { time: N('time', () => new F(now())), perf_counter: N('perf_counter', () => new F(ran())), monotonic: N('monotonic', () => new F(ran())), process_time: N('process_time', () => new F(ran())), time_ns: N('time_ns', () => norm(BigInt(Math.round(now() * 1e6)) * 1000n)), perf_counter_ns: N('perf_counter_ns', () => Math.round(ran() * 1e9)), sleep: N('sleep', ([s]) => { if (num(s) < 0) raise('ValueError', 'sleep length must be non-negative'); world.slept += num(s); return null }), strftime: N('strftime', ([f]) => { const d = loadModule('datetime', world.modules).d.datetime; return call((hooks as any).attr(call((hooks as any).attr(d, 'now'), []), 'strftime'), [f]) }) },
  re: reModule(),
}
export function loadModule(name: string, cache: Map<string, Module>): Module {
  let m = cache.get(name)
  if (!m) {
    const d = name === 'random' ? randomModule() : Object.hasOwn(FIXED, name) ? { ...FIXED[name] } : Object.hasOwn(LIB, name) ? (hooks as any).lib(LIB[name].trim(), name, cache, { _fs: world.files, _now: N('_now', () => new F(now())) }) : null
    world.modules = cache
    if (!d) return raise('ModuleNotFoundError', ['os', 'asyncio', 'threading', 'multiprocessing', 'subprocess', 'socket', 'pathlib', 'requests', 'numpy', 'pandas'].includes(name.split('.')[0]) ? `'${name}' needs a real computer. It is not available in this Python.` : `No module named '${name}' here. Available: ${[...Object.keys(FIXED), ...Object.keys(LIB).filter(n => n[0] !== '_'), 'random'].sort().join(', ')}`)
    cache.set(name, (m = new Module(name, d)))
  }
  return m
}
export { classOf, err, PyErr, repr, str, Static, EXC }
