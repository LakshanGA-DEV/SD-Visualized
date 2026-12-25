// Python text with colours: read-only, with a running line, or as an editor.
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

const TOKEN = /(#.*$)|([fFrRbB]{0,2}(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'))|\b(def|for|in|if|elif|else|while|return|break|continue|and|or|not|import|from|as|assert|lambda|with|class|pass|yield|is|try|except|finally|raise|global|nonlocal|del)\b|\b(True|False|None|\d[\d_]*(?:\.\d+)?(?:e-?\d+)?)\b|\b(print|len|range|min|max|sum|sorted|enumerate|zip|set|dict|list|tuple|int|float|str|abs|any|all|round|isinstance|super|map|reversed)(?=\()/gm
export function paint(src: string): ReactNode {
  const out: ReactNode[] = []
  let last = 0
  for (const m of src.matchAll(TOKEN)) { if (m.index > last) out.push(src.slice(last, m.index)); out.push(<span className={m[1] ? (/^#[@:?%~$-]/.test(m[0]) ? 'k-app' : 'k-cm') : m[2] ? 'k-st' : m[3] ? 'k-kw' : m[4] ? 'k-nu' : 'k-fn'}>{m[0]}</span>); last = m.index + m[0].length }
  out.push(src.slice(last))
  return out.map((n, i) => <Fragment key={i}>{n}</Fragment>)
}
export function useCopy(text: () => string) { const [msg, set] = useState('Copy'); return [msg, async () => { try { await navigator.clipboard.writeText(text()); set('Copied') } catch { set('Copy failed') } setTimeout(() => set('Copy'), 1800) }] as const }

export function CodeBlock({ code, output, name }: { code: string; output?: string; name: string }) {
  const [msg, copy] = useCopy(() => code)
  return <div className="codeblock"><div className="cb-head"><span>{name}</span><button className="btn ghost sm" onClick={copy}>{msg}</button></div><pre tabIndex={0}><code>{paint(code)}</code></pre>{output && <><div className="cb-head out">Real output</div><pre className="cb-out" tabIndex={0}>{output}</pre></>}</div>
}

/** The code with the running line. It scrolls inside its own box, never the page. */
export function Running({ code, line, bad }: { code: string[]; line: number; bad?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const lines = useMemo(() => code.map(l => paint(l)), [code])
  useEffect(() => { const b = box.current, el = b?.children[line - 1] as HTMLElement | undefined; if (!b || !el) return; const top = el.offsetTop - b.offsetTop; if (top < b.scrollTop + 30 || top > b.scrollTop + b.clientHeight - 60) b.scrollTop = top - b.clientHeight / 2 }, [line, code])
  return <div className="run-code" ref={box} role="list" aria-label="Code" tabIndex={0}>{lines.map((l, i) => <div key={i} role="listitem" className={i + 1 === line ? (bad ? 'cur bad' : 'cur') : ''} aria-current={i + 1 === line ? 'step' : undefined}><i>{i + 1}</i><span>{l}</span></div>)}</div>
}

/** A text area over a coloured copy of the same text. */
export function Editor({ value, onChange, onRun, label, rows = 16 }: { value: string; onChange: (v: string) => void; onRun?: () => void; label: string; rows?: number }) {
  const n = value.split('\n').length, colours = useMemo(() => paint(value + '\n'), [value])
  return (
    <div className="editor" style={{ '--rows': rows } as React.CSSProperties}>
      <div className="ed-in">
        <pre className="ed-nums" aria-hidden="true">{Array.from({ length: n }, (_, i) => i + 1).join('\n')}</pre>
        <div className="ed-text">
          <pre aria-hidden="true"><code>{colours}</code></pre>
          <textarea aria-label={label} spellCheck={false} autoCapitalize="off" autoCorrect="off" wrap="off" value={value} onChange={e => onChange(e.target.value)} onKeyDown={e => {
            const t = e.currentTarget, { selectionStart: a, selectionEnd: b } = t
            const put = (v: string, pos: number) => { onChange(v); requestAnimationFrame(() => t.setSelectionRange(pos, pos)) }
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onRun?.() }
            else if (e.key === 'Enter') { const line = value.slice(value.lastIndexOf('\n', a - 1) + 1, a), pad = /^\s*/.exec(line)![0] + (/:\s*(#.*)?$/.test(line) ? '    ' : ''); e.preventDefault(); put(value.slice(0, a) + '\n' + pad + value.slice(b), a + 1 + pad.length) }
            else if (e.key === 'Tab' && !e.shiftKey && a === b && !t.dataset.leave) { e.preventDefault(); put(value.slice(0, a) + '    ' + value.slice(b), a + 4) }
            else if (e.key === 'Escape') { t.dataset.leave = '1'; setTimeout(() => delete t.dataset.leave, 3000) }
          }} />
        </div>
      </div>
      <p className="ed-hint">{onRun ? 'Ctrl or ⌘ + Enter runs the code. ' : ''}To leave the editor with the keyboard: Esc, then Tab.</p>
    </div>
  )
}
