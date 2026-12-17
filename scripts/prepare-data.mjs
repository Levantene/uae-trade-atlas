/**
 * Turns the raw UAEStat SDMX exports in /data into the compact files the app loads.
 *
 *   data/*.csv  ->  src/data/core.json     (annual totals by country and by commodity, loaded first)
 *                   src/data/detail.json   (annual country x commodity, loaded in the background)
 *                   src/data/monthly.json  (monthly series, loaded last)
 *
 * They live in src/ so the build gives them content-hashed names that browsers can cache forever.
 *
 * Run `npm run data` after dropping new exports into /data. Rows are classified by
 * their content (frequency and dimensions), not by file name.
 *
 * Logical row schema (see src/lib/trade.ts):
 *   trade_type, year, month, country_code, country_iso2, country_name, hs_section, hs_chapter, value_aed
 */
import fs from 'node:fs'
import path from 'node:path'
import iso from 'i18n-iso-countries'

const root = path.resolve(import.meta.dirname, '..')
const SRC = path.join(root, 'data')
const OUT = path.join(root, 'src', 'data')

/** Codes in the source that are not current ISO 3166 numeric codes. No name ships with the data. */
const NON_ISO = {
  530: { iso2: '', name: 'Netherlands Antilles (former)' },
  830: { iso2: '', name: 'Channel Islands' },
  891: { iso2: '', name: 'Serbia & Montenegro (former)' },
  99999: { iso2: '', name: 'Unspecified countries' },
  OTH: { iso2: '', name: 'Other countries' },
}
/** Shorter or clearer than the CLDR display name. */
const NAME_OVERRIDES = {
  HK: 'Hong Kong', MO: 'Macao', PS: 'Palestine', MM: 'Myanmar',
  CD: 'DR Congo', CG: 'Congo', BA: 'Bosnia and Herzegovina',
}
const display = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' })
const unknownCodes = new Set()

function country(code) {
  if (NON_ISO[code]) return { code, ...NON_ISO[code] }
  const iso2 = /^\d+$/.test(code) ? iso.numericToAlpha2(code.padStart(3, '0')) : undefined
  if (!iso2) {
    unknownCodes.add(code)
    return { code, iso2: '', name: `Unidentified (code ${code})` }
  }
  return { code, iso2, name: NAME_OVERRIDES[iso2] ?? display.of(iso2) ?? iso.getName(iso2, 'en') ?? iso2 }
}

// key "TYPE|country|section" -> Map(period -> value)
const annual = new Map()
const monthly = new Map()
const countryMonths = new Set()
const files = fs.readdirSync(SRC).filter((f) => f.toLowerCase().endsWith('.csv'))
if (!files.length) throw new Error(`No CSV files in ${SRC}`)
let conflicts = 0

for (const file of files) {
  const lines = fs.readFileSync(path.join(SRC, file), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/)
  const head = lines[0].split(',')
  const col = (name) => {
    const i = head.indexOf(name)
    if (i < 0) throw new Error(`${file}: column ${name} is missing`)
    return i
  }
  const [T, S, H, C, P, V, M] = ['TRADE_TYPE', 'HS_SECTION', 'HS_CHAPTER', 'COUNTRY', 'TIME_PERIOD', 'OBS_VALUE', 'UNIT_MULT'].map(col)

  for (let n = 1; n < lines.length; n++) {
    const r = lines[n].split(',')
    if (r.length !== head.length) throw new Error(`${file}:${n + 1}: expected ${head.length} fields, got ${r.length}`)
    const type = r[T]
    // Chapter rows and pre-computed grand totals are a different aggregation level: never mix them in.
    if (r[H] !== '_Z' || r[S] === '_T') continue
    const c = r[C] === '_Z' ? 'ALL' : r[C]
    const s = r[S] === '_Z' ? 'ALL' : r[S]
    if (c === 'ALL' && s === 'ALL') continue
    // Country x commodity totals are derived from IMP + NOEXP + REEXP.
    if (c !== 'ALL' && s !== 'ALL' && (type === 'TTRADE' || type === 'TNOEXP')) continue
    const period = r[P]
    const isMonthly = /^\d{4}-\d{2}$/.test(period)
    // Monthly totals are derived too, which keeps the monthly file small.
    if (isMonthly && (type === 'TTRADE' || type === 'TNOEXP')) continue
    if (isMonthly && c !== 'ALL') countryMonths.add(period)
    const value = Number(r[V]) * 10 ** Number(r[M] || 0)
    if (r[V] === '' || !Number.isFinite(value)) continue
    const store = isMonthly ? monthly : annual
    const key = `${type}|${c}|${s}`
    let series = store.get(key)
    if (!series) store.set(key, (series = new Map()))
    if (series.has(period) && Math.abs(series.get(period) - value) > 1) conflicts++
    series.set(period, value)
  }
}

const codes = [...new Set([...annual.keys(), ...monthly.keys()].map((k) => k.split('|')[1]))].filter((c) => c !== 'ALL')
const countries = codes.map(country).sort((a, b) => a.name.localeCompare(b.name, 'en'))

function encode(store) {
  const periods = [...new Set([...store.values()].flatMap((m) => [...m.keys()]))].sort()
  const series = []
  for (const [key, m] of store) {
    const values = periods.map((p) => Math.round(m.get(p) ?? 0))
    if (values.some((v) => v !== 0)) series.push([...key.split('|'), values])
  }
  return { periods, series }
}
const a = encode(annual)
const m = encode(monthly)

fs.mkdirSync(OUT, { recursive: true })
const write = (name, data) => {
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(data))
  console.log(`${name}: ${data.series.length} series, ${data.periods[0]} to ${data.periods.at(-1)}, ${(fs.statSync(path.join(OUT, name)).size / 1024).toFixed(0)} KB`)
}
const isDetail = ([, c, s]) => c !== 'ALL' && s !== 'ALL'
const years = a.periods.map(Number)
write('core.json', { periods: years, countries, series: a.series.filter((s) => !isDetail(s)) })
write('detail.json', { periods: years, series: a.series.filter(isDetail) })
write('monthly.json', { periods: m.periods, countryPeriods: [...countryMonths].sort(), series: m.series })

const ids = countries.map((c) => c.iso2).filter(Boolean)
const dupes = ids.filter((id, i) => ids.indexOf(id) !== i)
if (dupes.length) console.warn('Duplicate ISO2 codes:', dupes)
if (unknownCodes.size) console.warn('Country codes without a name mapping:', [...unknownCodes].join(', '))
if (conflicts) console.warn(`${conflicts} values disagree between source files`)
console.log('No flag:', countries.filter((c) => !c.iso2).map((c) => `${c.code}=${c.name}`).join('; '))
