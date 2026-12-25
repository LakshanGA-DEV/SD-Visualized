// A small Markdown reader: paragraphs, lists, tables, `code`, **bold**, *emphasis* and links between topics.
import { Fragment, memo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { APP } from '../content/app'
import { TOPIC_BY_CODE } from '../content/topics'

const TOKEN = new RegExp(`\`([^\`]+)\`|\\*\\*(.+?)\\*\\*|${APP.link.source}`, 'g')
export function Inline({ text }: { text: string }) {
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(TOKEN)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    if (m[1] !== undefined) out.push(<code>{m[1]}</code>)
    else if (m[2] !== undefined) out.push(<strong><Inline text={m[2]} /></strong>)
    else out.push(TOPIC_BY_CODE[m[3]] ? <Link to={`/learn/${m[3]}`} title={TOPIC_BY_CODE[m[3]].title}>{m[3]}</Link> : m[3])
    last = m.index + m[0].length
  }
  out.push(text.slice(last))
  return <>{out.map((n, i) => <Fragment key={i}>{n}</Fragment>)}</>
}
const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim())
/** Lines that belong together: a list, a table or a paragraph. */
function blocks(src: string): string[][] {
  const kind = (l: string) => (/^\d+\. /.test(l) ? 'ol' : l.startsWith('- ') ? 'ul' : l.startsWith('|') ? 'table' : 'p'), out: string[][] = []
  let prev = ''
  for (const l of src.split('\n')) { if (!l.trim()) { prev = ''; continue } const k = kind(l); if (k === prev) out[out.length - 1].push(l); else out.push([l]); prev = k }
  return out
}
function Markdown({ src }: { src: string }) {
  return <>{blocks(src).map((ls, i) => {
    const f = ls[0]
    if (f.startsWith('|')) return <div key={i} className="scroll" tabIndex={0}><table className="tbl lesson"><thead><tr>{cells(f).map((c, j) => <th key={j}>{c ? <Inline text={c} /> : <span className="sr-only">Row</span>}</th>)}</tr></thead><tbody>{ls.slice(2).map((l, r) => <tr key={r}>{cells(l).map((c, j) => <td key={j}><Inline text={c} /></td>)}</tr>)}</tbody></table></div>
    if (/^\d+\. /.test(f)) return <ol key={i}>{ls.map((l, j) => <li key={j}><Inline text={l.replace(/^\d+\. /, '')} /></li>)}</ol>
    if (f.startsWith('- ')) return <ul key={i}>{ls.map((l, j) => <li key={j}><Inline text={l.slice(2)} /></li>)}</ul>
    return <p key={i}><Inline text={ls.join(' ')} /></p>
  })}</>
}
export default memo(Markdown)
