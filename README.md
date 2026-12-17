# UAE Trade Atlas

Public dashboard of UAE non-oil foreign trade by partner country and commodity (HS section), 2017 onwards.

React, TypeScript, Vite, Tailwind, shadcn/ui, Recharts. It builds to static files, so any static host works.

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Start the development server |
| `npm run data` | Rebuild `src/data/*.json` from the CSV files in `data/` |
| `npm test` | Check totals, aggregation rules, formatting and URLs |
| `npm run build` | Production build in `dist/` |

## Updating the data

1. Put the new UAEStat CSV exports in `data/`, replacing the old ones.
2. Run `npm run data`, then `npm test`.

Rows are read by content, not file name. Annual and monthly rows are kept apart. The script warns about country codes
it has no name for; the source has no country names, so names and flags come from ISO 3166.

## Where things are

- `src/lib/trade.ts`: every aggregation rule. Components never read raw data. The 2025 check runs on load and warns in the console.
- `src/lib/projection.ts`: estimate for the year in progress.
- `src/lib/sections.ts`: HS section names, icons and colours.
- `src/lib/state.ts`: filters and their URL form.

## Speed

The page loads a small totals file first, then the detail and monthly files in the background. Each section draws on its
own, and off-screen sections catch up last. For the fastest hosting:

- Turn on Brotli or gzip, including for `.json`.
- Send `Cache-Control: public, max-age=31536000, immutable` for `/assets/*` (names change when content does).
- Send `Cache-Control: no-cache` for `index.html`.

## URL parameters

`tab` (`imports`, `exports`, `re-exports`), `year`, `country` (ISO2, opens the country panel), `panel=0` (keep the country
filter, panel closed), `compare` (ISO2), `hs` (section number), `cur=USD`.

## Limits of the source data

- No monthly data for country and commodity together.
- No monthly data by country for 2025 (annual 2025 is complete). The monthly chart fills those months with estimates that
  add up to the annual total, drawn dashed (`src/lib/gap-estimate.ts`). They are never used in any other number.

Source: UAEStat, Federal Competitiveness and Statistics Centre (FCSC). Non-oil trade.
