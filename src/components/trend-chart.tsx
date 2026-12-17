import { useContext, useState } from 'react'
import {
  Area, Bar, CartesianGrid, ComposedChart, LabelList, Rectangle, Tooltip, XAxis, YAxis, type BarShapeProps,
} from 'recharts'
import { Legend, Segmented, TooltipBox, Yoy } from '@/components/bits'
import { ChartBox } from '@/components/chart-box'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { monthLabel, niceTicks } from '@/lib/format'
import { estimateMissingMonths } from '@/lib/gap-estimate'
import { AXIS, sectionInfo, TABS } from '@/lib/sections'
import { MonthlyReady, useMoney, useView } from '@/lib/state'
import { ALL, findCountry, getYears, growth, latestYear, monthlySeries, tradeSeries } from '@/lib/trade'

export function TrendChart() {
  const { tab: tabId, year, country, section, update } = useView()
  const monthlyReady = useContext(MonthlyReady)
  const { toDisplay, display, tick } = useMoney()
  const [wanted, setGrain] = useState<'annual' | 'monthly'>('annual')
  const tab = TABS.find((t) => t.id === tabId)!
  const filter = { type: tab.type, country, section }
  const noMonthly = country !== ALL && section !== ALL
  const grain = noMonthly || !monthlyReady ? 'annual' : wanted

  const annual = tradeSeries(filter)
  const estimates = grain === 'monthly' ? estimateMissingMonths(filter) : new Map<string, number>()
  const data = grain === 'annual'
    ? annual.map((d, i) => ({ x: String(d.year), v: toDisplay(d.value) as number | null, yoy: growth(d.value, annual[i - 1]?.value), est: null as number | null }))
    : monthlySeries(filter).map((d, i, all) => ({
        x: d.period, v: d.value === null ? null : toDisplay(d.value),
        yoy: d.value === null ? null : growth(d.value, all[i - 12]?.value ?? undefined),
        // Includes the published month on each side, so the dashed line joins up.
        est: estimates.has(d.period) ? toDisplay(estimates.get(d.period)!)
          : d.value !== null && (estimates.has(all[i - 1]?.period) || estimates.has(all[i + 1]?.period)) ? toDisplay(d.value) : null,
      }))
  const last = data.length - 1
  const ticks = niceTicks(data.map((d) => d.v ?? d.est ?? 0))
  const gapYears = [...new Set(data.filter((d) => d.v === null && d.est === null).map((d) => d.x.slice(0, 4)))]
  const estimatedYears = [...new Set([...estimates.keys()].map((p) => p.slice(0, 4)))]
  const scope = [
    country === ALL ? 'All countries' : findCountry(country)!.name,
    section === ALL ? 'all commodities' : sectionInfo(section).name,
  ].join(', ')

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-semibold">
          {tab.label} {grain === 'annual' ? `by year, ${getYears()[0]}–${latestYear()}` : `by month, to ${monthLabel(data[last].x)}`}
        </CardTitle>
        <CardDescription>
          {scope}
          {noMonthly && '. Annual only: the source has no monthly data for a country and commodity together.'}
          {estimates.size > 0 && `. Months in ${estimatedYears.join(', ')} are our estimates: the source gives only the full-year total, which they add up to.`}
          {gapYears.length > 0 && `. The source has no monthly country data for ${gapYears.join(', ')}.`}
        </CardDescription>
        <CardAction>
          <Segmented label="Time scale" value={grain} onChange={setGrain} options={[
            { value: 'annual', label: 'Annual' },
            { value: 'monthly', label: 'Monthly', disabled: noMonthly || !monthlyReady },
          ]} />
        </CardAction>
      </CardHeader>
      <CardContent>
        {estimates.size > 0 && <Legend items={[{ label: 'Published', color: tab.color }, { label: 'Estimate', color: tab.color, dashed: true }]} />}
        <ChartBox className="h-72 sm:h-80">
          <ComposedChart data={data} margin={{ top: 24, right: grain === 'annual' ? 8 : 28, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis dataKey="x" {...AXIS} axisLine={{ stroke: 'var(--axis)' }} minTickGap={grain === 'annual' ? 4 : 12}
              scale={grain === 'annual' ? 'band' : 'point'}
              ticks={grain === 'monthly' ? data.filter((d) => d.x.endsWith('-01')).map((d) => d.x) : undefined}
              tickFormatter={(x: string) => x.slice(0, 4)} />
            <YAxis {...AXIS} width={76} ticks={ticks} domain={[ticks[0], ticks[ticks.length - 1]]} tickFormatter={tick} />
            <Tooltip cursor={grain === 'annual' ? false : { stroke: 'var(--axis)' }}
              isAnimationActive={false} content={({ active, payload }) => {
                const d = payload?.[0]?.payload as (typeof data)[number] | undefined
                if (active && d && d.v === null && d.est !== null) return (
                    <TooltipBox title={`${monthLabel(d.x)}, estimate`} rows={[{ label: tab.label, value: `about ${display(d.est)}`, color: tab.color }]} />
                  )
                  return active && d && d.v !== null ? (
                    <TooltipBox title={grain === 'annual' ? d.x : monthLabel(d.x)} rows={[
                    { label: tab.label, value: display(d.v), color: tab.color },
                    { label: 'On a year earlier', value: <Yoy value={d.yoy} /> },
                  ]} />
                ) : null
              }} />
            {grain === 'annual' ? (
              <Bar dataKey="v" maxBarSize={44} isAnimationActive={false} className="cursor-pointer"
                onClick={(_, i) => { if (data[i]) update({ year: Number(data[i].x) }) }}
                shape={(p: BarShapeProps) => (
                  <Rectangle {...p} radius={[4, 4, 0, 0]} fill={tab.color} fillOpacity={data[p.index]?.x === String(year) ? 1 : 0.45} />
                )}>
                <LabelList dataKey="v" content={(p) => {
                  const i = p.index ?? -1
                  if (i !== 0 && i !== last && data[i]?.x !== String(year)) return null
                  // On narrow screens the outer labels align with their bar's edge so they stay inside the plot.
                  const x = Number(p.x), w = Number(p.width)
                  const anchor = w >= 40 || (i !== 0 && i !== last) ? 'middle' : i === 0 ? 'start' : 'end'
                  return (
                    <text x={anchor === 'middle' ? x + w / 2 : anchor === 'start' ? x : x + w} y={Number(p.y) - 8} textAnchor={anchor}
                      fill="var(--foreground)" stroke="var(--card)" strokeWidth={4} paintOrder="stroke" fontSize={12} fontWeight={600}>
                      {display(Number(p.value))}
                    </text>
                  )
                }} />
              </Bar>
            ) : (
              <Area dataKey="v" type="linear" stroke={tab.color} strokeWidth={2} fill={tab.color} fillOpacity={0.1}
                isAnimationActive={false} connectNulls={false} dot={false}
                activeDot={{ r: 5, stroke: 'var(--card)', strokeWidth: 2 }} />
            )}
          {estimates.size > 0 && (
                <Area dataKey="est" type="linear" stroke={tab.color} strokeWidth={2} strokeDasharray="5 4" fill={tab.color} fillOpacity={0.04}
                  isAnimationActive={false} connectNulls={false} dot={false}
                  activeDot={(p: { cx?: number; cy?: number; index?: number; payload?: (typeof data)[number] }) => p.payload?.v === null
                    ? <circle key={p.index} cx={p.cx} cy={p.cy} r={5} fill="var(--card)" stroke={tab.color} strokeWidth={2} /> : <g key={p.index} />} />
              )}
            </ComposedChart>
        </ChartBox>
      </CardContent>
    </Card>
  )
}
