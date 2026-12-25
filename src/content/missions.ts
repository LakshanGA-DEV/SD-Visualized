// Tasks for the design studio. A test tries every design and makes sure that each task can be solved within its budget.
import type { Goal, Load } from '../lib/studio'

export interface Mission { id: string; title: string; story: string; load: Load; goal: Goal; learn: string[] }
export const MISSIONS: Mission[] = [
  { id: 'reads', title: 'Everybody reads', story: 'A course website shows lessons. Almost every request only reads, and most people open the same few pages.', load: { rate: 400, reads: 0.96, ai: 0, incident: 'none' }, goal: { ok: 0.995, p95: 80, budget: 60 }, learn: ['SD041', 'SD052'] },
  { id: 'dead', title: 'A server dies', story: 'After 20 seconds one server stops. The visitors should hardly notice it.', load: { rate: 150, reads: 0.8, ai: 0, incident: 'server' }, goal: { ok: 0.985, p95: 150, budget: 110 }, learn: ['SD045', 'SD047'] },
  { id: 'slow', title: 'The slow assistant', story: 'Six of 100 requests ask an AI model, and the model needs more than a second. The normal pages must stay fast.', load: { rate: 60, reads: 0.85, ai: 0.06, incident: 'none' }, goal: { ok: 0.995, p95: 100, budget: 150, wait: 8000 }, learn: ['SD061', 'SD084'] },
  { id: 'exam', title: 'The evening before the exam', story: 'Four times as many students arrive within a second and stay for 15 seconds. Paying for the peak all day is too expensive.', load: { rate: 200, reads: 0.92, ai: 0, incident: 'spike' }, goal: { ok: 0.95, p95: 120, budget: 86 }, learn: ['SD007', 'SD048'] },
  { id: 'cold', title: 'The cold cache', story: 'The cache restarts and is empty. All reads fall on the database at the same moment.', load: { rate: 500, reads: 0.95, ai: 0, incident: 'cache' }, goal: { ok: 0.995, p95: 120, budget: 90 }, learn: ['SD044', 'SD043'] },
  { id: 'leader', title: 'The database fails', story: 'The main database stops for 20 seconds. Orders must still be saved.', load: { rate: 120, reads: 0.75, ai: 0, incident: 'database' }, goal: { ok: 0.99, p95: 2500, budget: 95 }, learn: ['SD052', 'SD055'] },
  { id: 'model', title: 'The model has a bad day', story: 'The model provider answers four times slower for 20 seconds. The website itself must not feel it.', load: { rate: 50, reads: 0.85, ai: 0.06, incident: 'model' }, goal: { ok: 0.99, p95: 100, budget: 180, wait: 25000 }, learn: ['SD058', 'SD065'] },
  { id: 'final', title: 'The whole platform', story: 'Many readers, some AI questions and a rush of visitors. Now everything counts at the same time.', load: { rate: 120, reads: 0.9, ai: 0.02, incident: 'spike' }, goal: { ok: 0.97, p95: 200, budget: 200, wait: 15000 }, learn: ['SD009', 'SD076'] },
]
