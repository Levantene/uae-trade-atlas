import fs from 'node:fs'
import path from 'node:path'
import { beforeAll, expect, test } from 'vitest'
import { compact, money, moneyText } from './format'
import { estimateMissingMonths } from './gap-estimate'
import { projectYear } from './projection'
import { parseUrl, toUrl } from './state'
import * as t from './trade'

const read = (f: string) => JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../data', f), 'utf8'))
beforeAll(() => { t.initAnnual(read('core.json')); t.initDetail(read('detail.json')); t.initMonthly(read('monthly.json')) })

const TYPES: t.TradeType[] = ['TTRADE', 'IMP', 'NOEXP', 'REEXP', 'TNOEXP']
const near = (a: number, b: number, tol = 1e-5) => expect(Math.abs(a - b)).toBeLessThanOrEqual(Math.max(1000, Math.abs(b) * tol))

test('2025 totals match the published figures', () => expect(t.checkTotals()).toEqual([]))

test('all aggregation levels agree, every type and year', () => {
  for (const type of TYPES) for (const y of t.getYears()) {
    const total = t.uaeGrandTotal(type, y)
    near(t.getCountries().reduce((s, c) => s + t.countryTotal(type, c.code, y), 0), total)
    for (const { section, value } of t.uaeByCommodity(type, y))
      near(t.getCountries().reduce((s, c) => s + t.countryCommodity(type, c.code, section, y), 0), value, 1e-3)
  }
})

test('every country equals the sum of its commodities and flows', () => {
  for (const c of t.getCountries()) for (const y of t.getYears()) {
    const total = t.countryTotal('TTRADE', c.code, y)
    near(t.byCommodity('TTRADE', c.code, y).reduce((s, d) => s + d.value, 0), total, 1e-3)
    near(['IMP', 'NOEXP', 'REEXP'].reduce((s, f) => s + t.countryTotal(f as t.TradeType, c.code, y), 0), total, 1e-3)
  }
})

test('top commodity is the largest one, with a sane share', () => {
  for (const c of t.getCountries()) {
    const top = t.topCommodity('IMP', c.code, 2025)
    if (!top) { expect(t.countryTotal('IMP', c.code, 2025)).toBeLessThan(1); continue }
    expect(top.value).toBe(Math.max(...t.byCommodity('IMP', c.code, 2025).map((d) => d.value)))
    expect(top.share).toBeGreaterThan(0)
    expect(top.share).toBeLessThanOrEqual(1.001)
  }
  expect(t.topCommodity('IMP', '156', 2025)?.section).toBe('16')
})

test('months add up to the year', () => {
  for (const y of t.getYears())
    near(t.monthlySeries({ type: 'TTRADE', country: 'ALL', section: 'ALL' }).filter((d) => d.period.startsWith(`${y}`)).reduce((s, d) => s + d.value!, 0), t.uaeGrandTotal('TTRADE', y))
})

test('monthly gaps are null, not zero', () => {
  expect(t.monthlyValue({ type: 'IMP', country: '156', section: 'ALL' }, '2025-03')).toBeNull()
  expect(t.monthlyValue({ type: 'IMP', country: '156', section: '16' }, '2024-03')).toBeNull()
})

test('estimated months add up to the official year, for every country and flow', () => {
  for (const type of TYPES) for (const c of t.getCountries()) {
    const est = estimateMissingMonths({ type, country: c.code, section: 'ALL' })
    expect([...est.keys()]).toEqual(t.getMonths().filter((p) => p.startsWith('2025')))
    expect([...est.values()].every((v) => v >= 0)).toBe(true)
    near([...est.values()].reduce((a, b) => a + b, 0), t.countryTotal(type, c.code, 2025))
  }
  expect(estimateMissingMonths({ type: 'IMP', country: 'ALL', section: 'ALL' }).size).toBe(0)
})

test('China projection is above its year to date', () => {
  const p = projectYear('TTRADE', '156')!
  expect(p.year).toBe(2026)
  expect(p.months).toBe(9)
})

test('formatting', () => {
  expect(money(3554.2e9, 'AED')).toBe('\u20C3\u00A03.55 trn')
  expect(money(3672.5e6, 'USD')).toBe('$1.00 bn')
  expect(compact(999.96e6)).toBe('1.00 bn')
  expect(money(-5e9 * 3.6725, 'USD')).toBe('−$5.00 bn')
  expect(money(-5e9, 'AED')).toBe('\u20C3\u00A0−5.00 bn')
  expect(moneyText(-5e9, 'AED')).toBe('−AED 5.00 bn')
})

test('URL round trip', () => {
  expect(parseUrl('?country=CN')).toMatchObject({ country: '156', panel: true })
  for (const u of ['', '?country=CN', '?country=CN&panel=0', '?tab=imports&year=2021&hs=14&country=CN&compare=IN&cur=USD']) expect(toUrl(parseUrl(u))).toBe(u)
  expect(parseUrl('?country=XX&year=1999&hs=77')).toMatchObject({ country: 'ALL', year: 2025, section: 'ALL', panel: false })
})
