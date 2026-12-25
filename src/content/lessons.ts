// Reads the lesson files. Each topic has a Markdown text and a Python script whose real output is saved in outputs.json.
import outputs from './outputs.json'
import { readSource } from '../engine/source'

export interface Section { id: string; title: string; body: string }
export interface Question { q: string; options: { text: string; right: boolean }[]; why: string }
export interface Lesson { code: string; minutes: number; sections: Section[]; quiz: Question[]; script: string; output: string }
/** The headings every lesson has, in this order. */
export const HEADINGS = ['Intuition', 'Why it exists', 'How it works', 'Worked example', 'Cost and trade-offs', 'In real projects', 'Common mistakes', 'Practice', 'Remember', 'Quiz'] as const
export const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '')

const texts = import.meta.glob<string>('./lessons/*.md', { query: '?raw', import: 'default' })
const scripts = import.meta.glob<string>('./python/*.py', { query: '?raw', import: 'default' })

export function parseLesson(code: string, md: string, script: string): Lesson {
  const parts = md.replace(/\r/g, '').split(/^## /m).slice(1).map(p => { const k = p.indexOf('\n'); return { title: p.slice(0, k).trim(), body: p.slice(k + 1).trim() } })
  const quiz = (parts.find(p => p.title === 'Quiz')?.body ?? '').split(/^\? /m).slice(1).map(b => { const ls = b.trim().split('\n').map(l => l.trim()).filter(Boolean); return { q: ls[0], options: ls.filter(l => /^[-*] /.test(l)).map(l => ({ text: l.slice(2), right: l[0] === '*' })), why: ls.filter(l => l.startsWith('> ')).map(l => l.slice(2)).join(' ') } })
  const sections = parts.filter(p => p.title !== 'Quiz').map(p => ({ id: slug(p.title), ...p }))
  return { code, sections, quiz, script, output: (outputs as Record<string, string>)[code] ?? '', minutes: Math.max(4, Math.round(sections.reduce((n, p) => n + p.body.split(/\s+/).length, 0) / 110) + 2) }
}
export async function loadLesson(code: string): Promise<Lesson> { const [md, py] = await Promise.all([texts[`./lessons/${code}.md`](), scripts[`./python/${code}.py`]()]); return parseLesson(code, md, py) }
export const loadScript = (code: string) => scripts[`./python/${code}.py`]()
/** The script without the app's own comments, ready to run anywhere. */
export const cleanScript = (script: string) => readSource(script).shown.join('\n') + '\n'
