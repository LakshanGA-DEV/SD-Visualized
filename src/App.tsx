import { Component, lazy, Suspense, useEffect, useRef, type ReactNode } from 'react'
import { Link, Route, Routes, useLocation, useNavigationType } from 'react-router-dom'
import Overview from './pages/Overview'
import Shell from './ui/Shell'

const Studio = lazy(() => import('./pages/Studio'))
const Topics = lazy(() => import('./pages/Topics')), Simulator = lazy(() => import('./pages/Simulator')), Lesson = lazy(() => import('./pages/Lesson')), Evaluations = lazy(() => import('./pages/Evaluations')), Benchmarks = lazy(() => import('./pages/Benchmarks')), Failures = lazy(() => import('./pages/Failures')), Capacity = lazy(() => import('./pages/Capacity')), Projects = lazy(() => import('./pages/Projects')), Reviews = lazy(() => import('./pages/Reviews')), Analytics = lazy(() => import('./pages/Analytics')), Playground = lazy(() => import('./pages/Playground')), Settings = lazy(() => import('./pages/Settings'))

function ScrollToTop() {
  const { pathname } = useLocation(), how = useNavigationType(), last = useRef(pathname)
  useEffect(() => { if (last.current !== pathname && how !== 'POP') window.scrollTo(0, 0); last.current = pathname }, [pathname, how])
  return null
}
class Boundary extends Component<{ children: ReactNode }, { err: Error | null }> {
  state = { err: null as Error | null }
  static getDerivedStateFromError(err: Error) { return { err } }
  render() { return this.state.err ? <div className="page-h"><div><h1>This page hit an error</h1><p>{this.state.err.message} Your progress is saved.</p><p className="row" style={{ marginTop: 16 }}><button className="btn primary" onClick={() => window.location.reload()}>Reload</button><Link className="btn" to="/">Overview</Link></p></div></div> : this.props.children }
}
export default function App() {
  const { pathname } = useLocation()
  return (
    <Shell><ScrollToTop /><Boundary key={pathname}><Suspense fallback={<span className="loading" role="status" aria-label="Loading" />}>
      <Routes>
        <Route path="/" element={<Overview />} />
        <Route path="/topics" element={<Topics />} />
        <Route path="/learn/:code" element={<Lesson />} />
        <Route path="/simulator/:code?" element={<Simulator />} />
        <Route path="/evaluations" element={<Evaluations />} />
        <Route path="/benchmarks" element={<Benchmarks />} />
        <Route path="/failures" element={<Failures />} />
        <Route path="/studio" element={<Studio />} />
        <Route path="/capacity" element={<Capacity />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/reviews" element={<Reviews />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/playground" element={<Playground />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="*" element={<div className="page-h"><h1>Page not found</h1><Link className="btn" to="/">Overview</Link></div>} />
      </Routes>
    </Suspense></Boundary></Shell>
  )
}
