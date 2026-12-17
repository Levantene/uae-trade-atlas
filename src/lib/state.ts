import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { axisTick, compact, convert, money, moneyChange, moneyText, withSign, type Currency } from './format'
import { TABS, type TabId } from './sections'
import { ALL, findCountry, getSections, getYears, hasDetail, latestYear, loadDetail, type CountryCode, type SectionCode } from './trade'

export interface ViewState {
  tab: TabId
  year: number
  country: CountryCode
  section: SectionCode
  currency: Currency
  /** Country panel. `?country=CN` opens it; `&panel=0` keeps only the filter. */
  panel: boolean
  compare: CountryCode | null
}

const defaults = (): ViewState => ({
  tab: 'total', year: latestYear(), country: ALL, section: ALL, currency: 'AED', panel: false, compare: null,
})

export function parseUrl(search: string): ViewState {
  const q = new URLSearchParams(search)
  const d = defaults()
  const country = findCountry(q.get('country'))
  const compare = findCountry(q.get('compare'))
  const year = Number(q.get('year'))
  const hs = q.get('hs') ?? ''
  const panel = !!country && q.get('panel') !== '0'
  return {
    tab: TABS.find((t) => t.id === q.get('tab'))?.id ?? d.tab,
    year: getYears().includes(year) ? year : d.year,
    country: country?.code ?? ALL,
    section: getSections().includes(hs) ? hs : ALL,
    currency: q.get('cur')?.toUpperCase() === 'USD' ? 'USD' : 'AED',
    panel,
    compare: panel && compare && compare.code !== country?.code ? compare.code : null,
  }
}

export function toUrl(s: ViewState): string {
  const q = new URLSearchParams()
  const d = defaults()
  if (s.tab !== d.tab) q.set('tab', s.tab)
  if (s.year !== d.year) q.set('year', String(s.year))
  if (s.section !== ALL) q.set('hs', s.section)
  if (s.country !== ALL) {
    q.set('country', findCountry(s.country)!.id)
    if (!s.panel) q.set('panel', '0')
    else if (s.compare) q.set('compare', findCountry(s.compare)!.id)
  }
  if (s.currency !== d.currency) q.set('cur', s.currency)
  const str = q.toString()
  return str ? `?${str}` : ''
}

/** Shortest time the loading state stays up, so it reads as feedback rather than a flicker. */
const MIN_LOADING_MS = 250

/** Country and commodity filters need the detail file; everything else runs on the core totals. */
export const needsDetail = (s: ViewState) => s.country !== ALL || s.section !== ALL

export function useViewState() {
  const [state, setState] = useState(() => parseUrl(window.location.search))
  const [held, setHeld] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()
  const timer = useRef<number | undefined>(undefined)

  // The loader paints at once; the heavier chart render follows as a transition.
  const apply = useCallback((next: ViewState) => {
    setHeld(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setHeld(false), MIN_LOADING_MS)
    setFailed(false)
    const show = () => startTransition(() => setState(next))
    if (!needsDetail(next) || hasDetail()) { setWaiting(false); return show() }
    // Only the latest choice counts if several were made while loading.
    setWaiting(true)
    loadDetail()
      .then(() => { if (current.current === next) { setWaiting(false); show() } })
      .catch((e) => { console.error(e); if (current.current === next) { setWaiting(false); setFailed(true) } })
  }, [])
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const current = useRef(state)
  // The filter to go back to when a panel opened from a chart or table is closed.
  const before = useRef<CountryCode | null>(null)

  useEffect(() => {
    const onPop = () => {
      before.current = null
      current.current = parseUrl(window.location.search)
      apply(current.current)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [apply])

  const update = useCallback((patch: Partial<ViewState>) => {
    const next = { ...current.current, ...patch }
    current.current = next
    const url = toUrl(next)
    if (url === window.location.search) return setState(next)
    window.history.pushState(null, '', url || window.location.pathname)
    apply(next)
  }, [apply])

  /** Peek at a country from a chart or table, without keeping it as a page filter. */
  const openCountry = useCallback((country: CountryCode) => {
    before.current = current.current.country
    update({ country, panel: true, compare: null })
  }, [update])

  /** Choose a country in the filter bar: filters the page and opens the panel. */
  const filterCountry = useCallback((country: CountryCode) => {
    before.current = null
    update({ country, panel: country !== ALL, compare: null })
  }, [update])

  const closePanel = useCallback(() => {
    const country = before.current ?? current.current.country
    before.current = null
    update({ country, panel: false, compare: null })
  }, [update])

  const reset = useCallback(() => {
    before.current = null
    update({ ...defaults(), tab: current.current.tab, currency: current.current.currency })
  }, [update])

  // Kept apart from the view, so the loader switching on and off does not redraw the page.
  const loading = held || pending || waiting
  const view = useMemo(() => ({ ...state, update, openCountry, filterCountry, closePanel, reset }),
    [state, update, openCountry, filterCountry, closePanel, reset])
  return { view, loading, failed }
}

export type View = ReturnType<typeof useViewState>['view']
/** Separate from the view, so background data arriving redraws only the parts that use it. */
export const MonthlyReady = createContext(false)
export const DetailReady = createContext(false)
export const ViewContext = createContext<View | null>(null)
export function useView(): View {
  const v = useContext(ViewContext)
  if (!v) throw new Error('useView must be used inside ViewContext')
  return v
}

/** Money helpers bound to the AED/USD toggle. Charts plot converted values so axes stay round. */
export function useMoney() {
  const { currency } = useView()
  return useMemo(() => ({
    currency,
    toDisplay: (aed: number) => convert(aed, currency),
    format: (aed: number) => money(aed, currency),
    change: (aed: number) => moneyChange(aed, currency),
    /** No currency prefix, for dense tables. */
    short: (aed: number) => compact(convert(aed, currency)),
    /** Plain text with the currency code, for title and aria-label. */
    text: (aed: number) => moneyText(aed, currency),
    tick: (v: number) => withSign(axisTick(v), currency),
    /** For values that are already converted (chart tooltips and labels). */
    display: (v: number) => withSign(compact(v), currency),
  }), [currency])
}
