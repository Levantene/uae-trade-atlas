import { ArrowDownRight, ArrowUpRight, Download, GitCompareArrows, X } from 'lucide-react'
import { useContext, useMemo, useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { Flag, Legend, SectionIcon, Segmented, TooltipBox, Yoy } from '@/components/bits'
import { ChartBox } from '@/components/chart-box'
import { Combobox } from '@/components/combobox'
import { useCountryOptions } from '@/components/filter-bar'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet'
import { monthLabel, niceTicks } from '@/lib/format'
import { projectYear } from '@/lib/projection'
import { AXIS, FLOWS, sectionInfo, TABS } from '@/lib/sections'
import { MonthlyReady, useMoney, useView } from '@/lib/state'
import {
  ALL, byCommodity, countryCommodity, countryRows, countryTotal, findCountry, getMonths, getYears, growth,
  latestYear, partnerRank, toCsv, tradeBalance, type Country, type TradeType,
} from '@/lib/trade'

export function CountryPanel() {
  const { panel, country: code, closePanel } = useView()
  const country = code === ALL ? undefined : findCountry(code)
  return (
    <Sheet open={panel && !!country} onOpenChange={(open) => !open && closePanel()}>
      <SheetContent className="gap-0 sm:max-w-2xl" onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus() }}>
        {country && <PanelBody key={country.code} country={country} />}
      </SheetContent>
    </Sheet>
  )
}

function Block({ title, note, action, children }: { title: string; note?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3 border-t py-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-64">
          <h3 className="text-[15px] font-semibold">{title}</h3>
          {note && <p className="text-[13px] text-muted-foreground">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

function PanelBody({ country }: { country: Country }) {
  const { compare: compareCode, update, year: pageYear } = useView()
  const { format } = useMoney()
  const latest = latestYear()
  const total = countryTotal('TTRADE', country.code, latest)
  const rank = partnerRank(country.code, latest)
  const compare = compareCode ? findCountry(compareCode) : undefined
  const options = useCountryOptions('TTRADE', latest).filter((o) => o.value !== country.code)
  const [year, setYear] = useState(pageYear)

  const download = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF', toCsv(countryRows(country.code))], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `uae-trade-${country.id.toLowerCase()}-${getYears()[0]}-${latest}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <header className="space-y-3 p-4 pr-12 sm:p-6 sm:pr-14">
        <div className="flex items-center gap-4">
          <Flag iso2={country.iso2} className={country.iso2 ? 'text-5xl' : 'size-12'} />
          <div className="min-w-0">
            <SheetTitle className="text-xl leading-tight font-semibold tracking-tight">{country.name}</SheetTitle>
            <SheetDescription className="mt-0.5">
              {rank ? `No. ${rank} UAE partner by total trade in ${latest}` : `No trade recorded in ${latest}`}
            </SheetDescription>
          </div>
        </div>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-2xl font-semibold tracking-tight">{format(total)}</span>
          <Yoy value={growth(total, countryTotal('TTRADE', country.code, latest - 1))} className="font-medium" />
          <span className="text-[13px] text-muted-foreground">total trade, {latest} on {latest - 1}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Combobox modal label="Compare with another country" placeholder="Search countries" value={compareCode} options={options}
            onChange={(c) => update({ compare: c })} className="h-8 max-w-60"
            trigger={compare
              ? <><Flag iso2={compare.iso2} /><span className="truncate">vs {compare.name}</span></>
              : <><GitCompareArrows />Compare with…</>} />
          {compare && (
            <Button variant="ghost" size="icon" aria-label="Stop comparing" onClick={() => update({ compare: null })}><X /></Button>
          )}
          <Button variant="outline" onClick={download}><Download />Download CSV</Button>
        </div>
      </header>
      <div className="px-4 sm:px-6">
        <Dynamics country={country} compare={compare} />
        <Balance country={country} />
        <Breakdown country={country} year={year} setYear={setYear} />
        <Movers country={country} year={year} />
      </div>
    </div>
  )
}

interface Serie { key: string; label: string; color: string; code: string; type: TradeType }

function Dynamics({ country, compare }: { country: Country; compare?: Country }) {
  const monthlyReady = useContext(MonthlyReady)
  const { toDisplay, display, tick } = useMoney()
  const [form, setForm] = useState<'line' | 'bar'>('line')
  const [metric, setMetric] = useState<TradeType>('TTRADE')

  const series: Serie[] = compare
    ? [{ key: 'a', label: country.name, color: 'var(--flow-total)', code: country.code, type: metric },
       { key: 'b', label: compare.name, color: 'var(--compare)', code: compare.code, type: metric }]
    : FLOWS.map((f) => ({ key: f.type, label: f.label, color: f.color, code: country.code, type: f.type }))

  const projections = series.map((s) => (monthlyReady ? projectYear(s.type, s.code) : null))
  const projection = projections.find((p) => p) ?? null
  const latest = latestYear()
  const data: Record<string, number | string>[] = getYears().map((y) => {
    const row: Record<string, number | string> = { x: String(y) }
    series.forEach((s, i) => {
      const v = toDisplay(countryTotal(s.type, s.code, y))
      row[s.key] = v
      // The dashed line starts at the last real point so the two connect.
      if (y === latest && projections[i] && form === 'line') row[`${s.key}_p`] = v
    })
    return row
  })
  if (projection) {
    const row: Record<string, number | string> = { x: `${projection.year}e` }
    series.forEach((s, i) => { const p = projections[i]; if (p) row[`${s.key}_p`] = toDisplay(p.value) })
    data.push(row)
  }
  const plotted = data.map((d) => series.map((s) => Number(d[s.key] ?? d[`${s.key}_p`] ?? 0)))
  const ticks = niceTicks(form === 'bar' && !compare ? plotted.map((r) => r.reduce((a, b) => a + b, 0)) : plotted.flat())
  const lastMonth = getMonths()[getMonths().length - 1]
  const stack = (key: string) => (compare ? key : 'all')
  const gap = { maxBarSize: 24, isAnimationActive: false, stroke: 'var(--popover)', strokeWidth: compare ? 0 : 1 } as const

  return (
    <Block title={compare ? `${country.name} and ${compare.name}` : 'Trade over time'}
      note={projection
        ? `${projection.year}e is our estimate, not official data: trade to ${monthLabel(lastMonth)}, scaled to 12 months by the usual seasonal pattern.`
        : monthlyReady ? 'Too little monthly data to estimate the current year.' : undefined}
      action={<Segmented label="Chart type" value={form} onChange={setForm}
        options={[{ value: 'line', label: 'Lines' }, { value: 'bar', label: compare ? 'Bars' : 'Stacked bars' }]} />}>
      {compare && (
        <Segmented label="Trade flow" value={metric} onChange={setMetric} className="max-w-full overflow-x-auto"
          options={TABS.map((t) => ({ value: t.type as TradeType, label: t.label }))} />
      )}
      <Legend items={[
        ...series.map((s) => ({ label: s.label, color: s.color })),
        ...(projection && form === 'line' ? [{ label: 'Estimate', color: 'var(--muted-foreground)', dashed: true }] : []),
      ]} />
      <ChartBox className="h-64">
        <ComposedChart data={data} margin={{ top: 8, right: 20, bottom: 0, left: 0 }} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="x" {...AXIS} axisLine={{ stroke: 'var(--axis)' }} scale={form === 'line' ? 'point' : 'band'}
            padding={form === 'line' ? { left: 8, right: 8 } : undefined} />
          <YAxis {...AXIS} width={78} ticks={ticks} domain={[ticks[0], ticks[ticks.length - 1]]} tickFormatter={tick} />
          <Tooltip cursor={form === 'line' ? { stroke: 'var(--axis)' } : false} isAnimationActive={false}
            content={({ active, payload }) => {
              const d = payload?.[0]?.payload as (typeof data)[number] | undefined
              if (!active || !d) return null
              const est = String(d.x).endsWith('e')
              return <TooltipBox title={est ? `${String(d.x).slice(0, 4)} estimate` : d.x} rows={series.map((s) => {
                const v = d[est ? `${s.key}_p` : s.key]
                return { label: s.label, color: s.color, value: v === undefined ? 'n/a' : display(Number(v)) }
              })} />
            }} />
          {form === 'line'
            ? series.flatMap((s) => [
                <Line key={s.key} dataKey={s.key} type="linear" stroke={s.color} strokeWidth={2} isAnimationActive={false}
                  dot={false} activeDot={{ r: 4, stroke: 'var(--popover)', strokeWidth: 2 }} />,
                <Line key={`${s.key}_p`} dataKey={`${s.key}_p`} type="linear" stroke={s.color} strokeWidth={2} strokeDasharray="5 4"
                  isAnimationActive={false} activeDot={false}
                  dot={(p: { cx?: number; cy?: number; index?: number }) => p.index === data.length - 1 && p.cy != null
                    ? <circle key={p.index} cx={p.cx} cy={p.cy} r={4} fill="var(--popover)" stroke={s.color} strokeWidth={2} />
                    : <g key={p.index} />} />,
              ])
            : series.flatMap((s) => [
                <Bar key={s.key} dataKey={s.key} stackId={stack(s.key)} fill={s.color} {...gap} />,
                <Bar key={`${s.key}_p`} dataKey={`${s.key}_p`} stackId={stack(s.key)} fill={s.color} fillOpacity={0.4} {...gap} />,
              ])}
        </ComposedChart>
      </ChartBox>
    </Block>
  )
}

function Balance({ country }: { country: Country }) {
  const { toDisplay, display, tick } = useMoney()
  const data = getYears().map((y) => {
    const v = toDisplay(tradeBalance(country.code, y))
    return { x: String(y), v, up: Math.max(v, 0), down: Math.min(v, 0) }
  })
  const ticks = niceTicks(data.map((d) => d.v))
  return (
    <Block title="Trade balance" note="UAE exports and re-exports minus imports. Above zero is a UAE surplus.">
      <Legend items={[{ label: 'Surplus', color: 'var(--bar-good)' }, { label: 'Deficit', color: 'var(--bar-bad)' }]} />
      <ChartBox className="h-48">
        <BarChart data={data} stackOffset="sign" margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="x" {...AXIS} axisLine={false} />
          <YAxis {...AXIS} width={78} ticks={ticks} domain={[ticks[0], ticks[ticks.length - 1]]} tickFormatter={tick} />
          <Tooltip cursor={{ fill: 'var(--muted)', opacity: 0.6 }} isAnimationActive={false} content={({ active, payload }) => {
            const d = payload?.[0]?.payload as (typeof data)[number] | undefined
            if (!active || !d) return null
            const good = d.v >= 0
            return <TooltipBox title={d.x} rows={[{ label: good ? 'Surplus' : 'Deficit', value: display(d.v), color: good ? 'var(--bar-good)' : 'var(--bar-bad)' }]} />
          }} />
          <Bar dataKey="up" stackId="b" fill="var(--bar-good)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          <Bar dataKey="down" stackId="b" fill="var(--bar-bad)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
          <ReferenceLine y={0} stroke="var(--axis)" />
        </BarChart>
      </ChartBox>
    </Block>
  )
}

function Breakdown({ country, year, setYear }: { country: Country; year: number; setYear: (y: number) => void }) {
  const { format, text } = useMoney()
  const rows = byCommodity('TTRADE', country.code, year).filter((d) => d.value > 0).sort((a, b) => b.value - a.value)
  const max = rows[0]?.value ?? 1
  return (
    <Block title="What is traded" note={`By commodity group, ${year}`} action={
      <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
        <SelectTrigger aria-label="Year for the commodity breakdown" className="w-24"><SelectValue /></SelectTrigger>
        <SelectContent>{[...getYears()].reverse().map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
      </Select>}>
      <Legend items={FLOWS.map((f) => ({ label: f.label, color: f.color }))} />
      {!rows.length && <p className="py-4 text-muted-foreground">No trade recorded in {year}.</p>}
      <ul className="space-y-2.5">
        {rows.map((d) => {
          const parts = FLOWS.map((f) => ({ ...f, value: countryCommodity(f.type, country.code, d.section, year) })).filter((p) => p.value > 0)
          const detail = parts.map((p) => `${p.label} ${text(p.value)}`).join(', ')
          return (
            <li key={d.section} title={detail}>
              <div className="flex items-center gap-2 text-[13px]">
                <SectionIcon code={d.section} />
                <span className="truncate">{sectionInfo(d.section).name}</span>
                <span className="ml-auto pl-2 font-medium whitespace-nowrap tabular-nums">{format(d.value)}</span>
              </div>
              <div className="mt-1 flex h-2.5" style={{ width: `${Math.max((d.value / max) * 100, 0.5)}%`, gap: d.value / max > 0.05 ? 2 : 0 }} role="img" aria-label={detail}>
                {parts.map((p) => (
                  <span key={p.type} className="h-full last:rounded-r-[4px]" style={{ flexGrow: p.value / d.value, flexBasis: 0, background: p.color }} />
                ))}
              </div>
            </li>
          )
        })}
      </ul>
    </Block>
  )
}

function Movers({ country, year }: { country: Country; year: number }) {
  const { change } = useMoney()
  const movers = useMemo(() => {
    const before = new Map(byCommodity('TTRADE', country.code, year - 1).map((d) => [d.section, d.value]))
    return byCommodity('TTRADE', country.code, year)
      .map((d) => ({ ...d, delta: d.value - (before.get(d.section) ?? 0), yoy: growth(d.value, before.get(d.section)) }))
      .filter((d) => d.delta !== 0)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 3)
  }, [country.code, year])
  const first = year === getYears()[0]
  return (
    <Block title="Biggest movers" note={first ? undefined : `Largest changes in total trade, ${year} on ${year - 1}`}>
      {first || !movers.length
        ? <p className="text-muted-foreground">{first ? `${year} is the first year of data, so there is nothing to compare with.` : 'No changes recorded.'}</p>
        : (
          <ul className="grid gap-2.5 sm:grid-cols-3">
            {movers.map((m) => {
              const Icon = m.delta > 0 ? ArrowUpRight : ArrowDownRight
              return (
                <li key={m.section} className="flex flex-col rounded-lg border p-3">
                  <span className="flex items-start gap-2 text-[13px] leading-snug"><SectionIcon code={m.section} className="mt-px" />{sectionInfo(m.section).name}</span>
                  <span className="mt-auto flex items-center gap-1 pt-2 font-semibold">
                    <Icon aria-hidden className={m.delta > 0 ? 'size-4 text-good' : 'size-4 text-bad'} />
                    {change(m.delta)}
                  </span>
                  <span className="text-xs"><Yoy value={m.yoy} /></span>
                </li>
              )
            })}
          </ul>
        )}
    </Block>
  )
}
