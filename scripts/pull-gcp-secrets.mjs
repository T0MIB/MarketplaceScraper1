#!/usr/bin/env node
import { execSync, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import '../src/load-env.js';
import { config } from '../src/config.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const envLocalPath = path.join(root, '.env.local');
const projectId = config.gcpProjectId;

function hasGcloud() {
  return spawnSync('gcloud', ['--version'], { stdio: 'ignore' }).status === 0;
}

function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return new Map();
  const entries = new Map();

  for (const line of fs.readFileSync(filePath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index === -1) continue;
    entries.set(trimmed.slice(0, index), trimmed.slice(index + 1));
  }

  return entries;
}

function formatEnvValue(value) {
  if (/[\s#"'=]/.test(value)) {
    return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }
  return value;
}

function writeEnvLocal(entries) {
  const lines = ['# Created/updated by npm run gcp:env:pull', ''];

  for (const [key, value] of entries) {
    if (key.startsWith('VERCEL_') || key.startsWith('TURBO_') || key === 'NX_DAEMON') {
      continue;
    }
    lines.push(`${key}=${formatEnvValue(value)}`);
  }

  lines.push('');
  fs.writeFileSync(envLocalPath, `${lines.join('\n')}\n`);
}

if (!hasGcloud()) {
  console.error('gcloud CLI nie je nainštalované.');
  console.error('Inštalácia: https://cloud.google.com/sdk/docs/install');
  console.error('');
  console.error('Alternatíva — ručne do .env.local:');
  console.error(`DATABASE_URL=postgresql://nolabrex:HESLO@127.0.0.1:5432/nolabrex`);
  console.error(`GCP_PROJECT_ID=${projectId}`);
  console.error(`CLOUD_SQL_INSTANCE=${config.cloudSqlInstance}`);
  process.exit(1);
}

try {
  execSync(`gcloud config get-value project >/dev/null 2>&1 || gcloud config set project ${projectId}`, {
    stdio: 'inherit',
  });
} catch {
  console.warn(`Nepodarilo sa nastaviť GCP projekt na ${projectId}`);
}

const secrets = ['DATABASE_URL'];
const pulled = readEnvFile(envLocalPath);

for (const secret of secrets) {
  try {
    const value = execSync(
      `gcloud secrets versions access latest --secret=${secret} --project=${projectId}`,
      { encoding: 'utf8' },
    ).trim();

    if (!value) {
      console.warn(`Secret ${secret} je prázdny`);
      continue;
    }

pulled.set(secret, value);
    console.log(`✓ ${secret}`);
  } catch (error) {
    console.error(`✗ ${secret}: ${error.message}`);
  }
}

pulled.set('GCP_PROJECT_ID', projectId);
pulled.set('CLOUD_SQL_INSTANCE', config.cloudSqlInstance);

writeEnvLocal(pulled);
console.log('');
console.log(`Uložené do ${envLocalPath}`);
console.log('Lokálne pripojenie:');
console.log(`  npm run gcp:proxy`);
console.log('  DATABASE_URL="postgresql://nolabrex:HESLO@127.0.0.1:5432/nolabrex" npm run db:setup');
