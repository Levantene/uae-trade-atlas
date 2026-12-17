import { useEffect, useRef, useState, type ReactNode } from 'react'

const DONE_MS = 1400

/**
 * Brings its content in smoothly the first time it is scrolled into view, then steps aside,
 * so later filter changes do not replay the entrance. The motion itself is in index.css.
 * With `items`, the `.reveal-item` elements inside arrive one after another instead.
 */
export function Reveal({ children, items }: { children: ReactNode; items?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [phase, setPhase] = useState<'waiting' | 'in' | 'done'>('waiting')
  useEffect(() => {
    if (phase === 'waiting') {
      const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setPhase('in'), { rootMargin: '0px 0px -40px 0px' })
      observer.observe(ref.current!)
      return () => observer.disconnect()
    }
    if (phase === 'in') {
      const id = window.setTimeout(() => setPhase('done'), DONE_MS)
      return () => window.clearTimeout(id)
    }
  }, [phase])
  return <div ref={ref} data-reveal={phase} data-reveal-items={items || undefined}>{children}</div>
}
