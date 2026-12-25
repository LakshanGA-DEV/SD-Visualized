import { renderToString } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { expect, it } from 'vitest'
import { runSource } from '../src/engine/run'
import { PanelView } from '../src/viz/Panels'
import Analytics from '../src/pages/Analytics'
import Benchmarks from '../src/pages/Benchmarks'
import Capacity from '../src/pages/Capacity'
import Evaluations from '../src/pages/Evaluations'
import Failures from '../src/pages/Failures'
import Lesson from '../src/pages/Lesson'
import Overview from '../src/pages/Overview'
import Playground from '../src/pages/Playground'
import Projects from '../src/pages/Projects'
import Reviews from '../src/pages/Reviews'
import Settings from '../src/pages/Settings'
import Simulator from '../src/pages/Simulator'
import Studio from '../src/pages/Studio'
import Topics from '../src/pages/Topics'

const at = (path: string, route: string, el: React.ReactNode) => renderToString(<MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={el} /></Routes></MemoryRouter>)
it.each<[string, string, React.ComponentType, RegExp]>([['/', '/', Overview, /Overview/], ['/studio', '/studio', Studio, /Everybody reads/], ['/studio?m=free', '/studio', Studio, /Your own crowd/], ['/topics', '/topics', Topics, /Load balancing/], ['/learn/SD041', '/learn/:code', Lesson, /Caching and locality/], ['/simulator/SD041', '/simulator/:code', Simulator, /Caching and locality/], ['/evaluations', '/evaluations', Evaluations, /Overall Score/], ['/evaluations?run=S05', '/evaluations', Evaluations, /20<!-- --> questions|20 questions/], ['/benchmarks', '/benchmarks', Benchmarks, /Benchmark Lab/], ['/failures', '/failures', Failures, /Break it/], ['/capacity', '/capacity', Capacity, /175 GB/], ['/projects', '/projects', Projects, /Durable agentic/], ['/projects?tab=checks', '/projects', Projects, /one-page design brief/], ['/reviews', '/reviews', Reviews, /Nothing is ready/], ['/analytics', '/analytics', Analytics, /Skill profile/], ['/playground', '/playground', Playground, /Playground/], ['/settings', '/settings', Settings, /Backup/]])('%s renders', (path, route, Page, text) => { expect(at(path, route, <Page />)).toMatch(text) })
it.each(['/learn/SD999', '/learn/__proto__'])('says that %s does not exist', p => { expect(at(p, '/learn/:code', <Lesson />)).toMatch(/No topic called/) })
it('shows text from a script as text, never as HTML', () => { const f = runSource('#@ array a; title=x\na = ["<img src=x onerror=1>"]  #: ok\n').frames[0]; const h = f.panels.map(p => renderToString(<PanelView p={p} />)).join(''); expect(h).toContain('&lt;img'); expect(h).not.toContain('<img') })
it('shows no invented numbers before the first study day', () => { const h = at('/', '/', <Overview />); expect(h).toMatch(/no quiz yet/); expect(h).toMatch(/no study day yet/); expect(h).not.toMatch(/9\d(\.\d)?%/) })
