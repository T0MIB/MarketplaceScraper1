const DEMAND_KINDS = new Set(['demand_buy', 'demand_rent']);

const REGION_MARKERS = {
  'SK-BA': ['bratislava', 'malacky', 'pezinok', 'senec', 'ružinov', 'ruzinov', 'petržalka', 'petrzalka'],
  'SK-TT': ['trnava', 'piestany', 'piešťany', 'hlohovec', 'vrbove'],
  'SK-TN': ['trenčín', 'trencin', 'prievidza', 'partizánske', 'partizanske'],
  'SK-NR': ['nitra', 'komárno', 'komarno', 'levice', 'nové zámky', 'nove zamky'],
  'SK-ZA': ['žilina', 'zilina', 'martin', 'ružomberok', 'ruzomberok', 'liptovský', 'liptovsky'],
  'SK-BB': ['banská bystrica', 'banska bystrica', 'zvolen', 'brezno'],
  'SK-PO': ['prešov', 'presov', 'poprad', 'humenné', 'humenne'],
  'SK-KE': ['košice', 'kosice', 'michalovce', 'trebišov', 'trebisov'],
};

export function initialsOf(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function formatPrice({ priceNum, currency = 'EUR', priceSuffix = null, kind = 'sale' }) {
  const symbol = currency === 'EUR' ? '€' : currency;
  const prefix = DEMAND_KINDS.has(kind) ? 'do ' : '';
  const suffix = priceSuffix ? ` ${priceSuffix}` : '';
  const grouped = Number(priceNum || 0).toLocaleString('sk-SK').replace(/[\s  ]/g, ' ');
  return `${prefix}${symbol} ${grouped}${suffix}`;
}

export function relativeTime(date, now = new Date()) {
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime())) return 'Neuvedené';

  const diffMs = now.getTime() - value.getTime();
  const min = Math.floor(diffMs / 60_000);
  if (min < 1) return 'teraz';
  if (min < 60) return `pred ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `pred ${h} h`;
  const d = Math.floor(h / 24);
  if (d === 1) return 'včera';
  if (d < 7) return `pred ${d} dňami`;
  return value.toLocaleDateString('sk-SK');
}

export function daysSince(date, now = new Date()) {
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime())) return 0;
  return Math.max(0, Math.floor((now.getTime() - value.getTime()) / 86_400_000));
}

export function extractPhone(text) {
  if (!text) return null;

  const re =
    /(?<![\d+])((?:\+|00)\s*42[01])?[\s.\/-]*(\d{3})[\s.\/-]*(\d{3})[\s.\/-]*(\d{3})(?!\d)/g;

  for (const match of text.matchAll(re)) {
    const cc = match[1];
    const nine = match[2] + match[3] + match[4];
    if (!cc && !/^[679]/.test(nine)) continue;
    const grouped = `${match[2]} ${match[3]} ${match[4]}`;
    if (cc) {
      const code = cc.replace(/\D/g, '').replace(/^00/, '');
      return `+${code} ${grouped}`;
    }
    return grouped;
  }

  return null;
}

export function effectivePhone(phone, description) {
  return String(phone || '').trim() || extractPhone(description) || '';
}

export function inferKind(title, description = '') {
  const haystack = `${title} ${description}`.toLowerCase();

  if (/poptáv|poptav|hľadám|hľadá|hladam|hlada|kúpim|kupim|zháňam|zhanam/i.test(haystack)) {
    if (/pronájom|prenájom|nájom|najom|rent/i.test(haystack)) return 'demand_rent';
    return 'demand_buy';
  }

  if (/pronájom|prenájom|nájom|najom|rent|prenaj/i.test(haystack)) return 'rent';
  return 'sale';
}

export function inferRegionCode(locationText = '', description = '') {
  const haystack = `${locationText} ${description}`.toLowerCase();

  for (const [code, markers] of Object.entries(REGION_MARKERS)) {
    if (markers.some((marker) => haystack.includes(marker))) {
      return code;
    }
  }

  return undefined;
}

function buildTimeline(source, postedAt) {
  return [
    {
      t: 'lead',
      actor: source === 'fb_mp' ? 'FB MP sync' : 'FB skupiny sync',
      text: 'Lead pridaný cez Bright Data scraper',
      when: relativeTime(postedAt),
      dot: 'accent',
    },
  ];
}

export function toNolabrexLead({
  id,
  source,
  title,
  person,
  description,
  priceNum,
  kind,
  location,
  listingUrl,
  postedAt,
  phone = '',
  messengerUrl = null,
  profileUrl = null,
  regionCode,
}) {
  const safePostedAt = postedAt || new Date().toISOString();
  const resolvedKind = kind || inferKind(title, description);
  const priceSuffix = resolvedKind === 'rent' ? '/ mes.' : null;
  const resolvedRegionCode = regionCode || inferRegionCode(location, description);
  const resolvedPhone = effectivePhone(phone, description);

  const lead = {
    id: String(id),
    title: title || 'Bez názvu',
    person: person || 'Neznámy',
    role: 'neznáme',
    initials: initialsOf(person || 'Neznámy'),
    phone: resolvedPhone,
    source,
    priceNum: Number.isFinite(priceNum) ? priceNum : 0,
    kind: resolvedKind,
    status: 'new',
    rk: 'waiting',
    location: location || '',
    description: description || '',
    listingUrl: listingUrl || '',
    postedAt: safePostedAt,
    price: formatPrice({
      priceNum: Number.isFinite(priceNum) ? priceNum : 0,
      currency: 'EUR',
      priceSuffix,
      kind: resolvedKind,
    }),
    addedAt: relativeTime(safePostedAt),
    addedDays: daysSince(safePostedAt),
    timeline: buildTimeline(source, safePostedAt),
  };

  if (resolvedRegionCode) {
    lead.regionCode = resolvedRegionCode;
  }

  if (messengerUrl) {
    lead.messengerUrl = messengerUrl;
  }

  if (profileUrl) {
    lead.profileUrl = profileUrl;
  }

  return lead;
}

export function isNolabrexLead(lead) {
  return Boolean(lead?.person && (lead.source === 'fb' || lead.source === 'fb_mp'));
}

export function migrateLegacyLead(lead) {
  if (isNolabrexLead(lead)) {
    return refreshLeadDisplayFields(lead);
  }

  const source = lead.source === 'fb-group' ? 'fb' : 'fb_mp';
  const description = lead.description || '';
  const kind = inferKind(lead.title, description);
  const priceNum = Number.isFinite(lead.price) ? lead.price : 0;
  const postedAt = lead.listingDate || lead.scrapedAt || new Date().toISOString();

  return toNolabrexLead({
    id: lead.id,
    source,
    title: lead.title,
    person: lead.seller?.name || 'Neznámy',
    description,
    priceNum,
    kind,
    location: lead.location || lead.groupName || '',
    listingUrl: lead.url || '',
    postedAt,
    phone: lead.seller?.phone || '',
    messengerUrl: lead.seller?.messengerUrl || null,
    profileUrl: lead.seller?.profileUrl || null,
  });
}

export function refreshLeadDisplayFields(lead, now = new Date()) {
  const postedAt = lead.postedAt || new Date().toISOString();
  const priceSuffix = lead.kind === 'rent' ? '/ mes.' : null;

  return {
    ...lead,
    initials: initialsOf(lead.person),
    phone: effectivePhone(lead.phone, lead.description),
    price: formatPrice({
      priceNum: lead.priceNum ?? 0,
      currency: 'EUR',
      priceSuffix,
      kind: lead.kind || 'sale',
    }),
    addedAt: relativeTime(postedAt, now),
    addedDays: daysSince(postedAt, now),
  };
}
