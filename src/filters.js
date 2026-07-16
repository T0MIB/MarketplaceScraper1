import { config } from './config.js';

function parsePrice(listing) {
  if (typeof listing.priceNum === 'number') return listing.priceNum;
  if (typeof listing.final_price === 'number') return listing.final_price;
  if (typeof listing.initial_price === 'number') return listing.initial_price;
  if (typeof listing.price === 'number') return listing.price;
  return listing.price ?? null;
}

function isRealEstateListing(listing) {
  const category = String(listing.root_category || listing.category || '').toLowerCase();
  if (/property|home sales|rentals/i.test(category)) return true;

  const haystack = [listing.title, listing.description, listing.listingUrl, listing.url]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return /byt|dom|reality|nehnut|rental|apartment|house|property|pozemok|garson/i.test(haystack);
}

function isShortTermOrJunkListing(listing) {
  const haystack = [listing.title, listing.description, listing.seller_description]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  const shortTermPatterns = [
    /\bpohoda\b/,
    /\bfestival\b/i,
    /\bkratkodob/u,
    /\bkrátkodob/u,
    /\bairbnb\b/,
    /\bubytovanie pocas/u,
    /\bpočas festivalu/u,
    /\bna vikend/u,
    /\bna víkend/u,
    /\bdenne\b/,
    /\bna den\b/,
    /\bna deň\b/,
  ];

  return shortTermPatterns.some((pattern) => pattern.test(haystack));
}

function isSuspiciousPrice(price) {
  if (price == null || typeof price !== 'number') return false;
  if (price > 15000000) return true;

  const roundedPlaceholders = [111111, 1111111, 999999, 9999999, 123456, 1234567];
  return roundedPlaceholders.includes(price);
}

function isInSlovakia(listing) {
  if (listing.country_code === 'SK') return true;

  const location = String(
    listing.location || listing.locationText || listing.title || listing.description || '',
  ).toLowerCase();
  const slovakMarkers = [
    'slovak', 'bratislava', 'košice', 'kosice', 'žilina', 'zilina', 'nitra',
    'prešov', 'presov', 'banská', 'banska', 'trnava', 'trenčín', 'trencin',
    'poprad', 'tatry', 'martin', 'zvolen', 'komárno', 'komarno',
  ];

  return slovakMarkers.some((marker) => location.includes(marker));
}

export function isQualityListing(listing) {
  const price = parsePrice(listing);
  if (price != null && price < config.minPriceEur) return false;
  if (isSuspiciousPrice(price)) return false;
  if (isShortTermOrJunkListing(listing)) return false;
  if (!isRealEstateListing(listing)) return false;
  if (listing.country_code && listing.country_code !== 'SK' && !isInSlovakia(listing)) {
    return false;
  }
  return true;
}
