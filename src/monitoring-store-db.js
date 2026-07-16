import { relativeTime } from './lead-format.js';
import {
  fetchActivity,
  fetchAlerts,
  fetchMonitoringUsers,
  fetchSyncRuns,
  insertActivity,
  insertAlert,
  insertSyncRun,
  trimActivity,
  trimAlerts,
  trimSyncRuns,
  updateAlertRead,
  upsertMonitoringUsers,
} from './db.js';

const DEFAULT_USERS = [
  {
    id: 'u-owner',
    name: 'Tomáš Novák',
    email: 'tomas@nolabrex.sk',
    role: 'Owner',
    tenant: 'NoLabrEx SK',
    active: true,
    responsibleForScraping: true,
    leadsMonth: 0,
    contacted: 0,
    responded: 0,
    deals: 0,
    joinedAt: '2026-01-15T08:00:00.000Z',
  },
  {
    id: 'u-agent-1',
    name: 'Petra Kováčová',
    email: 'petra@nolabrex.sk',
    role: 'Agent',
    tenant: 'NoLabrEx SK',
    active: true,
    responsibleForScraping: false,
    leadsMonth: 0,
    contacted: 0,
    responded: 0,
    deals: 0,
    joinedAt: '2026-02-01T09:00:00.000Z',
  },
  {
    id: 'u-agent-2',
    name: 'Martin Horváth',
    email: 'martin@nolabrex.sk',
    role: 'Agent',
    tenant: 'NoLabrEx CZ',
    active: true,
    responsibleForScraping: true,
    leadsMonth: 0,
    contacted: 0,
    responded: 0,
    deals: 0,
    joinedAt: '2026-03-10T10:00:00.000Z',
  },
];

async function ensureDefaultUsers() {
  const users = await fetchMonitoringUsers();
  if (users.length) return users;
  await upsertMonitoringUsers(DEFAULT_USERS);
  return DEFAULT_USERS;
}

export async function readMonitoring() {
  const users = await ensureDefaultUsers();
  const syncRuns = await fetchSyncRuns();
  const alerts = await fetchAlerts();
  const activity = await fetchActivity();

  return { users, syncRuns, alerts, activity };
}

export async function getUsers() {
  return ensureDefaultUsers();
}

export async function getResponsibleUser(tenant = null) {
  const users = (await getUsers()).filter((user) => user.active);
  if (tenant) {
    const tenantOwner = users.find(
      (user) => user.tenant === tenant && user.responsibleForScraping,
    );
    if (tenantOwner) return tenantOwner;
  }

  return users.find((user) => user.responsibleForScraping) || users[0] || null;
}

export async function recordSyncRun(args) {
  const data = await readMonitoring();
  const user = args.userId
    ? data.users.find((item) => item.id === args.userId)
    : await getResponsibleUser();

  const run = {
    id: `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId: user?.id || null,
    userName: user?.name || 'Systém',
    tenant: user?.tenant || '—',
    trigger: args.trigger,
    status: args.status,
    leadsAdded: args.leadsAdded,
    durationMs: args.durationMs,
    error: args.error,
    sources: args.sources,
    startedAt: new Date().toISOString(),
  };

  await insertSyncRun(run);
  await trimSyncRuns(100);

  const activityItem = {
    id: `act_${Date.now()}`,
    actor: `${args.sources.join(' + ')} sync`,
    text: args.status === 'ok'
      ? `Pridaných ${args.leadsAdded} nových leadov pre ${user?.name || 'systém'}`
      : `Sync zlyhal pre ${user?.name || 'systém'}: ${args.error || 'neznáma chyba'}`,
    when: relativeTime(run.startedAt),
    createdAt: run.startedAt,
    dot: args.status === 'ok' ? 'accent' : 'muted',
  };

  await insertActivity(activityItem);
  await trimActivity(50);

  return run;
}

export async function createAlert({ type, userId, title, body }) {
  const data = await readMonitoring();
  const user = data.users.find((item) => item.id === userId) || (await getResponsibleUser());

  const alert = {
    id: `alert_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type,
    userId: user?.id || null,
    userName: user?.name || 'Neznámy',
    tenant: user?.tenant || '—',
    title,
    body,
    read: false,
    createdAt: new Date().toISOString(),
    when: relativeTime(new Date()),
  };

  const duplicate = data.alerts.find(
    (item) =>
      !item.read
      && item.type === alert.type
      && item.userId === alert.userId
      && item.title === alert.title
      && Date.now() - new Date(item.createdAt).getTime() < 3600000,
  );

  if (duplicate) {
    return duplicate;
  }

  await insertAlert(alert);
  await trimAlerts(200);
  return alert;
}

export async function markAlertRead(alertId) {
  return updateAlertRead(alertId);
}

export async function getUnreadAlertCount() {
  const alerts = await fetchAlerts();
  return alerts.filter((alert) => !alert.read).length;
}

export async function evaluateScrapeResult(args) {
  const user = await getResponsibleUser();
  const status = args.ok ? 'ok' : 'error';

  const run = await recordSyncRun({
    trigger: args.trigger,
    status,
    leadsAdded: args.count,
    durationMs: args.durationMs,
    error: args.error,
    userId: user?.id,
    sources: args.sources,
  });

  if (!args.ok) {
    await createAlert({
      type: 'sync',
      userId: user?.id,
      title: 'Výpadok scrapingu',
      body: `Scraping zlyhal pre používateľa ${user?.name} (${user?.tenant}): ${args.error || 'neznáma chyba'}`,
    });
    return run;
  }

  if (args.count === 0) {
    await createAlert({
      type: 'sync',
      userId: user?.id,
      title: 'Scraping bez leadov',
      body: `Scraping pre ${user?.name} (${user?.tenant}) skončil s 0 leadmi.`,
    });
  }

  return run;
}

export async function getLastSuccessfulSync() {
  const syncRuns = await fetchSyncRuns();
  return syncRuns.find((run) => run.status === 'ok') || null;
}

export async function getLastSync() {
  const syncRuns = await fetchSyncRuns(1);
  return syncRuns[0] || null;
}
