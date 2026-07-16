import fs from 'fs';
import path from 'path';

const root = process.cwd();
const targetPath = path.join(root, '.env');
const sourcePath = path.join(root, '.env.vercel.production');
const frontendPath = path.join(root, '.env.vercel.frontend.production');

const preserveKeys = new Set([
  'PORT',
  'SCRAPE_CRON',
  'MAX_LISTINGS',
  'MIN_PRICE_EUR',
  'BRIGHTDATA_API_KEY',
]);

function parseEnv(content) {
  const entries = new Map();

  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const index = trimmed.indexOf('=');
    if (index === -1) continue;
    const key = trimmed.slice(0, index);
    let value = trimmed.slice(index + 1);
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    entries.set(key, value.trim().replace(/\\n$/g, ''));
  }

  return entries;
}

function readExisting() {
  if (!fs.existsSync(targetPath)) return new Map();
  return parseEnv(fs.readFileSync(targetPath, 'utf8'));
}

function stringify(entries) {
  const blocks = [
    '# Bright Data API key from https://brightdata.com/cp/setting/users',
    `BRIGHTDATA_API_KEY=${entries.get('BRIGHTDATA_API_KEY') || 'your_api_key_here'}`,
    '',
    '# Server',
    `PORT=${entries.get('PORT') || '3001'}`,
    `SCRAPE_CRON=${entries.get('SCRAPE_CRON') || '0 */2 * * *'}`,
    `MAX_LISTINGS=${entries.get('MAX_LISTINGS') || '20'}`,
    `MIN_PRICE_EUR=${entries.get('MIN_PRICE_EUR') || '10000'}`,
    '',
    '# Pulled from Vercel (t0mibs-projects/backend, production)',
    `SUPABASE_URL=${entries.get('SUPABASE_URL') || ''}`,
    `SUPABASE_ANON_KEY=${entries.get('SUPABASE_ANON_KEY') || ''}`,
    `FILES_SUPABASE_URL=${entries.get('FILES_SUPABASE_URL') || ''}`,
    `FILES_SUPABASE_ANON_KEY=${entries.get('FILES_SUPABASE_ANON_KEY') || ''}`,
    `GEMINI_API_KEY=${entries.get('GEMINI_API_KEY') || ''}`,
    `JWT_SECRET=${entries.get('JWT_SECRET') || ''}`,
    `NODE_ENV=${entries.get('NODE_ENV') || 'development'}`,
    '',
    '# Pulled from Vercel (t0mibs-projects/frontend, production)',
    `VITE_API_URL=${entries.get('VITE_API_URL') || ''}`,
    `BACKEND_API_URL=${entries.get('BACKEND_API_URL') || entries.get('VITE_API_URL') || ''}`,
    '',
    '# nolabrex / Cloud SQL (doplní tím — nie je vo Verceli pod t0mib účtom)',
    `DATABASE_URL=${entries.get('DATABASE_URL') || ''}`,
  ];

  return `${blocks.join('\n')}\n`;
}

const merged = readExisting();

if (fs.existsSync(sourcePath)) {
  for (const [key, value] of parseEnv(fs.readFileSync(sourcePath, 'utf8'))) {
    if (!preserveKeys.has(key) && !key.startsWith('VERCEL_') && !key.startsWith('TURBO_') && key !== 'NX_DAEMON') {
      merged.set(key, value);
    }
  }
}

if (fs.existsSync(frontendPath)) {
  const frontend = parseEnv(fs.readFileSync(frontendPath, 'utf8'));
  if (frontend.get('VITE_API_URL')) {
    merged.set('VITE_API_URL', frontend.get('VITE_API_URL'));
    merged.set('BACKEND_API_URL', frontend.get('VITE_API_URL'));
  }
}

fs.writeFileSync(targetPath, stringify(merged));
console.log('Merged Vercel env into .env');
