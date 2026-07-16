#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config();

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }

  const password = process.env.SUPABASE_DB_PASSWORD?.trim();
  const url = process.env.SUPABASE_URL?.trim();
  if (!password || !url) return null;

  const ref = url.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1];
  if (!ref) return null;

  return `postgresql://postgres.${ref}:${encodeURIComponent(password)}@aws-0-eu-central-1.pooler.supabase.com:6543/postgres`;
}

const databaseUrl = resolveDatabaseUrl();

if (!databaseUrl) {
  console.error('Chýba DATABASE_URL alebo SUPABASE_DB_PASSWORD + SUPABASE_URL');
  console.error('Supabase → Project Settings → Database → Connection string (URI)');
  process.exit(1);
}

const schemaPath = path.join(root, 'supabase', 'schema.sql');
const sql = fs.readFileSync(schemaPath, 'utf8');

const client = new pg.Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: false } });

try {
  await client.connect();
  await client.query(sql);
  console.log('✓ Schéma vytvorená v Supabase PostgreSQL');
} catch (error) {
  console.error('Chyba pri vytváraní schémy:', error.message);
  process.exit(1);
} finally {
  await client.end();
}
