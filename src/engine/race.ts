// Runs one algorithm on a list and keeps a picture of the list for every change, with the number of steps so far.
import { Program, type Env, type Tracer } from '../py/interp'
import { isNum, num, state } from '../py/values'

export interface Shot { n: number; a: number[]; at: number[] }
export interface Lap { shots: Shot[]; steps: number; result: string; error: string | null }
/** `watch`: variables that hold a position in the list, so that the reader sees where the algorithm looks. */
export function lap(code: string, call: string, data: number[], watch: string[]): Lap {
  const p = new Program()
  let start = -1
  const list: any[] = [...data], shots: Shot[] = [{ n: 0, a: [...data], at: [] }]
  p.globals.vars.set('data', list)
  const tracer: Tracer = {
    enter() { if (start < 0) start = state.ops }, // counting begins with the call, not with the def lines
    leave() { /* a return is no picture */ },
    step(_line: number, env: Env) {
      if (start < 0) return
      const last = shots[shots.length - 1], at = [...new Set(watch.map(w => env.vars.get(w)).filter(v => isNum(v)).map(v => num(v)).filter(v => Number.isInteger(v) && v >= 0 && v < list.length))]
      if (shots.length < 6000 && (last.at.join() !== at.join() || last.a.some((v, i) => v !== list[i]))) shots.push({ n: state.ops - start, a: list.map(num), at })
    },
  }
  const e = p.run(`${code}\nresult = ${call}`, tracer, 2e6), steps = Math.max(0, state.ops - start)
  shots.push({ n: steps, a: list.map(num), at: [] })
  return { shots, steps, result: e ? '' : String(p.eval('repr(result)')), error: e && `${e.type}: ${e.message}` }
}
/** The last picture at or before a number of steps. */
export function shotAt(shots: Shot[], n: number): Shot { let lo = 0, hi = shots.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (shots[m].n <= n) lo = m; else hi = m - 1 } return shots[lo] }
