import { useMemo, type CSSProperties } from 'react'
import { Tooltip, Treemap } from 'recharts'
import { SectionIcon, TooltipBox, Yoy } from '@/components/bits'
import { ChartBox } from '@/components/chart-box'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { percent } from '@/lib/format'
import { inkOn, sectionInfo, TABS } from '@/lib/sections'
import { useMoney, useView } from '@/lib/state'
import { ALL, byCommodity, findCountry, growth, ratio, reexportShare, tradeValue } from '@/lib/trade'
import { cn } from '@/lib/utils'

interface Item { section: string; value: number; yoy: number | null; share: number | null; hub: number | null }

function useItems() {
  const { tab: tabId, year, country, section: selected, update } = useView()
  const tab = TABS.find((t) => t.id === tabId)!
  const items = useMemo<Item[]>(() => {
    const total = tradeValue({ type: tab.type, country, section: ALL }, year)
    const before = new Map(byCommodity(tab.type, country, year - 1).map((d) => [d.section, d.value]))
    return byCommodity(tab.type, country, year).map(({ section, value }) => ({
      section, value, yoy: growth(value, before.get(section)), share: ratio(value, total), hub: reexportShare(country, section, year),
    })).sort((a, b) => b.value - a.value)
  }, [tab.type, country, year])
  const what = `${tab.label}, ${country === ALL ? 'all countries' : findCountry(country)!.name}, ${year}`
  const toggle = (section: string) => update({ section: section === selected ? ALL : section })
  return { tab, items, what, selected, toggle }
}

export function Commodities() {
  const { tab, items, what, selected, toggle } = useItems()
  const { format } = useMoney()
  const showHub = tab.type === 'NOEXP' || tab.type === 'REEXP'

  return (
    <section aria-labelledby="commodities" className="space-y-3">
      <div>
        <h2 id="commodities" className="text-lg font-semibold tracking-tight">Commodities</h2>
        <p className="text-sm text-muted-foreground">
          {what}. Select a commodity to filter the page.
          {showHub && ' The bar on each card shows how much of what the UAE ships out in that group is re-exported rather than UAE-made.'}
        </p>
      </div>
      <ul className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-4">
        {items.map((d, i) => (
          <li key={d.section} className="reveal-item" style={{ '--i': i * 30 } as CSSProperties}>
            <button type="button" aria-pressed={selected === d.section} onClick={() => toggle(d.section)}
              className={cn('flex h-full w-full flex-col rounded-xl bg-card p-3.5 text-left ring-1 ring-foreground/10 transition-shadow hover:ring-foreground/30 focus-visible:outline-2 focus-visible:outline-ring',
                selected === d.section && 'ring-2 ring-foreground hover:ring-foreground')}>
              <span className="flex items-start gap-2 text-[13px] leading-snug font-medium">
                <SectionIcon code={d.section} className="mt-px" />{sectionInfo(d.section).name}
              </span>
              <span className="mt-auto pt-2 text-lg font-semibold tracking-tight">{d.value ? format(d.value) : '–'}</span>
              <span className="flex justify-between gap-2 text-xs text-muted-foreground">
                <Yoy value={d.yoy} />{d.value > 0 && <span className="tabular-nums">{percent(d.share)} share</span>}
              </span>
              {showHub && <Hub share={d.hub} />}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Hub({ share }: { share: number | null }) {
  if (share === null) return <span className="mt-2.5 text-xs text-muted-foreground">Nothing shipped out</span>
  const label = share > 0.8 ? 'Trading hub' : share < 0.3 ? 'Made in UAE' : null
  return (
    <span className="mt-2.5 block text-xs">
      <span className="flex h-1.5 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        <span style={{ width: `${share * 100}%`, background: 'var(--flow-reexp)' }} />
        <span className="flex-1" style={{ background: 'var(--flow-exp)' }} />
      </span>
      <span className="mt-1 flex flex-wrap justify-between gap-x-2 text-muted-foreground">
        <span>{(share * 100).toFixed(0)}% re-exported</span>
        {label && <span className="font-medium text-foreground">{label}</span>}
      </span>
    </span>
  )
}

export function CommodityShares() {
  const { items, what, toggle: onPick } = useItems()
  const { format } = useMoney()
  const data = items.filter((d) => d.value > 0).map((d) => ({ ...d, name: sectionInfo(d.section).name }))
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-semibold">Commodity shares</CardTitle>
        <CardDescription>{what}</CardDescription>
      </CardHeader>
      <CardContent>
        {!data.length ? <p className="py-8 text-center text-muted-foreground">No trade recorded for this selection.</p> : (
          <ChartBox className="h-80 sm:h-96">
            <Treemap data={data} dataKey="value" nameKey="name" isAnimationActive={false} aspectRatio={1.4}
              content={(p) => <Tile {...(p as unknown as Omit<TileProps, 'onPick'>)} onPick={onPick} />}>
              <Tooltip isAnimationActive={false} content={({ active, payload }) => {
                const d = payload?.[0]?.payload as Item | undefined
                return active && d?.section ? (
                  <TooltipBox title={<span className="flex items-center gap-1.5"><SectionIcon code={d.section} />{sectionInfo(d.section).name}</span>}
                    rows={[
                      { label: 'Value', value: format(d.value) },
                      { label: 'Share', value: percent(d.share) },
                      { label: 'On previous year', value: <Yoy value={d.yoy} /> },
                    ]} />
                ) : null
              }} />
            </Treemap>
          </ChartBox>
        )}
      </CardContent>
    </Card>
  )
}

interface TileProps {
  x: number; y: number; width: number; height: number; depth: number
  section?: string; share?: number; onPick: (section: string) => void
}

function Tile({ x, y, width, height, depth, section, share, onPick }: TileProps) {
  if (depth !== 1 || !section || width < 2 || height < 2) return <g />
  const { name, color, icon: Icon } = sectionInfo(section)
  const ink = inkOn(color)
  return (
    <g onClick={() => onPick(section)} className="cursor-pointer">
      <rect x={x + 1} y={y + 1} width={width - 2} height={height - 2} rx={4} fill={color} />
      {width >= 84 && height >= 62 ? (
        <foreignObject x={x + 1} y={y + 1} width={width - 2} height={height - 2} className="pointer-events-none">
          <div className="flex h-full flex-col p-2 text-xs leading-tight" style={{ color: ink }}>
            <Icon className="mb-1 size-4 shrink-0" aria-hidden />
            <span className={cn('font-medium', height < 92 ? 'truncate' : height < 120 ? 'line-clamp-2' : 'line-clamp-3')}>{name}</span>
            <span className="tabular-nums">{percent(share ?? null)}</span>
          </div>
        </foreignObject>
      ) : width >= 26 && height >= 26 && <Icon x={x + width / 2 - 8} y={y + height / 2 - 8} size={16} color={ink} aria-hidden />}
    </g>
  )
}
