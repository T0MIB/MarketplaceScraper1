import { config } from './config.js';
import { isPgConfigured } from './pg.js';
import { isDbConfigured as isSupabaseConfigured } from './supabase.js';
import * as pgDb from './db-pg.js';
import * as supabaseDb from './db-supabase.js';

function backend() {
  return isPgConfigured() ? pgDb : supabaseDb;
}

export function getDbBackend() {
  return isPgConfigured() ? 'gcp-cloud-sql' : isSupabaseConfigured() ? 'supabase' : 'none';
}

export function isDbConfigured() {
  return isPgConfigured() || isSupabaseConfigured();
}

export const checkTablesReady = (...args) => backend().checkTablesReady(...args);
export const getAppMeta = (...args) => backend().getAppMeta(...args);
export const updateAppMeta = (...args) => backend().updateAppMeta(...args);
export const fetchAllLeads = (...args) => backend().fetchAllLeads(...args);
export const upsertLeads = (...args) => backend().upsertLeads(...args);
export const fetchFacebookGroups = (...args) => backend().fetchFacebookGroups(...args);
export const insertFacebookGroup = (...args) => backend().insertFacebookGroup(...args);
export const deleteFacebookGroup = (...args) => backend().deleteFacebookGroup(...args);
export const updateFacebookGroupNamesInDb = (...args) => backend().updateFacebookGroupNamesInDb(...args);
export const fetchMonitoringUsers = (...args) => backend().fetchMonitoringUsers(...args);
export const upsertMonitoringUsers = (...args) => backend().upsertMonitoringUsers(...args);
export const insertSyncRun = (...args) => backend().insertSyncRun(...args);
export const fetchSyncRuns = (...args) => backend().fetchSyncRuns(...args);
export const insertAlert = (...args) => backend().insertAlert(...args);
export const fetchAlerts = (...args) => backend().fetchAlerts(...args);
export const updateAlertRead = (...args) => backend().updateAlertRead(...args);
export const insertActivity = (...args) => backend().insertActivity(...args);
export const fetchActivity = (...args) => backend().fetchActivity(...args);
export const trimSyncRuns = (...args) => backend().trimSyncRuns(...args);
export const trimAlerts = (...args) => backend().trimAlerts(...args);
export const trimActivity = (...args) => backend().trimActivity(...args);

export async function checkDatabaseHealth() {
  if (isPgConfigured()) {
    return pgDb.checkPgHealth();
  }

  if (isSupabaseConfigured()) {
    const { checkSupabaseHealth } = await import('./supabase.js');
    const health = await checkSupabaseHealth();
    return { ...health, backend: 'supabase' };
  }

  return { ok: false, backend: 'none', reason: 'missing_credentials' };
}
