import { startTransition, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ViewContext, type View } from '@/lib/state'

const OFFSCREEN_DELAY_MS = 500

/**
 * Draws one part of the page in its own step, so a heavy part never holds up the others.
 * Parts near the viewport follow a filter change at once, in page order. Parts further away
 * catch up shortly after. Pass `children` as a constant element: then only new filters redraw it.
 */
export function Section({ children, minHeight, order }: { children: ReactNode; minHeight: number; order: number }) {
  const live = useContext(ViewContext)
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  const [shown, setShown] = useState<View | null>(null)

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: '200px 0px' })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const id = window.setTimeout(() => startTransition(() => setShown(live)), (near ? 0 : OFFSCREEN_DELAY_MS) + order * 20)
    return () => window.clearTimeout(id)
  }, [live, near, order])

  return (
    <div ref={ref} style={shown ? undefined : { minHeight }}>
      {shown && <ViewContext value={shown}>{children}</ViewContext>}
    </div>
  )
}
