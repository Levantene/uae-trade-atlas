import { useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react'
import { ResponsiveContainer } from 'recharts'

/** Measures first, then draws the chart once at its real size, instead of at a guess and again after. */
export function ChartBox({ children, className, style }: { children: ReactElement; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width), height = Math.round(entry.contentRect.height)
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }))
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={ref} className={className} style={style}>
      {size.width > 0 && size.height > 0 && <ResponsiveContainer width={size.width} height={size.height}>{children}</ResponsiveContainer>}
    </div>
  )
}
