import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { explain, text } from '../src/engine/explain'
import { checkGaps, nextValue, pickGaps, sameValue } from '../src/engine/practice'
import { runPlain, runSource } from '../src/engine/run'
import { readSource } from '../src/engine/source'
import { parseExpr } from '../src/py/parse'

const dir = new URL('../src/content/python/', import.meta.url), scripts = readdirSync(dir).sort().map(f => [f.slice(0, -3), readFileSync(new URL(f, dir), 'utf8')] as const)

// Small programs for every corner of the language. The expected text was printed by CPython 3.13, and CI compares it with CPython again.
const programs = readFileSync(new URL('./reference/programs.txt', import.meta.url), 'utf8').split(/^### program /m).slice(1).map(p => { const [, n, code, out, error] = /^(\d+)\n([\s\S]*?)^### prints\n([\s\S]*?)^### stops with (.*)$/m.exec(p)!; return [n, code, out, error] as const })
describe('same answers as CPython', () => {
  it.each(programs)('program %s', (_n, code, out, error) => {
    const r = runPlain(code), got = r.error ? r.error.type + (r.error.message ? `: ${r.error.message}` : '') : 'no error'
    expect(r.out.replace(/\n$/, '')).toBe(out.replace(/\n$/, ''))
    expect(/^(Syntax|Indentation)Error$/.test(error) ? got.split(':')[0] : got).toBe(error)
  })
  it('reaches the depth of real Python with a simple function', () => { expect(runPlain('def f(n):\n    return 0 if n == 0 else 1 + f(n - 1)\nprint(f(900))\n').out).toBe('900\n') })
})
describe('input()', () => {
  const ask = 'name = input("Name? ")\nprint("Hello", name)\nn = int(input())\nprint(n * 2)\n'
  it('stops and asks, then goes on with the answers', () => {
    const a = runSource(ask, {}, 'all', { stdin: [] })
    expect([a.ask, a.error, a.out]).toEqual(['Name? ', null, 'Name? '])
    expect(a.frames.at(-1)).toMatchObject({ kind: 'end', line: 1, note: 'The program asks: **Name?**' })
    expect(runSource(ask, {}, 'all', { stdin: ['Ana'] }).ask).toBe('')
    const c = runSource(ask, {}, 'all', { stdin: ['Ana', '21'] })
    expect([c.ask, c.error, c.out]).toEqual([undefined, null, 'Name? Ana\nHello Ana\n21\n42\n'])
  })
  it('asks inside a function and shows its variables', () => { const t = runSource('def f(a):\n    return input("b? ")\nf(5)\n', {}, 'all', { stdin: [] }); expect(t.ask).toBe('b? '); expect(t.frames.at(-1)!.stack).toEqual(['f']); expect(t.frames.at(-1)!.vars).toEqual([['a', '5']]) })
  it('is not available where nobody can answer', () => { expect(runPlain('input()').error?.type).toBe('EOFError') })
  it('cannot be caught by the program', () => { expect(runSource('try:\n    input("x")\nexcept Exception:\n    print("no")\n', {}, 'all', { stdin: [] }).ask).toBe('x') })
})
it('gives other random numbers in every run of your own program, but the same ones in a lesson', () => {
  const t = 'import random\nprint(random.random())\n', out = (entropy?: number) => runSource(t, {}, 'all', { entropy }).out
  expect(out(1)).not.toBe(out(2)); expect(out(1)).toBe(out(1)); expect(out()).toBe(out())
})
describe('in plain words', () => {
  const say = (t: string, line = 1) => explain(t).get(line)
  it.each([
    ['total = total + n', 'Store the result of `total + n` under the name `total`.'], ['a, b = b, a', 'Swap `a` and `b`.'], ['x += 1', 'Add `1` to `x`.'], ['print("hi", x)', 'Show `"hi"` and `x` on the screen.'],
    ['for i in range(len(a)):\n    pass', 'Repeat the indented lines. `i` goes through the numbers from 0 to len(a) − 1.'], ['for i in range(9, 0, -2): pass', 'Repeat the indented lines. `i` goes through the numbers from 9 down to just before 0, in steps of 2.'],
    ['while x < 3: pass', 'Repeat the indented lines as long as `x` is smaller than `3`.'], ['if x not in seen: pass', 'If `x` is not in `seen`, run the indented lines below. If not, skip them.'], ['a.append(3)', 'Add `3` at the end of `a`.'], ['b = a[1:3]', 'Store the part of `a` from position 1 up to, but without, position 3 under the name `b`.'],
  ])('%s', (code, words) => { expect(say(code)).toBe(words) })
  it('says nothing about code with a mistake', () => { expect(explain('if x\n  y').size).toBe(0) })
  it('writes an expression back so that it means the same', () => { for (const e of ['(a + b) * c', 'a - (b - c)', '-(a + b)', '(a or b) and c', 'not (a and b)', '(-a) ** b', 'a ** (b ** c)', '(a if b else c) + 1', 'x[1:2, ::3]', 'f(*a, k=1, **b)', '[y for y in z if y]', '(lambda x: x)(3)', '{**a, "k": 1}', '(1,)']) expect(text(parseExpr(text(parseExpr(e))))).toBe(text(parseExpr(e))); expect(text(parseExpr('(a+b)*c-(d-e)'))).toBe('(a + b) * c - (d - e)') })
  it.each(scripts)('explains every line of %s that runs', (_c, s) => {
    const m = explain(readSource(s).shown.join('\n')), lines = new Set(runSource(s, {}, 'all').frames.map(f => f.line).filter(Boolean))
    for (const l of lines) expect(m.get(l), `line ${l}`).toMatch(/^[A-Z].*\.$/s)
    for (const w of m.values()) expect(w).not.toMatch(/undefined|\[object|NaN/)
  })
})
describe('missing lines', () => {
  it.each(scripts)('%s can be solved, and only by lines that work', (_c, s) => {
    const shown = readSource(s).shown, gaps = pickGaps(s, 3, 1), right = gaps.map(g => shown[g - 1])
    expect(gaps.length).toBeGreaterThanOrEqual(2)
    expect(pickGaps(s, 3, 1)).toEqual(gaps)
    expect(checkGaps(s, gaps, right).ok).toBe(true)
    expect(checkGaps(s, gaps, right.map(() => '')).ok).toBe(false)
    expect(checkGaps(s, gaps, right.map((r, i) => (i ? r : 'pass'))).ok).toBe(false)
  })
  const t = 'total = 0\nfor n in [1, 2, 3]:\n    total += n\nprint(total)\n'
  it('accepts another way to write the line', () => { const r = checkGaps(t, [3], ['total = n + total']); expect(r).toMatchObject({ ok: true, each: [{ ok: true, why: 'Written differently, and it works.' }] }) })
  it('names the mistake', () => { expect(checkGaps(t, [3], ['total += m']).each[0].why).toBe("NameError: name 'm' is not defined"); expect(checkGaps(t, [3], ['total -= n']).each[0].why).toMatch(/something else/) })
  it('does not hang on an endless loop', () => { expect(checkGaps('n = 3\nwhile n:\n    n -= 1\nprint(n)\n', [3], ['n += 1']).ok).toBe(false) })
})
describe('guess the next value', () => {
  const f = runSource('a = 1\nb = a + 4\nc = [b]\n', {}, 'all').frames
  it('asks for a short value that changes', () => { expect(nextValue(f[0], f[1])).toEqual({ name: 'b', answer: '5' }); expect(nextValue(f[1], f[2])).toBeNull(); expect(nextValue(f[2], f[3])).toBeNull(); expect(nextValue(undefined, f[0])).toBeNull() })
  it('is kind about the form', () => { expect([sameValue(' 5 ', '5'), sameValue('5.0', '5'), sameValue('ana', "'ana'"), sameValue('"ana"', "'ana'"), sameValue('true', 'True')]).toEqual([true, true, true, true, true]); expect([sameValue('6', '5'), sameValue('', '5'), sameValue('Ana', "'ana'")]).toEqual([false, false, false]) })
})
