import { describe, expect, it } from 'vitest'
import { MISSIONS } from '../src/content/missions'
import { TOPIC_BY_CODE } from '../src/content/topics'
import { advice, FACTS, judge, loadTest, priceOf, START, type Design } from '../src/lib/studio'
import { draw, readDesign } from '../src/pages/Studio'

/** One design that solves each task. Others work too. */
const SOLVED: Record<string, Partial<Design>> = {
  reads: { servers: 2, cache: true }, dead: { servers: 4, cache: true }, slow: { servers: 1, queue: true, workers: 4, models: 2 }, exam: { servers: 2, auto: true, limiter: true, cache: true, replicas: 2 },
  cold: { servers: 2, cache: true, replicas: 2 }, leader: { servers: 2, cache: true, replicas: 1 }, model: { servers: 1, queue: true, workers: 8, models: 3 }, final: { servers: 3, cache: true, replicas: 1, queue: true, workers: 8, models: 3 },
}
describe.each(MISSIONS.map(m => [m.id, m] as const))('task %s', (id, m) => {
  const d = { ...START, ...SOLVED[id] }
  it('can be solved within its budget', () => { const r = loadTest(d, m.load); expect(judge(r, m.goal).filter(c => !c.ok)).toEqual([]) })
  it('is not solved by the design you start with, and the advice names a lesson', () => { const r = loadTest(START, m.load); expect(judge(r, m.goal).every(c => c.ok)).toBe(false); expect(advice(START, m.load, r).join()).toMatch(/SD0\d\d/) })
  it('leads to real lessons', () => { for (const c of m.learn) expect(TOPIC_BY_CODE[c]).toBeDefined() })
})
describe('load test', () => {
  const calm = { rate: 100, reads: 0.9, ai: 0, incident: 'none' as const }
  it('is repeatable and counts every request once', () => { const a = loadTest(START, calm); expect(loadTest(START, calm)).toEqual(a); expect(a.ok + a.failed + a.refused).toBe(a.asked); expect(a.asked / FACTS.seconds).toBeGreaterThan(85); expect(a.asked / FACTS.seconds).toBeLessThan(115) })
  it('answers a small crowd without a loss, in about the time of its parts', () => { const r = loadTest(START, { ...calm, rate: 20 }); expect(r.failed).toBe(0); expect(r.p50).toBeGreaterThan(30); expect(r.p50).toBeLessThan(50) })
  it('is as busy as arithmetic says', () => { const r = loadTest({ ...START, servers: 4 }, { ...calm, rate: 80, reads: 1 }); expect(r.busy.database).toBeCloseTo((80 * FACTS.readMs) / 1000 / FACTS.dbSlots, 1) })
  it('needs more than one server to survive the loss of one', () => { const l = { ...calm, rate: 60, incident: 'server' as const }, one = loadTest(START, l), three = loadTest({ ...START, servers: 3 }, l); expect(one.okRate).toBeLessThan(0.75); expect(three.okRate).toBeGreaterThan(0.97) })
  it('saves writes again when a copy takes over', () => { const l = { ...calm, incident: 'database' as const }, none = loadTest({ ...START, servers: 3 }, l), copy = loadTest({ ...START, servers: 3, replicas: 2 }, l); expect(copy.okRate).toBeGreaterThan(none.okRate + 0.1) })
  it('grows with the crowd and shrinks again', () => { const r = loadTest({ ...START, auto: true, cache: true, replicas: 2 }, { ...calm, rate: 150, incident: 'spike' }), n = r.seconds.map(q => q.servers); expect(Math.max(...n)).toBeGreaterThan(2); expect(n[59]).toBeLessThan(Math.max(...n)) })
  it('refuses quickly instead of answering too late', () => { const l = { ...calm, rate: 700 }, r = loadTest({ ...START, limiter: true }, l); expect(r.refused).toBeGreaterThan(0); expect(r.p95).toBeLessThan(loadTest(START, l).p95) })
  it('charges only for what is there', () => { expect(priceOf(START, false)).toBe(30); expect(priceOf(START, true)).toBe(60); expect(priceOf({ ...START, queue: true, workers: 5 }, false)).toBe(30) })
})
it('repairs a damaged saved design', () => { expect(readDesign('{"servers":99,"cache":"yes","models":2,"auto":true}')).toEqual({ ...START, models: 2, auto: true }); expect(readDesign('[')).toEqual(START); expect(readDesign('null')).toEqual(START); expect(readDesign(undefined)).toEqual(START) })
it('draws every part of the design once', () => { const p = draw({ ...START, servers: 3, cache: true, replicas: 2, queue: true, limiter: true }, true, null, 0), ids = p.nodes.map(n => n.id); expect(new Set(ids).size).toBe(ids.length); expect(ids).toHaveLength(8); for (const e of p.edges) expect([ids.includes(e.a), ids.includes(e.b)]).toEqual([true, true]) })
