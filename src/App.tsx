import { LoaderCircle, Moon, Sun } from 'lucide-react'
import { lazy, Suspense, useEffect, useState, type CSSProperties } from 'react'
import { Segmented } from '@/components/bits'
import { FilterBar } from '@/components/filter-bar'
import { KpiCards } from '@/components/kpi-cards'
import { Reveal } from '@/components/reveal'
import { Section } from '@/components/section'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { SIGN } from '@/lib/format'
import { TABS, type TabId } from '@/lib/sections'
import { DetailReady, MonthlyReady, needsDetail, parseUrl, useViewState, ViewContext } from '@/lib/state'
import { cn } from '@/lib/utils'
import { getYears, latestYear, loadAnnual, loadDetail, loadMonthly } from '@/lib/trade'

// The chart library is the largest script. It downloads alongside the data, while the key figures show first.
const trendImport = import('@/components/trend-chart')
const partnersImport = import('@/components/partners')
const commoditiesImport = import('@/components/commodities')
const TrendChart = lazy(() => trendImport.then((m) => ({ default: m.TrendChart })))
const TopPartners = lazy(() => partnersImport.then((m) => ({ default: m.TopPartners })))
const AllPartners = lazy(() => partnersImport.then((m) => ({ default: m.AllPartners })))
const Commodities = lazy(() => commoditiesImport.then((m) => ({ default: m.Commodities })))
const CommodityShares = lazy(() => commoditiesImport.then((m) => ({ default: m.CommodityShares })))
const loadPanel = () => import('@/components/country-panel')
const CountryPanel = lazy(() => loadPanel().then((m) => ({ default: m.CountryPanel })))

const Placeholder = ({ height }: { height: number }) => <div className="animate-pulse rounded-xl bg-muted" style={{ height }} />

// Constant elements: these redraw only when the filters they read change.
const KEY_FIGURES = <Reveal items><KpiCards /></Reveal>
const TREND = <Suspense fallback={<Placeholder height={416} />}><Reveal><TrendChart /></Reveal></Suspense>
const TOP_PARTNERS = <Suspense fallback={<Placeholder height={570} />}><Reveal><TopPartners /></Reveal></Suspense>
const ALL_PARTNERS = <Suspense fallback={<Placeholder height={1160} />}><Reveal><AllPartners /></Reveal></Suspense>
const COMMODITIES = <Suspense fallback={<Placeholder height={760} />}><Reveal items><Commodities /></Reveal></Suspense>
const SHARES = <Suspense fallback={<Placeholder height={480} />}><Reveal><CommodityShares /></Reveal></Suspense>
const FILTERS = <FilterBar />
const PANEL = <Suspense fallback={null}><CountryPanel /></Suspense>

export default function App() {
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [detailReady, setDetailReady] = useState(false)
  const [monthlyReady, setMonthlyReady] = useState(false)

  useEffect(() => {
    const start = async () => {
      await loadAnnual()
      // A shared link with filters cannot be drawn without the detail file; the plain page can.
      const needed = needsDetail(parseUrl(window.location.search))
      if (needed) await loadDetail()
      setStatus('ready')
      // Let the chart code through first; the background files would compete with it for bandwidth.
      await Promise.allSettled([trendImport, partnersImport, commoditiesImport])
      const optional = (what: string) => (e: unknown) => console.warn(`[UAE Trade Atlas] ${what} unavailable:`, e)
      await loadDetail().then(() => setDetailReady(true)).catch(optional('Commodity detail'))
      await loadMonthly().then(() => setMonthlyReady(true)).catch(optional('Monthly data'))
      loadPanel().catch(optional('Country panel'))
    }
    start().catch((e) => { console.error(e); setStatus('error') })
  }, [])

  if (status === 'ready') return <Atlas monthlyReady={monthlyReady} detailReady={detailReady} />
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center text-muted-foreground">
      {status === 'loading' ? <p role="status">Loading trade data…</p> : (
        <div role="alert" className="space-y-3">
          <p>The trade data did not load. Check your connection and try again.</p>
          <Button onClick={() => window.location.reload()}>Try again</Button>
        </div>
      )}
    </div>
  )
}

function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const toggle = () => {
    document.documentElement.classList.toggle('dark', !dark)
    try { localStorage.setItem('theme', dark ? 'light' : 'dark') } catch { /* storage blocked: the choice lasts for this visit */ }
    setDark(!dark)
  }
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
      {dark ? <Sun /> : <Moon />}
    </Button>
  )
}

/** Sits above the country panel too, so every change of the URL gives the same feedback. */
function LoadingIndicator() {
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-0 z-[60]">
      <div className="h-[3px] overflow-hidden bg-foreground/10">
        <div className="h-full w-2/5 animate-[loading-bar_0.8s_ease-in-out_infinite] bg-(--flow-total)" />
      </div>
      <div className="mx-auto mt-3 flex w-fit items-center gap-2 rounded-full bg-popover px-3.5 py-1.5 text-[13px] font-medium text-popover-foreground shadow-lg ring-1 ring-foreground/10">
        <LoaderCircle aria-hidden className="size-4 animate-spin text-(--flow-total)" />Updating…
      </div>
    </div>
  )
}

function Atlas({ monthlyReady, detailReady }: { monthlyReady: boolean; detailReady: boolean }) {
  const { view, loading, failed } = useViewState()
  return (
    <MonthlyReady value={monthlyReady}><DetailReady value={detailReady}><ViewContext value={view}>
      <div className="page-in mx-auto max-w-6xl px-4 pb-10 sm:px-6">
        <header className="flex items-start justify-between gap-3 py-5">
          <div>
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">UAE Trade Atlas</h1>
            <p className="text-sm text-muted-foreground">Non-oil foreign trade by partner and commodity, {getYears()[0]}–{latestYear()}</p>
          </div>
          <div className="flex items-center gap-1">
            <Segmented label="Currency" value={view.currency} onChange={(currency) => view.update({ currency })}
              options={[{ value: 'AED', label: `${SIGN.AED}AED` }, { value: 'USD', label: `${SIGN.USD} USD` }]} />
            <ThemeToggle />
          </div>
        </header>
        <Tabs value={view.tab} onValueChange={(tab) => view.update({ tab: tab as TabId })} className="gap-4">
          <TabsList variant="line" className="h-10! w-full justify-start gap-4 border-b p-0 sm:gap-6">
            {TABS.map((t) => (
              <TabsTrigger key={t.id} value={t.id} style={{ '--tab': t.color } as CSSProperties}
                className="h-full flex-none px-0 text-sm after:bottom-[-1px]! after:h-[3px]! after:bg-(--tab)! sm:text-[15px]">
                {t.label}
              </TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={view.tab} className="space-y-6">
            {FILTERS}
            <div aria-busy={loading} className={cn('space-y-6 transition-opacity duration-150', loading && 'opacity-60')}>
              {KEY_FIGURES}
              <Section order={0} minHeight={416}>{TREND}</Section>
              <div className="space-y-3">
                <Section order={1} minHeight={570}>{TOP_PARTNERS}</Section>
                <Section order={2} minHeight={1160}>{ALL_PARTNERS}</Section>
              </div>
              <div className="space-y-3">
                <Section order={3} minHeight={760}>{COMMODITIES}</Section>
                <Section order={4} minHeight={480}>{SHARES}</Section>
              </div>
            </div>
          </TabsContent>
        </Tabs>
        <footer className="mt-10 space-y-1 border-t pt-4 text-[13px] text-muted-foreground">
          <p>Source: UAEStat, Federal Competitiveness and Statistics Centre (FCSC). Non-oil trade.</p>
          <p>Exports are UAE-made goods; re-exports are foreign goods shipped onward. USD at the fixed rate of 3.6725.</p>
        </footer>
        {view.panel && PANEL}
        {loading && <LoadingIndicator />}
        {failed && (
          <p role="alert" className="fixed inset-x-4 top-4 z-[60] mx-auto w-fit rounded-lg bg-popover px-4 py-2 text-sm shadow-lg ring-1 ring-foreground/10">
            That data did not load. Check your connection and choose the filter again.
          </p>
        )}
      </div>
    </ViewContext></DetailReady></MonthlyReady>
  )
}
