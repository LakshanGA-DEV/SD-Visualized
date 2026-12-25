/// <reference lib="webworker" />
// Python runs here, away from the page, so a slow program can never freeze the screen.
import { checkAnswer, measure, runSource, sweep } from '../engine/run'
import type { Mode } from '../engine/types'

export type Request =
  | { type: 'run'; id: number; text: string; values: Record<string, string>; mode: Mode }
  | { type: 'measure'; id: number; text: string }
  | { type: 'sweep'; id: number; text: string; over?: { input: string; values: number[] } }
  | { type: 'check'; id: number; text: string; tests: [string, string][] }

const post = (m: unknown) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m)
self.onmessage = (ev: MessageEvent<Request>) => {
  const m = ev.data
  try {
    if (m.type === 'run') post({ id: m.id, done: runSource(m.text, m.values, m.mode) })
    else if (m.type === 'check') post({ id: m.id, done: checkAnswer(m.text, m.tests) })
    else {
      const part = (label: string, x: number, y: number) => post({ id: m.id, part: [label, x, y] })
      if (m.type === 'measure') measure(m.text, part)
      else sweep(m.text, part, m.over)
      post({ id: m.id, done: true })
    }
  } catch (e) { post({ id: m.id, error: e instanceof Error ? e.message : String(e) }) }
}
