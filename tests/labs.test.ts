import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { advice, big, estimate, FIELDS, PRESETS, size } from '../src/content/capacity'
import { EVIDENCE, PROJECTS, SCENARIOS, SWEEPS } from '../src/content/labs'
import { MODULES, TOPIC_BY_CODE, TOPICS } from '../src/content/topics'
import { isLiteral, readSource } from '../src/engine/source'
import { runSource } from '../src/engine/run'
import { ago, change, moduleRows, perDay, period, quizOf, scoreGroups, split } from '../src/lib/stats'
import { readLoad } from '../src/pages/Capacity'
import { readTicks } from '../src/pages/Projects'
import type { LogItem } from '../src/store'

const script = (c: string) => readFileSync(new URL(`../src/content/python/${c}.py`, import.meta.url), 'utf8')
describe.each(SCENARIOS.map(s => [s.id, s] as const))('failure %s', (_id, s) => {
  const src = readSource(script(s.code))
  it('changes inputs that exist', () => { for (const v of [s.bad, s.good]) for (const [k, x] of Object.entries(v)) { const i = src.inputs.find(q => q.name === k); expect(i, k).toBeDefined(); expect(isLiteral(x)).toBe(true); if (i!.type === 'choice') expect(i!.options).toContain(x) } })
  it('does damage without protection and none with it', () => { const bad = runSource(script(s.code), s.bad), good = runSource(script(s.code), s.good); expect([bad.error, good.error]).toEqual([null, null]); expect(bad.out).toMatch(s.harm); expect(good.out).not.toMatch(s.harm); if (s.only) expect(bad.out).toMatch(s.only) })
})
it('lists exactly the scripts that can be benchmarked', () => { expect([...SWEEPS]).toEqual(TOPICS.map(t => t.code).filter(c => readSource(script(c)).sweep)) })
it('has the four projects of the curriculum with real modules', () => { expect(PROJECTS).toHaveLength(4); expect(EVIDENCE).toHaveLength(5); for (const p of PROJECTS) for (const m of p.modules) expect(MODULES.some(x => x.id === m)).toBe(true) })
it('reads saved ticks and ignores nonsense', () => { expect(readTicks('0,2,2,9,x', 5)).toEqual([0, 2]); expect(readTicks(undefined, 5)).toEqual([]) })
describe('capacity', () => {
  it('gives the numbers of lesson SD005', () => { const e = estimate(PRESETS[0].load); expect(e.perDay).toBe(80_000); expect(e.average).toBeCloseTo(0.926, 3); expect(e.peak).toBeCloseTo(3.704, 3); expect(e.atOnce).toBeCloseTo(7.407, 3); expect(e.servers).toBe(2); expect(e.gbTotal).toBeCloseTo(175.2, 1); expect(e.costMonth).toBeCloseTo(3600) })
  it('never plans fewer than one server or more load than it can carry', () => { for (const f of FIELDS) for (const v of [f.min, f.max]) { const l = { ...PRESETS[0].load, [f.key]: v }, e = estimate(l); expect(e.servers).toBeGreaterThanOrEqual(1); expect(e.load).toBeLessThanOrEqual(1.000001); expect(Object.values(e).every(Number.isFinite)).toBe(true); expect(advice(l, e).length).toBeGreaterThan(0); for (const a of advice(l, e)) for (const [c] of a.matchAll(/SD\d{3}/g)) expect(TOPIC_BY_CODE[c]).toBeDefined() } })
  it('needs exactly full servers, not one more by rounding', () => { expect(estimate({ ...PRESETS[0].load, users: 86_400, actions: 1, peak: 1, seconds: 8, perServer: 8, reserve: 0 }).servers).toBe(1) })
  it('writes numbers people can read', () => { expect([big(0.926), big(3.7037), big(80_000), big(1_250_000), big(3e9)]).toEqual(['0.926', '3.7', '80,000', '1.25 million', '3 billion']); expect([size(0.48), size(175.2), size(1500), size(2e6)]).toEqual(['480 MB', '175 GB', '1.5 TB', '2 PB']) })
  it('ignores a damaged saved estimate', () => { expect(readLoad('nonsense')).toEqual(PRESETS[0].load); expect(readLoad('{"users":-5,"actions":"x","peak":3}')).toEqual({ ...PRESETS[0].load, peak: 3 }) })
})
describe('dashboard numbers', () => {
  const at = (d: string, what: LogItem['what'], detail: string, ok = true): LogItem => ({ at: new Date(`${d}T12:00:00`).toISOString(), code: 'SD001', what, ok, detail }), log = [at('2026-01-10', 'quiz', 'Quiz 2 of 2'), at('2026-01-09', 'quiz', 'Quiz 1 of 2', false), at('2026-01-09', 'watched', ''), at('2026-01-02', 'read', '')]
  it('come only from the log', () => { const { now, before } = period(log, 7, '2026-01-10'); expect(now).toEqual({ actions: 3, answers: 4, right: 3, missed: 1, watched: 1, read: 0 }); expect(before).toMatchObject({ actions: 1, read: 1 }) })
  it('are empty without activity', () => { expect(period([], 7).now).toEqual({ actions: 0, answers: 0, right: 0, missed: 0, watched: 0, read: 0 }); expect(split({ study: {}, progress: {} })).toEqual({ mastered: 0, learning: 0, fresh: 90 }); expect(moduleRows({ study: {}, progress: {} }).every(r => r.score === null && r.percent === 0)).toBe(true) })
  it('compare with the time before, if there is any', () => { expect([change(3, 1), change(1, 2), change(5, 0)]).toEqual([200, -50, null]) })
  it('are placed on the right day', () => { expect(perDay(log, 3, '2026-01-10')).toEqual([{ day: '2026-01-08', right: 0, missed: 0, actions: 0 }, { day: '2026-01-09', right: 1, missed: 1, actions: 2 }, { day: '2026-01-10', right: 2, missed: 0, actions: 1 }]) })
  it('group quiz results and read their text', () => { expect(scoreGroups({ a: { best: 2, of: 2 }, b: { best: 1, of: 2 }, c: { best: 0, of: 2 }, d: { read: true } }).map(g => g.n)).toEqual([1, 1, 1]); expect(quizOf(log[2])).toBeNull(); expect(ago('2026-01-01T00:00:00Z', Date.parse('2026-01-01T02:00:00Z'))).toBe('2h') })
})
