import { useEffect, useRef, useState } from 'react'

/** The width of an element, so drawings use real pixels and text stays readable on phones. */
export function useWidth<T extends HTMLElement>(fallback = 600) {
  const ref = useRef<T>(null), [w, setW] = useState(fallback)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(([e]) => { const v = Math.round(e.contentRect.width); if (v > 0) setW(v) })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}
