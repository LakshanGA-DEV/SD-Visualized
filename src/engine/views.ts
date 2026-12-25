// Turns Python values into pictures. Each "#@" line of a lesson becomes one view.
import { toArray } from '../py/builtins'
import { PyFn, type Lookup, type Program } from '../py/interp'
import { Bound, Deque, Dict, F, identity, isNum, Module, Native, num, Obj, PyClass, PySet, repr, special, Tup, Type, str as text, setItems } from '../py/values'
import { splitTop, type ViewSpec } from './source'
import type { Panel, Ptr, Tone, TreePanel } from './types'

// ---------------------------------------------------------------- short text
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const LABELS = ['key', 'val', 'value', 'v', 'name', 'ch', 'data', 'keys', 'id']
/** A value as short text. Long containers are cut without building the whole string first. */
export function short(v: any, n = 60): string {
  if (typeof v === 'string') return cut(repr(v.length > n * 2 ? v.slice(0, n * 2) : v), n)
  if (v instanceof F) { const s = repr(v); return s.length > 10 && Number.isFinite(v.f) && !s.includes('e') ? String(+v.f.toFixed(4)) : s }
  const join = (items: any[], a: string, b: string, f: (x: any) => string = x => short(x, n)) => { let s = a; for (let i = 0; i < items.length; i++) { const t = f(items[i]); if (s.length + t.length > n - 2) return `${s}${i ? ', ' : ''}…${b}`; s += (i ? ', ' : '') + t } return s + b }
  if (Array.isArray(v)) return join(v, '[', ']')
  if (v instanceof Tup) return v.names ? cut(repr(v), n) : v.a.length === 1 ? `(${short(v.a[0], n)},)` : join(v.a, '(', ')')
  if (v instanceof Deque) return join(v.a, 'deque[', ']')
  if (v instanceof PySet) return v.m.size ? join([...v.m.values()], '{', '}') : 'set()'
  if (v instanceof Dict) return join([...v.m.values()], '{', '}', ([k, x]) => `${short(k, n)}: ${short(x, n)}`)
  if (v instanceof Obj && !special(v, '__repr__') && !special(v, '__str__') && !v.cls.data) { const l = LABELS.find(k => v.d.has(k)); return l ? cut(`${v.cls.name}(${short(v.d.get(l), n)})`, n) : v.d.has('args') ? cut(`${v.cls.name}: ${text(v)}`, n) : v.cls.name }
  return cut(repr(v), n)
}
/** Like short(), but text appears without quotes, as inside a box of a picture. */
export const plain = (v: any, n = 14): string => (v === null || v === undefined ? '' : typeof v === 'string' ? cut(v === ' ' ? '␣' : v, n) : v instanceof Tup && !v.names ? cut(v.a.map(x => plain(x, n)).join(', '), n) : Array.isArray(v) ? cut(v.map(x => plain(x, n)).join(', '), n) : short(v, n))
const hiddenValue = (v: any) => v instanceof PyFn || v instanceof PyClass || v instanceof Module || v instanceof Native || v instanceof Type || v instanceof Bound
export function variables(vars: Map<string, any>): [string, string][] {
  const out: [string, string][] = []
  vars.forEach((v, k) => { if (!k.startsWith('_') && !hiddenValue(v) && out.length < 16) out.push([k, k === 'self' ? short(v, 40) : short(v)]) })
  return out
}

// ---------------------------------------------------------------- views
export interface View { build: () => Panel | null }
export interface Active { nodes: Map<string, Tone>; edges: { a: string; b: string; tone: Tone }[] }
export interface CallNode { id: number; parent: number; name: string; args: Map<string, any>; ret: string | null; open: boolean }
export interface Context { program: Program; look: Lookup; active: () => Active; calls: CallNode[] }

const NODE_LIMIT = 90
export function makeView(spec: ViewSpec, ctx: Context): View {
  const { program, look } = ctx, o = spec.opts
  const watch = (src: string | undefined) => { if (!src) return () => undefined; const f = program.watch(src, look); return () => { try { return f() } catch { return undefined } } }
  const named = (src: string | undefined) => splitTop(src ?? '', ',').map(s => { const m = /^([^:,"'[\]{}]+):(?!=)(.+)$/.exec(s); return { label: m ? m[1].trim() : s, get: watch(m ? m[2] : s) } })
  const title = (o.title ?? spec.main).replace(/^["']|["']$/g, '')
  const main = spec.kind === 'system' || spec.kind === 'calltree' || spec.kind === 'stat' || spec.kind === 'bits' ? () => null : watch(spec.main)
  const ats = named(o.at), tones = (['done', 'bad', 'mark', 'a', 'b', 'c', 'd'] as const).filter(k => o[k]).map(k => ({ tone: (k === 'mark' ? 'cur' : k) as Tone, get: watch(o[k]) }))
  const list = (v: any): any[] => { if (v === undefined || v === null) return []; try { return toArray(v) } catch { return [v] } }
  const toned = () => tones.map(t => ({ tone: t.tone, v: t.get() })).filter(t => t.v !== undefined && t.v !== null)
  const labelOf = (v: any) => plain(v, 24)

  switch (spec.kind) {
    case 'array': case 'bars': case 'queue': case 'stack': {
      const range = splitTop(o.range ?? '', ',').map(watch), cells = o.max ? +o.max : 48, notes = watch(o.note)
      return { build: () => {
        const v = main()
        if (v === undefined || v === null) return null
        const all = list(v), n = Math.min(all.length, cells), marks = toned(), [lo, hi] = range.map(f => f())
        const toneAt = (i: number): Tone | undefined => {
          for (const m of marks) if (typeof m.v === 'number' ? (m.tone === 'done' ? i < m.v : i === m.v) : list(m.v).includes(i)) return m.tone
          return typeof lo === 'number' && typeof hi === 'number' && (i < lo || i > hi) ? 'dim' : undefined
        }
        const ptrs: Ptr[] = ats.map(a => ({ label: /^[\w ]+$/.test(a.label) ? a.label : '', i: a.get() })).filter(p => typeof p.i === 'number' && p.i >= -1 && p.i <= n)
        const note = notes()
        return { kind: spec.kind as 'array', title, hidden: all.length - n, ptrs, cells: all.slice(0, n).map((x, i) => ({ t: plain(x, 10), ...(isNum(x) ? { v: num(x) } : {}), tone: toneAt(i) })), ...(note === undefined ? {} : { note: plain(note, 60) }) }
      } }
    }
    case 'grid': {
      const rows = watch(o.rows), cols = watch(o.cols)
      return { build: () => {
        const v = main()
        if (v === undefined || v === null) return null
        const m = list(v).slice(0, 24).map(r => (typeof r === 'string' ? Array.from(r) : list(r)).slice(0, 24)), marks = toned(), at = ats.map(a => a.get()).filter(p => p instanceof Tup).map(p => `${p.a[0]},${p.a[1]}`)
        const sets = marks.map(k => ({ tone: k.tone, set: new Set((k.v instanceof Tup && k.v.a.length === 2 && isNum(k.v.a[0]) ? [k.v] : list(k.v)).map(p => (p instanceof Tup ? `${p.a[0]},${p.a[1]}` : ''))) }))
        const names = (f: () => any, n: number) => { const x = f(), l = x === undefined ? null : typeof x === 'string' ? Array.from(x) : list(x); return Array.from({ length: n }, (_, i) => (l ? plain(l[i] ?? '', 8) : String(i))) }
        return { kind: 'grid', title, rows: names(rows, m.length), cols: names(cols, Math.max(0, ...m.map(r => r.length))), cells: m.map((r, i) => r.map((x, j) => ({ t: x === null ? '·' : plain(x, 8), tone: at.includes(`${i},${j}`) ? 'cur' as const : sets.find(s => s.set.has(`${i},${j}`))?.tone }))) }
      } }
    }
    case 'map': return { build: () => {
      const v = main()
      if (v === undefined || v === null) return null
      const e: [any, any][] = v instanceof Dict ? [...v.m.values()] : v instanceof PySet ? setItems(v).map(x => [x, '']) : v instanceof Obj ? [...v.d.entries()] : list(v).map((x, i) => [i, x])
      const at = ats.map(a => a.get()).filter(x => x !== undefined && x !== null).map(labelOf), marks = toned().map(m => ({ tone: m.tone, set: (typeof m.v === 'string' ? [m.v] : list(m.v)).map(labelOf) }))
      return { kind: 'map', title, hidden: Math.max(0, e.length - 24), entries: e.slice(0, 24).map(([k, x]) => { const l = labelOf(k); return { k: l, v: plain(x, 30), tone: at.includes(l) ? 'cur' : marks.find(m => m.set.includes(l))?.tone } }) }
    } }
    case 'buckets': return { build: () => {
      const v = main()
      if (v === undefined || v === null) return null
      const at = ats.map(a => a.get())
      return { kind: 'buckets', title, rows: list(v).slice(0, 24).map((b, i) => ({ items: (b === null ? [] : Array.isArray(b) || b instanceof Deque ? list(b) : [b]).slice(0, 8).map(x => plain(x, 18)), tone: at.includes(i) ? 'cur' : undefined })) }
    } }
    case 'linked': {
      const next = o.next ?? 'next', prev = o.prev, lab = o.label
      return { build: () => {
        const head = main()
        if (head === undefined) return null
        const ids = new Map<any, number>(), order: { o: Obj; row: number }[] = []
        const walk = (n: any, row: number) => { while (n instanceof Obj && !ids.has(n) && order.length < 24) { ids.set(n, order.length); order.push({ o: n, row }); n = n.d.get(next) } }
        walk(head, 0)
        const ps = [{ label: o.head ?? 'head', v: head }, ...ats.map(a => ({ label: a.label, v: a.get() }))]
        let row = 0
        for (const p of ps) if (p.v instanceof Obj && !ids.has(p.v)) walk(p.v, ++row)
        if (o.also) for (const x of list(watch(o.also)())) if (x instanceof Obj && !ids.has(x)) walk(x, ++row)
        const marks = toned().map(m => ({ tone: m.tone, set: new Set(m.v instanceof Obj ? [m.v] : list(m.v)) }))
        return { kind: 'linked', title, doubly: !!prev, loose: ps.filter(p => p.v === null).map(p => p.label), nodes: order.map(({ o: n, row: r }, i) => ({ id: i, row: r, t: plain(n.d.get(lab ?? LABELS.find(k => n.d.has(k)) ?? ''), 12), next: ids.get(n.d.get(next)) ?? null, ...(prev ? { prev: ids.get(n.d.get(prev)) ?? null } : {}), ptrs: ps.filter(p => p.v === n).map(p => p.label), tone: marks.find(m => m.set.has(n))?.tone ?? (ps.slice(1).some(p => p.v === n) ? 'cur' : undefined) })) }
      } }
    }
    case 'tree': case 'heap': {
      const size = watch(o.size), path = watch(o.path)
      return { build: () => {
        const v = main()
        if (v === undefined || v === null) return null
        const at = ats.map(a => a.get()), marks = toned(), trail = list(path())
        if (spec.kind === 'heap') {
          const a = list(v).slice(0, 31), n = size() ?? a.length
          const nodes = a.map((x, i) => ({ id: String(i), parent: i ? String((i - 1) >> 1) : undefined, side: i % 2 ? 0 : 1, t: plain(x, 10), sub: `[${i}]`, tone: (at.includes(i) ? 'cur' : marks.find(m => list(m.v).includes(i))?.tone ?? (i >= n ? 'dim' : undefined)) as Tone | undefined }))
          return layoutTree(title, nodes, true, 0)
        }
        const nodes: RawNode[] = []
        let hidden = 0
        const binary = v instanceof Obj && v.d.has('left')
        const seen = new Set<any>()
        const add = (n: any, parent: string | undefined, side: number, edge: string | undefined) => {
          if (nodes.length >= NODE_LIMIT || seen.has(n)) { hidden++; return }
          if (typeof n === 'object' && n) seen.add(n)
          const id = typeof n === 'object' && n && !(n instanceof Tup) ? String(identity(n)) : `${parent}/${side}`
          const isObj = n instanceof Obj, isDict = n instanceof Dict
          const label = o.label ? (isObj ? n.d.get(o.label) : undefined) : isObj ? n.d.get(LABELS.find(k => n.d.has(k)) ?? '') : isDict ? '' : n instanceof Tup ? n.a[0] : n
          const end = isDict ? ['$', 'end', '*'].some(k => n.m.has(k)) : isObj && (n.d.get('end') === true || n.d.get('is_word') === true)
          const sub = o.sub && isObj ? n.d.get(o.sub) : undefined
          nodes.push({ id, parent, side, edge, t: isDict || (isObj && label === undefined) ? (edge ?? 'root') : Array.isArray(label) ? label.map(x => plain(x, 8)).join(' | ') : plain(label, 14), sub: sub === undefined || sub === null ? undefined : `${o.sub} ${plain(sub, 10)}`, tone: at.includes(n) ? 'cur' : trail.includes(n) ? 'a' : marks.find(m => list(m.v).includes(n))?.tone ?? (end ? 'done' : undefined) })
          if (binary) { (['left', 'right'] as const).forEach((k, i) => { const c = n.d.get(k); if (c instanceof Obj) add(c, id, i, undefined) }) }
          else if (isDict) [...n.m.values()].filter(([k]) => !['$', 'end', '*'].includes(k)).forEach(([k, c], i) => add(c, id, i, plain(k, 6)))
          else if (n instanceof Tup) n.a.slice(1).flatMap(x => (Array.isArray(x) ? x : [x])).forEach((c, i) => { if (c !== null) add(c, id, i, undefined) })
          else if (isObj) { const kids = n.d.get('children') ?? n.d.get('kids'); if (kids instanceof Dict) [...kids.m.values()].forEach(([k, c], i) => add(c, id, i, plain(k, 6))); else if (kids) list(kids).forEach((c, i) => add(c, id, i, undefined)) }
        }
        add(v, undefined, 0, undefined)
        return layoutTree(title, nodes, binary, hidden)
      } }
    }
    case 'calltree': return { build: () => {
      const mine = ctx.calls.filter(c => c.name === spec.main).slice(0, 64)
      if (!mine.length) return null
      const ids = new Set(mine.map(c => c.id)), last = mine.filter(c => c.open).at(-1), show = o.show ? o.show.split(',').map(s => s.trim()) : null
      const up = (id: number): number | undefined => { let p: number | undefined = id; while (p !== undefined && p >= 0 && !ids.has(p)) p = ctx.calls[p]?.parent; return p !== undefined && p >= 0 ? p : undefined }
      const nodes: RawNode[] = mine.map(c => { const p = up(c.parent); return { id: String(c.id), parent: p === undefined ? undefined : String(p), side: 0, t: cut([...c.args].filter(([k]) => (show ? show.includes(k) : k !== 'self')).map(([, x]) => (x === null ? 'None' : plain(x, 12))).join(', '), 18) || c.name, sub: c.ret === null ? undefined : `→ ${cut(c.ret, 12)}`, tone: c === last ? 'cur' : c.open ? 'a' : 'done' } })
      const roots = nodes.filter(n => !n.parent)
      return layoutTree(`${title} calls`, roots.length > 1 ? nodes.filter(n => rootOf(n, nodes) === roots[roots.length - 1].id) : nodes, false, ctx.calls.filter(c => c.name === spec.main).length - mine.length)
    } }
    case 'graph': {
      const edgeSrc = watch(o.edges), pos = watch(o.pos), sub = watch(o.sub), visited = watch(o.visited), frontier = watch(o.frontier), path = watch(o.path), tree = watch(o.tree), used = watch(o.used), directed = o.directed === '1'
      return { build: () => {
        const adj = main()
        const ids: string[] = [], edges: { a: string; b: string; w?: string; tone?: Tone }[] = [], has = (x: any) => { const l = labelOf(x); if (!ids.includes(l)) ids.push(l); return l }
        const link = (a: any, b: any, w?: any) => { const A = has(a), B = has(b); if (!edges.some(e => (e.a === A && e.b === B) || (!directed && e.a === B && e.b === A))) edges.push({ a: A, b: B, ...(w === undefined || w === null ? {} : { w: plain(w, 6) }) }) }
        if (adj instanceof Dict) { for (const [k] of adj.m.values()) has(k); for (const [k, ns] of adj.m.values()) { if (ns instanceof Dict) for (const [n, w] of ns.m.values()) link(k, n, w); else if (!isNum(ns)) for (const n of list(ns)) if (n instanceof Tup) link(k, n.a[0], n.a[1]); else link(k, n) } }
        else if (adj !== undefined && adj !== null) list(adj).forEach(has)
        const es = edgeSrc()
        if (es !== undefined) for (const e of list(es)) { const a = list(e); link(a[0], a[1], a[2]) }
        if (!ids.length) return null
        const S = (v: any) => new Set(v === undefined || v === null ? [] : (v instanceof Dict ? [...v.m.values()].map(e => e[0]) : typeof v === 'string' ? [v] : list(v)).map((x: any) => labelOf(x instanceof Tup && o.item ? x.a[+o.item] : x)))
        const at = new Set(ats.flatMap(a => { const v = a.get(); return v === undefined || v === null ? [] : [labelOf(v)] })), vis = S(visited()), fr = S(frontier()), route = list(path()).map(labelOf), subs = sub(), marks = toned().map(m => ({ tone: m.tone, set: S(m.v) }))
        const pairs = (v: any) => (v instanceof Dict ? [...v.m.values()].filter(([, p]) => p !== null).map(([c, p]) => [labelOf(p), labelOf(c)]) : list(v).map(e => list(e).slice(0, 3)).map(e => (e.length === 3 && isNum(e[0]) && !isNum(e[1]) ? [labelOf(e[1]), labelOf(e[2])] : [labelOf(e[0]), labelOf(e[1])])))
        const tint = (ps: string[][], tone: Tone) => { for (const [a, b] of ps) { const e = edges.find(x => (x.a === a && x.b === b) || (!directed && x.a === b && x.b === a)); if (e) e.tone = tone } }
        tint(pairs(tree() ?? []), 'a'); tint(pairs(used() ?? []), 'done'); tint(route.slice(1).map((b, i) => [route[i], b]), 'cur')
        const P = pos(), xy = P instanceof Dict ? (id: string) => { const e = [...P.m.values()].find(([k]) => labelOf(k) === id); return e ? list(e[1]).map(num) : [0, 0] } : null
        const where = xy ? ids.map(xy) : o.layout === 'layers' ? layerPos(ids, edges) : ids.map((_, i) => { const t = (2 * Math.PI * i) / ids.length - Math.PI / 2; return [Math.cos(t) * 1.25, Math.sin(t)] })
        const minX = Math.min(...where.map(p => p[0])), maxX = Math.max(...where.map(p => p[0])), minY = Math.min(...where.map(p => p[1])), maxY = Math.max(...where.map(p => p[1]))
        return { kind: 'graph', title, directed, edges, nodes: ids.map((id, i) => { let sv: any; if (subs instanceof Dict) sv = [...subs.m.values()].find(([k]) => labelOf(k) === id)?.[1]; return { id, x: maxX > minX ? (where[i][0] - minX) / (maxX - minX) : 0.5, y: maxY > minY ? (where[i][1] - minY) / (maxY - minY) : 0.5, ...(sv === undefined ? {} : { sub: sv instanceof F && !Number.isFinite(sv.f) ? '∞' : plain(sv, 10) }), tone: at.has(id) ? 'cur' : marks.find(m => m.set.has(id))?.tone ?? (vis.has(id) ? 'done' : fr.has(id) ? 'a' : undefined) } }) }
      } }
    }
    case 'system': {
      const base: { a: string; b: string }[] = [], names: string[] = [], add = (n: string) => { if (!names.includes(n)) names.push(n); return n }
      for (const chain of spec.main.split(',')) { const ns = chain.split('>').map(s => add(s.trim())); for (let i = 1; i < ns.length; i++) if (!base.some(e => e.a === ns[i - 1] && e.b === ns[i])) base.push({ a: ns[i - 1], b: ns[i] }) }
      const badge = watch(o.badge), down = watch(o.down), done = watch(o.done), layer = layersOf(names, base), layers = Math.max(...layer) + 1, cols: string[][] = Array.from({ length: layers }, (_, l) => names.filter((_, i) => layer[i] === l)), rows = Math.max(...cols.map(c => c.length))
      return { build: () => {
        const act = ctx.active(), b = badge(), dn = list(down()).map(labelOf), dd = list(done()).map(labelOf), key = (s: string) => s.replace(/_/g, ' ').toLowerCase(), eqv = (x: string, y: string) => key(x) === key(y)
        const edges = base.map(e => { const hit = act.edges.find(x => eqv(x.a, e.a) && eqv(x.b, e.b)), back = act.edges.find(x => eqv(x.a, e.b) && eqv(x.b, e.a)); return { ...e, ...(hit ? { tone: hit.tone } : back ? { tone: back.tone, back: true } : {}) } })
        for (const x of act.edges) { const a = names.find(n => eqv(n, x.a)), c = names.find(n => eqv(n, x.b)); if (a && c && !base.some(e => (e.a === a && e.b === c) || (e.a === c && e.b === a))) edges.push({ a, b: c, tone: x.tone }) }
        const lit = new Map<string, Tone>(); act.edges.forEach(e => { lit.set(key(e.b), e.tone); if (!lit.has(key(e.a))) lit.set(key(e.a), 'a') }); act.nodes.forEach((t, n) => lit.set(key(n), t))
        return { kind: 'system', title: o.title ?? 'System', layers, rows, edges, nodes: names.map((n, i) => { const bv = b instanceof Dict ? [...b.m.values()].find(([k]) => eqv(labelOf(k), n))?.[1] : undefined; return { id: n, layer: layer[i], row: cols[layer[i]].indexOf(n) + (rows - cols[layer[i]].length) / 2, ...(bv === undefined || bv === null || bv === '' ? {} : { badge: plain(bv, 22) }), tone: dn.some(d => eqv(d, n)) ? 'bad' : lit.get(key(n)) ?? (dd.some(d => eqv(d, n)) ? 'done' : undefined) } }) }
      } }
    }
    case 'chart': {
      const lim = watch(o.limit)
      return { build: () => {
        const v = main()
        if (v === undefined || v === null) return null
        const pts = (x: any): [number, number][] => list(x).map((p, i) => (p instanceof Tup || Array.isArray(p) ? [num(list(p)[0]), num(list(p)[1])] : [i, num(p)])).filter(p => Number.isFinite(p[0]) && Number.isFinite(p[1])) as [number, number][]
        const d = v instanceof Dict ? [...v.m.values()] : null, limit = lim()
        const extra = { x: o.x ?? '', y: o.y ?? '', ...(isNum(limit) ? { limit: num(limit) } : {}) }
        if (o.type === 'bar') { const e = d ?? list(v).map((x, i) => (x instanceof Tup ? [x.a[0], x.a[1]] : [i, x])); return { kind: 'chart', title, type: 'bar', labels: e.map(([k]) => plain(k, 12)), series: [{ name: '', pts: e.map(([, x], i) => [i, num(x)]) }], ...extra } }
        return { kind: 'chart', title, type: 'line', series: d ? d.map(([k, x]) => ({ name: plain(k, 20), pts: pts(x) })) : [{ name: '', pts: pts(v) }], ...extra }
      } }
    }
    case 'hbar': {
      const mx = watch(o.max)
      return { build: () => {
        const v = main()
        if (!(v instanceof Dict) || !v.m.size) return null
        const e = [...v.m.values()].filter(([, x]) => isNum(x)).slice(0, 14), at = ats.map(a => a.get()).map(labelOf), marks = toned(), m = mx()
        return { kind: 'hbar', title, max: isNum(m) ? num(m) : Math.max(1e-9, ...e.map(([, x]) => num(x))), items: e.map(([k, x]) => { const l = labelOf(k); return { label: l, v: num(x), t: plain(x, 10), tone: at.includes(l) ? 'cur' : marks.find(q => list(q.v).map(labelOf).includes(l))?.tone } }) }
      } }
    }
    case 'lanes': {
      const now = watch(o.now)
      return { build: () => {
        const v = main()
        if (v === undefined || v === null) return null
        const items = list(v).slice(-80).map(list), lanes: string[] = o.lanes ? o.lanes.split('|') : [], t = now()
        const out = items.map(([l, a, b, s, tone]) => { const name = labelOf(l); if (!lanes.includes(name)) lanes.push(name); return { lane: lanes.indexOf(name), a: num(a), b: num(b), t: plain(s ?? '', 16), tone: (tone ?? undefined) as Tone | undefined } })
        return { kind: 'lanes', title, lanes: [...lanes], items: out, end: Math.max(o.end ? +o.end : 1, ...out.map(i => i.b), isNum(t) ? num(t) : 0), unit: o.unit ?? '', ...(isNum(t) ? { now: num(t) } : {}) }
      } }
    }
    case 'table': return { build: () => {
      const v = main()
      if (v === undefined || v === null) return null
      const rows = v instanceof Dict ? [...v.m.values()].map(([k, x]) => (x instanceof Dict ? dictOfRow(k, x) : [k, ...(x instanceof Tup || Array.isArray(x) ? list(x) : [x])])) : list(v)
      let cols = o.cols ? o.cols.split('|').map(s => s.trim()) : [] as string[]
      const body = rows.map(r => { if (r instanceof Dict) { const e = [...r.m.values()]; e.forEach(([k]) => { const l = plain(k); if (!o.cols && !cols.includes(l)) cols.push(l) }); return cols.map(c => plain(e.find(([k]) => plain(k) === c)?.[1] ?? '', 26)) } if (r instanceof Tup && r.names && !o.cols) cols = r.names; if (r instanceof Obj) { const e = [...r.d.entries()]; if (!o.cols) cols = e.map(([k]) => k); return cols.map(c => plain(r.d.get(c) ?? '', 26)) } return (typeof r === 'string' ? [r] : list(r)).map((x, _i, all) => plain(x, all.length < 3 ? 60 : all.length === 3 ? 40 : 26)) })
      const at = ats.flatMap(a => { const x = a.get(); return isNum(x) ? [num(x) < 0 ? num(x) + body.length : num(x)] : x === undefined || x === null ? [] : list(x).map(num) }), from = Math.max(0, Math.min(body.length - 12, (at[0] ?? body.length) - 6))
      return { kind: 'table', title, cols, rows: body.slice(from, from + 12), at: at.map(i => i - from), hidden: Math.max(0, body.length - 12) }
    } }
    case 'seq': return { build: () => {
      const v = main()
      if (v === undefined || v === null) return null
      const all = list(v).map(list), msgs = all.slice(-9), actors = o.actors ? o.actors.split('|').map(s => s.trim()) : []
      for (const [a, b] of all) for (const x of [a, b]) if (!actors.includes(labelOf(x))) actors.push(labelOf(x))
      return { kind: 'seq', title, actors, hidden: all.length - msgs.length, msgs: msgs.map(([a, b, t, tone], i) => ({ a: actors.indexOf(labelOf(a)), b: actors.indexOf(labelOf(b)), t: plain(t, 40), tone: (tone ?? (i === msgs.length - 1 ? 'cur' : undefined)) as Tone | undefined })) }
    } }
    case 'stat': { const items = named(spec.main); return { build: () => { const got = items.map(i => ({ label: i.label, v: i.get() })).filter(i => i.v !== undefined); return got.length ? { kind: 'stat', title: o.title ?? '', items: got.map(i => ({ label: i.label, t: i.v === null ? 'None' : plain(i.v, 44) })) } : null } } }
    case 'plane': {
      const lines = watch(o.lines), circle = watch(o.circle)
      return { build: () => {
        const v = main()
        if (v === undefined || v === null) return null
        const same = (a: any, b: any[]) => { const p = list(a); return num(p[0]) === num(b[0]) && num(p[1]) === num(b[1]) }, marks = toned().map(m => ({ tone: m.tone, ps: m.v instanceof Tup && isNum(m.v.a[0]) ? [m.v] : list(m.v) })), at = ats.map(a => a.get()).filter(x => x !== undefined && x !== null)
        const src = v instanceof Dict ? [...v.m.values()].map(([k, p]) => [...list(p).slice(0, 2), k]) : list(v).map(list)
        const pts = src.map(p => ({ x: num(p[0]), y: num(p[1]), ...(p[2] === undefined || p[2] === null ? {} : { t: plain(p[2], 10) }), tone: at.some(a => same(a, p)) ? 'cur' as const : marks.find(m => m.ps.some(q => same(q, p)))?.tone }))
        for (const a of at) if (!src.some(p => same(a, p))) pts.push({ x: num(list(a)[0]), y: num(list(a)[1]), t: '?', tone: 'cur' })
        const ls = list(lines()).map(l => { const [a, b, tone] = list(l); return { a: list(a).map(num) as [number, number], b: list(b).map(num) as [number, number], tone: tone as Tone | undefined } }), c = circle(), xs = pts.map(p => p.x), ys = pts.map(p => p.y), px = (Math.max(...xs) - Math.min(...xs) || 1) * 0.1, py = (Math.max(...ys) - Math.min(...ys) || 1) * 0.12
        return { kind: 'plane', title, pts, lines: ls, ...(c ? { circle: list(c).map(num) as [number, number, number] } : {}), box: o.box ? o.box.split(',').map(Number) as [number, number, number, number] : [Math.min(...xs) - px, Math.min(...ys) - py, Math.max(...xs) + px, Math.max(...ys) + py] }
      } }
    }
    case 'text': return { build: () => { const v = main(); if (v === undefined || v === null) return null; const at = ats[0]?.get(); return { kind: 'text', title, lines: (typeof v === 'string' ? v.split('\n') : list(v).map(x => plain(x, 80))).slice(-16), at: isNum(at) ? num(at) : -1 } } }
    case 'bits': { const items = named(spec.main), w = +(o.width ?? 8); return { build: () => { const got = items.map(i => ({ label: i.label, v: i.get() })).filter(i => isNum(i.v)); return got.length ? { kind: 'bits', title: o.title ?? 'Bits', rows: got.map(i => ({ label: i.label, bits: (BigInt(i.v) & ((1n << BigInt(w)) - 1n)).toString(2).padStart(w, '0'), dec: String(i.v) })) } : null } } }
  }
  throw new Error(`Unknown picture "${spec.kind}" on line ${spec.line}`)
}
const dictOfRow = (k: any, d: Dict) => { const r = new Dict(); r.m.set('', ['', k]); for (const [h, e] of d.m) r.m.set(h, e); return r }

// ---------------------------------------------------------------- layout
interface RawNode { id: string; parent?: string; side: number; t: string; sub?: string; edge?: string; tone?: Tone }
const rootOf = (n: RawNode, all: RawNode[]) => { const by = new Map(all.map(x => [x.id, x])); let k = n; while (k.parent && by.has(k.parent)) k = by.get(k.parent)!; return k.id }
function layoutTree(title: string, raw: RawNode[], binary: boolean, hidden: number): TreePanel | null {
  if (!raw.length) return null
  const ids = new Set(raw.map(n => n.id)), kids = new Map<string, RawNode[]>(), root = raw.find(n => !n.parent || !ids.has(n.parent))!
  raw.forEach(n => { if (n.parent && ids.has(n.parent)) { const k = kids.get(n.parent); if (k) k.push(n); else kids.set(n.parent, [n]) } })
  const at = new Map<string, [number, number]>()
  let x = 0, h = 0
  const go = (n: RawNode, y: number): number => {
    h = Math.max(h, y)
    const ks = kids.get(n.id) ?? []
    let my: number
    if (binary) { const l = ks.find(k => k.side === 0), r = ks.find(k => k.side === 1); if (l) go(l, y + 1); my = x++; if (r) go(r, y + 1) }
    else if (!ks.length) my = x++
    else { const xs = ks.map(k => go(k, y + 1)); my = (xs[0] + xs[xs.length - 1]) / 2 }
    at.set(n.id, [my, y])
    return my
  }
  go(root, 0)
  return { kind: 'tree', title, hidden, w: Math.max(1, x), h: h + 1, nodes: raw.filter(n => at.has(n.id)).map(({ side: _s, ...n }) => ({ ...n, parent: n.parent && at.has(n.parent) ? n.parent : undefined, x: at.get(n.id)![0], y: at.get(n.id)![1] })) }
}
/** Column of each box: one more than the furthest box that points at it. Loops are cut. */
export function layersOf(names: string[], edges: { a: string; b: string }[]): number[] {
  const memo = new Map<string, number>(), open = new Set<string>()
  const depth = (n: string): number => { const m = memo.get(n); if (m !== undefined) return m; open.add(n); let d = 0; for (const e of edges) if (e.b === n && e.a !== n && !open.has(e.a)) d = Math.max(d, depth(e.a) + 1); open.delete(n); memo.set(n, d); return d }
  return names.map(depth)
}
function layerPos(ids: string[], edges: { a: string; b: string }[]): number[][] { const l = layersOf(ids, edges), n = new Map<number, number>(), seen = new Map<number, number>(); l.forEach(x => n.set(x, (n.get(x) ?? 0) + 1)); return l.map(x => { const k = seen.get(x) ?? 0; seen.set(x, k + 1); return [x, k - (n.get(x)! - 1) / 2] }) }
