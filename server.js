import cron from 'node-cron';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './src/config.js';
import { scrapeMarketplace } from './src/scraper.js';
import { readStore, saveError, saveListings, setSchedulePaused, getDisplayListings, getFacebookGroups, addFacebookGroup, removeFacebookGroup } from './src/store.js';
import { evaluateScrapeResult, markAlertRead } from './src/monitoring-store.js';
import { getDashboardPayload, startMonitoringLoop } from './src/monitoring.js';
import { checkSupabaseHealth } from './src/supabase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
let isScraping = false;
let scrapeStartedAt = null;

function getSystemStatus() {
  const store = readStore();
  const listings = getDisplayListings();

  return {
    isScraping,
    lastScrape: store.lastScrape,
    lastError: store.lastError,
    listingCount: listings.length,
    schedule: config.scrapeCron,
    maxListings: config.maxListings,
    minPriceEur: config.minPriceEur,
    hasApiKey: Boolean(config.brightDataApiKey),
    schedulePaused: Boolean(store.schedulePaused),
    groupCount: getFacebookGroups().length,
  };
}

function getSourceRows() {
  const groups = getFacebookGroups();
  const store = readStore();
  const listings = getDisplayListings();

  return [
    {
      id: 'fb_mp',
      name: 'FB Marketplace',
      active: true,
      count7d: listings.filter((lead) => lead.source === 'fb_mp').length,
      paused: Boolean(store.schedulePaused),
    },
    {
      id: 'fb',
      name: 'FB skupiny',
      active: groups.length > 0,
      count7d: listings.filter((lead) => lead.source === 'fb').length,
      paused: groups.length === 0,
    },
  ];
}

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

async function runScrape(trigger = 'manual') {
  if (isScraping) {
    return { ok: false, message: 'Scraping už prebieha' };
  }

  isScraping = true;
  scrapeStartedAt = Date.now();

  try {
    const listings = await scrapeMarketplace();
    saveListings(listings);
    const sources = ['fb_mp'];
    if (getFacebookGroups().length > 0) sources.push('fb');

    evaluateScrapeResult({
      ok: true,
      count: listings.length,
      trigger,
      durationMs: Date.now() - scrapeStartedAt,
      sources,
    });

    return {
      ok: true,
      trigger,
      count: listings.length,
      message: `Načítaných ${listings.length} leadov`,
    };
  } catch (error) {
    saveError(error.message);
    evaluateScrapeResult({
      ok: false,
      count: 0,
      error: error.message,
      trigger,
      durationMs: Date.now() - (scrapeStartedAt || Date.now()),
      sources: ['fb_mp'],
    });

    return {
      ok: false,
      trigger,
      message: error.message,
    };
  } finally {
    isScraping = false;
    scrapeStartedAt = null;
  }
}

app.get('/api/status', (_req, res) => {
  res.json(getSystemStatus());
});

app.get('/dashboard', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/api/dashboard', (_req, res) => {
  res.json(getDashboardPayload(getSystemStatus(), getSourceRows()));
});

app.get('/api/dashboard/alerts', (_req, res) => {
  res.json(getDashboardPayload(getSystemStatus(), getSourceRows()).alerts);
});

app.patch('/api/dashboard/alerts/:id/read', (req, res) => {
  const alert = markAlertRead(req.params.id);
  if (!alert) {
    res.status(404).json({ ok: false, message: 'Alert nebol nájdený' });
    return;
  }
  res.json({ ok: true, alert });
});

app.get('/api/dashboard/users', (_req, res) => {
  const payload = getDashboardPayload(getSystemStatus(), getSourceRows());
  res.json({ users: payload.users });
});

app.get('/api/integrations/health', async (_req, res) => {
  const supabase = await checkSupabaseHealth();
  let brightData = { ok: false, reason: 'missing_credentials' };

  if (config.brightDataApiKey) {
    try {
      const response = await fetch('https://api.brightdata.com/status', {
        headers: { Authorization: `Bearer ${config.brightDataApiKey}` },
      });
      brightData = { ok: response.ok, status: response.status };
    } catch (error) {
      brightData = { ok: false, reason: error.message };
    }
  }

  let backend = { ok: false, reason: 'not_configured' };
  if (config.backendApiUrl) {
    try {
      const response = await fetch(config.backendApiUrl, { method: 'GET' });
      backend = { ok: response.ok, status: response.status, url: config.backendApiUrl };
    } catch (error) {
      backend = { ok: false, reason: error.message, url: config.backendApiUrl };
    }
  }

  res.json({
    supabase,
    brightData,
    backend,
    database: {
      ok: Boolean(config.databaseUrl),
      configured: Boolean(config.databaseUrl),
    },
    gemini: { ok: Boolean(config.geminiApiKey), configured: Boolean(config.geminiApiKey) },
    vercelProject: 't0mibs-projects/backend',
  });
});

app.get('/api/groups', (_req, res) => {
  res.json({ groups: getFacebookGroups() });
});

app.post('/api/groups', (req, res) => {
  const url = req.body?.url;

  if (!url || typeof url !== 'string') {
    res.status(400).json({ ok: false, message: 'Zadajte URL Facebook skupiny' });
    return;
  }

  try {
    const group = addFacebookGroup(url);
    res.status(201).json({ ok: true, group });
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.delete('/api/groups/:id', (req, res) => {
  try {
    removeFacebookGroup(req.params.id);
    res.json({ ok: true, message: 'Skupina bola odstránená' });
  } catch (error) {
    res.status(404).json({ ok: false, message: error.message });
  }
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
  console.log(`Dashboard: http://localhost:${config.port}/dashboard`);
  startMonitoringLoop();
  if (!config.brightDataApiKey) {
    console.warn('Upozornenie: nastavte BRIGHTDATA_API_KEY v .env');
  }
});
