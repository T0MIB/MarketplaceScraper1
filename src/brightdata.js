import { config } from './config.js';

const TRIGGER_URL = 'https://api.brightdata.com/datasets/v3/trigger';
const SNAPSHOT_URL = 'https://api.brightdata.com/datasets/v3/snapshot';
const MAX_FETCH_RETRIES = 3;

export function assertApiKey() {
  if (!config.brightDataApiKey) {
    throw new Error('Chýba BRIGHTDATA_API_KEY v .env súbore');
  }
}

async function fetchWithRetry(url, options = {}, label = 'Bright Data') {
  let lastError;

  for (let attempt = 1; attempt <= MAX_FETCH_RETRIES; attempt += 1) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(120_000),
      });
      return response;
    } catch (error) {
      lastError = error;
      const retryable = ['ENOTFOUND', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT']
        .some((code) => error.cause?.code === code || error.message.includes(code) || error.message === 'fetch failed');

      if (!retryable || attempt === MAX_FETCH_RETRIES) {
        throw new Error(
          `${label}: ${error.message}${error.cause?.code ? ` (${error.cause.code})` : ''}. Skontroluj internet alebo skús znova.`,
        );
      }

      await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
    }
  }

  throw lastError;
}

export async function pollSnapshot(snapshotId) {
  const maxAttempts = 72;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 5000));

    const response = await fetchWithRetry(
      `${SNAPSHOT_URL}/${snapshotId}?format=json`,
      {
        headers: {
          Authorization: `Bearer ${config.brightDataApiKey}`,
        },
      },
      'Bright Data snapshot',
    );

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

export async function triggerDataset({ datasetId, params, input }) {
  assertApiKey();

  const query = new URLSearchParams({
    dataset_id: datasetId,
    format: 'json',
    notify: 'false',
    include_errors: 'true',
    ...params,
  });

  const response = await fetchWithRetry(
    `${TRIGGER_URL}?${query.toString()}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.brightDataApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ input }),
    },
    'Bright Data trigger',
  );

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
    throw new Error('Bright Data nevrátilo snapshot_id');
  }

  return pollSnapshot(payload.snapshot_id);
}
