-- Spusti v Supabase SQL Editor alebo: npm run db:setup

CREATE TABLE IF NOT EXISTS app_meta (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  last_scrape timestamptz,
  last_error text,
  schedule_paused boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO app_meta (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS leads (
  id text PRIMARY KEY,
  source text NOT NULL,
  data jsonb NOT NULL,
  posted_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS leads_source_idx ON leads (source);
CREATE INDEX IF NOT EXISTS leads_posted_at_idx ON leads (posted_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS facebook_groups (
  id text PRIMARY KEY,
  url text NOT NULL UNIQUE,
  name text,
  added_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS monitoring_users (
  id text PRIMARY KEY,
  data jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_runs (
  id text PRIMARY KEY,
  data jsonb NOT NULL,
  started_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sync_runs_started_at_idx ON sync_runs (started_at DESC);

CREATE TABLE IF NOT EXISTS alerts (
  id text PRIMARY KEY,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL,
  read boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS alerts_created_at_idx ON alerts (created_at DESC);

CREATE TABLE IF NOT EXISTS activity (
  id text PRIMARY KEY,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS activity_created_at_idx ON activity (created_at DESC);

ALTER TABLE app_meta ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE facebook_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE monitoring_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "anon_all_app_meta" ON app_meta;
DROP POLICY IF EXISTS "anon_all_leads" ON leads;
DROP POLICY IF EXISTS "anon_all_facebook_groups" ON facebook_groups;
DROP POLICY IF EXISTS "anon_all_monitoring_users" ON monitoring_users;
DROP POLICY IF EXISTS "anon_all_sync_runs" ON sync_runs;
DROP POLICY IF EXISTS "anon_all_alerts" ON alerts;
DROP POLICY IF EXISTS "anon_all_activity" ON activity;

CREATE POLICY "anon_all_app_meta" ON app_meta FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_leads" ON leads FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_facebook_groups" ON facebook_groups FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_monitoring_users" ON monitoring_users FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_sync_runs" ON sync_runs FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_alerts" ON alerts FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "anon_all_activity" ON activity FOR ALL TO anon USING (true) WITH CHECK (true);
