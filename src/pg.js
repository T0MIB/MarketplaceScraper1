import pg from 'pg';
import { config } from './config.js';

const { Pool } = pg;

let pool;

function resolveConnectionString() {
  if (config.databaseUrl) {
    return config.databaseUrl;
  }

  const password = process.env.SUPABASE_DB_PASSWORD?.trim();
  const url = config.supabaseUrl;
  if (!password || !url) return null;

  const ref = url.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1];
  if (!ref) return null;

  return `postgresql://postgres.${ref}:${encodeURIComponent(password)}@aws-0-eu-central-1.pooler.supabase.com:6543/postgres`;
}

function poolOptions(connectionString) {
  const useSsl = /supabase|pooler\.supabase/i.test(connectionString);

  return {
    connectionString,
    max: 5,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}

export function isPgConfigured() {
  return Boolean(resolveConnectionString());
}

export function getPool() {
  const connectionString = resolveConnectionString();
  if (!connectionString) {
    throw new Error('Chýba DATABASE_URL (GCP Cloud SQL) alebo Supabase DB credentials');
  }

  if (!pool) {
    pool = new Pool(poolOptions(connectionString));
  }

  return pool;
}

export async function pgQuery(text, params = []) {
  const client = getPool();
  return client.query(text, params);
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
