import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import { checkTablesReady } from './db.js';
import { config } from './config.js';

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
    config.databaseUrl || process.env.SUPABASE_DB_PASSWORD?.trim(),
  );

  if (!hasDbCredentials) {
    console.warn(
      'Supabase tabuľky chýbajú. Pridaj SUPABASE_DB_PASSWORD do .env a spusti: npm run db:setup && npm run db:migrate',
    );
    console.warn('Alebo vlož SQL zo súboru supabase/schema.sql do Supabase SQL Editora.');
    return false;
  }

  try {
    console.log('Vytváram Supabase schému…');
    await runScript('setup-db.mjs');
    console.log('Migrujem JSON dáta do DB…');
    await runScript('migrate-json-to-db.mjs');
    return checkTablesReady();
  } catch (error) {
    console.error('Inicializácia databázy zlyhala:', error.message);
    return false;
  }
}
