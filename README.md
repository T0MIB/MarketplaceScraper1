# FB Marketplace Scraper (Bright Data)

Lokálny scraper a UI pre Facebook Marketplace + FB skupiny. Leady sú v **nolabrex `Lead` formáte** (`fb_mp` / `fb`).

## Git — napojenie na nolabrex

| Remote | URL | Účel |
|---|---|---|
| `origin` | [T0MIB/MarketplaceScraper1](https://github.com/T0MIB/MarketplaceScraper1) | Pôvodný standalone repo |
| `nolabrex` | [Peto-Sloboda/nolabrex-prototyp](https://github.com/Peto-Sloboda/nolabrex-prototyp) | Upstream monorepo |

Vetva `feat/brightdata-marketplace-scraper` (worktree `.worktrees/nolabrex`) obsahuje tento scraper v `scraper/fb-brightdata/`.

```bash
# Sync kódu do nolabrex worktree
npm run nolabrex:sync

# Stav vetvy v nolabrex
npm run nolabrex:status

# Push do nolabrex (vyžaduje write prístup)
cd .worktrees/nolabrex
git push -u nolabrex feat/brightdata-marketplace-scraper
```

## Spustenie

```bash
cp .env.example .env   # BRIGHTDATA_API_KEY
npm install
npm start              # http://localhost:3001
```

- Leady: `/`
- Monitoring dashboard: `/dashboard`
- Health: `/api/integrations/health`

## Env

`BRIGHTDATA_API_KEY` je povinný pre scraping. `npm run env:pull` stiahne premenné z Vercel (Supabase, Gemini) — produkčná DB nolabrex je **Cloud SQL** (`DATABASE_URL` od tímu).
