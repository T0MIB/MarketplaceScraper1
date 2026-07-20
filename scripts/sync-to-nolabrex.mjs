#!/usr/bin/env node
/**
 * Skopíruje celý Bright Data scraper do nolabrex worktree
 * (.worktrees/nolabrex/scraper/fb-brightdata).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const worktree = path.join(root, '.worktrees', 'nolabrex');
const dest = path.join(worktree, 'scraper', 'fb-brightdata');

const COPY_FILES = [
  'server.js',
  'package.json',
  'package-lock.json',
  '.env.example',
  'README.md',
  '.gitignore',
];

const COPY_DIRS = ['src', 'public', 'scripts', 'sql', 'supabase'];

const SKIP_FILES = new Set([
  'sync-to-nolabrex.mjs',
]);

function shouldSkip(name) {
  return SKIP_FILES.has(name);
}

function copyFile(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function copyDir(srcDir, dstDir) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(dstDir, { recursive: true });

  for (const name of fs.readdirSync(srcDir)) {
    if (shouldSkip(name)) continue;
    const src = path.join(srcDir, name);
    const dst = path.join(dstDir, name);
    const stat = fs.statSync(src);
    if (stat.isDirectory()) {
      copyDir(src, dst);
    } else {
      copyFile(src, dst);
    }
  }
}

function cleanDestExceptGitkeep() {
  if (!fs.existsSync(dest)) return;
  for (const name of fs.readdirSync(dest)) {
    const target = path.join(dest, name);
    fs.rmSync(target, { recursive: true, force: true });
  }
}

if (!fs.existsSync(worktree)) {
  console.error('Chýba worktree. Spusti:');
  console.error('  git fetch nolabrex');
  console.error('  git worktree add .worktrees/nolabrex -b feat/fb-marketplace-scraper-gcp nolabrex/develop');
  process.exit(1);
}

cleanDestExceptGitkeep();
fs.mkdirSync(dest, { recursive: true });

for (const file of COPY_FILES) {
  const src = path.join(root, file);
  if (fs.existsSync(src)) {
    copyFile(src, path.join(dest, file));
  }
}

for (const dir of COPY_DIRS) {
  copyDir(path.join(root, dir), path.join(dest, dir));
}

console.log('✓ Celý scraper syncnutý do', dest);

try {
  const status = execSync('git status --short', { cwd: worktree, encoding: 'utf8' });
  if (status.trim()) {
    console.log('\nZmeny v nolabrex worktree:');
    console.log(status);
  } else {
    console.log('Worktree je aktuálny (žiadne nové zmeny).');
  }
} catch {
  // ignore
}
