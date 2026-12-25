// A small load test. Every request is simulated on its own, with queues, slots, a cache and failures. The times are assumptions, listed below.
export interface Design { servers: number; auto: boolean; limiter: boolean; cache: boolean; replicas: number; queue: boolean; workers: number; models: number }
export interface Load { rate: number; reads: number; ai: number; incident: Incident }
export type Incident = 'none' | 'spike' | 'server' | 'cache' | 'database' | 'model'
export const FACTS = { seconds: 60, serverSlots: 8, serverMs: 14, cacheMs: 1, dbSlots: 4, readMs: 25, writeMs: 30, modelSlots: 2, modelMs: 1200, timeoutMs: 5000, healthMs: 3000, promoteMs: 4000, outageMs: 20000, incidentAt: 20, spike: 4, ttlMs: 30000, pages: 3000 } as const
/** Points per part. They are made up for this exercise and say only what is expensive compared with what. */
export const PRICE = { server: 10, database: 20, replica: 15, cache: 8, queue: 4, worker: 3, model: 30, limiter: 1 } as const
export const START: Design = { servers: 1, auto: false, limiter: false, cache: false, replicas: 0, queue: false, workers: 1, models: 1 }
export const LIMITS = { servers: [1, 12], replicas: [0, 4], workers: [1, 12], models: [1, 8] } as const

export interface Second { asked: number; ok: number; failed: number; refused: number; p95: number; busy: Record<Part, number>; servers: number; backlog: number }
export type Part = 'servers' | 'cache' | 'database' | 'replicas' | 'model'
export interface Report { asked: number; ok: number; failed: number; refused: number; okRate: number; p50: number; p95: number; hit: number; jobs: number; jobWait: number; cost: number; servers: number; busy: Record<Part, number>; reasons: Record<string, number>; seconds: Second[] }

/** A place that can work on a few things at once. The rest waits in line. */
class Station {
  busy = 0; line: ((on: Station) => void)[] = []; down = false; work = 0; private since = 0
  constructor(readonly slots: number, private now: () => number) {}
  private count() { const t = this.now(); this.work += this.busy * (t - this.since); this.since = t }
  take(f: (on: Station) => void) { if (this.busy < this.slots && !this.down) { this.count(); this.busy++; f(this) } else this.line.push(f) }
  free() { this.count(); this.busy = Math.max(0, this.busy - 1); this.next() }
  next() { while (!this.down && this.busy < this.slots && this.line.length) { this.count(); this.busy++; this.line.shift()!(this) } }
  /** Work done since the last call, as a share of what is possible. */
  share(ms: number) { this.count(); const w = this.work; this.work = 0; return Math.min(1, w / (ms * this.slots)) }
}
type Ev = [number, number, () => void]
class Clock {
  now = 0; private heap: Ev[] = []; private n = 0
  at(ms: number, f: () => void) { const h = this.heap, e: Ev = [this.now + ms, this.n++, f]; let i = h.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (before(h[p], e)) break; h[i] = h[p]; i = p } h[i] = e }
  run(until: number) {
    const h = this.heap
    while (h.length && h[0][0] <= until) {
      const top = h[0], e = h.pop()!
      if (h.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= h.length) break; if (c + 1 < h.length && before(h[c + 1], h[c])) c++; if (before(e, h[c])) break; h[i] = h[c]; i = c } h[i] = e }
      this.now = top[0]; top[2]()
    }
    this.now = until
  }
}
const before = (a: Ev, b: Ev) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])
const rank = (xs: number[], q: number) => { if (!xs.length) return 0; const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] }
interface Server { st: Station; up: boolean; seen: boolean; gone?: boolean }

/** The same design, load and seed always give the same report. */
export function loadTest(d: Design, l: Load, seed = 7): Report {
  const F = FACTS, clock = new Clock(), now = () => clock.now, end = F.seconds * 1000, from = F.incidentAt * 1000
  let s = seed * 2654435761 % 4294967296 | 1
  const rand = () => { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x6d2b79f5 | 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296 }, wait = (mean: number) => -Math.log(1 - rand() * 0.999999) * mean, about = (ms: number) => ms * (0.7 + 0.6 * rand())
  const servers: Server[] = [], add = () => servers.push({ st: new Station(F.serverSlots, now), up: true, seen: true })
  for (let i = 0; i < d.servers; i++) add()
  const primary = new Station(F.dbSlots, now), copies = Array.from({ length: d.replicas }, () => new Station(F.dbSlots, now)), model = new Station(F.modelSlots * d.models, now), workers = new Station(d.workers, now)
  let writer = primary, cached = new Map<number, number>(), cacheOps = 0
  const secs = Array.from({ length: F.seconds }, (): Second => ({ asked: 0, ok: 0, failed: 0, refused: 0, p95: 0, busy: { servers: 0, cache: 0, database: 0, replicas: 0, model: 0 }, servers: d.servers, backlog: 0 })), took: number[][] = secs.map(() => []), waits: number[] = [], reasons: Record<string, number> = {}
  let looked = 0, hits = 0, open = 0, paid = 0, turn = 0
  // a few pages are read very often, most of them rarely
  const page = () => Math.min(F.pages - 1, Math.floor(F.pages ** rand()) - 1), sec = (t: number) => secs[Math.min(F.seconds - 1, Math.floor(t / 1000))]
  // the test starts on a normal day: popular pages are in the cache already
  if (d.cache) for (let k = 0; k < F.pages; k++) if (rand() < 1 - Math.exp((-l.rate * l.reads * F.ttlMs / 1000) * Math.log((k + 2) / (k + 1)) / Math.log(F.pages))) cached.set(k, rand() * F.ttlMs)

  const modelTime = () => about(F.modelMs) * (l.incident === 'model' && now() >= from && now() < from + F.outageMs ? 4 : 1)
  const request = () => {
    const t0 = now(), q = sec(t0), kind = rand() < l.ai ? 'ai' : rand() < l.reads ? 'read' : 'write'
    let over = false
    q.asked++
    const finish = (why: string) => { if (over) return; over = true; if (!why) { q.ok++; took[Math.floor(t0 / 1000)].push(now() - t0) } else { if (why === 'refused') q.refused++; else q.failed++; reasons[why] = (reasons[why] ?? 0) + 1 } }
    // the load balancer goes round the servers that it believes to be alive
    const alive = servers.filter(x => x.seen && !x.gone), sv = alive[turn++ % alive.length]
    if (d.limiter && open >= alive.length * F.serverSlots * 2) return finish('refused')
    if (!sv?.up) return finish('server down')
    open++
    clock.at(F.timeoutMs, () => finish('too slow'))
    sv.st.take(() => {
      const leave = () => { open--; sv.st.free() }, done = () => { finish(sv.up ? '' : 'server down'); leave() }
      if (over) return leave() // nobody waits for this answer any more
      const query = (st: Station, ms: number, then: () => void) => st.take(on => { if (over) { on.free(); return leave() } clock.at(about(ms), () => { on.free(); then() }) })
      const reader = () => { const up = copies.filter(c => c !== writer && !c.down); return up.length ? up.sort((a, b) => a.busy + a.line.length - b.busy - b.line.length)[0] : writer }
      clock.at(about(F.serverMs), () => {
        if (kind === 'write') return query(writer, F.writeMs, () => { cached.delete(page()); done() })
        if (kind === 'ai') {
          if (d.queue) { const asked = now(); workers.take(() => model.take(() => { clock.at(modelTime(), () => { model.free(); workers.free(); waits.push(now() - asked) }) })); return done() } // "accepted", the answer follows later
          return model.take(() => { if (over) { model.free(); return leave() } clock.at(modelTime(), () => { model.free(); done() }) })
        }
        if (!d.cache) return query(reader(), F.readMs, done)
        const key = page()
        looked++; cacheOps++
        clock.at(F.cacheMs, () => { if ((cached.get(key) ?? -1) > now()) { hits++; return done() } query(reader(), F.readMs, () => { cached.set(key, now() + F.ttlMs); done() }) })
      })
    })
  }
  const rateAt = (t: number) => l.rate * (l.incident === 'spike' && t >= from && t < from + 15000 ? F.spike : 1)
  const arrive = () => { if (now() >= end) return; request(); clock.at(wait(1000 / rateAt(now())), arrive) }
  clock.at(wait(1000 / l.rate), arrive)

  // ---- what goes wrong after twenty seconds
  if (l.incident === 'server') clock.at(from, () => { const x = servers[0]; x.up = false; clock.at(F.healthMs, () => { x.seen = servers.length === 1 }); clock.at(F.outageMs, () => { x.up = x.seen = true }) })
  if (l.incident === 'cache') clock.at(from, () => { cached = new Map() })
  if (l.incident === 'database') clock.at(from, () => { primary.down = true; if (copies.length) clock.at(F.promoteMs, () => { writer = copies[0]; const line = primary.line.splice(0); line.forEach(f => writer.take(f)) }); clock.at(F.outageMs, () => { primary.down = false; if (copies.length) copies.push(primary); primary.next() }) })
  // ---- once a second: measure, and let the automatic scaling decide
  let busyFor = 0, idleFor = 0, planned = 0
  for (let k = 0; k < F.seconds; k++) clock.at((k + 1) * 1000 - 0.001, () => {
    const q = secs[k], mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
    q.busy = { servers: mean(servers.filter(x => x.up && !x.gone).map(x => x.st.share(1000))), cache: Math.min(1, cacheOps / 5000), database: writer.share(1000), replicas: mean(copies.filter(c => c !== writer && !c.down).map(c => c.share(1000))), model: model.share(1000) }
    const running = servers.filter(x => !x.gone).length
    cacheOps = 0; q.servers = running; q.backlog = workers.line.length; paid += running
    if (!d.auto) return
    busyFor = q.busy.servers > 0.6 ? busyFor + 1 : 0
    idleFor = q.busy.servers < 0.35 ? idleFor + 1 : 0
    if (busyFor >= 2 && !planned && running < 12) { planned = Math.min(2, 12 - running); clock.at(4000, () => { for (; planned; planned--) add() }) }
    if (idleFor >= 3 && running > d.servers) { idleFor = 0; servers.filter(x => !x.gone).pop()!.gone = true } // it finishes its work and gets nothing new
  })
  clock.run(end)
  const still = workers.line.length
  clock.run(end + F.timeoutMs) // nobody new arrives, but the last visitors still get their answer
  secs.forEach((q, k) => { q.p95 = rank(took[k], 0.95) })
  const sum = (f: (q: Second) => number) => secs.reduce((n, q) => n + f(q), 0), ok = sum(q => q.ok), failed = sum(q => q.failed), refused = sum(q => q.refused), all = took.flat(), judged = ok + failed + refused, part = (p: Part) => sum(q => q.busy[p]) / F.seconds, serversUsed = paid / F.seconds
  return {
    asked: sum(q => q.asked), ok, failed, refused, okRate: judged ? ok / judged : 0, p50: rank(all, 0.5), p95: rank(all, 0.95), hit: looked ? hits / looked : 0, jobs: waits.length, jobWait: d.queue ? Math.max(rank(waits, 0.95), still > d.workers * 3 ? end : 0) : 0,
    cost: Math.round(priceOf(d, l.ai > 0, serversUsed)), servers: serversUsed, busy: { servers: part('servers'), cache: part('cache'), database: part('database'), replicas: part('replicas'), model: part('model') }, reasons, seconds: secs,
  }
}
/** `servers`: the average number, because automatic scaling pays only for what runs. */
export function priceOf(d: Design, ai: boolean, servers = d.servers): number { return servers * PRICE.server + PRICE.database + d.replicas * PRICE.replica + (d.cache ? PRICE.cache : 0) + (d.limiter ? PRICE.limiter : 0) + (ai ? d.models * PRICE.model + (d.queue ? PRICE.queue + d.workers * PRICE.worker : 0) : 0) }

export interface Goal { ok: number; p95: number; budget: number; wait?: number }
export interface Check { label: string; want: string; got: string; ok: boolean }
const ms = (n: number) => (n >= 1000 ? `${+(n / 1000).toFixed(1)} s` : `${Math.round(n)} ms`), pc = (n: number) => `${(Math.floor(n * 1000) / 10).toFixed(1)}%`
export function judge(r: Report, g: Goal): Check[] {
  const out: Check[] = [{ label: 'Requests answered', want: `at least ${pc(g.ok)}`, got: pc(r.okRate), ok: r.okRate >= g.ok }, { label: '95% are faster than', want: ms(g.p95), got: ms(r.p95), ok: r.ok > 0 && r.p95 <= g.p95 }, { label: 'Budget', want: `${g.budget} points`, got: `${r.cost} points`, ok: r.cost <= g.budget }]
  if (g.wait) out.push({ label: 'AI answers are ready after', want: ms(g.wait), got: r.jobs ? (r.jobWait >= FACTS.seconds * 1000 ? 'the line only grows' : ms(r.jobWait)) : ms(r.p95), ok: r.jobs ? r.jobWait <= g.wait : r.p95 <= g.wait })
  return out
}
/** What to look at next, most important first. */
export function advice(d: Design, l: Load, r: Report): string[] {
  const a: string[] = [], late = (p: Part) => Math.max(...r.seconds.map(q => q.busy[p])), hot = (p: Part) => r.busy[p] > 0.8 || late(p) > 0.97
  if (l.ai > 0 && !d.queue) a.push('AI requests hold a server slot for more than a second each. With a queue, the server answers "accepted" at once and a worker does the slow part (SD061).')
  if (hot('model')) a.push(`The model copies are ${Math.round(100 * late('model'))}% busy at worst. Add a copy, or let fewer requests reach the model (SD084).`)
  if (d.queue && r.jobWait >= FACTS.seconds * 1000) a.push('Jobs arrive faster than the workers finish them, so the line only grows. One worker does one job at a time (SD065).')
  if (hot('database')) a.push(`The database that takes the writes is ${Math.round(100 * late('database'))}% busy at worst. ${!d.cache && l.reads > 0.6 ? 'Most of its work is reading. A cache answers the popular ones (SD041).' : !d.replicas ? 'Read copies take the reads away from it (SD052).' : 'If only writes are left, the next step is sharding (SD053).'}`)
  if (d.replicas && hot('replicas')) a.push('The read copies are at their limit. Add one more, or let a cache answer the popular reads (SD042).')
  if (hot('servers') && !hot('database') && !hot('model')) a.push(`The servers are ${Math.round(100 * late('servers'))}% busy at worst. Add servers (SD046)${l.incident === 'spike' ? ', or let the number grow by itself' : ''}.`)
  if (r.reasons['server down']) a.push(`${r.reasons['server down']} requests reached a dead server. The load balancer needs ${FACTS.healthMs / 1000} seconds to notice it (SD045). ${d.servers < 2 ? 'With only one server there is nobody to take over.' : 'More servers make the share of each one smaller.'}`)
  if (l.incident === 'database' && !d.replicas) a.push('Nobody could take over when the database failed. A read copy can be promoted (SD052).')
  if (l.incident === 'cache' && d.cache && r.failed > 0) a.push('After the restart the cache was empty and all reads hit the database at once (SD044). Keep enough room behind the cache.')
  if (r.reasons['too slow'] && !d.limiter) a.push('Requests waited until the client gave up. A rate limiter turns some away at the door, and the rest stays fast (SD048).')
  if (!a.length) a.push(r.failed + r.refused === 0 ? 'No request was lost. Now take parts away: how little is enough?' : 'The design holds. The few losses come from the seconds in which something broke.')
  return a.slice(0, 4)
}
