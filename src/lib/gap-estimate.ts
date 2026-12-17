/**
 * Estimated months for years where the source publishes a country's annual total but not its months.
 *
 * The months follow a smooth curve from the last published month before the gap to the first one
 * after it, bent so that the twelve add up to the official annual total. Display only: these values
 * never enter totals, growth rates, the projection or downloads.
 */
import { ALL, countryTotal, getMonths, getYears, monthlyValue, type TradeFilter, type TradeType } from './trade'

const FLOWS: Partial<Record<TradeType, TradeType[]>> = { TTRADE: ['IMP', 'NOEXP', 'REEXP'], TNOEXP: ['NOEXP', 'REEXP'] }

export function fillYear(before: number, after: number, total: number): number[] {
  const n = 12
  const line = Array.from({ length: n }, (_, i) => before + ((after - before) * (i + 1)) / (n + 1))
  const bump = line.map((_, i) => (i + 1) * (n - i))
  const k = (total - line.reduce((a, b) => a + b, 0)) / bump.reduce((a, b) => a + b, 0)
  const curve = line.map((v, i) => v + k * bump[i])
  if (curve.every((v) => v >= 0)) return curve
  // The total is too small for a curve that meets both ends: scale the straight line down instead.
  const sum = line.reduce((a, b) => a + b, 0)
  return line.map((v) => (sum > 0 ? (v * total) / sum : total / n))
}

/** Estimates by period ("2025-03"). Empty when nothing is missing or there is no annual total to work from. */
export function estimateMissingMonths({ type, country, section }: TradeFilter): Map<string, number> {
  const out = new Map<string, number>()
  if (country === ALL || section !== ALL) return out
  const months = getMonths()
  for (const year of getYears()) {
    const gap = months.filter((p) => p.startsWith(`${year}-`))
    if (gap.length !== 12 || gap.some((p) => monthlyValue({ type, country, section }, p) !== null)) continue
    const start = months.indexOf(gap[0])
    for (const flow of FLOWS[type] ?? [type]) {
      const near = (i: number) => (months[i] ? monthlyValue({ type: flow, country, section }, months[i]) : null)
      const before = near(start - 1), after = near(start + 12)
      if (before === null && after === null) return new Map()
      fillYear(before ?? after!, after ?? before!, countryTotal(flow, country, year))
        .forEach((v, i) => out.set(gap[i], (out.get(gap[i]) ?? 0) + v))
    }
  }
  return out
}
