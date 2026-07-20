import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { checkTablesReady, getDbBackend } from './db.js';
import { config } from './config.js';
import { isPgConfigured } from './pg.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function runScript(scriptName) {
  return new Promise((resolve, reject) => {
    const child = spawn('node', [path.join(root, 'scripts', scriptName)], {
      cwd: root,
      stdio: 'inherit',
      env: process.env,
    });

    child.on('exit', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${scriptName} skončil s kódom ${code}`));
    });
  });
}

export async function ensureDatabaseReady() {
  if (await checkTablesReady()) {
    return true;
  }

  const hasDbCredentials = Boolean(
    isPgConfigured() || config.databaseUrl || process.env.SUPABASE_DB_PASSWORD?.trim(),
  );

  if (!hasDbCredentials) {
    const backend = getDbBackend();
    if (backend === 'none') {
      console.warn(
        'DB nie je nakonfigurovaná. GCP: npm run gcp:env:pull && npm run gcp:proxy && npm run db:setup',
      );
      console.warn('Alebo Supabase: SUPABASE_DB_PASSWORD v .env + npm run db:setup && npm run db:migrate');
    }
    return false;
  }

  try {
    const label = isPgConfigured() ? 'GCP Cloud SQL' : 'Supabase';
    console.log(`Vytváram ${label} schému…`);
    await runScript('setup-db.mjs');
    console.log('Migrujem JSON dáta do DB…');
    await runScript('migrate-json-to-db.mjs');
    return checkTablesReady();
  } catch (error) {
    console.error('Inicializácia databázy zlyhala:', error.message);
    return false;
  }
}
