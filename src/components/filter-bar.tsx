import { Globe, LayoutGrid, RotateCcw } from 'lucide-react'
import { useMemo } from 'react'
import { Flag, SectionIcon } from '@/components/bits'
import { Combobox, type Option } from '@/components/combobox'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { sectionInfo, TABS } from '@/lib/sections'
import { useMoney, useView } from '@/lib/state'
import { ALL, countryTotal, getCountries, getSections, getYears, latestYear, type TradeType } from '@/lib/trade'

export function useCountryOptions(type: TradeType, year: number): Option[] {
  const { short } = useMoney()
  return useMemo(() => getCountries()
    .map((c) => ({ c, v: countryTotal(type, c.code, year) }))
    .sort((a, b) => b.v - a.v)
    .map(({ c, v }) => ({
      value: c.code, label: c.name, icon: <Flag iso2={c.iso2} />, hint: v ? short(v) : '–', keywords: [c.iso2],
    })), [type, year, short])
}

export function FilterBar() {
  const view = useView()
  const type = TABS.find((t) => t.id === view.tab)!.type
  const countries = useCountryOptions(type, view.year)
  const countryOptions = useMemo(() => [
    { value: ALL, label: 'All countries', icon: <Globe className="size-4 text-muted-foreground" /> }, ...countries], [countries])
  const sectionOptions = useMemo(() => [
    { value: ALL, label: 'All commodities', icon: <LayoutGrid className="size-4 text-muted-foreground" /> },
    ...getSections().map((s) => ({ value: s, label: sectionInfo(s).name, icon: <SectionIcon code={s} /> })),
  ], [])
  const dirty = view.country !== ALL || view.section !== ALL || view.year !== latestYear()

  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      <Select value={String(view.year)} onValueChange={(v) => view.update({ year: Number(v) })}>
        <SelectTrigger aria-label="Year" className="h-9! w-full bg-card sm:w-24"><SelectValue /></SelectTrigger>
        <SelectContent>
          {[...getYears()].reverse().map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}
        </SelectContent>
      </Select>
      <Button variant="ghost" className="h-9 sm:order-last" disabled={!dirty} onClick={view.reset}>
        <RotateCcw /> Reset filters
      </Button>
      <Combobox label="Country" placeholder="Search countries" value={view.country} options={countryOptions}
        onChange={view.filterCountry} className="col-span-2 sm:w-60" />
      <Combobox label="Commodity" placeholder="Search commodities" value={view.section} options={sectionOptions}
        onChange={(section) => view.update({ section })} className="col-span-2 sm:w-80" />
    </div>
  )
}
