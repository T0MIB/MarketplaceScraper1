#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { migrateLegacyLead } from '../src/lead-format.js';
import { isQualityListing } from '../src/filters.js';

dotenv.config();

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const listingsFile = path.join(root, 'data', 'listings.json');
const monitoringFile = path.join(root, 'data', 'monitoring.json');

const url = process.env.SUPABASE_URL?.trim();
const key = process.env.SUPABASE_ANON_KEY?.trim();

if (!url || !key) {
  console.error('Chýba SUPABASE_URL alebo SUPABASE_ANON_KEY');
  process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false } });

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
