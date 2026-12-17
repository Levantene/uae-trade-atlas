import type { CSSProperties, ReactNode } from 'react'
import { Sparkline, Yoy } from '@/components/bits'
import { percent } from '@/lib/format'
import { FLOWS, TABS } from '@/lib/sections'
import { useMoney, useView } from '@/lib/state'
import { ALL, getYears, growth, latestYear, ratio, tradeSeries, tradeValue } from '@/lib/trade'

function Kpi({ label, children, note, order }: { order: number; label: string; children: ReactNode; note: ReactNode }) {
  return (
    <div style={{ '--i': order * 70 } as CSSProperties} className="reveal-item flex min-w-0 flex-col rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <div className="text-[13px] text-muted-foreground">{label}</div>
      <div className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">{children}</div>
      <div className="mt-auto pt-1 text-xs text-muted-foreground">{note}</div>
    </div>
  )
}

export function KpiCards() {
  const { tab: tabId, year, country, section } = useView()
  const { format, change } = useMoney()
  const tab = TABS.find((t) => t.id === tabId)!
  const series = tradeSeries({ type: tab.type, country, section })
  const at = getYears().indexOf(year)
  const value = series[at].value
  const before = series[at - 1]?.value
  const filtered = country !== ALL || section !== ALL
  const uae = (type: (typeof TABS)[number]['type']) => tradeValue({ type, country: ALL, section: ALL }, year)

  // Without filters a tab is 100% of itself, so show its part of total trade instead.
  const share = ratio(value, uae(filtered ? tab.type : 'TTRADE'))
  const shareNote = filtered
    ? `of UAE ${tab.label.toLowerCase()} in ${year}`
    : tab.type === 'TTRADE'
      ? FLOWS.map((f) => `${f.label} ${((ratio(uae(f.type), value) ?? 0) * 100).toFixed(0)}%`).join(' · ')
      : `of UAE total trade in ${year}`

  return (
    <section aria-label="Key figures" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <Kpi order={0} label={`${tab.label}, ${year}`} note={before === undefined ? 'First year of data' : `${format(before)} in ${year - 1}`}>
        {format(value)}
      </Kpi>
      <Kpi order={1} label="Growth on previous year"
        note={before === undefined ? `No data before ${year}` : change(value - before)}>
        <Yoy value={growth(value, before)} />
      </Kpi>
      <Kpi order={2} label="Share of UAE total" note={shareNote}>{percent(share)}</Kpi>
      <Kpi order={3} label={`Trend, ${getYears()[0]}–${latestYear()}`}
        note={`${format(series[0].value)} to ${format(series[series.length - 1].value)}`}>
        <Sparkline className="h-9 w-full" values={series.map((d) => d.value)} marker={at} color={tab.color}
          label={`Annual trend, ${getYears()[0]} to ${latestYear()}`} />
      </Kpi>
    </section>
  )
}
