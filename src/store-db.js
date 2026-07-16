import { dedupeListings, mergeListings, sortListingsByNewest } from './listing-utils.js';
import { extractGroupSlug, isValidGroupUrl, normalizeGroupUrl } from './group-utils.js';
import { config } from './config.js';
import { isQualityListing } from './filters.js';
import { migrateLegacyLead, refreshLeadDisplayFields } from './lead-format.js';
import {
  fetchAllLeads,
  fetchFacebookGroups,
  getAppMeta,
  insertFacebookGroup,
  deleteFacebookGroup,
  updateAppMeta,
  updateFacebookGroupNamesInDb,
  upsertLeads,
} from './db.js';

export async function readStore() {
  const meta = await getAppMeta();
  const listings = await fetchAllLeads();
  const facebookGroups = await getFacebookGroups();

  return {
    listings,
    facebookGroups,
    lastScrape: meta.last_scrape,
    lastError: meta.last_error,
    schedulePaused: meta.schedule_paused,
  };
}

export async function saveListings(listings) {
  const existing = (await fetchAllLeads()).filter(isQualityListing);
  const incoming = listings.filter(isQualityListing);
  const merged = mergeListings(existing, incoming, config.maxStoredListings);

  await upsertLeads(merged);
  await updateAppMeta({
    last_scrape: new Date().toISOString(),
    last_error: null,
  });

  return readStore();
}

export async function getDisplayListings() {
  const cleaned = (await fetchAllLeads())
    .map(migrateLegacyLead)
    .filter(isQualityListing);

  return sortListingsByNewest(dedupeListings(cleaned))
    .slice(0, config.maxStoredListings)
    .map((lead) => refreshLeadDisplayFields(lead));
}

export async function saveError(message) {
  await updateAppMeta({ last_error: message });
  return readStore();
}

export async function setSchedulePaused(paused) {
  await updateAppMeta({ schedule_paused: Boolean(paused) });
  return readStore();
}

export async function getFacebookGroups() {
  return fetchFacebookGroups();
}

export async function addFacebookGroup(url) {
  if (!isValidGroupUrl(url)) {
    throw new Error('Neplatný odkaz na Facebook skupinu');
  }

  const normalizedUrl = normalizeGroupUrl(url);
  const groups = await getFacebookGroups();

  if (groups.some((group) => group.url === normalizedUrl)) {
    throw new Error('Táto skupina už je pridaná');
  }

  const group = {
    id: extractGroupSlug(normalizedUrl),
    url: normalizedUrl,
    name: null,
    addedAt: new Date().toISOString(),
  };

  await insertFacebookGroup(group);
  return group;
}

export async function removeFacebookGroup(id) {
  const groups = await getFacebookGroups();
  const exists = groups.some((group) => group.id === id);

  if (!exists) {
    throw new Error('Skupina nebola nájdená');
  }

  await deleteFacebookGroup(id);
  return readStore();
}

export async function updateFacebookGroupNames(groupNamesById) {
  const groups = await getFacebookGroups();
  const changed = groups.some((group) => {
    const name = groupNamesById[group.id];
    return name && group.name !== name;
  });

  if (changed) {
    await updateFacebookGroupNamesInDb(groupNamesById);
  }

  return getFacebookGroups();
}
