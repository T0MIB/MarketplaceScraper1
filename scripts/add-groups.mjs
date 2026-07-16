#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { extractGroupSlug, isValidGroupUrl, normalizeGroupUrl } from '../src/group-utils.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dataFile = path.join(root, 'data', 'listings.json');

const GROUP_URLS = [
  'https://www.facebook.com/groups/1444545589197837/',
  'https://www.facebook.com/groups/999456204802175/',
  'https://www.facebook.com/groups/253347711682148/',
  'https://www.facebook.com/groups/bytynapronajem/',
  'https://www.facebook.com/groups/BytyDomyProdej/',
  'https://www.facebook.com/groups/2848772548515314/',
  'https://www.facebook.com/groups/123180986382772?locale=sk_SK',
  'https://www.facebook.com/groups/130803473726404?locale=sk_SK',
  'https://www.facebook.com/groups/nemovitostiprodejpronajemkoupe?locale=sk_SK',
  'https://www.facebook.com/groups/1692222577661496?locale=sk_SK',
  'https://www.facebook.com/groups/186978901175629?locale=sk_SK',
  'https://www.facebook.com/groups/246145142494875?locale=sk_SK',
  'https://www.facebook.com/groups/1701361166761698?locale=sk_SK',
];

const store = JSON.parse(readFileSync(dataFile, 'utf8'));
const existing = store.facebookGroups || [];
const byUrl = new Map(existing.map((group) => [group.url, group]));

let added = 0;

for (const rawUrl of GROUP_URLS) {
  if (!isValidGroupUrl(rawUrl)) {
    console.warn('Preskočené (neplatné):', rawUrl);
    continue;
  }

  const url = normalizeGroupUrl(rawUrl);
  if (byUrl.has(url)) continue;

  const group = {
    id: extractGroupSlug(url),
    url,
    name: null,
    addedAt: new Date().toISOString(),
  };

  byUrl.set(url, group);
  added += 1;
}

store.facebookGroups = [...byUrl.values()];
store.lastError = null;
writeFileSync(dataFile, JSON.stringify(store, null, 2));

console.log(`✓ Pridaných ${added} skupín, celkom ${store.facebookGroups.length}`);
