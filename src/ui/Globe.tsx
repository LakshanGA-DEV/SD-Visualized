// The network globe of the overview. Every point is one topic: gold is mastered, azure is in progress, violet is new.
import { useEffect, useRef, type ReactNode } from 'react'
import { TOPICS } from '../content/topics'
import { topicProgress, useStore } from '../store'

const GOLDEN = Math.PI * (3 - Math.sqrt(5)), FULL = Math.PI * 2
const POINTS = TOPICS.map((t, i) => { const y = 1 - (i / (TOPICS.length - 1)) * 2, r = Math.sqrt(1 - y * y); return { code: t.code, x: Math.cos(GOLDEN * i) * r, y, z: Math.sin(GOLDEN * i) * r } })
const LINKS = POINTS.flatMap((a, i) => POINTS.slice(i + 1).flatMap((b, k) => ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 + (a.z - b.z) ** 2 < 0.19 ? [[i, i + 1 + k] as const] : [])))
const TONE = { mastered: '255,200,70', learning: '110,205,255', new: '176,120,255' } as const

export default function Globe({ children }: { children?: ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null), study = useStore(s => s.study), progress = useStore(s => s.progress), calm = useStore(s => s.calm)
  const states = TOPICS.map(t => topicProgress(progress[t.code], study[t.code]).status).join()
  useEffect(() => {
    const canvas = ref.current, c = canvas?.getContext('2d')
    if (!canvas || !c) return
    const st = states.split(',') as (keyof typeof TONE)[], still = calm || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let w = 0, h = 0, frame = 0, seen = true
    const ring = (rx: number, ry: number, tilt: number, color: string, line: number, from: number, to: number, glow: number) => { c.save(); c.translate(w / 2, h / 2); c.rotate(tilt); c.beginPath(); c.ellipse(0, 0, rx, ry, 0, from, to); c.strokeStyle = color; c.lineWidth = line; c.shadowColor = color; c.shadowBlur = glow; c.stroke(); c.restore() }
    const draw = (time: number) => {
      c.clearRect(0, 0, w, h)
      const x0 = w / 2, y0 = h / 2, R = Math.min(h * 0.36, w * 0.27), spin = time * 0.00016 + 0.6, cos = Math.cos(spin), sin = Math.sin(spin)
      ring(R * 1.95, R * 0.95, -0.35, 'rgba(255,60,60,.42)', 1.1, 0, FULL, 6); ring(R * 1.62, R * 1.18, 0.5, 'rgba(255,138,43,.28)', 1, 0, FULL, 4); ring(R * 1.42, R * 0.4, 0.13, 'rgba(247,181,44,.75)', 1.6, Math.PI, FULL, 8)
      const spark = time * 0.0005, sx = Math.cos(spark) * R * 1.95, sy = Math.sin(spark) * R * 0.95
      c.save(); c.translate(x0, y0); c.rotate(-0.35); c.beginPath(); c.arc(sx, sy, 2.6, 0, FULL); c.fillStyle = '#ff8a6a'; c.shadowColor = '#ff3b52'; c.shadowBlur = 14; c.fill(); c.restore()
      const body = c.createRadialGradient(x0 - R * 0.35, y0 - R * 0.45, R * 0.1, x0, y0, R)
      body.addColorStop(0, 'rgba(120,30,110,.55)'); body.addColorStop(0.55, 'rgba(26,14,62,.88)'); body.addColorStop(1, 'rgba(20,60,170,.55)')
      c.save(); c.beginPath(); c.arc(x0, y0, R, 0, FULL); c.fillStyle = body; c.shadowColor = 'rgba(190,70,220,.75)'; c.shadowBlur = 34; c.fill(); c.restore()
      const rim = c.createLinearGradient(x0 - R, y0 - R, x0 + R, y0 + R); rim.addColorStop(0, '#ff4d79'); rim.addColorStop(0.5, '#b06bff'); rim.addColorStop(1, '#38b0ff')
      c.beginPath(); c.arc(x0, y0, R, 0, FULL); c.strokeStyle = rim; c.lineWidth = 2; c.stroke()
      const flat = POINTS.map((q, i) => ({ x: x0 + (q.x * cos + q.z * sin) * R * 0.96, y: y0 + q.y * R * 0.96, z: q.z * cos - q.x * sin, s: st[i] }))
      c.lineWidth = 0.8
      for (const [a, b] of LINKS) { const p = flat[a], q = flat[b], z = (p.z + q.z) / 2; if (z < -0.15) continue; c.strokeStyle = `rgba(${p.s === 'mastered' && q.s === 'mastered' ? TONE.mastered : '140,140,255'},${0.14 + z * 0.4})`; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke() }
      for (const q of flat) { if (q.z < -0.15) continue; c.fillStyle = `rgba(${TONE[q.s]},${0.45 + q.z * 0.55})`; c.beginPath(); c.arc(q.x, q.y, q.s === 'new' ? 1.9 : 3, 0, FULL); c.fill() }
      ring(R * 1.42, R * 0.4, 0.13, '#f7b52c', 4.5, 0.12, Math.PI - 0.12, 14)
    }
    const loop = (t: number) => { draw(t); if (seen && !document.hidden) frame = requestAnimationFrame(loop) }
    const start = () => { cancelAnimationFrame(frame); if (!still && seen && !document.hidden) frame = requestAnimationFrame(loop) }
    const fit = () => { const b = canvas.getBoundingClientRect(), k = Math.min(window.devicePixelRatio || 1, 2); w = b.width; h = b.height; canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); c.setTransform(k, 0, 0, k, 0, 0); if (still) draw(0) }
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; start() }), ro = new ResizeObserver(fit)
    fit(); ro.observe(canvas); io.observe(canvas); document.addEventListener('visibilitychange', start)
    return () => { cancelAnimationFrame(frame); io.disconnect(); ro.disconnect(); document.removeEventListener('visibilitychange', start) }
  }, [states, calm])
  return <div className="globe"><canvas ref={ref} aria-hidden="true" />{children}</div>
}
