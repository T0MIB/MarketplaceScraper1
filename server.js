import cron from 'node-cron';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './src/config.js';
import { scrapeMarketplace } from './src/scraper.js';
import { readStore, saveError, saveListings, setSchedulePaused, getDisplayListings } from './src/store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
let isScraping = false;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

async function runScrape(trigger = 'manual') {
  if (isScraping) {
    return { ok: false, message: 'Scraping už prebieha' };
  }

  isScraping = true;

  try {
    const listings = await scrapeMarketplace();
    saveListings(listings);
    return {
      ok: true,
      trigger,
      count: listings.length,
      message: `Načítaných ${listings.length} inzerátov`,
    };
  } catch (error) {
    saveError(error.message);
    return {
      ok: false,
      trigger,
      message: error.message,
    };
  } finally {
    isScraping = false;
  }
}

app.get('/api/status', (_req, res) => {
  const store = readStore();
  const listings = getDisplayListings();
  res.json({
    isScraping,
    lastScrape: store.lastScrape,
    lastError: store.lastError,
    listingCount: listings.length,
    schedule: config.scrapeCron,
    maxListings: config.maxListings,
    minPriceEur: config.minPriceEur,
    hasApiKey: Boolean(config.brightDataApiKey),
    schedulePaused: Boolean(store.schedulePaused),
  });
});

app.post('/api/schedule/pause', (req, res) => {
  const paused = req.body?.paused;
  if (typeof paused !== 'boolean') {
    res.status(400).json({ ok: false, message: 'Očakávané pole paused (true/false)' });
    return;
  }

  const store = setSchedulePaused(paused);
  res.json({
    ok: true,
    schedulePaused: store.schedulePaused,
    message: store.schedulePaused
      ? 'Automatický refresh je pozastavený'
      : 'Automatický refresh je zapnutý',
  });
});

app.get('/api/listings', (_req, res) => {
  const store = readStore();
  res.json({
    listings: getDisplayListings(),
    lastScrape: store.lastScrape,
    lastError: store.lastError,
  });
});

app.post('/api/scrape', async (_req, res) => {
  const result = await runScrape('manual');
  const statusCode = result.ok ? 200 : 409;
  res.status(statusCode).json(result);
});

if (cron.validate(config.scrapeCron)) {
  cron.schedule(config.scrapeCron, () => {
    const store = readStore();
    if (store.schedulePaused) {
      console.log(`[${new Date().toISOString()}] scheduled scrape skipped (paused)`);
      return;
    }

    runScrape('scheduled').then((result) => {
      console.log(`[${new Date().toISOString()}] scheduled scrape:`, result.message);
    });
  });
} else {
  console.warn(`Neplatný SCRAPE_CRON: ${config.scrapeCron}`);
}

app.listen(config.port, () => {
  console.log(`Server beží na http://localhost:${config.port}`);
  if (!config.brightDataApiKey) {
    console.warn('Upozornenie: nastavte BRIGHTDATA_API_KEY v .env');
  }
});
