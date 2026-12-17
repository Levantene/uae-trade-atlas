import { ArrowDown, ArrowUp, Globe, Minus } from 'lucide-react'
import type { ReactNode } from 'react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { signedPercent } from '@/lib/format'
import { sectionInfo } from '@/lib/sections'
import { cn } from '@/lib/utils'

export function Flag({ iso2, className }: { iso2: string; className?: string }) {
  return iso2
    ? <span aria-hidden className={cn(`fi fi-${iso2.toLowerCase()} shrink-0 rounded-[2px] ring-1 ring-foreground/10`, className)} />
    : <Globe aria-hidden className={cn('size-[1.15em] shrink-0 text-muted-foreground', className)} />
}

export function SectionIcon({ code, className }: { code: string; className?: string }) {
  const { icon: Icon, color } = sectionInfo(code)
  return <Icon aria-hidden className={cn('size-4 shrink-0', className)} style={{ color }} />
}

/** Growth with an arrow, so direction never depends on colour alone. */
export function Yoy({ value, className }: { value: number | null; className?: string }) {
  if (value === null) return <span className={cn('text-muted-foreground', className)}>n/a</span>
  const flat = Math.abs(value) < 0.0005
  const Icon = flat ? Minus : value > 0 ? ArrowUp : ArrowDown
  return (
    <span className={cn('inline-flex items-center gap-0.5 whitespace-nowrap tabular-nums',
      flat ? 'text-muted-foreground' : value > 0 ? 'text-good' : 'text-bad', className)}>
      <Icon aria-hidden className="size-[1em] shrink-0" />{signedPercent(value)}
    </span>
  )
}

export function Sparkline({ values, color, marker, className, label }: {
  values: number[]; color: string; marker?: number; className?: string; label: string
}) {
  const W = 100, H = 28, P = 3
  const max = Math.max(...values, 1)
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, values.length - 1)
  const y = (v: number) => H - P - (v / max) * (H - 2 * P)
  const i = marker ?? values.length - 1
  return (
    <span role="img" aria-label={label} className={cn('relative inline-block h-7 w-24', className)}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="size-full overflow-visible" aria-hidden>
        <polyline points={values.map((v, n) => `${x(n)},${y(v)}`).join(' ')} fill="none" stroke={color}
          strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="absolute size-1.5 -translate-1/2 rounded-full"
        style={{ left: `${x(i)}%`, top: `${(y(values[i]) / H) * 100}%`, background: color }} />
    </span>
  )
}

export function Segmented<T extends string>({ value, onChange, options, label, className }: {
  value: T; onChange: (v: T) => void; label: string; className?: string
  options: readonly { value: T; label: ReactNode; disabled?: boolean }[]
}) {
  return (
    <ToggleGroup type="single" spacing={0} value={value} aria-label={label}
      onValueChange={(v) => v && onChange(v as T)}
      className={cn('gap-0 rounded-lg bg-muted p-0.5', className)}>
      {options.map((o) => (
        <ToggleGroupItem key={o.value} value={o.value} disabled={o.disabled}
          className="h-7 rounded-md! px-2.5! text-[13px] text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm dark:data-[state=on]:bg-input">
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

export function TooltipBox({ title, rows }: {
  title: ReactNode
  rows: { label: ReactNode; value: ReactNode; color?: string }[]
}) {
  return (
    <div className="min-w-40 rounded-lg bg-popover px-3 py-2 text-xs text-popover-foreground shadow-lg ring-1 ring-foreground/10">
      <div className="mb-1 font-semibold">{title}</div>
      {rows.map((r, i) => (
        <div key={i} className="flex items-center gap-2 py-0.5">
          {r.color && <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: r.color }} />}
          <span className="text-muted-foreground">{r.label}</span>
          <span className="ml-auto pl-4 font-medium tabular-nums">{r.value}</span>
        </div>
      ))}
    </div>
  )
}

export function Legend({ items }: { items: { label: ReactNode; color: string; dashed?: boolean }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((it, i) => (
        <li key={i} className="flex items-center gap-1.5">
          {it.dashed
            ? <span className="w-4 border-t-2 border-dashed" style={{ borderColor: it.color }} />
            : <span className="size-2.5 rounded-[3px]" style={{ background: it.color }} />}
          {it.label}
        </li>
      ))}
    </ul>
  )
}
