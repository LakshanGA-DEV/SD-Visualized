// Charts of real runs: steps against input size, or results of a simulation for several inputs.
import { useEffect, useMemo, useState } from 'react'
import { readSource } from '../engine/source'
import type { ChartPanel } from '../engine/types'
import { Chart } from '../viz/Panels'
import { lab, Superseded } from '../worker/client'

type Series = Record<string, [number, number][]>
const THEORY: Record<string, (n: number) => number> = { '1': () => 1, 'log n': Math.log2, n: n => n, 'n log n': n => n * Math.log2(n), 'n^2': n => n * n, '1.618^n': n => 1.618 ** n }
const pretty = (t: string) => `O(${t.replace('n^2', 'n²').replace('1.618^n', '1.618ⁿ')})`

export function Steps({ script }: { script: string }) {
  const src = useMemo(() => readSource(script), [script]), [data, setData] = useState<Series>({}), [err, setErr] = useState('')
  useEffect(() => {
    if (!src.benches.length) return
    let live = true
    const acc: Series = {}
    setData({}); setErr('')
    lab.measure(script, ([l, x, y]) => { (acc[l] ??= []).push([x, y]) }).then(() => live && setData({ ...acc }), (e: Error) => live && !(e instanceof Superseded) && setErr(e.message))
    return () => { live = false }
  }, [script, src])
  if (!src.benches.length) return <p className="card pad">For this topic there is nothing to measure against the input size. The costs are in the lesson.</p>
  const ready = Object.keys(data).length > 0
  return (
    <div className="card pad"><h2 className="h3">Steps counted while the code really runs</h2>
      <p className="soft">One step is one executed statement or loop round, so the numbers are the same on every computer. The dashed line shows the growth that theory predicts, scaled to the last point.</p>
      {err ? <p className="note bad" role="alert">{err}</p> : !ready ? <span className="loading" role="status" aria-label="Measuring" /> : <div className="charts">{src.benches.map((b, i) => { const pts = data[b.label] ?? [], f = THEORY[b.theory] ?? (() => 1), last = pts[pts.length - 1], k = last ? last[1] / f(last[0]) : 0, th = pretty(b.theory), p: ChartPanel = { kind: 'chart', title: b.label, type: 'line', x: 'input size n', y: 'steps', series: [{ name: b.label, pts }, { name: th, pts: pts.length ? Array.from({ length: 30 }, (_, j) => { const n = pts[0][0] + ((last[0] - pts[0][0]) * j) / 29; return [n, k * f(n)] as [number, number] }) : [] }] }; return <figure key={i} className="panel"><figcaption>{b.label}: {th}</figcaption><Chart p={p} dash={[th]} /><table className="tbl mini"><thead><tr><th>n</th>{pts.map(q => <th key={q[0]}>{q[0]}</th>)}</tr></thead><tbody><tr><td>steps</td>{pts.map(q => <td key={q[0]}>{q[1]}</td>)}</tr></tbody></table></figure> })}</div>}
    </div>
  )
}
export function useSweep(script: string, over?: { input: string; values: number[] }) {
  const [data, setData] = useState<Series>({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false), key = JSON.stringify(over ?? null)
  useEffect(() => {
    if (!script || !readSource(script).sweep) return
    let live = true
    const acc: Series = {}
    setBusy(true); setErr('')
    lab.sweep(script, ([l, x, y]) => { (acc[l] ??= []).push([x, y]) }, JSON.parse(key) ?? undefined).then(() => { if (live) { setData({ ...acc }); setBusy(false) } }, (e: Error) => { if (live && !(e instanceof Superseded)) { setErr(e.message); setBusy(false) } })
    return () => { live = false }
  }, [script, key])
  return { data, err, busy }
}
export function WhatIf({ script }: { script: string }) {
  const src = useMemo(() => readSource(script), [script]), { data, err } = useSweep(script), s = src.sweep, label = src.inputs.find(i => i.name === s?.input)?.label ?? s?.input ?? ''
  if (!s) return null
  return (
    <div className="card pad"><h2 className="h3">What if “{label}” changes?</h2><p className="soft">The simulation runs again for each value. Every point is a real run of the script.</p>
      {err ? <p className="note bad" role="alert">{err}</p> : !Object.keys(data).length ? <span className="loading" role="status" aria-label="Running" /> : <div className="charts">{s.outputs.map(o => <figure key={o.label} className="panel"><figcaption>{o.label}</figcaption><Chart p={{ kind: 'chart', title: o.label, type: 'line', x: label, y: '', series: [{ name: '', pts: data[o.label] ?? [] }] }} /></figure>)}</div>}
    </div>
  )
}
