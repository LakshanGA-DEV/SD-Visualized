import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { TOPIC_BY_CODE, TOPICS } from '../content/topics'
import { ago } from '../lib/stats'
import { dueCodes, streak, useStore } from '../store'
import { Mark } from './bits'
import { Icon, type IconName } from './icons'

const NAV: { to: string; label: string; icon: IconName; also?: string }[] = [
  { to: '/', label: 'Overview', icon: 'home' }, { to: '/topics', label: 'Topics', icon: 'book', also: '/learn' }, { to: '/simulator', label: 'Simulator', icon: 'route' }, { to: '/evaluations', label: 'Evaluations', icon: 'badge' }, { to: '/benchmarks', label: 'Benchmarks', icon: 'pulse' }, { to: '/failures', label: 'Failure Lab', icon: 'shield' },
  { to: '/capacity', label: 'Capacity', icon: 'db', also: '/studio' }, { to: '/projects', label: 'Projects', icon: 'flask' }, { to: '/reviews', label: 'Reviews', icon: 'lock' }, { to: '/analytics', label: 'Analytics', icon: 'chart' }, { to: '/playground', label: 'Playground', icon: 'code' }, { to: '/settings', label: 'Settings', icon: 'gear' },
]
function useOutside(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (!open) return; const d = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) close() }, k = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }; document.addEventListener('pointerdown', d); document.addEventListener('keydown', k); return () => { document.removeEventListener('pointerdown', d); document.removeEventListener('keydown', k) } }, [open, close])
  return ref
}
function Bell() {
  const [open, setOpen] = useState(false), log = useStore(s => s.log), remind = useStore(s => s.remind), due = dueCodes(useStore(s => s.study)), ref = useOutside(open, () => setOpen(false)), dot = remind && due.length > 0
  return <div ref={ref} className="bell"><button className="round" aria-expanded={open} aria-label={dot ? `Activity, ${due.length} reviews due` : 'Activity'} onClick={() => setOpen(!open)}><Icon name="bell" size={22} />{dot && <span className="dot" />}</button>
    {open && <div className="pop">{log.length ? log.slice(0, 6).map(x => <Link key={x.at + x.code + x.what} to={`/learn/${x.code}`} onClick={() => setOpen(false)}>{TOPIC_BY_CODE[x.code]?.title ?? x.code}<small>{x.detail}, {ago(x.at)}</small></Link>) : <p>Nothing here yet. What you read, watch and answer is listed here.</p>}</div>}</div>
}
function Me() {
  const [open, setOpen] = useState(false), ref = useOutside(open, () => setOpen(false)), days = streak(useStore(s => s.activity)), calm = useStore(s => s.calm), set = useStore(s => s.set)
  return <div ref={ref} className="who">{open && <div className="pop"><Link to="/analytics" onClick={() => setOpen(false)}>My progress<small>{days} day{days === 1 ? '' : 's'} in a row</small></Link><Link to="/settings" onClick={() => setOpen(false)}>Backup and settings</Link><button className="item" role="switch" aria-checked={!calm} onClick={() => set({ calm: !calm })}>Animations: {calm ? 'off' : 'on'}</button></div>}
    <button aria-expanded={open} aria-label="Lakshan, menu" onClick={() => setOpen(!open)}><span className="av"><Icon name="user" size={20} /></span><span><b>Lakshan</b><small>Project Lead</small></span><Icon name="menu" size={16} /></button></div>
}
function Palette({ open, close }: { open: boolean; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), nav = useNavigate(), [q, setQ] = useState(''), [k, setK] = useState(0)
  useEffect(() => { const d = ref.current; if (open && !d?.open) { setQ(''); setK(0); d?.showModal() } else if (!open && d?.open) d.close() }, [open])
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), hit = (s: string) => words.every(w => s.toLowerCase().includes(w))
  const list = [...[...NAV, { label: 'Design Studio', to: '/studio' }].filter(n => words.length > 0 && hit(n.label)).map(n => [n.label, n.to, 'page']), ...TOPICS.filter(t => hit(`${t.code} ${t.title} ${t.def}`)).sort((a, b) => +hit(b.title) - +hit(a.title)).map(t => [t.title, `/learn/${t.code}`, t.code])].slice(0, 40)
  const go = (to: string) => { close(); nav(to) }
  return (
    <dialog ref={ref} className="palette" aria-label="Search" onClose={close} onClick={e => { if (e.target === ref.current) close() }}>
      <input type="search" aria-label="Search topics and pages" placeholder="Search topics and pages" value={q} onChange={e => { setQ(e.target.value); setK(0) }} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setK(v => Math.min(list.length - 1, v + 1)) } else if (e.key === 'ArrowUp') { e.preventDefault(); setK(v => Math.max(0, v - 1)) } else if (e.key === 'Enter' && list[k]) go(list[k][1]) }} />
      <ul>{list.map(([name, to, kind], i) => <li key={to + name}><Link to={to} className={i === k ? 'on' : ''} onClick={close}><span>{name}</span><small>{kind}</small></Link></li>)}{!list.length && <li className="pad soft">Nothing found for “{q}”.</li>}</ul>
    </dialog>
  )
}
export default function Shell({ children }: { children: ReactNode }) {
  const [menu, setMenu] = useState(false), [find, setFind] = useState(false), { pathname } = useLocation(), calm = useStore(s => s.calm), due = dueCodes(useStore(s => s.study)).length, remind = useStore(s => s.remind)
  useEffect(() => setMenu(false), [pathname])
  useEffect(() => { document.documentElement.classList.toggle('calm', calm) }, [calm])
  useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setFind(true) } else if (e.key === 'Escape') setMenu(false) }; window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [])
  return (
    <div className="app">
      <div className="planet" aria-hidden="true" />
      <a className="skip" href="#main" onClick={e => { e.preventDefault(); document.getElementById('main')?.focus() }}>Skip to the content</a>
      {menu && <button className="shade" aria-label="Close the menu" onClick={() => setMenu(false)} />}
      <aside className={`rail${menu ? ' open' : ''}`} id="menu">
        <Link to="/" className="brand"><Mark /><span><b>SD Visualizer</b><small>System Design, Running Live</small></span></Link>
        <nav className="nav" aria-label="Main">{NAV.map(n => { const on = n.to === '/' ? pathname === '/' : pathname.startsWith(n.to) || (!!n.also && pathname.startsWith(n.also)); return <NavLink key={n.to} to={n.to} aria-current={on ? 'page' : undefined}><Icon name={n.icon} />{n.label}{n.to === '/reviews' && remind && due > 0 && <span className="count">{due}</span>}</NavLink> })}</nav>
        <Me />
      </aside>
      <div className="main">
        <div className="tools"><button className="round burger" aria-label="Open the menu" aria-expanded={menu} aria-controls="menu" onClick={() => setMenu(!menu)}><Icon name="menu" size={23} /></button><Link to="/" className="mini" aria-label="Overview"><Mark size={36} /></Link><span className="grow" /><button className="round" aria-label="Search, Ctrl K" onClick={() => setFind(true)}><Icon name="search" size={22} /></button><Bell /></div>
        <main id="main" tabIndex={-1}>{children}</main>
        <footer className="foot">Your progress is stored only in this browser. Save a backup in the <Link to="/settings">settings</Link>. <a href="landing.html" style={{ textDecoration: 'underline' }}>About this app</a></footer>
      </div>
      <Palette open={find} close={() => setFind(false)} />
    </div>
  )
}
