import { pgQuery } from './pg.js';

export async function checkTablesReady() {
  try {
    await pgQuery('SELECT id FROM app_meta LIMIT 1');
    return true;
  } catch {
    return false;
  }
}

export async function getAppMeta() {
  const { rows } = await pgQuery('SELECT * FROM app_meta WHERE id = 1');
  if (rows[0]) return rows[0];

  const { rows: created } = await pgQuery(
    'INSERT INTO app_meta (id) VALUES (1) RETURNING *',
  );
  return created[0];
}

export async function updateAppMeta(patch) {
  const keys = Object.keys(patch);
  const values = Object.values(patch);
  const assignments = keys.map((key, index) => `${key} = $${index + 1}`).join(', ');

  const { rows } = await pgQuery(
    `UPDATE app_meta SET ${assignments}, updated_at = now() WHERE id = 1 RETURNING *`,
    values,
  );

  return rows[0];
}

export async function fetchAllLeads() {
  const { rows } = await pgQuery(
    'SELECT data FROM leads ORDER BY posted_at DESC NULLS LAST',
  );
  return rows.map((row) => row.data);
}

export async function upsertLeads(leads) {
  if (!leads.length) return;

  for (const lead of leads) {
    await pgQuery(
      `INSERT INTO leads (id, source, data, posted_at, updated_at)
       VALUES ($1, $2, $3::jsonb, $4, now())
       ON CONFLICT (id) DO UPDATE SET
         source = EXCLUDED.source,
         data = EXCLUDED.data,
         posted_at = EXCLUDED.posted_at,
         updated_at = now()`,
      [
        String(lead.id),
        lead.source || 'fb_mp',
        JSON.stringify(lead),
        lead.postedAt || lead.scrapedAt || new Date().toISOString(),
      ],
    );
  }
}

export async function fetchFacebookGroups() {
  const { rows } = await pgQuery(
    'SELECT * FROM facebook_groups ORDER BY added_at ASC',
  );

  return rows.map((row) => ({
    id: row.id,
    url: row.url,
    name: row.name,
    addedAt: row.added_at,
  }));
}

export async function insertFacebookGroup(group) {
  await pgQuery(
    'INSERT INTO facebook_groups (id, url, name, added_at) VALUES ($1, $2, $3, $4)',
    [group.id, group.url, group.name, group.addedAt],
  );
}

export async function deleteFacebookGroup(id) {
  await pgQuery('DELETE FROM facebook_groups WHERE id = $1', [id]);
}

export async function updateFacebookGroupNamesInDb(groupNamesById) {
  for (const [id, name] of Object.entries(groupNamesById)) {
    await pgQuery('UPDATE facebook_groups SET name = $1 WHERE id = $2', [name, id]);
  }
}

export async function fetchMonitoringUsers() {
  const { rows } = await pgQuery('SELECT data FROM monitoring_users');
  return rows.map((row) => row.data);
}

export async function upsertMonitoringUsers(users) {
  if (!users.length) return;

  for (const user of users) {
    await pgQuery(
      `INSERT INTO monitoring_users (id, data) VALUES ($1, $2::jsonb)
       ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data`,
      [user.id, JSON.stringify(user)],
    );
  }
}

export async function insertSyncRun(run) {
  await pgQuery(
    'INSERT INTO sync_runs (id, data, started_at) VALUES ($1, $2::jsonb, $3)',
    [run.id, JSON.stringify(run), run.startedAt],
  );
}

export async function fetchSyncRuns(limit = 100) {
  const { rows } = await pgQuery(
    'SELECT data FROM sync_runs ORDER BY started_at DESC LIMIT $1',
    [limit],
  );
  return rows.map((row) => row.data);
}

export async function insertAlert(alert) {
  await pgQuery(
    'INSERT INTO alerts (id, data, created_at, read) VALUES ($1, $2::jsonb, $3, $4)',
    [alert.id, JSON.stringify(alert), alert.createdAt, alert.read],
  );
}

export async function fetchAlerts(limit = 200) {
  const { rows } = await pgQuery(
    'SELECT data, read FROM alerts ORDER BY created_at DESC LIMIT $1',
    [limit],
  );
  return rows.map((row) => ({ ...row.data, read: row.read }));
}

export async function updateAlertRead(alertId) {
  const { rows } = await pgQuery('SELECT data FROM alerts WHERE id = $1', [alertId]);
  if (!rows[0]) return null;

  const updated = { ...rows[0].data, read: true };
  await pgQuery(
    'UPDATE alerts SET data = $1::jsonb, read = true WHERE id = $2',
    [JSON.stringify(updated), alertId],
  );
  return updated;
}

export async function insertActivity(item) {
  await pgQuery(
    'INSERT INTO activity (id, data, created_at) VALUES ($1, $2::jsonb, $3)',
    [item.id, JSON.stringify(item), item.createdAt],
  );
}

export async function fetchActivity(limit = 50) {
  const { rows } = await pgQuery(
    'SELECT data FROM activity ORDER BY created_at DESC LIMIT $1',
    [limit],
  );
  return rows.map((row) => row.data);
}

export async function trimSyncRuns(max = 100) {
  const { rows } = await pgQuery(
    'SELECT id FROM sync_runs ORDER BY started_at DESC OFFSET $1',
    [max],
  );
  if (!rows.length) return;

  const ids = rows.map((row) => row.id);
  await pgQuery('DELETE FROM sync_runs WHERE id = ANY($1::text[])', [ids]);
}

export async function trimAlerts(max = 200) {
  const { rows } = await pgQuery(
    'SELECT id FROM alerts ORDER BY created_at DESC OFFSET $1',
    [max],
  );
  if (!rows.length) return;

  const ids = rows.map((row) => row.id);
  await pgQuery('DELETE FROM alerts WHERE id = ANY($1::text[])', [ids]);
}

export async function trimActivity(max = 50) {
  const { rows } = await pgQuery(
    'SELECT id FROM activity ORDER BY created_at DESC OFFSET $1',
    [max],
  );
  if (!rows.length) return;

  const ids = rows.map((row) => row.id);
  await pgQuery('DELETE FROM activity WHERE id = ANY($1::text[])', [ids]);
}

export async function checkPgHealth() {
  try {
    const { rows } = await pgQuery('SELECT current_database() AS db, now() AS ts');
    return {
      ok: true,
      database: rows[0]?.db,
      backend: 'gcp-cloud-sql',
    };
  } catch (error) {
    return {
      ok: false,
      backend: 'gcp-cloud-sql',
      reason: error.message,
    };
  }
}
