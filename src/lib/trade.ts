/**
 * The single source of truth for every number on the page.
 *
 * The dataset holds several aggregation levels side by side. Summing across them double
 * counts, so components must never touch the raw series: they call the helpers below,
 * one group per aggregation rule.
 *
 *   Rule 1  UAE total by commodity   country = ALL,  section != ALL
 *   Rule 2  UAE grand total          sum of rule 1
 *   Rule 3  Country totals           country != ALL, section = ALL
 *   Rule 4  Country x commodity      country != ALL, section != ALL
 *           (stored for IMP, NOEXP, REEXP only; TTRADE and TNOEXP are derived)
 */

import coreUrl from '@/data/core.json?url'
import detailUrl from '@/data/detail.json?url'
import monthlyUrl from '@/data/monthly.json?url'

export type TradeType = 'TTRADE' | 'IMP' | 'NOEXP' | 'REEXP' | 'TNOEXP'
/** ISO numeric country code, or ALL. */
export type CountryCode = string
/** HS section number as a string ("1" to "21", "991"), or ALL. */
export type SectionCode = string
export const ALL = 'ALL'

/** One logical data row. `month` is null for annual data. */
export interface TradeRow {
  trade_type: TradeType
  year: number
  month: number | null
  country_code: CountryCode
  country_iso2: string
  country_name: string
  hs_section: SectionCode
  hs_chapter: string
  value_aed: number
}

export interface Country {
  code: CountryCode
  iso2: string
  name: string
  /** Used in URLs: ISO2 where there is one, otherwise the source code. */
  id: string
}

export interface TradeFilter {
  type: TradeType
  country: CountryCode
  section: SectionCode
}

export interface YearPoint { year: number; value: number }
/** value is null when the source has no data at this level for that month. */
export interface MonthPoint { period: string; value: number | null }

type RawSeries = [TradeType, CountryCode, SectionCode, number[]]
export interface AnnualFile {
  periods: number[]
  countries: { code: string; iso2: string; name: string }[]
  series: RawSeries[]
}
export interface DetailFile { periods: number[]; series: RawSeries[] }
export interface MonthlyFile { periods: string[]; countryPeriods: string[]; series: RawSeries[] }

/** Flows that add up to a derived type. */
const PARTS: Partial<Record<TradeType, TradeType[]>> = {
  TTRADE: ['IMP', 'NOEXP', 'REEXP'],
  TNOEXP: ['NOEXP', 'REEXP'],
}

// ---------------------------------------------------------------- store

let years: number[] = []
let countries: Country[] = []
let sections: SectionCode[] = []
let annual = new Map<string, number[]>()
let detailLoaded = false
let months: string[] = []
let countryMonths = new Set<string>()
let monthly = new Map<string, number[]>()

const key = (t: TradeType, c: CountryCode, s: SectionCode) => `${t}|${c}|${s}`
const index = (series: RawSeries[]) => new Map(series.map(([t, c, s, v]) => [key(t, c, s), v]))

/** Results for filters already visited, so going back to one costs nothing. Emptied when data arrives. */
const cache = new Map<string, unknown>()
function cached<T>(id: string, compute: () => T): T {
  if (!cache.has(id)) cache.set(id, compute())
  return cache.get(id) as T
}

export function initAnnual(file: AnnualFile) {
  cache.clear()
  detailLoaded = false
  years = file.periods
  countries = file.countries.map((c) => ({ ...c, id: c.iso2 || c.code }))
  annual = index(file.series)
  sections = [...new Set(file.series.map((s) => s[2]))]
    .filter((s) => s !== ALL)
    .sort((a, b) => Number(a) - Number(b))
}

/** Adds the rule 4 rows. Until this has run, country x commodity values are unknown, not zero. */
export function initDetail(file: DetailFile) {
  if (file.periods.join() !== years.join()) throw new Error('detail.json and core.json cover different years')
  for (const [t, c, s, v] of file.series) annual.set(key(t, c, s), v)
  cache.clear()
  detailLoaded = true
}
export const hasDetail = () => detailLoaded

export function initMonthly(file: MonthlyFile) {
  months = file.periods
  cache.clear()
  countryMonths = new Set(file.countryPeriods)
  monthly = index(file.series)
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Could not load ${url} (HTTP ${res.status})`)
  return res.json() as Promise<T>
}

export async function loadAnnual() {
  initAnnual(await fetchJson<AnnualFile>(coreUrl))
  checkTotals()
}
let detailRequest: Promise<void> | null = null
/** Loads once, however many callers ask. A failed attempt can be repeated. */
export function loadDetail(): Promise<void> {
  detailRequest ??= fetchJson<DetailFile>(detailUrl).then(initDetail).catch((e) => { detailRequest = null; throw e })
  return detailRequest
}
export async function loadMonthly() {
  initMonthly(await fetchJson<MonthlyFile>(monthlyUrl))
}

// ---------------------------------------------------------------- dimensions

export const getYears = () => years
export const latestYear = () => years[years.length - 1]
export const getMonths = () => months
export const getCountries = () => countries
export const getSections = () => sections
export const findCountry = (idOrCode: string | null | undefined) => {
  if (!idOrCode) return undefined
  const q = idOrCode.toUpperCase()
  return countries.find((c) => c.id === q || c.code === q)
}

/** Reads one stored annual cell. Absent rows mean no trade was recorded. */
const cell = (t: TradeType, c: CountryCode, s: SectionCode, year: number) =>
  annual.get(key(t, c, s))?.[years.indexOf(year)] ?? 0

// ---------------------------------------------------------------- rule 1

export const uaeCommodity = (type: TradeType, section: SectionCode, year: number) =>
  cell(type, ALL, section, year)

export const uaeByCommodity = (type: TradeType, year: number) =>
  sections.map((section) => ({ section, value: uaeCommodity(type, section, year) }))

// ---------------------------------------------------------------- rule 2

export const uaeGrandTotal = (type: TradeType, year: number) =>
  uaeByCommodity(type, year).reduce((sum, d) => sum + d.value, 0)

// ---------------------------------------------------------------- rule 3

export const countryTotal = (type: TradeType, country: CountryCode, year: number) =>
  cell(type, country, ALL, year)

// ---------------------------------------------------------------- rule 4

export const countryCommodity = (
  type: TradeType, country: CountryCode, section: SectionCode, year: number,
): number =>
  (PARTS[type] ?? [type]).reduce((sum, t) => sum + cell(t, country, section, year), 0)

// ---------------------------------------------------------------- filter-driven access

/** Picks the right rule for any combination of filters. */
export function tradeValue({ type, country, section }: TradeFilter, year: number): number {
  if (country === ALL) return section === ALL ? uaeGrandTotal(type, year) : uaeCommodity(type, section, year)
  return section === ALL ? countryTotal(type, country, year) : countryCommodity(type, country, section, year)
}

export const tradeSeries = (filter: TradeFilter): YearPoint[] =>
  years.map((year) => ({ year, value: tradeValue(filter, year) }))

/** Commodity split for the UAE (rule 1) or for one country (rule 4). */
export const byCommodity = (type: TradeType, country: CountryCode, year: number) =>
  cached(`split|${type}|${country}|${year}`, () =>
    sections.map((section) => ({ section, value: tradeValue({ type, country, section }, year) })))

/** A partner's largest commodity and its share of that partner's trade, or null without trade (rule 4 over rule 3). */
export function topCommodity(type: TradeType, country: CountryCode, year: number) {
  const top = byCommodity(type, country, year).reduce((a, b) => (b.value > a.value ? b : a))
  if (top.value <= 0) return null
  return { ...top, share: ratio(top.value, tradeValue({ type, country, section: ALL }, year)) }
}

export interface PartnerRow {
  rank: number
  country: Country
  value: number
  yoy: number | null
  share: number | null
  series: number[]
}

/** Every partner with any recorded trade for this type/commodity, largest first (rule 3 or 4). */
export const partners = (type: TradeType, section: SectionCode, year: number): PartnerRow[] =>
  cached(`partners|${type}|${section}|${year}`, () => computePartners(type, section, year))

function computePartners(type: TradeType, section: SectionCode, year: number): PartnerRow[] {
  const total = tradeValue({ type, country: ALL, section }, year)
  const at = years.indexOf(year)
  return countries
    .map((country) => {
      const series = tradeSeries({ type, country: country.code, section }).map((d) => d.value)
      const value = series[at] ?? 0
      return { rank: 0, country, value, yoy: growth(value, series[at - 1]), share: ratio(value, total), series }
    })
    .filter((r) => r.series.some((v) => v > 0))
    .sort((a, b) => b.value - a.value || a.country.name.localeCompare(b.country.name))
    .map((r, i) => ({ ...r, rank: i + 1 }))
}

/** Position among UAE partners by total trade, or null without trade that year. */
export function partnerRank(country: CountryCode, year: number): number | null {
  const own = countryTotal('TTRADE', country, year)
  if (own <= 0) return null
  return 1 + countries.filter((c) => countryTotal('TTRADE', c.code, year) > own).length
}

/** Exports + re-exports minus imports. */
export const tradeBalance = (country: CountryCode, year: number) =>
  tradeValue({ type: 'NOEXP', country, section: ALL }, year) +
  tradeValue({ type: 'REEXP', country, section: ALL }, year) -
  tradeValue({ type: 'IMP', country, section: ALL }, year)

/** REEXP / (NOEXP + REEXP), or null when nothing was exported. */
export const reexportShare = (country: CountryCode, section: SectionCode, year: number) => {
  const re = tradeValue({ type: 'REEXP', country, section }, year)
  return ratio(re, re + tradeValue({ type: 'NOEXP', country, section }, year))
}

// ---------------------------------------------------------------- monthly

/** Whole-file sums for a month. Same rules as annual; totals are derived from the flows. */
export function monthlyValue({ type, country, section }: TradeFilter, period: string): number | null {
  // The source publishes no monthly country x commodity data.
  if (country !== ALL && (section !== ALL || !countryMonths.has(period))) return null
  const i = months.indexOf(period)
  if (i < 0) return null
  const secs = country === ALL && section === ALL ? sections : [section]
  let sum = 0
  for (const t of PARTS[type] ?? [type]) for (const s of secs) sum += monthly.get(key(t, country, s))?.[i] ?? 0
  return sum
}

export const monthlySeries = (filter: TradeFilter): MonthPoint[] =>
  months.map((period) => ({ period, value: monthlyValue(filter, period) }))

// ---------------------------------------------------------------- arithmetic

export const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null)
export const growth = (now: number, before: number | undefined) =>
  before !== undefined && before > 0 ? now / before - 1 : null

// ---------------------------------------------------------------- export

const CSV_COLUMNS = [
  'trade_type', 'year', 'month', 'country_code', 'country_iso2', 'country_name', 'hs_section', 'hs_chapter', 'value_aed',
] as const satisfies readonly (keyof TradeRow)[]

/** Annual rows for one country: totals (hs_section ALL) and the commodity split. Do not sum the two. */
export function countryRows(code: CountryCode): TradeRow[] {
  const c = findCountry(code)
  if (!c) return []
  const rows: TradeRow[] = []
  for (const type of ['TTRADE', 'IMP', 'NOEXP', 'REEXP'] as TradeType[])
    for (const section of [ALL, ...sections])
      for (const year of years) {
        const value = tradeValue({ type, country: code, section }, year)
        if (value) rows.push({
          trade_type: type, year, month: null, country_code: c.code, country_iso2: c.iso2,
          country_name: c.name, hs_section: section, hs_chapter: ALL, value_aed: value,
        })
      }
  return rows
}

export function toCsv(rows: TradeRow[]): string {
  const esc = (v: string | number | null) => {
    const s = v === null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [CSV_COLUMNS.join(','), ...rows.map((r) => CSV_COLUMNS.map((c) => esc(r[c])).join(','))].join('\r\n')
}

// ---------------------------------------------------------------- integrity

/** Published 2025 totals, AED bn. */
export const EXPECTED_2025 = { TTRADE: 3554, IMP: 2035, NOEXP: 797, REEXP: 722 } as const

export function checkTotals(): string[] {
  const problems: string[] = []
  for (const [type, expected] of Object.entries(EXPECTED_2025) as [keyof typeof EXPECTED_2025, number][]) {
    const actual = uaeGrandTotal(type, 2025) / 1e9
    if (Math.abs(actual - expected) > 1) problems.push(`2025 ${type}: expected ~AED ${expected} bn, got ${actual.toFixed(1)} bn`)
  }
  for (const p of problems) console.warn(`[UAE Trade Atlas] ${p}`)
  return problems
}
