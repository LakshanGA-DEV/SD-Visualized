import { useEffect, useState } from 'react'
import { Editor } from '../components/Code'
import Workspace from '../components/Workspace'
import { useStore } from '../store'
import { Icon } from '../ui/icons'

const EXAMPLES: [string, string][] = [
  ['A cache in ten lines', '#@ system user>cache>database; title=My first cache\n#@ map cache\n#@ stat hits, asked\ncache = {}\nhits = asked = 0\nfor page in ["home", "news", "home", "home"]:\n    asked += 1\n    if page in cache:\n        hits += 1  #: "{page}" is in the cache @user>cache+\n    else:\n        cache[page] = "text of " + page  #: "{page}" must come from the database @user>cache!,cache>database\nprint(hits, "of", asked, "requests were hits")\n'],
  ['Messages between two sides', '#@ seq wire; actors=client|server; title=A small protocol\nwire = []\nfor number in range(1, 4):\n    wire.append(("client", "server", f"question {number}"))  #: The client sends question {number}\n    wire.append(("server", "client", f"answer {number}", "done"))  #: The server replies\nprint(len(wire), "messages")\n'],
  ['Work on two servers', '#@ lanes work; unit=ms; title=Who does what, and when?\nwork = []\nfree = [0, 0]\nfor job, time in enumerate([40, 70, 30, 50, 20], 1):\n    server = free.index(min(free))\n    start = free[server]\n    free[server] += time\n    work.append((f"server {server + 1}", start, free[server], f"job {job}", "done"))  #: Job {job} runs on server {server + 1} until {free[server]} ms\nprint("all done after", max(free), "ms")\n'],
  ['Find the mistake', '# Three tries, and the pause should double each time. Why does it not?\npause = 100\nfor attempt in range(1, 4):\n    print("attempt", attempt, "then wait", pause, "ms")\n    pause = pause + 100\n'],
  ['Plain Python', '# Write Python here and press "Run and watch".\nusers = 10000\nper_day = users * 8\nprint("per second:", round(per_day / 86400, 2))\n'],
]
const VIEWS = ['system client>api>database, api>cache; badge=labels; down=broken', 'seq messages; actors=client|server', 'lanes work; unit=ms', 'chart points; x=time; y=load; limit=100', 'hbar load; max=100', 'stat users, errors', 'table rows; cols=name|state', 'map cache; at=key', 'queue jobs', 'graph links; at=node', 'array a; at=i']
export default function Playground() {
  const saved = useStore(s => s.drafts.playground), setDraft = useStore(s => s.setDraft), [text, setText] = useState(saved ?? EXAMPLES[0][1]), [ran, setRan] = useState<string | null>(null)
  useEffect(() => { document.title = 'Playground | SD Visualizer' }, [])
  const put = (t: string) => { setText(t); setDraft('playground', t) }
  return (
    <>
      <div className="page-h"><div><h1>Playground</h1><p>Build your own small simulation in Python. It runs in your browser and is saved while you type.</p></div><label className="row">Example<select value="" onChange={e => { const x = EXAMPLES[+e.target.value]; if (x) { put(x[1]); setRan(x[1]) } }}><option value="">Choose one</option>{EXAMPLES.map(([n], i) => <option key={n} value={i}>{n}</option>)}</select></label></div>
      <div style={{ display: 'grid', gap: 14 }}>
        <Editor label="Your Python code" value={text} onChange={put} onRun={() => setRan(text)} rows={16} />
        <div className="row"><button className="btn primary" onClick={() => setRan(text)}><Icon name="play" size={18} />Run and watch</button><span className="soft">Works offline once the page is loaded.</span></div>
        {ran !== null && <Workspace title="Your program" script={ran} values={{}} />}
        <details className="card pad"><summary><b>How to add pictures and notes</b></summary><div className="lesson-text" style={{ marginTop: 14, gap: 12 }}><p>Add a line that begins with <code>#@</code> to draw a value. Add <code>#:</code> behind a line to write a note, with values in curly brackets. End a note with <code>@client&gt;api</code> to light an arrow, with <code>!</code> for a failure. If you write notes, only those lines are shown as key steps.</p><ul>{VIEWS.map(v => <li key={v}><code>#@ {v}</code></li>)}</ul><p>Available modules: math, random, collections, heapq, bisect, itertools, functools, dataclasses, json, copy, hashlib, statistics, string. Files, the internet and input() are not available here.</p></div></details>
      </div>
    </>
  )
}
