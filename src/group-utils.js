const GROUP_URL_PATTERN = /facebook\.com\/groups\/([^/?#]+)/i;

export function isValidGroupUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const parsed = new URL(url.trim());
    return GROUP_URL_PATTERN.test(parsed.href);
  } catch {
    return false;
  }
}

export function normalizeGroupUrl(url) {
  const trimmed = String(url || '').trim();
  const match = trimmed.match(GROUP_URL_PATTERN);
  if (!match) return null;

  const slug = match[1].replace(/\/$/, '');
  return `https://www.facebook.com/groups/${slug}/`;
}

export function extractGroupSlug(url) {
  const match = String(url || '').match(GROUP_URL_PATTERN);
  return match ? match[1].replace(/\/$/, '') : null;
}
