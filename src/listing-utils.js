export function extractItemId(listing) {
  if (listing.post_id) return String(listing.post_id);

  const fromField = listing.product_id || listing.id;
  if (fromField) return String(fromField);

  const url = listing.url || '';
  const match = url.match(/\/marketplace\/item\/(\d+)/);
  return match ? match[1] : null;
}

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getDedupeKey(listing) {
  if (listing.source && listing.id) {
    return `${listing.source}:${listing.id}`;
  }

  const itemId = extractItemId(listing);
  if (itemId) return `id:${itemId}`;

  const title = normalizeText(listing.title);
  const price = listing.priceNum ?? listing.price ?? listing.final_price ?? listing.initial_price ?? '';
  const profileId = listing.seller?.profileId || listing.profile_id || listing.seller_id || '';

  return `fuzzy:${title}|${price}|${profileId}`;
}

export function dedupeListings(listings) {
  const seen = new Set();

  return listings.filter((listing) => {
    const key = getDedupeKey(listing);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function sortListingsByNewest(listings) {
  return [...listings].sort((a, b) => {
    const dateA = new Date(a.postedAt || a.listingDate || a.scrapedAt || 0).getTime();
    const dateB = new Date(b.postedAt || b.listingDate || b.scrapedAt || 0).getTime();
    return dateB - dateA;
  });
}

export function mergeListings(existingListings, newListings, maxCount) {
  return sortListingsByNewest(
    dedupeListings([...newListings, ...existingListings]),
  ).slice(0, maxCount);
}
