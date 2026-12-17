import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useContext, useMemo, useState } from 'react'
import { Bar, BarChart, LabelList, Rectangle, Tooltip, XAxis, YAxis, type BarShapeProps } from 'recharts'
import { Flag, SectionIcon, Sparkline, TooltipBox, Yoy } from '@/components/bits'
import { ChartBox } from '@/components/chart-box'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { percent } from '@/lib/format'
import { sectionInfo, TABS } from '@/lib/sections'
import { DetailReady, useMoney, useView } from '@/lib/state'
import { ALL, getYears, hasDetail, latestYear, partners, topCommodity, type PartnerRow, type TradeType } from '@/lib/trade'
import { cn } from '@/lib/utils'

const PAGE = 25
type SortKey = 'rank' | 'name' | 'top' | 'value' | 'yoy' | 'share'

function usePartners() {
  const { tab: tabId, year, section } = useView()
  const tab = TABS.find((t) => t.id === tabId)!
  const rows = useMemo(() => partners(tab.type, section, year), [tab.type, section, year])
  const what = `${tab.label}, ${section === ALL ? 'all commodities' : sectionInfo(section).name}, ${year}`
  return { rows, what, color: tab.color, type: tab.type, id: `${tab.type}-${section}-${year}` }
}

export function TopPartners() {
  const { rows, what, color } = usePartners()
  return (
    <section aria-labelledby="partners" className="space-y-3">
      <h2 id="partners" className="text-lg font-semibold tracking-tight">Top partners</h2>
      <TopChart all={rows} what={what} color={color} />
    </section>
  )
}

export function AllPartners() {
  const { id, ...props } = usePartners()
  return <PartnerTable key={id} {...props} />
}

const TOP = 15

function TopChart({ all, what, color }: { all: PartnerRow[]; what: string; color: string }) {
  const { openCountry, country: chosen } = useView()
  const top = all.slice(0, TOP).filter((r) => r.value > 0)
  // A chosen country outside the top still gets a row, marked with its rank.
  const extra = all.slice(TOP).find((r) => r.country.code === chosen && r.value > 0)
  const rows = extra ? [...top, extra] : top
  const highlight = rows.some((r) => r.country.code === chosen)
  const { toDisplay, display } = useMoney()
  const data = rows.map((r) => ({ id: r.country.code, v: toDisplay(r.value), row: r }))
  const byId = new Map(data.map((d) => [d.id, d.row]))
  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-semibold">Top {top.length} countries{extra && `, and ${extra.country.name} at No. ${extra.rank}`}</CardTitle>
        <CardDescription>{what}. Select a bar for the country profile.</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? <p className="py-8 text-center text-muted-foreground">No trade recorded for this selection.</p> : (
          <ChartBox className="bars-horizontal" style={{ height: data.length * 30 + 8 }}>
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 80, bottom: 0, left: 0 }}>
              <XAxis type="number" hide domain={[0, 'dataMax']} />
              <YAxis type="category" dataKey="id" width={150} interval={0} tickLine={false} axisLine={{ stroke: 'var(--axis)' }}
                tick={(p: { x?: number | string; y?: number | string; payload?: { value: string } }) => {
                  const row = byId.get(p.payload?.value ?? '')
                  if (!row) return <g />
                  const c = row.country
                  return (
                    <foreignObject x={Number(p.x) - 142} y={Number(p.y) - 13} width={140} height={26}>
                      <button type="button" onClick={() => openCountry(c.code)} title={c.name} aria-current={c.code === chosen || undefined}
                        className={cn('flex h-full w-full items-center gap-2 rounded pl-px text-left text-[13px] text-foreground hover:underline', c.code === chosen && 'font-bold')}>
                        <Flag iso2={c.iso2} /><span className="truncate">{row === extra && `${row.rank}. `}{c.name}</span>
                      </button>
                    </foreignObject>
                  )
                }} />
              <Tooltip cursor={{ fill: 'var(--muted)', opacity: 0.6 }} isAnimationActive={false} content={({ active, payload }) => {
                const d = payload?.[0]?.payload as (typeof data)[number] | undefined
                return active && d ? (
                  <TooltipBox title={<span className="flex items-center gap-2"><Flag iso2={d.row.country.iso2} />{d.row.country.name}</span>} rows={[
                    { label: 'Value', value: display(d.v) },
                    { label: 'On previous year', value: <Yoy value={d.row.yoy} /> },
                    { label: 'Share', value: percent(d.row.share) },
                  ]} />
                ) : null
              }} />
              <Bar dataKey="v" fill={color} maxBarSize={18} isAnimationActive={false} className="cursor-pointer"
                onClick={(_, i) => { if (data[i]) openCountry(data[i].id) }}
                shape={(p: BarShapeProps) => (
                  <Rectangle {...p} radius={[0, 4, 4, 0]} fill={color} fillOpacity={!highlight || data[p.index]?.id === chosen ? 1 : 0.4} />
                )}>
                <LabelList dataKey="v" position="right" offset={8} formatter={(v) => display(Number(v))}
                  style={{ fill: 'var(--foreground)', fontSize: 12, fontWeight: 500 }} />
              </Bar>
            </BarChart>
          </ChartBox>
        )}
      </CardContent>
    </Card>
  )
}

function PartnerTable({ type, rows, what, color }: { type: TradeType; rows: PartnerRow[]; what: string; color: string }) {
  const { openCountry, country, year, currency } = useView()
  // The second check covers a download that failed at first and succeeded on a later filter change.
  const detailReady = useContext(DetailReady) || hasDetail()
  const { short } = useMoney()
  const tabLabel = TABS.find((t) => t.type === type)!.label.toLowerCase()
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'rank', desc: false })

  // Always across all commodities, so it stays informative when a commodity filter is on.
  const tops = useMemo(() => new Map(rows.map((r) => {
    const top = detailReady && topCommodity(type, r.country.code, year)
    return [r.country.code, top ? { ...top, name: sectionInfo(top.section).name } : null]
  })), [rows, type, year, detailReady])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q ? rows.filter((r) => r.country.name.toLowerCase().includes(q) || r.country.iso2.toLowerCase() === q) : [...rows]
    const dir = sort.desc ? -1 : 1
    const { key } = sort
    return list.sort((a, b) => {
      if (key === 'name') return dir * a.country.name.localeCompare(b.country.name)
      if (key === 'top') {
        const x = tops.get(a.country.code), y = tops.get(b.country.code)
        if (!x || !y) return x ? -1 : y ? 1 : a.rank - b.rank
        return dir * x.name.localeCompare(y.name) || a.rank - b.rank
      }
      const x = a[key], y = b[key]
      if (x === null || y === null) return x === y ? a.rank - b.rank : x === null ? 1 : -1 // blanks always last
      return dir * (x - y) || a.rank - b.rank
    })
  }, [rows, query, sort, tops])

  const from = page * PAGE
  const slice = shown.slice(from, from + PAGE)

  const head = (key: SortKey, label: string, className = '') => {
    const active = sort.key === key
    const Icon = sort.desc ? ArrowDown : ArrowUp
    return (
      <TableHead className={className} aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : 'none'}>
        <button type="button" className="inline-flex items-center gap-1 rounded hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          onClick={() => { setPage(0); setSort(active ? { key, desc: !sort.desc } : { key, desc: key !== 'rank' && key !== 'name' && key !== 'top' }) }}>
          {label}{active && <Icon aria-hidden className="size-3" />}
        </button>
      </TableHead>
    )
  }

  return (
    <Card>
      <CardHeader className="gap-3 sm:grid-cols-[1fr_auto]">
        <div className="space-y-1">
          <CardTitle className="font-semibold">All countries</CardTitle>
          <CardDescription>{what}. Values in {currency}. <span className="hidden lg:inline">The percentage by the top commodity is its share of the country’s {tabLabel}.</span></CardDescription>
        </div>
        <div className="relative sm:w-64">
          <Search aria-hidden className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input aria-label="Search countries in the table" placeholder="Search countries" className="h-9 pl-8"
            value={query} onChange={(e) => { setQuery(e.target.value); setPage(0) }} />
        </div>
      </CardHeader>
      <CardContent>
        <Table className="text-[13px] sm:text-sm [&_td]:px-1 [&_th]:px-1 sm:[&_td]:px-2 sm:[&_th]:px-2">
          <TableHeader>
            <TableRow className="hover:bg-transparent [&_th]:text-muted-foreground">
              {head('rank', 'Rank', 'w-10 sm:w-12')}
              {head('name', 'Country')}
              {head('top', 'Top commodity', 'hidden lg:table-cell')}
              {head('value', 'Value', 'text-right')}
              {head('yoy', 'YoY', 'text-right')}
              {head('share', 'Share', 'hidden text-right sm:table-cell')}
              <TableHead className="hidden pl-8 md:table-cell">{getYears()[0]}–{latestYear()}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {slice.map((r) => {
              const top = tops.get(r.country.code)
              return (
              <TableRow key={r.country.code} onClick={() => openCountry(r.country.code)}
                data-state={country === r.country.code ? 'selected' : undefined} className="cursor-pointer">
                <TableCell className="text-muted-foreground tabular-nums">{r.rank}</TableCell>
                <TableCell className="w-full max-w-0">
                  <button type="button" className="flex max-w-full items-center gap-2 rounded pl-px text-left font-medium focus-visible:outline-2 focus-visible:outline-ring"
                    onClick={(e) => { e.stopPropagation(); openCountry(r.country.code) }}>
                    <Flag iso2={r.country.iso2} /><span className="line-clamp-2 whitespace-normal">{r.country.name}</span>
                  </button>
                  {top && (
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground lg:hidden">
                      <SectionIcon code={top.section} className="size-3.5" /><span className="truncate">{top.name}</span>
                    </span>
                  )}
                </TableCell>
                <TableCell className="hidden lg:table-cell">
                  {top ? (
                    <span className="flex items-center gap-2" title={`${top.name}: ${percent(top.share)} of ${r.country.name} ${tabLabel}`}>
                      <SectionIcon code={top.section} /><span className="max-w-60 truncate">{top.name}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{percent(top.share)}</span>
                    </span>
                  ) : detailReady ? '–' : <span className="block h-3.5 w-40 animate-pulse rounded bg-muted" />}
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.value ? short(r.value) : '–'}</TableCell>
                <TableCell className="text-right"><Yoy value={r.yoy} /></TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{r.value ? percent(r.share) : '–'}</TableCell>
                <TableCell className="hidden py-1 pl-8 md:table-cell">
                  <Sparkline values={r.series} color={color} marker={getYears().indexOf(year)} className="align-middle"
                    label={`${r.country.name}, annual trend`} />
                </TableCell>
              </TableRow>
              )
            })}
            {!slice.length && (
              <TableRow className="hover:bg-transparent">
                <TableCell colSpan={7} className="py-8 text-center whitespace-normal text-muted-foreground">
                  {query ? `No country matches “${query}”.` : 'No trade recorded for this selection.'}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <div className="mt-3 flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
          <span aria-live="polite">{shown.length ? `${from + 1}–${Math.min(from + PAGE, shown.length)} of ${shown.length}` : ''}</span>
          <div className="flex gap-1">
            <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft />Previous</Button>
            <Button variant="outline" size="sm" disabled={from + PAGE >= shown.length} onClick={() => setPage(page + 1)}>Next<ChevronRight /></Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
