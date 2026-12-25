import { beforeEach, describe, expect, it } from 'vitest'
import { APP } from '../src/content/app'
import { addDays, dayKey, decodeBackup, dueCodes, encodeBackup, nextReview, REVIEW_GAPS, streak, topicProgress, useStore } from '../src/store'

const A = APP.first, B = A.slice(0, -1) + '2', s = () => useStore.getState()
beforeEach(() => s().reset())
describe('reviews', () => {
  it('waits longer after each success and starts again after a weak quiz', () => { let day = '2026-01-01', x = {}; for (const gap of REVIEW_GAPS) { x = nextReview(x, 2, 2, day); expect((x as { due: string }).due).toBe(addDays(day, gap)); day = addDays(day, gap) } expect(nextReview(x, 1, 2, day)).toMatchObject({ box: 0, due: addDays(day, 1), best: 2 }) })
  it('does not skip a level when a quiz is repeated early', () => { const x = nextReview({}, 2, 2, '2026-01-01'); expect(nextReview(x, 2, 2, '2026-01-01')).toMatchObject({ box: 0, due: '2026-01-02' }) })
  it('lists what is due, oldest first', () => { expect(dueCodes({ [A]: { due: '2026-01-05' }, [B]: { due: '2026-01-02' } }, '2026-01-05')).toEqual([B, A]) })
})
it('crosses months, leap days and years', () => { expect(addDays('2028-02-28', 1)).toBe('2028-02-29'); expect(addDays('2026-12-31', 1)).toBe('2027-01-01'); expect(addDays('2026-03-01', -1)).toBe('2026-02-28') })
it('counts days in a row and allows that today is still empty', () => { expect(streak({ '2026-01-03': 1, '2026-01-04': 2 }, '2026-01-05')).toBe(2); expect(streak({ '2026-01-03': 1 }, '2026-01-05')).toBe(0) })
it('calls a topic mastered only when all four steps are ticked', () => { expect(topicProgress(undefined, { read: true, watched: true, best: 2, of: 2 }).status).toBe('learning'); expect(topicProgress([true, true, true, true], undefined)).toMatchObject({ status: 'mastered', percent: 100 }); expect(topicProgress(undefined, undefined)).toMatchObject({ status: 'new', percent: 0 }) })
describe('backup', () => {
  it('comes back complete', () => { s().markRead(A); s().finishQuiz(A, 2, 2); s().toggleCheck(B, 1); s().setNote(A, 'my words'); s().toggleMark(B); s().setDraft(A, 'x = 1'); const text = encodeBackup(s()); s().reset(); s().restore(decodeBackup(text)!); expect(s().study[A]).toMatchObject({ read: true, best: 2, of: 2 }); expect(s().progress[B]).toEqual([false, true, false, false]); expect(s().notes[A]).toBe('my words'); expect(s().marks).toEqual([B]); expect(s().drafts[A]).toBe('x = 1'); expect(s().log).toHaveLength(3); expect(s().activity[dayKey()]).toBe(3) })
  it('never replaces newer work with older work', () => { const old = encodeBackup(s()); s().finishQuiz(A, 2, 2); s().toggleCheck(A, 0); s().restore(decodeBackup(old)!); expect(s().study[A].best).toBe(2); expect(s().progress[A][0]).toBe(true) })
  it.each(['', '{}', 'null', '[1]', '{"type":"other-app"}', '<html>'])('refuses a foreign file: %j', t => { expect(decodeBackup(t)).toBeNull() })
  it('drops values that make no sense', () => { const d = decodeBackup(JSON.stringify({ type: APP.storage, study: { [A]: { best: 'x', of: -1, due: 'soon', box: 99 }, XX9: { read: true } }, progress: { [A]: [1, 2] }, log: [{ at: 'never' }], marks: [5, 'XX9'], activity: { '2026-01-01': -4 }, notes: { [A]: 7 } }))!; expect(d.study).toEqual({ [A]: {} }); expect([d.progress, d.log, d.marks, d.activity, d.notes]).toEqual([{}, [], [], {}, {}]) })
})
describe('saved data', () => {
  const load = (state: unknown) => { const o = useStore.persist.getOptions(); return o.merge!(state, useStore.getInitialState()) }
  it('survives damage: nonsense is dropped, the rest is kept', () => {
    const v = load({ progress: null, study: { [A]: { read: true, best: 'x' }, nope: 3 }, activity: 'x', notes: { [A]: 'mine' }, marks: 7, log: [null, 5], interviews: {}, drafts: null, plan: 4, speed: 'fast', last: 9, mode: 'zzz' })
    expect(v).toMatchObject({ progress: {}, study: { [A]: { read: true } }, activity: {}, notes: { [A]: 'mine' }, marks: [], log: [], interviews: [], drafts: {}, plan: null, speed: 1, last: null, mode: 'key' })
    for (const x of [null, undefined, 5, 'x', []]) expect(load(x)).toMatchObject({ study: {}, log: [] })
  })
  it('keeps enough history for the monthly numbers', () => { for (let i = 0; i < 600; i++) s().finishQuiz(A, 1, 2); expect(s().log).toHaveLength(600) })
  it('counts only rounds that were solved without looking', () => { s().finishPractice(A, 3, 1); expect(s().study[A]?.filled).toBeUndefined(); s().finishPractice(A, 3, 0); expect(s().study[A]?.filled).toBe(1); expect(s().log[0]).toMatchObject({ what: 'practice', ok: true, detail: '3 lines filled in' }) })
})
