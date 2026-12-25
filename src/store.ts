// Everything the app remembers, in this browser only: progress, quiz results, reviews, notes, bookmarks and settings.
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { APP } from './content/app'

/** The four steps to finish a topic, from the curriculum. */
export const CHECKS = ['Explain', 'Implement', 'Apply', 'Retain'] as const
export const CHECK_TEXT = ['Define it, explain when it applies and identify a limitation.', 'Solve a small problem or build a working component without copying.', 'Use it in a project, test edge cases and compare alternatives.', 'Revisit it and explain your design choices without notes.'] as const
export interface Study { read?: boolean; watched?: boolean; best?: number; of?: number; tries?: number; box?: number; due?: string; filled?: number }
export interface LogItem { at: string; code: string; what: 'read' | 'watched' | 'quiz' | 'check' | 'interview' | 'practice'; ok: boolean; detail: string }
export interface Interview { id: string; at: string; task: string; score: number; passed: number; tests: number; minutes: number }
export interface Plan { goal: string; minutes: number; known: string[]; start: string }

interface Data {
  progress: Record<string, boolean[]>
  study: Record<string, Study>
  activity: Record<string, number>
  notes: Record<string, string>
  marks: string[]
  log: LogItem[]
  interviews: Interview[]
  drafts: Record<string, string>
  plan: Plan | null
}
interface State extends Data {
  last: string | null
  speed: number
  mode: 'key' | 'all'
  side: string
  calm: boolean
  remind: boolean
  set: (v: Partial<Pick<State, 'last' | 'speed' | 'mode' | 'side' | 'calm' | 'remind' | 'plan'>>) => void
  toggleCheck: (code: string, i: number) => void
  markRead: (code: string) => void
  markWatched: (code: string) => void
  finishQuiz: (code: string, score: number, of: number) => void
  /** the missing lines of a script were filled in */
  finishPractice: (code: string, lines: number, shown: number) => void
  setNote: (code: string, text: string) => void
  toggleMark: (code: string) => void
  setDraft: (id: string, text: string | null) => void
  addInterview: (r: Interview) => void
  restore: (d: Data) => void
  reset: () => void
}

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const addDays = (key: string, n: number) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d + n)) }
/** Days in a row with some study. Today may still be empty without breaking the streak. */
export function streak(activity: Record<string, number>, today = dayKey()): number { let d = activity[today] ? today : addDays(today, -1), n = 0; while (activity[d]) { n++; d = addDays(d, -1) } return n }
/** Days until the next review at each level. A weak quiz sends the topic back to the first. */
export const REVIEW_GAPS = [1, 3, 7, 21, 60]
export function nextReview(s: Study, score: number, of: number, today = dayKey()): Study {
  const good = of > 0 && score / of >= 2 / 3, early = s.due !== undefined && s.due > today // answering again early does not skip a level
  const box = !good ? 0 : s.box === undefined ? 0 : early ? s.box : Math.min(REVIEW_GAPS.length - 1, s.box + 1)
  return { ...s, best: Math.max(s.best ?? 0, score), of, tries: (s.tries ?? 0) + 1, box, due: good && early ? s.due : addDays(today, REVIEW_GAPS[box]) }
}
export type Status = 'new' | 'learning' | 'mastered'
export const quizPassed = (s?: Study) => !!s?.of && (s.best ?? 0) === s.of
export function topicProgress(checks: boolean[] | undefined, s: Study | undefined) {
  const auto = [!!s?.read, !!s?.watched, quizPassed(s)], ticks = checks ?? [false, false, false, false], mastered = ticks.every(Boolean), done = [...auto, ...ticks].filter(Boolean).length
  return { status: (mastered ? 'mastered' : done || s?.of ? 'learning' : 'new') as Status, percent: mastered ? 100 : Math.round((100 * done) / 7), auto }
}
export const dueCodes = (study: Record<string, Study>, today = dayKey()) => Object.entries(study).filter(([, s]) => s.due && s.due <= today).sort((a, b) => (a[1].due! < b[1].due! ? -1 : 1)).map(([c]) => c)

// Browser storage can be blocked or full. The app then keeps working and forgets when it is closed.
const storage = createJSONStorage(() => {
  try { localStorage.setItem('__probe__', '1'); localStorage.removeItem('__probe__'); return localStorage } catch {
    const mem = new Map<string, string>()
    return { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) }
  }
})
const LOG = 2000 // enough for the statistics of several months
const EMPTY: Data = { progress: {}, study: {}, activity: {}, notes: {}, marks: [], log: [], interviews: [], drafts: {}, plan: null }
const did = (s: State, code: string, what: LogItem['what'], ok: boolean, detail: string) => ({ activity: { ...s.activity, [dayKey()]: (s.activity[dayKey()] ?? 0) + 1 }, log: [{ at: new Date().toISOString(), code, what, ok, detail }, ...s.log].slice(0, LOG) })
const study = (s: State, code: string, v: Study) => ({ study: { ...s.study, [code]: { ...s.study[code], ...v } } })

const entries = (v: unknown): [string, any][] => (v && typeof v === 'object' && !Array.isArray(v) ? Object.entries(v) : [])
const isDay = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d), int = (n: unknown, hi: number) => (Number.isInteger(n) && (n as number) >= 0 && (n as number) <= hi ? (n as number) : undefined)

export const useStore = create<State>()(persist(set => ({
  ...EMPTY, last: null, speed: 1, mode: 'key', side: 'code', calm: false, remind: false,
  set: v => set(v),
  toggleCheck: (code, i) => set(s => { const cur = s.progress[code]?.slice() ?? [false, false, false, false]; cur[i] = !cur[i]; return { progress: { ...s.progress, [code]: cur }, ...(cur[i] ? did(s, code, 'check', true, CHECKS[i]) : {}) } }),
  markRead: code => set(s => (s.study[code]?.read ? s : { ...study(s, code, { read: true }), ...did(s, code, 'read', true, 'Lesson read') })),
  markWatched: code => set(s => (s.study[code]?.watched ? s : { ...study(s, code, { watched: true }), ...did(s, code, 'watched', true, 'Watched to the end') })),
  finishQuiz: (code, score, of) => set(s => ({ study: { ...s.study, [code]: nextReview(s.study[code] ?? {}, score, of) }, ...did(s, code, 'quiz', score === of, `Quiz ${score} of ${of}`) })),
  finishPractice: (code, lines, shown) => set(s => ({ ...(shown ? {} : study(s, code, { filled: (s.study[code]?.filled ?? 0) + 1 })), ...did(s, code, 'practice', !shown, `${lines} line${lines === 1 ? '' : 's'} filled in${shown ? `, ${shown} shown` : ''}`) })),
  setNote: (code, text) => set(s => { const notes = { ...s.notes }; if (text.trim()) notes[code] = text.slice(0, 20000); else delete notes[code]; return { notes } }),
  toggleMark: code => set(s => ({ marks: s.marks.includes(code) ? s.marks.filter(c => c !== code) : [code, ...s.marks] })),
  setDraft: (id, text) => set(s => { const drafts = { ...s.drafts }; if (text === null) delete drafts[id]; else drafts[id] = text.slice(0, 40000); return { drafts } }),
  addInterview: r => set(s => ({ interviews: [r, ...s.interviews].slice(0, 100), ...did(s, r.task, 'interview', r.score >= 7, `Interview ${r.score}/10`) })),
  // merging keeps the better value of both sides, so an old backup never deletes newer work
  restore: d => set(s => ({
    progress: { ...s.progress, ...Object.fromEntries(Object.entries(d.progress).map(([c, v]) => [c, v.map((on, i) => on || (s.progress[c]?.[i] ?? false))])) },
    study: { ...s.study, ...Object.fromEntries(Object.entries(d.study).map(([c, v]) => { const m = s.study[c] ?? {}, newer = (v.tries ?? 0) > (m.tries ?? 0) ? v : m; return [c, { ...newer, read: m.read || v.read, watched: m.watched || v.watched, filled: Math.max(m.filled ?? 0, v.filled ?? 0) || undefined, best: Math.max(m.best ?? 0, v.best ?? 0) || newer.best }] })) },
    activity: { ...s.activity, ...Object.fromEntries(Object.entries(d.activity).map(([k, n]) => [k, Math.max(n, s.activity[k] ?? 0)])) },
    notes: { ...d.notes, ...s.notes }, drafts: { ...d.drafts, ...s.drafts }, marks: [...new Set([...s.marks, ...d.marks])], plan: s.plan ?? d.plan,
    log: [...s.log, ...d.log.filter(x => !s.log.some(y => y.at === x.at && y.code === x.code))].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, LOG),
    interviews: [...s.interviews, ...d.interviews.filter(x => !s.interviews.some(y => y.id === x.id))].slice(0, 100),
  })),
  reset: () => set({ ...EMPTY, last: null }),
}), {
  name: APP.storage, storage, version: 1,
  // saved data can be damaged or come from another version: whatever makes no sense is dropped, the rest is kept
  merge: (saved, now) => {
    const v = (saved && typeof saved === 'object' ? saved : {}) as Partial<State>
    return { ...now, ...clean(v), last: typeof v.last === 'string' && APP.code.test(v.last) ? v.last : null, speed: [0.5, 1, 2, 4, 8].includes(v.speed!) ? v.speed! : now.speed, mode: v.mode === 'all' ? 'all' : 'key', side: typeof v.side === 'string' ? v.side : now.side, calm: v.calm === true, remind: v.remind === true }
  },
}))

// Two open tabs share one storage. Without this, the older tab would overwrite what the newer one has saved.
if (typeof window !== 'undefined') window.addEventListener('storage', e => { if (e.key === APP.storage && e.newValue) void useStore.persist.rehydrate() })

// ---------------------------------------------------------------- backup file
export const encodeBackup = (s: Data) => JSON.stringify({ type: APP.storage, version: 1, ...Object.fromEntries(Object.keys(EMPTY).map(k => [k, s[k as keyof Data]])) }, null, 1)
/** Reads a backup. Returns null for any other file, and drops values that make no sense. */
export function decodeBackup(text: string): Data | null { try { const v = JSON.parse(text); return v?.type === APP.storage ? clean(v) : null } catch { return null } }
/** Keeps only values of the right form. */
function clean(v: any): Data {
  const known = (c: string) => APP.code.test(c), when = (x: any) => typeof x?.at === 'string' && !Number.isNaN(Date.parse(x.at))
  return {
    progress: Object.fromEntries(entries(v.progress).filter(([c, a]) => known(c) && Array.isArray(a) && a.length === 4 && a.every((b: unknown) => typeof b === 'boolean'))),
    study: Object.fromEntries(entries(v.study).filter(([c, s]) => known(c) && s && typeof s === 'object').map(([c, s]) => [c, { read: s.read === true || undefined, watched: s.watched === true || undefined, best: int(s.best, 50), of: int(s.of, 50), tries: int(s.tries, 1e5), box: int(s.box, REVIEW_GAPS.length - 1), due: isDay(s.due) ? s.due : undefined, filled: int(s.filled, 1e5) }])),
    activity: Object.fromEntries(entries(v.activity).filter(([d, n]) => isDay(d) && int(n, 1e5) !== undefined)),
    notes: Object.fromEntries(entries(v.notes).filter(([c, t]) => known(c) && typeof t === 'string')), drafts: Object.fromEntries(entries(v.drafts).filter(([, t]) => typeof t === 'string')),
    marks: Array.isArray(v.marks) ? v.marks.filter((c: unknown) => typeof c === 'string' && known(c)) : [],
    log: Array.isArray(v.log) ? v.log.filter((x: any) => when(x) && typeof x.code === 'string' && ['read', 'watched', 'quiz', 'check', 'interview', 'practice'].includes(x.what)).map((x: any) => ({ at: x.at, code: x.code, what: x.what, ok: x.ok === true, detail: String(x.detail ?? '').slice(0, 80) })).slice(0, LOG) : [],
    interviews: Array.isArray(v.interviews) ? v.interviews.filter((x: any) => when(x) && typeof x.id === 'string' && typeof x.task === 'string' && Number.isFinite(x.score)).map((x: any) => ({ id: x.id, at: x.at, task: x.task, score: Math.max(0, Math.min(10, x.score)), passed: int(x.passed, 100) ?? 0, tests: int(x.tests, 100) ?? 0, minutes: int(x.minutes, 1e4) ?? 0 })).slice(0, 100) : [],
    plan: v.plan && typeof v.plan.goal === 'string' && isDay(v.plan.start) ? { goal: v.plan.goal, minutes: int(v.plan.minutes, 600) ?? 60, known: Array.isArray(v.plan.known) ? v.plan.known.filter((x: unknown) => typeof x === 'string') : [], start: v.plan.start } : null,
  }
}
export function saveFile(name: string, text: string, type: string) { const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type })); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000) }
