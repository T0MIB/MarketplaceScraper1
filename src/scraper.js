import { config } from './config.js';
import { triggerDataset } from './brightdata.js';
import { dedupeListings, extractItemId } from './listing-utils.js';
import { isQualityListing } from './filters.js';
import { toNolabrexLead } from './lead-format.js';
import { getFacebookGroups, updateFacebookGroupNames } from './store.js';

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

function extractPriceFromText(text) {
  if (!text) return null;

  const eurMatch = text.match(/(?:€|eur)\s*([\d\s.,]+)/i);
  const genericMatch = text.match(/([\d\s.,]+)\s*(?:€|eur)/i);
  const raw = (eurMatch?.[1] || genericMatch?.[1] || '').replace(/\s/g, '');

  if (!raw) return null;

  const normalized = raw.includes(',') && !raw.includes('.')
    ? raw.replace(/\./g, '').replace(',', '.')
    : raw.replace(/,/g, '');
  const value = Number.parseFloat(normalized);
  return Number.isFinite(value) ? value : null;
}

function extractPhoneFromText(text) {
  if (!text) return null;

  const labeled = text.match(/(?:tel\.?\s*číslo|telef[oó]n|mobil|phone)\s*:?\s*((?:\+421|0)[\d\s/\-]{8,})/i);
  if (labeled) return labeled[1].replace(/\s+/g, ' ').trim();

  const generic = text.match(/(?:\+421[\d\s/\-]{8,}|0\d{2}[\d\s/\-]{6,})/);
  return generic ? generic[0].replace(/\s+/g, ' ').trim() : null;
}

function extractProfileId(listing) {
  const direct = listing.profile_id || listing.seller_id || listing.profileId;
  if (direct) return String(direct);

  const url = listing.user_url || listing.seller_url || listing.profile_url || '';
  if (!url) return null;

  const peopleMatch = url.match(/facebook\.com\/people\/[^/]+\/(\d+)/i);
  if (peopleMatch) return peopleMatch[1];

  const profileMatch = url.match(/profile\.php\?id=(\d+)/i);
  if (profileMatch) return profileMatch[1];

  const marketplaceMatch = url.match(/marketplace\/profile\/(\d+)/i);
  if (marketplaceMatch) return marketplaceMatch[1];

  return null;
}

function extractImages(raw) {
  if (Array.isArray(raw.images) && raw.images.length) {
    return raw.images.slice(0, 3);
  }

  if (!Array.isArray(raw.attachments)) return [];

  return raw.attachments
    .map((item) => item?.image_url || item?.url || item?.src)
    .filter(Boolean)
    .slice(0, 3);
}

function buildTitleFromContent(content, fallback = 'Príspevok zo skupiny') {
  if (!content) return fallback;
  const firstLine = content.split('\n').map((line) => line.trim()).find(Boolean);
  if (!firstLine) return fallback;
  return firstLine.length > 120 ? `${firstLine.slice(0, 117)}…` : firstLine;
}

function filterListings(listings) {
  return listings.filter((listing) => {
    if (listing.error) return false;
    return isQualityListing(listing);
  });
}

function extractSellerContact(listing) {
  const description = listing.description || listing.seller_description || listing.content || '';
  const profileId = extractProfileId(listing);
  const profileUrl = profileId
    ? `https://www.facebook.com/marketplace/profile/${profileId}/`
    : listing.seller_url || listing.profile_url || listing.user_url || null;
  const messengerUrl = profileId
    ? `https://m.me/${profileId}`
    : profileUrl?.includes('facebook.com')
      ? profileUrl
      : null;

  return {
    name: listing.seller_name || listing.seller || listing.user_username_raw || null,
    profileId,
    profileUrl,
    messengerUrl,
    phone:
      listing.seller_phone ||
      listing.phone ||
      listing.contact_phone ||
      extractPhoneFromText(description),
    location: listing.location || listing.group_name || null,
  };
}

function normalizeMarketplaceListing(raw) {
  const price = parsePrice(raw);
  const seller = extractSellerContact(raw);

  return toNolabrexLead({
    id: extractItemId(raw) || raw.url || `${raw.title}-${price}`,
    source: 'fb_mp',
    title: raw.title || 'Bez názvu',
    person: seller.name,
    description: raw.description || raw.seller_description || '',
    priceNum: price ?? 0,
    location: raw.location || '',
    listingUrl: raw.url || '',
    postedAt: raw.listing_date || raw.date_posted || raw.timestamp || new Date().toISOString(),
    phone: seller.phone || '',
    messengerUrl: seller.messengerUrl,
    profileUrl: seller.profileUrl,
  });
}

function normalizeGroupPost(raw) {
  const content = raw.content || '';
  const price = parsePrice(raw) ?? extractPriceFromText(content);
  const seller = extractSellerContact(raw);

  return toNolabrexLead({
    id: extractItemId(raw) || raw.url || `${raw.post_id || 'group'}-${seller.name || 'post'}`,
    source: 'fb',
    title: buildTitleFromContent(content),
    person: seller.name,
    description: content,
    priceNum: price ?? 0,
    location: raw.group_name || '',
    listingUrl: raw.url || '',
    postedAt: raw.date_posted || raw.timestamp || new Date().toISOString(),
    phone: seller.phone || '',
    messengerUrl: seller.messengerUrl,
    profileUrl: seller.profileUrl,
  });
}

function sortByNewest(listings) {
  return [...listings].sort((a, b) => {
    const dateA = new Date(a.postedAt || a.listingDate || a.scrapedAt || 0).getTime();
    const dateB = new Date(b.postedAt || b.listingDate || b.scrapedAt || 0).getTime();
    return dateB - dateA;
  });
}

function dedupeByUrl(listings) {
  return dedupeListings(listings);
}

async function discoverMarketplaceListings(limit) {
  const perInputLimit = Math.max(1, Math.ceil(limit / config.searchUrls.length));

  return triggerDataset({
    datasetId: config.datasetId,
    params: {
      type: 'discover_new',
      discover_by: 'url',
      limit_per_input: String(perInputLimit),
      limit_multiple_results: String(limit),
    },
    input: config.searchUrls.map((url) => ({ url })),
  });
}

async function discoverGroupPosts(groupUrls, limit) {
  const perInputLimit = Math.max(1, Math.ceil(limit / groupUrls.length));

  return triggerDataset({
    datasetId: config.groupsDatasetId,
    params: {
      limit_per_input: String(perInputLimit),
    },
    input: groupUrls.map((url) => ({ url })),
  });
}

function collectGroupNames(rows) {
  const names = {};

  rows.forEach((row) => {
    if (row.group_id && row.group_name) {
      names[String(row.group_id)] = row.group_name;
    }
  });

  return names;
}

export async function scrapeMarketplaceOnly() {
  const marketplaceRows = await discoverMarketplaceListings(config.maxMarketplaceListings);
  const apiErrors = marketplaceRows.filter((row) => row.error).map((row) => row.error);
  const marketplaceFiltered = filterListings(marketplaceRows);
  const normalized = marketplaceFiltered.map(normalizeMarketplaceListing);
  const unique = dedupeByUrl(normalized);
  const newest = sortByNewest(unique).slice(0, config.maxMarketplaceListings);

  if (newest.length === 0) {
    const errorSummary = [...new Set(apiErrors)].join('; ');
    throw new Error(
      errorSummary
        ? `Bright Data nevrátilo žiadne inzeráty: ${errorSummary}`
        : 'Bright Data nevrátilo žiadne inzeráty pre zadané filtre',
    );
  }

  return newest;
}

export async function scrapeMarketplace() {
  const groups = await getFacebookGroups();
  const groupUrls = groups.map((group) => group.url);
  const hasGroups = groupUrls.length > 0;
  const marketplaceLimit = config.maxMarketplaceListings;
  const groupsLimit = hasGroups
    ? groupUrls.length * config.maxGroupPostsPerGroup
    : 0;

  const jobs = [discoverMarketplaceListings(marketplaceLimit)];
  if (hasGroups) {
    jobs.push(discoverGroupPosts(groupUrls, groupsLimit));
  }

  const results = await Promise.all(jobs);
  const marketplaceRows = results[0] || [];
  const groupRows = results[1] || [];

  if (groupRows.length) {
    await updateFacebookGroupNames(collectGroupNames(groupRows));
  }

  const apiErrors = [...marketplaceRows, ...groupRows]
    .filter((row) => row.error)
    .map((row) => row.error);

  const marketplaceFiltered = filterListings(marketplaceRows);
  const groupFiltered = filterListings(
    groupRows.map((row) => ({
      ...row,
      description: row.content,
      price: parsePrice(row) ?? extractPriceFromText(row.content),
    })),
  );

  const normalized = [
    ...marketplaceFiltered.map(normalizeMarketplaceListing),
    ...groupFiltered.map(normalizeGroupPost),
  ];

  const unique = dedupeByUrl(normalized);
  const newest = sortByNewest(unique);

  if (newest.length === 0) {
    const errorSummary = [...new Set(apiErrors)].join('; ');
    throw new Error(
      errorSummary
        ? `Bright Data nevrátilo žiadne inzeráty: ${errorSummary}`
        : 'Bright Data nevrátilo žiadne inzeráty pre zadané filtre',
    );
  }

  return newest;
}
