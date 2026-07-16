import { checkTablesReady } from './db.js';
import * as jsonStore from './store-json.js';
import * as dbOps from './store-db.js';

let dbReadyCache = null;

async function useDatabase() {
  if (dbReadyCache === null) {
    dbReadyCache = await checkTablesReady();
    if (!dbReadyCache) {
      console.warn('Supabase tabuľky chýbajú — dočasne používam data/listings.json');
    }
  }
  return dbReadyCache;
}

export async function readStore() {
  return (await useDatabase()) ? dbOps.readStore() : jsonStore.readStore();
}

export async function saveListings(listings) {
  return (await useDatabase()) ? dbOps.saveListings(listings) : jsonStore.saveListings(listings);
}

export async function getDisplayListings() {
  return (await useDatabase()) ? dbOps.getDisplayListings() : jsonStore.getDisplayListings();
}

export async function saveError(message) {
  return (await useDatabase()) ? dbOps.saveError(message) : jsonStore.saveError(message);
}

export async function setSchedulePaused(paused) {
  return (await useDatabase()) ? dbOps.setSchedulePaused(paused) : jsonStore.setSchedulePaused(paused);
}

export async function getFacebookGroups() {
  return (await useDatabase()) ? dbOps.getFacebookGroups() : jsonStore.getFacebookGroups();
}

export async function addFacebookGroup(url) {
  return (await useDatabase()) ? dbOps.addFacebookGroup(url) : jsonStore.addFacebookGroup(url);
}

export async function removeFacebookGroup(id) {
  return (await useDatabase()) ? dbOps.removeFacebookGroup(id) : jsonStore.removeFacebookGroup(id);
}

export async function updateFacebookGroupNames(groupNamesById) {
  return (await useDatabase())
    ? dbOps.updateFacebookGroupNames(groupNamesById)
    : jsonStore.updateFacebookGroupNames(groupNamesById);
}
