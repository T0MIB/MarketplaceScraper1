import { config } from './config.js';
import { dedupeListings, extractItemId } from './listing-utils.js';
import { isQualityListing } from './filters.js';

const TRIGGER_URL = 'https://api.brightdata.com/datasets/v3/trigger';
const SNAPSHOT_URL = 'https://api.brightdata.com/datasets/v3/snapshot';

function parsePrice(listing) {
  if (typeof listing.final_price === 'number') return listing.final_price;
  if (typeof listing.initial_price === 'number') return listing.initial_price;
  if (typeof listing.price === 'number') return listing.price;
  if (typeof listing.price === 'string') {
    const match = listing.price.replace(/\s/g, '').match(/[\d.,]+/);
    if (!match) return null;
    const normalized = match[0].includes(',') && !match[0].includes('.')
      ? match[0].replace(/\./g, '').replace(',', '.')
      : match[0].replace(/,/g, '');
    const value = Number.parseFloat(normalized);
    return Number.isFinite(value) ? value : null;
  }
  return null;
}

function extractPhoneFromText(text) {
  if (!text) return null;

  const labeled = text.match(/(?:tel\.?\s*číslo|telef[oó]n|mobil|phone)\s*:?\s*((?:\+421|0)[\d\s/\-]{8,})/i);
  if (labeled) return labeled[1].replace(/\s+/g, ' ').trim();

  const generic = text.match(/(?:\+421[\d\s/\-]{8,}|0\d{2}[\d\s/\-]{6,})/);
  return generic ? generic[0].replace(/\s+/g, ' ').trim() : null;
}

function filterListings(listings) {
  return listings.filter((listing) => {
    if (listing.error) return false;
    return isQualityListing(listing);
  });
}

function extractSellerContact(listing) {
  const description = listing.description || listing.seller_description || '';
  const profileId = listing.profile_id || listing.seller_id || null;
  const profileUrl = profileId
    ? `https://www.facebook.com/marketplace/profile/${profileId}/`
    : listing.seller_url || listing.profile_url || null;

  return {
    name: listing.seller_name || listing.seller || null,
    profileId,
    profileUrl,
    messengerUrl: profileId ? `https://m.me/${profileId}` : null,
    phone:
      listing.seller_phone ||
      listing.phone ||
      listing.contact_phone ||
      extractPhoneFromText(description),
    location: listing.location || null,
  };
}

function normalizeListing(raw) {
  const price = parsePrice(raw);
  const seller = extractSellerContact(raw);

  return {
    id: extractItemId(raw) || raw.url || `${raw.title}-${price}`,
    url: raw.url,
    title: raw.title || 'Bez názvu',
    price,
    currency: raw.currency || 'EUR',
    priceLabel: raw.price || (price != null ? `${price} ${raw.currency || 'EUR'}` : 'Neuvedená'),
    location: raw.location || null,
    category: raw.root_category || raw.category || null,
    description: raw.description || raw.seller_description || null,
    listingDate: raw.listing_date || raw.date_posted || raw.timestamp || null,
    images: Array.isArray(raw.images) ? raw.images.slice(0, 3) : [],
    condition: raw.condition || null,
    seller,
    scrapedAt: new Date().toISOString(),
  };
}

function sortByNewest(listings) {
  return [...listings].sort((a, b) => {
    const dateA = new Date(a.listing_date || a.date_posted || a.timestamp || 0).getTime();
    const dateB = new Date(b.listing_date || b.date_posted || b.timestamp || 0).getTime();
    return dateB - dateA;
  });
}

function dedupeByUrl(listings) {
  return dedupeListings(listings);
}

async function pollSnapshot(snapshotId) {
  const maxAttempts = 72;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5000));

    const response = await fetch(`${SNAPSHOT_URL}/${snapshotId}?format=json`, {
      headers: {
        Authorization: `Bearer ${config.brightDataApiKey}`,
      },
    });

    if (response.status === 202) {
      continue;
    }

    const text = await response.text();

    if (!response.ok) {
      throw new Error(`Bright Data snapshot chyba (${response.status}): ${text.slice(0, 300)}`);
    }

    try {
      const payload = JSON.parse(text);
      if (Array.isArray(payload)) return payload;
      if (Array.isArray(payload?.data)) return payload.data;
      if (Array.isArray(payload?.results)) return payload.results;
    } catch {
      throw new Error(`Bright Data vrátilo neplatnú odpoveď: ${text.slice(0, 300)}`);
    }
  }

  throw new Error('Bright Data scraping trval príliš dlho. Skúste to znova o pár minút.');
}

async function discoverListings() {
  if (!config.brightDataApiKey) {
    throw new Error('Chýba BRIGHTDATA_API_KEY v .env súbore');
  }

  const perInputLimit = Math.max(1, Math.ceil(config.maxListings / config.searchUrls.length));
  const params = new URLSearchParams({
    dataset_id: config.datasetId,
    format: 'json',
    notify: 'false',
    include_errors: 'true',
    type: 'discover_new',
    discover_by: 'url',
    limit_per_input: String(perInputLimit),
    limit_multiple_results: String(config.maxListings),
  });

  const response = await fetch(`${TRIGGER_URL}?${params.toString()}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.brightDataApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      input: config.searchUrls.map((url) => ({ url })),
    }),
  });

  const text = await response.text();
  let payload;

  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(`Bright Data vrátilo neplatnú odpoveď: ${text.slice(0, 300)}`);
  }

  if (!response.ok) {
    const message = payload?.error || payload?.message || text;
    throw new Error(`Bright Data chyba (${response.status}): ${message}`);
  }

  if (!payload?.snapshot_id) {
    throw new Error('Bright Data nevrátilo snapshot_id pre discovery job');
  }

  return pollSnapshot(payload.snapshot_id);
}

export async function scrapeMarketplace() {
  const discovered = await discoverListings();
  const apiErrors = discovered.filter((row) => row.error).map((row) => row.error);
  const filtered = filterListings(discovered);
  const unique = dedupeByUrl(filtered);
  const newest = sortByNewest(unique).slice(0, config.maxListings);

  if (newest.length === 0) {
    const errorSummary = [...new Set(apiErrors)].join('; ');
    throw new Error(
      errorSummary
        ? `Bright Data nevrátilo žiadne inzeráty: ${errorSummary}`
        : 'Bright Data nevrátilo žiadne inzeráty pre zadané filtre',
    );
  }

  return newest.map(normalizeListing);
}
