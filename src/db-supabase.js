import { getSupabase, isDbConfigured as isSupabaseConfigured } from './supabase.js';

export function requireDb() {
  const client = getSupabase();
  if (!client) {
    throw new Error('Supabase nie je nakonfigurovaný (SUPABASE_URL + SUPABASE_ANON_KEY)');
  }
  return client;
}

export async function checkTablesReady() {
  if (!isSupabaseConfigured()) return false;

  try {
    const sb = requireDb();
    const { error } = await sb.from('app_meta').select('id').limit(1);
    return !error;
  } catch {
    return false;
  }
}

export async function getAppMeta() {
  const sb = requireDb();
  const { data, error } = await sb.from('app_meta').select('*').eq('id', 1).maybeSingle();
  if (error) throw new Error(error.message);

  if (!data) {
    const { data: created, error: insertError } = await sb
      .from('app_meta')
      .insert({ id: 1 })
      .select('*')
      .single();
    if (insertError) throw new Error(insertError.message);
    return created;
  }

  return data;
}

export async function updateAppMeta(patch) {
  const sb = requireDb();
  const { data, error } = await sb
    .from('app_meta')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', 1)
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function fetchAllLeads() {
  const sb = requireDb();
  const { data, error } = await sb
    .from('leads')
    .select('data')
    .order('posted_at', { ascending: false, nullsFirst: false });

  if (error) throw new Error(error.message);
  return (data || []).map((row) => row.data);
}

export async function upsertLeads(leads) {
  if (!leads.length) return;

  const sb = requireDb();
  const rows = leads.map((lead) => ({
    id: String(lead.id),
    source: lead.source || 'fb_mp',
    data: lead,
    posted_at: lead.postedAt || lead.scrapedAt || new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }));

  const { error } = await sb.from('leads').upsert(rows, { onConflict: 'id' });
  if (error) throw new Error(error.message);
}

export async function fetchFacebookGroups() {
  const sb = requireDb();
  const { data, error } = await sb
    .from('facebook_groups')
    .select('*')
    .order('added_at', { ascending: true });

  if (error) throw new Error(error.message);
  return (data || []).map((row) => ({
    id: row.id,
    url: row.url,
    name: row.name,
    addedAt: row.added_at,
  }));
}

export async function insertFacebookGroup(group) {
  const sb = requireDb();
  const { error } = await sb.from('facebook_groups').insert({
    id: group.id,
    url: group.url,
    name: group.name,
    added_at: group.addedAt,
  });
  if (error) throw new Error(error.message);
}

export async function deleteFacebookGroup(id) {
  const sb = requireDb();
  const { error } = await sb.from('facebook_groups').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function updateFacebookGroupNamesInDb(groupNamesById) {
  const sb = requireDb();
  const updates = Object.entries(groupNamesById);

  for (const [id, name] of updates) {
    const { error } = await sb.from('facebook_groups').update({ name }).eq('id', id);
    if (error) throw new Error(error.message);
  }
}

export async function fetchMonitoringUsers() {
  const sb = requireDb();
  const { data, error } = await sb.from('monitoring_users').select('data');
  if (error) throw new Error(error.message);
  return (data || []).map((row) => row.data);
}

export async function upsertMonitoringUsers(users) {
  if (!users.length) return;
  const sb = requireDb();
  const rows = users.map((user) => ({ id: user.id, data: user }));
  const { error } = await sb.from('monitoring_users').upsert(rows, { onConflict: 'id' });
  if (error) throw new Error(error.message);
}

export async function insertSyncRun(run) {
  const sb = requireDb();
  const { error } = await sb.from('sync_runs').insert({
    id: run.id,
    data: run,
    started_at: run.startedAt,
  });
  if (error) throw new Error(error.message);
}

export async function fetchSyncRuns(limit = 100) {
  const sb = requireDb();
  const { data, error } = await sb
    .from('sync_runs')
    .select('data')
    .order('started_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data || []).map((row) => row.data);
}

export async function insertAlert(alert) {
  const sb = requireDb();
  const { error } = await sb.from('alerts').insert({
    id: alert.id,
    data: alert,
    created_at: alert.createdAt,
    read: alert.read,
  });
  if (error) throw new Error(error.message);
}

export async function fetchAlerts(limit = 200) {
  const sb = requireDb();
  const { data, error } = await sb
    .from('alerts')
    .select('data, read')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data || []).map((row) => ({ ...row.data, read: row.read }));
}

export async function updateAlertRead(alertId) {
  const sb = requireDb();
  const { data: existing, error: fetchError } = await sb
    .from('alerts')
    .select('data')
    .eq('id', alertId)
    .maybeSingle();

  if (fetchError) throw new Error(fetchError.message);
  if (!existing) return null;

  const updated = { ...existing.data, read: true };
  const { error } = await sb
    .from('alerts')
    .update({ data: updated, read: true })
    .eq('id', alertId);

  if (error) throw new Error(error.message);
  return updated;
}

export async function insertActivity(item) {
  const sb = requireDb();
  const { error } = await sb.from('activity').insert({
    id: item.id,
    data: item,
    created_at: item.createdAt,
  });
  if (error) throw new Error(error.message);
}

export async function fetchActivity(limit = 50) {
  const sb = requireDb();
  const { data, error } = await sb
    .from('activity')
    .select('data')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw new Error(error.message);
  return (data || []).map((row) => row.data);
}

export async function trimSyncRuns(max = 100) {
  const runs = await fetchSyncRuns(max + 1);
  if (runs.length <= max) return;

  const sb = requireDb();
  const toDelete = runs.slice(max).map((run) => run.id);
  const { error } = await sb.from('sync_runs').delete().in('id', toDelete);
  if (error) throw new Error(error.message);
}

export async function trimAlerts(max = 200) {
  const alerts = await fetchAlerts(max + 1);
  if (alerts.length <= max) return;

  const sb = requireDb();
  const toDelete = alerts.slice(max).map((alert) => alert.id);
  const { error } = await sb.from('alerts').delete().in('id', toDelete);
  if (error) throw new Error(error.message);
}

export async function trimActivity(max = 50) {
  const items = await fetchActivity(max + 1);
  if (items.length <= max) return;

  const sb = requireDb();
  const toDelete = items.slice(max).map((item) => item.id);
  const { error } = await sb.from('activity').delete().in('id', toDelete);
  if (error) throw new Error(error.message);
}
