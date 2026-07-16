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

## Databáza (Supabase)

Všetky dáta (leady, skupiny, monitoring) idú do **Supabase PostgreSQL**.

### Prvý setup

1. V Supabase dashboarde skopíruj **database password** (heslo z vytvorenia projektu)
2. Do `.env` pridaj:
   ```env
   SUPABASE_DB_PASSWORD=tvoje-heslo
   ```
3. Spusti:
   ```bash
   npm run db:setup
   npm run db:migrate
   ```

Alternatíva bez hesla v `.env`: vlož obsah `supabase/schema.sql` do **Supabase SQL Editor** a potom `npm run db:migrate`.

Po štarte server automaticky skontroluje tabuľky. Ak chýbajú a máš `SUPABASE_DB_PASSWORD`, setup spustí sám.

