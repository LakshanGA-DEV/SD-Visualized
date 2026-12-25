import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { APP } from '../src/content/app'
import { HEADINGS, parseLesson } from '../src/content/lessons'
import saved from '../src/content/outputs.json'
import { MODULES, TOPIC_BY_CODE, TOPICS, topicsOf } from '../src/content/topics'
import { measure, runSource, sweep } from '../src/engine/run'
import { readSource } from '../src/engine/source'

const dir = new URL('../src/content/', import.meta.url), read = (p: string) => readFileSync(new URL(p, dir), 'utf8'), codes = TOPICS.map(t => t.code)
it('has one lesson, one script and one saved output per topic', () => { for (const [d, e] of [['lessons/', '.md'], ['python/', '.py']]) expect(readdirSync(new URL(d, dir)).sort()).toEqual(codes.map(c => c + e)); expect(Object.keys(saved).sort()).toEqual(codes); expect(new Set(codes).size).toBe(codes.length); for (const m of MODULES) expect(topicsOf(m.id)).toHaveLength(10) })
describe.each(TOPICS.map(t => [t.code, t.title]))('%s %s', code => {
  const script = read(`python/${code}.py`), l = parseLesson(code, read(`lessons/${code}.md`), script), src = readSource(script), key = runSource(script)
  it('is complete and its links lead somewhere', () => {
    expect([...l.sections.map(s => s.title), 'Quiz']).toEqual([...HEADINGS])
    for (const s of l.sections) expect(s.body.length, s.title).toBeGreaterThan(20)
    for (const [, c] of read(`lessons/${code}.md`).matchAll(new RegExp(APP.link.source, 'g'))) expect(TOPIC_BY_CODE[c], c).toBeDefined()
    expect(l.quiz.length).toBeGreaterThanOrEqual(2)
    for (const q of l.quiz) { expect(q.options.filter(o => o.right), q.q).toHaveLength(1); expect(q.options.length).toBe(3); expect(new Set(q.options.map(o => o.text)).size).toBe(3); expect(q.why.length).toBeGreaterThan(10) }
  })
  it('prints in the app what real Python printed', () => { expect(key.error).toBeNull(); expect(key.out.trimEnd()).toBe((saved as Record<string, string>)[code]) })
  it('explains every key step and draws every picture', () => {
    expect(key.frames.length).toBeGreaterThanOrEqual(6)
    for (const f of key.frames) { expect(f.note, `line ${f.line}`).not.toBe('…'); expect(f.note, `line ${f.line}`).not.toMatch(/\|\||@\w+>/) }
    expect(new Set(key.frames.flatMap(f => f.panels.map(p => p.title))).size).toBeGreaterThanOrEqual(src.views.length)
    expect(JSON.stringify(key.frames)).not.toMatch(/NaN|\[object|undefined/)
    expect(src.cost).not.toBeNull()
  })
  it('works for every value that can be chosen', () => { for (const i of src.inputs) for (const v of i.type === 'range' ? [i.min, i.max].map(String) : i.type === 'choice' ? i.options : [i.value]) expect(runSource(script, { [i.name]: v }).error, `${i.name}=${v}`).toBeNull() })
  if (src.benches.length) it('can be measured', () => { let n = 0; measure(script, (_l, _n, s) => { n++; expect(s).toBeGreaterThan(0) }); expect(n).toBeGreaterThan(2) })
  if (src.sweep) it('can be run for a series of values', () => { const seen = new Map<string, number[]>(); sweep(script, (l2, _x, y) => { expect(Number.isFinite(y)).toBe(true); seen.set(l2, [...(seen.get(l2) ?? []), y]) }); expect(seen.size).toBe(src.sweep!.outputs.length); expect([...seen.values()].some(v => new Set(v).size > 1)).toBe(true) })
})
