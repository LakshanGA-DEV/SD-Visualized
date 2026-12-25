// What a recorded run looks like. The engine describes pictures; the renderers in src/viz draw them.

/** cur = active now, done = finished, dim = out of play, bad = failed or removed, a to d = groups */
export type Tone = 'cur' | 'done' | 'dim' | 'bad' | 'a' | 'b' | 'c' | 'd'
export interface Ptr { label: string; i: number }
interface Base { title: string }
export interface ArrayPanel extends Base { kind: 'array' | 'bars' | 'queue' | 'stack'; cells: { t: string; v?: number; tone?: Tone }[]; ptrs: Ptr[]; hidden: number; note?: string }
export interface GridPanel extends Base { kind: 'grid'; rows: string[]; cols: string[]; cells: { t: string; tone?: Tone }[][] }
export interface MapPanel extends Base { kind: 'map'; entries: { k: string; v: string; tone?: Tone }[]; hidden: number }
export interface BucketsPanel extends Base { kind: 'buckets'; rows: { items: string[]; tone?: Tone }[] }
export interface LinkedPanel extends Base { kind: 'linked'; nodes: { id: number; t: string; next: number | null; prev?: number | null; tone?: Tone; ptrs: string[]; row: number }[]; doubly: boolean; loose: string[] }
export interface TreePanel extends Base { kind: 'tree'; nodes: { id: string; parent?: string; t: string; sub?: string; edge?: string; tone?: Tone; x: number; y: number }[]; w: number; h: number; hidden: number }
export interface GraphPanel extends Base { kind: 'graph'; nodes: { id: string; sub?: string; tone?: Tone; x: number; y: number }[]; edges: { a: string; b: string; w?: string; tone?: Tone }[]; directed: boolean }
export interface SystemPanel extends Base { kind: 'system'; nodes: { id: string; layer: number; row: number; badge?: string; tone?: Tone }[]; edges: { a: string; b: string; tone?: Tone; back?: boolean }[]; layers: number; rows: number }
export interface ChartPanel extends Base { kind: 'chart'; type: 'line' | 'bar'; series: { name: string; pts: [number, number][] }[]; labels?: string[]; x: string; y: string; limit?: number }
export interface HBarPanel extends Base { kind: 'hbar'; items: { label: string; v: number; t: string; tone?: Tone }[]; max: number }
export interface LanesPanel extends Base { kind: 'lanes'; lanes: string[]; items: { lane: number; a: number; b: number; t: string; tone?: Tone }[]; end: number; now?: number; unit: string }
export interface TablePanel extends Base { kind: 'table'; cols: string[]; rows: string[][]; at: number[]; hidden: number }
export interface SeqPanel extends Base { kind: 'seq'; actors: string[]; msgs: { a: number; b: number; t: string; tone?: Tone }[]; hidden: number }
export interface StatPanel extends Base { kind: 'stat'; items: { label: string; t: string }[] }
export interface PlanePanel extends Base { kind: 'plane'; pts: { x: number; y: number; t?: string; tone?: Tone }[]; lines: { a: [number, number]; b: [number, number]; tone?: Tone }[]; circle?: [number, number, number]; box: [number, number, number, number] }
export interface TextPanel extends Base { kind: 'text'; lines: string[]; at: number }
export interface BitsPanel extends Base { kind: 'bits'; rows: { label: string; bits: string; dec: string }[] }
export type Panel = ArrayPanel | GridPanel | MapPanel | BucketsPanel | LinkedPanel | TreePanel | GraphPanel | SystemPanel | ChartPanel | HBarPanel | LanesPanel | TablePanel | SeqPanel | StatPanel | PlanePanel | TextPanel | BitsPanel

export interface Frame {
  /** line in the shown code, 0 when the program has ended */
  line: number
  note: string
  kind: 'step' | 'end' | 'error'
  vars: [string, string][]
  /** running functions, outermost first */
  stack: string[]
  panels: Panel[]
  /** how much of the output has been printed */
  out: number
}
export interface Trace {
  frames: Frame[]
  code: string[]
  out: string
  error: { type: string; message: string; line: number } | null
  steps: number
  truncated: boolean
  ms: number
  /** the program has stopped at input() and asks this */
  ask?: string
}

export type Input = { name: string; label: string; line: number; value: string } & ({ type: 'range'; min: number; max: number; step: number } | { type: 'choice'; options: string[] } | { type: 'text' })
export interface Bench { label: string; theory: string; expr: string; sizes: number[] }
export interface Sweep { input: string; values: number[]; outputs: { label: string; expr: string }[] }
export type Mode = 'key' | 'all'
