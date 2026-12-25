import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { TOPICS } from '../content/topics'
import { dayKey, decodeBackup, encodeBackup, saveFile, useStore } from '../store'
import { Head } from '../ui/bits'

function Switch({ on, flip, title, text }: { on: boolean; flip: () => void; title: string; text: string }) { return <button className="sw" role="switch" aria-label={title} aria-checked={on} onClick={flip}><span><b>{title}</b><small>{text}</small></span><i /></button> }
export default function Settings() {
  const s = useStore(), file = useRef<HTMLInputElement>(null), [msg, setMsg] = useState(''), [sure, setSure] = useState(false), noted = TOPICS.filter(t => s.notes[t.code])
  useEffect(() => { document.title = 'Settings | SD Visualizer' }, [])
  const load = async (f: File | undefined) => { if (!f) return; const d = f.size < 3e6 ? decodeBackup(await f.text()) : null; if (d) { s.restore(d); setMsg('Backup merged. Newer work was kept.') } else setMsg('This file is not a backup from SD Visualizer.') }
  return (
    <>
      <Head title="Settings" sub="Your data, the animations and your notes" />
      <div className="set2"><section className="card pad gap14"><h2 className="h3">Display</h2><Switch on={!s.calm} flip={() => s.set({ calm: !s.calm })} title="Animations" text="The turning globe, glow and moving messages" /><Switch on={s.remind} flip={() => s.set({ remind: !s.remind })} title="Review badge" text="A small number in the menu when reviews are ready" /><Switch on={s.mode === 'key'} flip={() => s.set({ mode: s.mode === 'key' ? 'all' : 'key' })} title="Key steps only" text="Show the explained steps instead of every line" /></section>
        <section className="card pad gap14"><h2 className="h3">Backup</h2><p className="soft">Everything is stored in this browser only. Save a file to move it to another device.</p><div className="row"><button className="btn primary" onClick={() => saveFile(`sd-visualizer-${dayKey()}.json`, encodeBackup(s), 'application/json')}>Save a backup</button><button className="btn" onClick={() => file.current?.click()}>Restore a backup</button><input ref={file} type="file" accept="application/json,.json" hidden onChange={e => { void load(e.target.files?.[0]); e.target.value = '' }} /></div><div className="row">{sure ? <><button className="btn red" onClick={() => { s.reset(); setSure(false); setMsg('All progress was deleted.') }}>Yes, delete everything</button><button className="btn ghost" onClick={() => setSure(false)}>Cancel</button></> : <button className="btn ghost" onClick={() => setSure(true)}>Delete all progress</button>}</div><p role="status">{msg}</p></section></div>
      <section className="sec"><h2 className="h3">My notes</h2>{noted.length ? noted.map(t => <Link key={t.code} className="card pad notec" to={`/learn/${t.code}`}><b>{t.title}</b><span className="soft">{s.notes[t.code]}</span></Link>) : <p className="card pad soft">Notes that you write beside a lesson are collected here.</p>}</section>
    </>
  )
}
