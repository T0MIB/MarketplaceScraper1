#!/usr/bin/env node
/**
 * Skopíruje aktuálny Bright Data scraper do nolabrex worktree
 * (.worktrees/nolabrex → vetva feat/brightdata-marketplace-scraper).
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const worktree = path.join(root, '.worktrees', 'nolabrex');
const dest = path.join(worktree, 'scraper', 'fb-brightdata');

const COPY_FILES = ['server.js', 'package.json', 'package-lock.json', '.env.example'];
const COPY_DIRS = [
  { from: 'src', to: 'src', glob: /\.js$/ },
  { from: 'public', to: 'public' },
  { from: 'scripts', to: 'scripts', glob: /merge-vercel-env\.mjs$/ },
];

function copyFile(src, dst) {
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function copyDir(srcDir, dstDir, filter) {
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(dstDir, { recursive: true });
  for (const name of fs.readdirSync(srcDir)) {
    const src = path.join(srcDir, name);
    const dst = path.join(dstDir, name);
    const stat = fs.statSync(src);
    if (stat.isDirectory()) {
      copyDir(src, dst, filter);
    } else if (!filter || filter.test(name)) {
      copyFile(src, dst);
    }
  }
}

if (!fs.existsSync(worktree)) {
  console.error('Chýba worktree. Spusti:');
  console.error('  git fetch nolabrex');
  console.error('  git worktree add .worktrees/nolabrex -b feat/brightdata-marketplace-scraper nolabrex/main');
  process.exit(1);
}

for (const file of COPY_FILES) {
  const src = path.join(root, file);
  if (fs.existsSync(src)) copyFile(src, path.join(dest, file));
}

for (const { from, to, glob } of COPY_DIRS) {
  copyDir(path.join(root, from), path.join(dest, to), glob);
}

console.log('✓ Sync do', dest);

try {
  const status = execSync('git status --short', { cwd: worktree, encoding: 'utf8' });
  if (status.trim()) {
    console.log('\nZmeny v nolabrex worktree:');
    console.log(status);
    console.log('\nCommit + push (ak máš práva):');
    console.log('  cd .worktrees/nolabrex');
    console.log('  git add scraper/fb-brightdata Dockerfile.fb-brightdata package.json .env.example');
    console.log('  git commit -m "feat: Bright Data FB scraper + monitoring UI"');
    console.log('  git push -u nolabrex feat/brightdata-marketplace-scraper');
  } else {
    console.log('Worktree je aktuálny (žiadne nové zmeny).');
  }
} catch {
  // ignore
}
