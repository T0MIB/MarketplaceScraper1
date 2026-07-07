import fs from 'fs';
import path from 'path';
import { dedupeListings, mergeListings, sortListingsByNewest } from './listing-utils.js';
import { config } from './config.js';
import { isQualityListing } from './filters.js';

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
        { listings: [], lastScrape: null, lastError: null, schedulePaused: false },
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
  store.listings = mergeListings(existing, incoming, config.maxListings);
  store.lastScrape = new Date().toISOString();
  store.lastError = null;
  writeStore(store);
  return store;
}

export function getDisplayListings() {
  const store = readStore();
  const cleaned = (store.listings || []).filter(isQualityListing);
  return sortListingsByNewest(dedupeListings(cleaned)).slice(0, config.maxListings);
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
