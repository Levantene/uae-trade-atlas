export type Currency = 'AED' | 'USD'
export const AED_PER_USD = 3.6725

export const convert = (aed: number, cur: Currency) => (cur === 'USD' ? aed / AED_PER_USD : aed)

const UNITS: [number, string][] = [[1e12, 'trn'], [1e9, 'bn'], [1e6, 'mn'], [1e3, 'k']]

/** Smart units on a value already in the display currency: 3.55 trn, 797 bn, 4.2 mn. */
export function compact(value: number): string {
  if (!value) return '0'
  const abs = Math.abs(value)
  const sign = value < 0 ? '−' : ''
  let i = UNITS.findIndex(([size]) => abs >= size)
  if (i < 0) return sign + Math.round(abs)
  // 999.96 bn would print as "1000 bn"; step up a unit instead.
  if (abs / UNITS[i][0] >= 999.5 && i > 0) i--
  const n = abs / UNITS[i][0]
  return `${sign}${n.toFixed(n >= 100 ? 0 : n >= 10 ? 1 : 2)} ${UNITS[i][1]}`
}

/** Axis ticks: same units without padding zeros. */
export function axisTick(value: number): string {
  const abs = Math.abs(value)
  if (!abs) return '0'
  const unit = UNITS.find(([size]) => abs >= size)
  const n = unit ? abs / unit[0] : abs
  return `${value < 0 ? '−' : ''}${Number(n.toFixed(2))}${unit ? ` ${unit[1]}` : ''}`
}

/** Currency signs. The dirham sign needs the bundled 'Dirham Sign' font (see index.css). */
export const SIGN: Record<Currency, string> = { AED: '\u20C3\u00A0', USD: '$' }

const prefix = (s: string, sign: string) => (s.startsWith('−') ? `−${sign}${s.slice(1)}` : sign + s)

/**
 * Puts the currency sign on an already formatted number. A bare zero stays bare.
 * A minus or plus goes after the dirham sign: in front, it merges with the sign's own strokes.
 */
export const withSign = (s: string, cur: Currency) =>
  s === '0' ? s : cur === 'AED' ? SIGN.AED + s : s.startsWith('+') ? `+${SIGN[cur]}${s.slice(1)}` : prefix(s, SIGN[cur])

export const money = (aed: number, cur: Currency) => withSign(compact(convert(aed, cur)), cur)

/** A change, with an explicit plus when it is a rise. */
export const moneyChange = (aed: number, cur: Currency) =>
  withSign((aed > 0 ? '+' : '') + compact(convert(aed, cur)), cur)

/** With the currency code, for places web fonts cannot reach: title tooltips and screen readers. */
export const moneyText = (aed: number, cur: Currency) => prefix(compact(convert(aed, cur)), `${cur} `)

export function percent(v: number | null): string {
  if (v === null) return '–'
  const p = v * 100
  if (p > 0 && p < 0.1) return '<0.1%'
  return `${p.toFixed(1)}%`
}

export function signedPercent(v: number | null): string {
  if (v === null) return 'n/a'
  const p = v * 100
  if (p > 999) return '>999%'
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p).toFixed(1)}%`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export const monthLabel = (period: string) => `${MONTHS[Number(period.slice(5)) - 1]} ${period.slice(0, 4)}`

/** Evenly spaced round axis ticks (steps of 1, 2, 2.5 or 5) that cover the values and include zero. */
export function niceTicks(values: number[], count = 4): number[] {
  const lo = Math.min(0, ...values), hi = Math.max(0, ...values)
  if (hi === lo) return [0, 1]
  const raw = (hi - lo) / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw * 0.999)!
  const ticks: number[] = []
  for (let i = Math.floor(lo / step + 1e-9); i <= Math.ceil(hi / step - 1e-9); i++) ticks.push(i * step)
  return ticks
}
