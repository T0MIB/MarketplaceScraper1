#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import '../src/load-env.js';
import pg from 'pg';
import { config } from '../src/config.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function resolveDatabaseUrl() {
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

const databaseUrl = resolveDatabaseUrl();

if (!databaseUrl) {
  console.error('Chýba DATABASE_URL (GCP Cloud SQL) alebo SUPABASE_DB_PASSWORD + SUPABASE_URL');
  console.error('');
  console.error('GCP: npm run gcp:env:pull  (Secret Manager → .env.local)');
  console.error('     cloud-sql-proxy + DATABASE_URL=postgresql://nolabrex:HESLO@127.0.0.1:5432/nolabrex');
  process.exit(1);
}

const useGcp = Boolean(config.databaseUrl);
const schemaPath = path.join(root, useGcp ? 'sql/schema-gcp.sql' : 'supabase/schema.sql');
const sql = fs.readFileSync(schemaPath, 'utf8');

const useSsl = /supabase|pooler\.supabase/i.test(databaseUrl);
const client = new pg.Client({
  connectionString: databaseUrl,
  ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});

try {
  await client.connect();
  await client.query(sql);
  console.log(useGcp ? '✓ Schéma vytvorená v GCP Cloud SQL' : '✓ Schéma vytvorená v Supabase PostgreSQL');
} catch (error) {
  console.error('Chyba pri vytváraní schémy:', error.message);
  process.exit(1);
} finally {
  await client.end();
}
