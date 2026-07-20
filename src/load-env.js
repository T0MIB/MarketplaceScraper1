import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

const root = process.cwd();

dotenv.config({ path: path.join(root, '.env') });

const envLocalPath = path.join(root, '.env.local');
if (fs.existsSync(envLocalPath)) {
  const localVars = dotenv.parse(fs.readFileSync(envLocalPath));
  for (const [key, value] of Object.entries(localVars)) {
    if (!String(process.env[key] || '').trim()) {
      process.env[key] = value;
    }
  }
}

// GCP má prednosť — Supabase aliasy len ak nemáme Cloud SQL
if (!String(process.env.DATABASE_URL || '').trim()) {
  if (!process.env.SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    process.env.SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
  }
  if (!process.env.SUPABASE_ANON_KEY && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    process.env.SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  }
  if (!process.env.FILES_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_URL) {
    process.env.FILES_SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
  }
  if (!process.env.FILES_SUPABASE_ANON_KEY && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    process.env.FILES_SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  }
}
