// Everything the dashboard shows is computed here from the stored log. There are no made-up numbers.
import { MODULES, TOPICS, topicsOf } from '../content/topics'
import { addDays, dayKey, quizPassed, topicProgress, type LogItem, type Study } from '../store'

export interface Saved { log: LogItem[]; study: Record<string, Study>; progress: Record<string, boolean[]>; activity: Record<string, number> }
export const quizOf = (x: LogItem): [number, number] | null => { const m = x.what === 'quiz' ? /(\d+) of (\d+)/.exec(x.detail) : null; return m ? [+m[1], +m[2]] : null }
const day = (x: LogItem) => dayKey(new Date(x.at))
export interface Totals { actions: number; answers: number; right: number; missed: number; watched: number; read: number }
export function totals(log: LogItem[], from: string, to: string): Totals {
  const t: Totals = { actions: 0, answers: 0, right: 0, missed: 0, watched: 0, read: 0 }
  for (const x of log) {
    const d = day(x)
    if (d < from || d > to) continue
    t.actions++
    if (x.what === 'watched') t.watched++
    if (x.what === 'read') t.read++
    const q = quizOf(x)
    if (q) { t.right += q[0]; t.answers += q[1]; t.missed += q[1] - q[0] }
  }
  return t
}
/** The chosen number of days and the same number of days before them. */
export function period(log: LogItem[], days: number, today = dayKey()): { now: Totals; before: Totals; from: string } { const from = addDays(today, 1 - days); return { from, now: totals(log, from, today), before: totals(log, addDays(from, -days), addDays(from, -1)) } }
/** Change in percent, or null when there is nothing to compare with. */
export const change = (now: number, before: number): number | null => (before > 0 ? Math.round((100 * (now - before)) / before) : null)
export interface DayPoint { day: string; right: number; missed: number; actions: number }
export function perDay(log: LogItem[], days: number, today = dayKey()): DayPoint[] {
  const out = Array.from({ length: days }, (_, i) => ({ day: addDays(today, i + 1 - days), right: 0, missed: 0, actions: 0 })), at = new Map(out.map(p => [p.day, p]))
  for (const x of log) { const p = at.get(day(x)); if (!p) continue; p.actions++; const q = quizOf(x); if (q) { p.right += q[0]; p.missed += q[1] - q[0] } }
  return out
}
export interface ModuleRow { id: string; name: string; short: string; percent: number; mastered: number; score: number | null; started: boolean }
const SHORT: Record<string, string> = { S01: 'Requirements', S02: 'Structure', S03: 'Networking', S04: 'Databases', S05: 'Scaling', S06: 'Distributed', S07: 'Messaging', S08: 'Production', S09: 'AI systems' }
export const shortName = (id: string) => SHORT[id] ?? id
export function moduleRows(s: Pick<Saved, 'study' | 'progress'>): ModuleRow[] {
  return MODULES.map(m => {
    const ts = topicsOf(m.id), ps = ts.map(t => topicProgress(s.progress[t.code], s.study[t.code])), quizzes = ts.map(t => s.study[t.code]).filter(q => q?.of)
    const best = quizzes.reduce((n, q) => n + (q!.best ?? 0), 0), of = quizzes.reduce((n, q) => n + q!.of!, 0)
    return { id: m.id, name: m.name, short: shortName(m.id), percent: Math.round(ps.reduce((n, p) => n + p.percent, 0) / ts.length), mastered: ps.filter(p => p.status === 'mastered').length, score: of ? Math.round((100 * best) / of) : null, started: ps.some(p => p.status !== 'new') }
  })
}
export interface Split { mastered: number; learning: number; fresh: number }
export function split(s: Pick<Saved, 'study' | 'progress'>): Split { const st = TOPICS.map(t => topicProgress(s.progress[t.code], s.study[t.code]).status); return { mastered: st.filter(x => x === 'mastered').length, learning: st.filter(x => x === 'learning').length, fresh: st.filter(x => x === 'new').length } }
/** Best results of all quizzes, grouped by how many answers were right. */
export function scoreGroups(study: Record<string, Study>): { label: string; n: number }[] { const g = [0, 0, 0]; for (const s of Object.values(study)) if (s.of) g[quizPassed(s) ? 2 : (s.best ?? 0) > 0 ? 1 : 0]++; return [{ label: 'none right', n: g[0] }, { label: 'one right', n: g[1] }, { label: 'all right', n: g[2] }] }
export function ago(iso: string, now = Date.now()): string { const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000)); return m < 1 ? 'now' : m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d` }
export const niceDay = (key: string) => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) }
