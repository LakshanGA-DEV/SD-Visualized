import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { checkAnswer, measure, runPlain, runSource, sweep } from '../src/engine/run'
import { isLiteral, readSource, withInputs } from '../src/engine/source'

const file = (n: string) => readFileSync(new URL(`./reference/${n}`, import.meta.url), 'utf8')
describe('Python engine', () => {
  it('prints exactly what CPython printed for a broad language test', () => {
    const { out, error } = runPlain(file('language.py'))
    expect(error).toBeNull()
    expect(out).toBe(file('language.txt'))
  })
  it('stops an endless loop and says so', () => { expect(runSource('n = 0\nwhile True:\n    n += 1\n').error?.message).toMatch(/steps|loop|long/i) })
  it('stops endless recursion like Python does', () => { expect(runPlain('def f(n):\n    return f(n + 1)\nf(0)\n').error?.type).toBe('RecursionError') })
  it.each([['1/0', 'ZeroDivisionError', 1], ['x = 1\nprint(y)', 'NameError', 2], ['a = [1]\n\na[3]', 'IndexError', 3], ['if True\n  pass', 'SyntaxError', 1]])('reports %j as %s with its line', (code, type, line) => { const { error } = runSource(code); expect(error?.type).toBe(type); expect(error?.line).toBe(line) })
  it.each(['import os', 'import subprocess', 'open("a")', 'eval("1")', 'exec("x=1")', '__import__("os")', '(1).__class__.__bases__', '"".constructor', 'print.constructor("return 1")()', 'window', 'globalThis', 'x = {}\nx.__proto__'])('gives a script no way out: %s', code => { expect(runPlain(code).error).not.toBeNull() })
  it('keeps whole numbers exact at any size', () => { expect(runPlain('print(2 ** 100, -7 // 2, -7 % 3, 10 ** 20 + 1)').out).toBe('1267650600228229401496703205376 -4 2 100000000000000000001\n') })
})
describe('directives', () => {
  it('hides the comments of the app and keeps line numbers', () => { const s = readSource('#@ stat a\na = 1  #: a is {a}\nprint(a)\n'); expect(s.shown).toEqual(['a = 1', 'print(a)']); expect(s.map[2]).toBe(1) })
  it('shows only explained lines as key steps and every line on request', () => { const t = 'a = 1  #: a is {a}\nb = 2\nc = a + b  #: c is {c}\n'; expect(runSource(t).frames.slice(0, -1).map(f => f.note)).toEqual(['a is 1', 'c is 3']); expect(runSource(t, {}, 'all').frames.length).toBeGreaterThanOrEqual(3) })
  it('chooses the note and the arrows by the condition', () => {
    const t = '#@ system user>cache\nfor k in (1, 2):\n    if k == 1:  #: hit @user>cache+ || miss @user>cache!\n        pass\n', f = runSource(t).frames.slice(0, -1)
    expect(f.map(x => x.note)).toEqual(['hit', 'miss'])
    expect(f.map(x => { const p = x.panels[0]; return p.kind === 'system' ? p.edges[0].tone : '' })).toEqual(['done', 'bad'])
  })
  it('puts chosen values into the script', () => { expect(runSource('n = 3  #? Size 1..9\nprint(n * 2)\n', { n: '4' }).out).toBe('8\n') })
  it.each(['5', '-2.5', '"a b"', '[1, 2, [3]]', '{"a": 1}', '(1, 2)', 'True', 'None'])('accepts plain data: %s', v => { expect(isLiteral(v)).toBe(true) })
  it.each(['f()', '1 + 1', '[x]', '__import__', '1; print(2)', '1\nprint(2)', '"a" "b".x', 'lambda: 1', ''])('refuses anything else from a link: %j', v => { expect(isLiteral(v)).toBe(false); expect(withInputs('n = 3  #? Size 1..9\n', { n: v })).toBe('n = 3  #? Size 1..9\n') })
})
describe('measuring', () => {
  it('counts the same steps every time', () => { const t = '#% loop ; n ; f(n) ; 10,20,40\ndef f(n):\n    s = 0\n    for i in range(n):\n        s += i\n    return s\nf(3)\n', run = () => { const o: number[] = []; measure(t, (_l, _n, s) => o.push(s)); return o }, a = run(); expect(a).toEqual(run()); expect(a[2] - a[1]).toBe(2 * (a[1] - a[0])) })
  it('runs a script for several values', () => { const o: [string, number, number][] = []; sweep('#~ n=1,2,3 ; double:d\nn = 1  #? N 1..9\nd = n * 2\n', (l, x, y) => o.push([l, x, y])); expect(o).toEqual([['double', 1, 2], ['double', 2, 4], ['double', 3, 6]]) })
  it('grades answers and shows what came back', () => { const r = checkAnswer('def f(x):\n    return x + 1\n', [['f(1)', '2'], ['f(1)', '3']]); expect(r.checks.map(c => c.ok)).toEqual([true, false]); expect(r.checks[1].got).toBe('2') })
})
