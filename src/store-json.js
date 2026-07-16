import fs from 'fs';
import path from 'path';
import { dedupeListings, mergeListings, sortListingsByNewest } from './listing-utils.js';
import { extractGroupSlug, isValidGroupUrl, normalizeGroupUrl } from './group-utils.js';
import { config } from './config.js';
import { isQualityListing } from './filters.js';
import { migrateLegacyLead, refreshLeadDisplayFields } from './lead-format.js';

const DATA_DIR = path.join(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'listings.json');

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    fs.writeFileSync(
      DATA_FILE,
      JSON.stringify(
        { listings: [], facebookGroups: [], lastScrape: null, lastError: null, schedulePaused: false },
        null,
        2,
      ),
    );
  }
}

export function readStore() {
  ensureDataFile();
  return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
}

export function writeStore(data) {
  ensureDataFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

export function saveListings(listings) {
  const store = readStore();
  const existing = (store.listings || []).filter(isQualityListing);
  const incoming = listings.filter(isQualityListing);
  store.listings = mergeListings(existing, incoming, config.maxStoredListings);
  store.lastScrape = new Date().toISOString();
  store.lastError = null;
  writeStore(store);
  return store;
}

export function getDisplayListings() {
  const store = readStore();
  const cleaned = (store.listings || [])
    .map(migrateLegacyLead)
    .filter(isQualityListing);

  return sortListingsByNewest(dedupeListings(cleaned))
    .slice(0, config.maxStoredListings)
    .map((lead) => refreshLeadDisplayFields(lead));
}

export function saveError(message) {
  const store = readStore();
  store.lastError = message;
  writeStore(store);
  return store;
}

export function setSchedulePaused(paused) {
  const store = readStore();
  store.schedulePaused = Boolean(paused);
  writeStore(store);
  return store;
}

export function getFacebookGroups() {
  const store = readStore();
  return store.facebookGroups || [];
}

export function addFacebookGroup(url) {
  if (!isValidGroupUrl(url)) {
    throw new Error('Neplatný odkaz na Facebook skupinu');
  }

  const normalizedUrl = normalizeGroupUrl(url);
  const store = readStore();
  const groups = store.facebookGroups || [];

  if (groups.some((group) => group.url === normalizedUrl)) {
    throw new Error('Táto skupina už je pridaná');
  }

  const group = {
    id: extractGroupSlug(normalizedUrl),
    url: normalizedUrl,
    name: null,
    addedAt: new Date().toISOString(),
  };

  store.facebookGroups = [...groups, group];
  writeStore(store);
  return group;
}

export function removeFacebookGroup(id) {
  const store = readStore();
  const groups = store.facebookGroups || [];
  const nextGroups = groups.filter((group) => group.id !== id);

  if (nextGroups.length === groups.length) {
    throw new Error('Skupina nebola nájdená');
  }

  store.facebookGroups = nextGroups;
  writeStore(store);
  return store;
}

export function updateFacebookGroupNames(groupNamesById) {
  const store = readStore();
  const groups = store.facebookGroups || [];
  let changed = false;

  store.facebookGroups = groups.map((group) => {
    const name = groupNamesById[group.id];
    if (name && group.name !== name) {
      changed = true;
      return { ...group, name };
    }
    return group;
  });

  if (changed) {
    writeStore(store);
  }

  return store.facebookGroups;
}
