import cron from 'node-cron';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './src/config.js';
import { scrapeMarketplace, scrapeMarketplaceOnly } from './src/scraper.js';
import { readStore, saveError, saveListings, setSchedulePaused, getDisplayListings, getFacebookGroups, addFacebookGroup, removeFacebookGroup } from './src/store.js';
import { evaluateScrapeResult, markAlertRead } from './src/monitoring-store.js';
import { getDashboardPayload, startMonitoringLoop } from './src/monitoring.js';
import { checkDatabaseHealth, checkTablesReady, getDbBackend } from './src/db.js';
import { ensureDatabaseReady } from './src/db-init.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
let isScraping = false;
let scrapeStartedAt = null;

async function getSystemStatus() {
  const store = await readStore();
  const listings = await getDisplayListings();
  const groups = await getFacebookGroups();

  return {
    isScraping,
    lastScrape: store.lastScrape,
    lastError: store.lastError,
    listingCount: listings.length,
    schedule: config.scrapeCron,
    maxListings: config.maxMarketplaceListings,
    maxStoredListings: config.maxStoredListings,
    maxGroupPostsPerGroup: config.maxGroupPostsPerGroup,
    minPriceEur: config.minPriceEur,
    hasApiKey: Boolean(config.brightDataApiKey),
    schedulePaused: Boolean(store.schedulePaused),
    groupCount: groups.length,
  };
}

async function getSourceRows() {
  const groups = await getFacebookGroups();
  const store = await readStore();
  const listings = await getDisplayListings();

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

async function runScrape(trigger = 'manual', { marketplaceOnly = false } = {}) {
  if (isScraping) {
    return { ok: false, message: 'Scraping už prebieha' };
  }

  isScraping = true;
  scrapeStartedAt = Date.now();

  try {
    const listings = marketplaceOnly
      ? await scrapeMarketplaceOnly()
      : await scrapeMarketplace();
    await saveListings(listings);
    const sources = ['fb_mp'];
    if (!marketplaceOnly && (await getFacebookGroups()).length > 0) {
      sources.push('fb');
    }

    await evaluateScrapeResult({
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
    try {
      await saveError(error.message);
      await evaluateScrapeResult({
        ok: false,
        count: 0,
        error: error.message,
        trigger,
        durationMs: Date.now() - (scrapeStartedAt || Date.now()),
        sources: ['fb_mp'],
      });
    } catch (dbError) {
      console.warn('Chybu scrapingu sa nepodarilo uložiť do DB:', dbError.message);
    }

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

app.get('/api/status', async (_req, res) => {
  try {
    res.json(await getSystemStatus());
  } catch (error) {
    res.status(500).json({ ok: false, message: error.message });
  }
});

app.get('/dashboard', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});

app.get('/api/dashboard', async (_req, res) => {
  try {
    res.json(await getDashboardPayload(await getSystemStatus(), await getSourceRows()));
  } catch (error) {
    res.status(500).json({ ok: false, message: error.message });
  }
});

app.get('/api/dashboard/alerts', async (_req, res) => {
  try {
    const payload = await getDashboardPayload(await getSystemStatus(), await getSourceRows());
    res.json(payload.alerts);
  } catch (error) {
    res.status(500).json({ ok: false, message: error.message });
  }
});

app.patch('/api/dashboard/alerts/:id/read', async (req, res) => {
  try {
    const alert = await markAlertRead(req.params.id);
    if (!alert) {
      res.status(404).json({ ok: false, message: 'Alert nebol nájdený' });
      return;
    }
    res.json({ ok: true, alert });
  } catch (error) {
    res.status(500).json({ ok: false, message: error.message });
  }
});

app.get('/api/dashboard/users', async (_req, res) => {
  try {
    const payload = await getDashboardPayload(await getSystemStatus(), await getSourceRows());
    res.json({ users: payload.users });
  } catch (error) {
    res.status(500).json({ ok: false, message: error.message });
  }
});

app.get('/api/integrations/health', async (_req, res) => {
  const databaseHealth = await checkDatabaseHealth();
  const tablesReady = await checkTablesReady();
  const dbBackend = getDbBackend();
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

  let backendApi = { ok: false, reason: 'not_configured' };
  if (config.backendApiUrl) {
    try {
      const response = await fetch(config.backendApiUrl, { method: 'GET' });
      backendApi = { ok: response.ok, status: response.status, url: config.backendApiUrl };
    } catch (error) {
      backendApi = { ok: false, reason: error.message, url: config.backendApiUrl };
    }
  }

  res.json({
    database: {
      ...databaseHealth,
      tablesReady,
      backend: dbBackend,
      storage: dbBackend === 'gcp-cloud-sql' ? 'gcp-cloud-sql' : dbBackend,
    },
    brightData,
    backendApi,
    gemini: { ok: Boolean(config.geminiApiKey), configured: Boolean(config.geminiApiKey) },
    gcp: {
      projectId: config.gcpProjectId,
      cloudSqlInstance: config.cloudSqlInstance,
      configured: Boolean(config.databaseUrl),
    },
    vercelProject: 'no-labr-ex/leadflow-ai',
  });
});

app.get('/api/groups', async (_req, res) => {
  try {
    res.json({ groups: await getFacebookGroups() });
  } catch (error) {
    res.status(500).json({ ok: false, message: error.message });
  }
});

app.post('/api/groups', async (req, res) => {
  const url = req.body?.url;

  if (!url || typeof url !== 'string') {
    res.status(400).json({ ok: false, message: 'Zadajte URL Facebook skupiny' });
    return;
  }

  try {
    const group = await addFacebookGroup(url);
    res.status(201).json({ ok: true, group });
  } catch (error) {
    res.status(400).json({ ok: false, message: error.message });
  }
});

app.delete('/api/groups/:id', async (req, res) => {
  try {
    await removeFacebookGroup(req.params.id);
    res.json({ ok: true, message: 'Skupina bola odstránená' });
  } catch (error) {
    res.status(404).json({ ok: false, message: error.message });
  }
});

app.post('/api/schedule/pause', async (req, res) => {
  const paused = req.body?.paused;
  if (typeof paused !== 'boolean') {
    res.status(400).json({ ok: false, message: 'Očakávané pole paused (true/false)' });
    return;
  }

  try {
    const store = await setSchedulePaused(paused);
    res.json({
      ok: true,
      schedulePaused: store.schedulePaused,
      message: store.schedulePaused
        ? 'Automatický refresh je pozastavený'
        : 'Automatický refresh je zapnutý',
    });
  } catch (error) {
    res.status(500).json({ ok: false, message: error.message });
  }
});

app.get('/api/listings', async (_req, res) => {
  try {
    const store = await readStore();
    res.json({
      listings: await getDisplayListings(),
      lastScrape: store.lastScrape,
      lastError: store.lastError,
    });
  } catch (error) {
    res.status(500).json({ ok: false, message: error.message });
  }
});

app.post('/api/scrape', async (_req, res) => {
  const result = await runScrape('manual');
  const statusCode = result.ok ? 200 : 409;
  res.status(statusCode).json(result);
});

app.post('/api/scrape/marketplace', async (_req, res) => {
  const result = await runScrape('manual', { marketplaceOnly: true });
  const statusCode = result.ok ? 200 : 409;
  res.status(statusCode).json(result);
});

if (cron.validate(config.scrapeCron)) {
  cron.schedule(config.scrapeCron, () => {
    readStore()
      .then((store) => {
        if (store.schedulePaused) {
          console.log(`[${new Date().toISOString()}] scheduled scrape skipped (paused)`);
          return;
        }

        return runScrape('scheduled').then((result) => {
          console.log(`[${new Date().toISOString()}] scheduled scrape:`, result.message);
        });
      })
      .catch((error) => {
        console.warn(`[${new Date().toISOString()}] scheduled scrape skipped:`, error.message);
      });
  });
} else {
  console.warn(`Neplatný SCRAPE_CRON: ${config.scrapeCron}`);
}

app.listen(config.port, async () => {
  console.log(`Server beží na http://localhost:${config.port}`);
  console.log(`Dashboard: http://localhost:${config.port}/dashboard`);

  const dbReady = await ensureDatabaseReady();
  if (dbReady) {
    const backend = getDbBackend();
    console.log(
      backend === 'gcp-cloud-sql'
        ? 'Úložisko: GCP Cloud SQL (PostgreSQL)'
        : 'Úložisko: Supabase PostgreSQL',
    );
    startMonitoringLoop();
  } else {
    console.log('Úložisko: data/listings.json (dočasne, kým nenastavíš GCP alebo Supabase DB)');
    startMonitoringLoop();
  }

  if (!config.brightDataApiKey) {
    console.warn('Upozornenie: nastavte BRIGHTDATA_API_KEY v .env');
  }
});
