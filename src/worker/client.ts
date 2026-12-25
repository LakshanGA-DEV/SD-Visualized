// Talks to the worker. A run that takes too long is stopped by replacing the worker; while one run is busy, only the newest request waits.
import type { Filled } from '../engine/practice'
import type { Check } from '../engine/run'
import type { Lap } from '../engine/race'
import type { World } from '../py/interp'
import type { Mode, Trace } from '../engine/types'

export class Superseded extends Error {}
type Job = { msg: object; ok: (v: any) => void; no: (e: Error) => void; part?: (p: [string, number, number]) => void; limit: number }
class Client {
  private w: Worker | null = null
  private now: (Job & { id: number; timer: number }) | null = null
  private wait: Job | null = null
  private n = 0
  private get worker() {
    if (!this.w) {
      this.w = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' })
      this.w.onmessage = ev => {
        const j = this.now
        if (!j || ev.data.id !== j.id) return
        if (ev.data.part) { j.part?.(ev.data.part); return }
        this.end()
        if (ev.data.error !== undefined) j.no(new Error(ev.data.error)); else j.ok(ev.data.done)
        this.next()
      }
      this.w.onerror = ev => this.kill(new Error(ev.message || 'The Python engine stopped. It has been restarted.'))
    }
    return this.w
  }
  private end() { if (this.now) clearTimeout(this.now.timer); this.now = null }
  private kill(e: Error) { this.w?.terminate(); this.w = null; const j = this.now; this.end(); j?.no(e); this.next() }
  private next() {
    if (this.now || !this.wait) return
    const j = this.wait, id = ++this.n
    this.wait = null
    this.now = { ...j, id, timer: window.setTimeout(() => this.kill(new Error(`Stopped after ${j.limit / 1000} seconds. Try smaller values, or look for an endless loop.`)), j.limit) }
    this.worker.postMessage({ ...j.msg, id })
  }
  private ask<T>(msg: object, limit: number, part?: Job['part']) { return new Promise<T>((ok, no) => { this.wait?.no(new Superseded()); this.wait = { msg, ok, no, part, limit }; this.next() }) }
  run(text: string, values: Record<string, string>, mode: Mode, world?: World) { return this.ask<Trace>({ type: 'run', text, values, mode, world }, 9000) }
  gaps(text: string, n: number, seed: number) { return this.ask<number[]>({ type: 'gaps', text, n, seed }, 20000) }
  lap(code: string, call: string, data: number[], watch: string[]) { return this.ask<Lap>({ type: 'lap', code, call, data, watch }, 9000) }
  fill(text: string, lines: number[], answers: string[]) { return this.ask<Filled>({ type: 'fill', text, lines, answers }, 20000) }
  check(text: string, tests: [string, string][]) { return this.ask<{ checks: Check[]; error: string | null; out: string }>({ type: 'check', text, tests }, 9000) }
  measure(text: string, part: Job['part']) { return this.ask<true>({ type: 'measure', text }, 30000, part) }
  sweep(text: string, part: Job['part'], over?: { input: string; values: number[] }) { return this.ask<true>({ type: 'sweep', text, over }, 40000, part) }
}
export const engine = new Client()
/** Measurements use their own worker, so they never delay a run. */
export const lab = new Client()
