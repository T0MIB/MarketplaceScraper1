#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import '../src/load-env.js';
import pg from 'pg';
import { createClient } from '@supabase/supabase-js';
import { config } from '../src/config.js';
import { migrateLegacyLead } from '../src/lead-format.js';
import { isQualityListing } from '../src/filters.js';
import { isPgConfigured } from '../src/pg.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const listingsFile = path.join(root, 'data', 'listings.json');
const monitoringFile = path.join(root, 'data', 'monitoring.json');

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

const store = readJson(listingsFile, {
  listings: [],
  facebookGroups: [],
  lastScrape: null,
  lastError: null,
  schedulePaused: false,
});

const monitoring = readJson(monitoringFile, {
  users: [],
  syncRuns: [],
  alerts: [],
  activity: [],
});

const leads = (store.listings || [])
  .map(migrateLegacyLead)
  .filter(isQualityListing);

async function migrateWithPg() {
  const useSsl = /supabase|pooler\.supabase/i.test(config.databaseUrl);
  const client = new pg.Client({
    connectionString: config.databaseUrl,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  await client.connect();

  try {
    if (leads.length) {
      for (const lead of leads) {
        await client.query(
          `INSERT INTO leads (id, source, data, posted_at, updated_at)
           VALUES ($1, $2, $3::jsonb, $4, now())
           ON CONFLICT (id) DO UPDATE SET
             source = EXCLUDED.source,
             data = EXCLUDED.data,
             posted_at = EXCLUDED.posted_at,
             updated_at = now()`,
          [
            String(lead.id),
            lead.source || 'fb_mp',
            JSON.stringify(lead),
            lead.postedAt || new Date().toISOString(),
          ],
        );
      }
      console.log(`✓ ${leads.length} leadov`);
    }

    if (store.facebookGroups?.length) {
      for (const group of store.facebookGroups) {
        await client.query(
          `INSERT INTO facebook_groups (id, url, name, added_at)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (id) DO UPDATE SET url = EXCLUDED.url, name = EXCLUDED.name`,
          [group.id, group.url, group.name, group.addedAt],
        );
      }
      console.log(`✓ ${store.facebookGroups.length} FB skupín`);
    }

    await client.query(
      `INSERT INTO app_meta (id, last_scrape, last_error, schedule_paused, updated_at)
       VALUES (1, $1, $2, $3, now())
       ON CONFLICT (id) DO UPDATE SET
         last_scrape = EXCLUDED.last_scrape,
         last_error = EXCLUDED.last_error,
         schedule_paused = EXCLUDED.schedule_paused,
         updated_at = now()`,
      [store.lastScrape, store.lastError, Boolean(store.schedulePaused)],
    );
    console.log('✓ app_meta');

    if (monitoring.users?.length) {
      for (const user of monitoring.users) {
        await client.query(
          `INSERT INTO monitoring_users (id, data) VALUES ($1, $2::jsonb)
           ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
          [user.id, JSON.stringify(user)],
        );
      }
      console.log(`✓ ${monitoring.users.length} používateľov`);
    }

    for (const run of monitoring.syncRuns || []) {
      await client.query(
        `INSERT INTO sync_runs (id, data, started_at)
         VALUES ($1, $2::jsonb, $3)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, started_at = EXCLUDED.started_at`,
        [run.id, JSON.stringify(run), run.startedAt],
      );
    }
    if (monitoring.syncRuns?.length) {
      console.log(`✓ ${monitoring.syncRuns.length} sync runov`);
    }

    for (const alert of monitoring.alerts || []) {
      await client.query(
        `INSERT INTO alerts (id, data, created_at, read)
         VALUES ($1, $2::jsonb, $3, $4)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data, read = EXCLUDED.read`,
        [alert.id, JSON.stringify(alert), alert.createdAt, alert.read],
      );
    }

    for (const item of monitoring.activity || []) {
      await client.query(
        `INSERT INTO activity (id, data, created_at)
         VALUES ($1, $2::jsonb, $3)
         ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
        [item.id, JSON.stringify(item), item.createdAt],
      );
    }

    console.log('Migrácia JSON → GCP Cloud SQL hotová');
  } finally {
    await client.end();
  }
}

async function migrateWithSupabase() {
  const url = config.supabaseUrl;
  const key = config.supabaseAnonKey;

  if (!url || !key) {
    console.error('Chýba DATABASE_URL (GCP) alebo SUPABASE_URL + SUPABASE_ANON_KEY');
    process.exit(1);
  }

  const sb = createClient(url, key, { auth: { persistSession: false } });

  if (leads.length) {
    const rows = leads.map((lead) => ({
      id: String(lead.id),
      source: lead.source || 'fb_mp',
      data: lead,
      posted_at: lead.postedAt || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }));

    const { error } = await sb.from('leads').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`leads: ${error.message}`);
    console.log(`✓ ${leads.length} leadov`);
  }

  if (store.facebookGroups?.length) {
    const rows = store.facebookGroups.map((group) => ({
      id: group.id,
      url: group.url,
      name: group.name,
      added_at: group.addedAt,
    }));
    const { error } = await sb.from('facebook_groups').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`facebook_groups: ${error.message}`);
    console.log(`✓ ${rows.length} FB skupín`);
  }

  const { error: metaError } = await sb.from('app_meta').upsert({
    id: 1,
    last_scrape: store.lastScrape,
    last_error: store.lastError,
    schedule_paused: Boolean(store.schedulePaused),
    updated_at: new Date().toISOString(),
  });
  if (metaError) throw new Error(`app_meta: ${metaError.message}`);
  console.log('✓ app_meta');

  if (monitoring.users?.length) {
    const rows = monitoring.users.map((user) => ({ id: user.id, data: user }));
    const { error } = await sb.from('monitoring_users').upsert(rows, { onConflict: 'id' });
    if (error) throw new Error(`monitoring_users: ${error.message}`);
    console.log(`✓ ${rows.length} používateľov`);
  }

  for (const run of monitoring.syncRuns || []) {
    const { error } = await sb.from('sync_runs').upsert({
      id: run.id,
      data: run,
      started_at: run.startedAt,
    }, { onConflict: 'id' });
    if (error) throw new Error(`sync_runs: ${error.message}`);
  }
  if (monitoring.syncRuns?.length) {
    console.log(`✓ ${monitoring.syncRuns.length} sync runov`);
  }

  for (const alert of monitoring.alerts || []) {
    const { error } = await sb.from('alerts').upsert({
      id: alert.id,
      data: alert,
      created_at: alert.createdAt,
      read: alert.read,
    }, { onConflict: 'id' });
    if (error) throw new Error(`alerts: ${error.message}`);
  }

  for (const item of monitoring.activity || []) {
    const { error } = await sb.from('activity').upsert({
      id: item.id,
      data: item,
      created_at: item.createdAt,
    }, { onConflict: 'id' });
    if (error) throw new Error(`activity: ${error.message}`);
  }

  console.log('Migrácia JSON → Supabase hotová');
}

try {
  if (isPgConfigured()) {
    await migrateWithPg();
  } else {
    await migrateWithSupabase();
  }
} catch (error) {
  console.error('Migrácia zlyhala:', error.message);
  process.exit(1);
}
