import { checkTablesReady } from './db.js';
import * as jsonStore from './monitoring-store-json.js';
import * as dbStore from './monitoring-store-db.js';

let dbReadyCache = null;

async function useDatabase() {
  if (dbReadyCache === null) {
    dbReadyCache = await checkTablesReady();
  }
  return dbReadyCache;
}

export async function readMonitoring() {
  return (await useDatabase()) ? dbStore.readMonitoring() : jsonStore.readMonitoring();
}

export async function getUsers() {
  return (await useDatabase()) ? dbStore.getUsers() : jsonStore.getUsers();
}

export async function getResponsibleUser(tenant = null) {
  return (await useDatabase())
    ? dbStore.getResponsibleUser(tenant)
    : jsonStore.getResponsibleUser(tenant);
}

export async function recordSyncRun(args) {
  return (await useDatabase()) ? dbStore.recordSyncRun(args) : jsonStore.recordSyncRun(args);
}

export async function createAlert(args) {
  return (await useDatabase()) ? dbStore.createAlert(args) : jsonStore.createAlert(args);
}

export async function markAlertRead(alertId) {
  return (await useDatabase()) ? dbStore.markAlertRead(alertId) : jsonStore.markAlertRead(alertId);
}

export async function getUnreadAlertCount() {
  return (await useDatabase()) ? dbStore.getUnreadAlertCount() : jsonStore.getUnreadAlertCount();
}

export async function evaluateScrapeResult(args) {
  return (await useDatabase())
    ? dbStore.evaluateScrapeResult(args)
    : jsonStore.evaluateScrapeResult(args);
}

export async function getLastSuccessfulSync() {
  return (await useDatabase())
    ? dbStore.getLastSuccessfulSync()
    : jsonStore.getLastSuccessfulSync();
}

export async function getLastSync() {
  return (await useDatabase()) ? dbStore.getLastSync() : jsonStore.getLastSync();
}
