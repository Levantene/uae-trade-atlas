/**
 * Full-year estimate for the year in progress.
 *
 * Method: months published so far, divided by the share of a full year that those same
 * months made up, pooled over every year with complete monthly data at this level.
 * This needs no growth assumption, only that the seasonal pattern holds.
 * Replace this file to change the projection; only the country panel uses it.
 */
import { ALL, getMonths, latestYear, monthlyValue, type CountryCode, type TradeType } from './trade'

export interface Projection { year: number; value: number; months: number }

const MIN_YEARS = 3

export function projectYear(type: TradeType, country: CountryCode): Projection | null {
  if (type === 'TTRADE' || type === 'TNOEXP') {
    const flows: TradeType[] = type === 'TTRADE' ? ['IMP', 'NOEXP', 'REEXP'] : ['NOEXP', 'REEXP']
    const parts = flows.map((t) => projectYear(t, country))
    const first = parts[0]
    if (!first || parts.some((p) => !p)) return null
    return { ...first, value: parts.reduce((s, p) => s + p!.value, 0) }
  }
  const year = latestYear() + 1
  const at = (y: number, m: string) => monthlyValue({ type, country, section: ALL }, `${y}-${m}`)
  const covered = getMonths().filter((p) => p.startsWith(`${year}-`)).map((p) => p.slice(5))
  if (!covered.length || covered.length >= 12) return null

  let soFar = 0
  for (const m of covered) {
    const v = at(year, m)
    if (v === null) return null
    soFar += v
  }
  const allMonths = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'))
  let partial = 0, full = 0, complete = 0
  for (const y of new Set(getMonths().map((p) => Number(p.slice(0, 4))))) {
    if (y >= year) continue
    const values = allMonths.map((m) => at(y, m))
    if (values.some((v) => v === null)) continue
    complete++
    values.forEach((v, i) => {
      full += v!
      if (covered.includes(allMonths[i])) partial += v!
    })
  }
  if (complete < MIN_YEARS) return null
  if (partial === 0) return soFar === 0 ? { year, value: 0, months: covered.length } : null
  return { year, value: (soFar * full) / partial, months: covered.length }
}
