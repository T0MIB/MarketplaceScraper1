import fs from 'fs';
import path from 'path';
import { relativeTime } from './lead-format.js';

const DATA_DIR = path.join(process.cwd(), 'data');
const MONITORING_FILE = path.join(DATA_DIR, 'monitoring.json');

const DEFAULT_MONITORING = {
  users: [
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
  ],
  syncRuns: [],
  alerts: [],
  activity: [],
};

function ensureMonitoringFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (!fs.existsSync(MONITORING_FILE)) {
    fs.writeFileSync(MONITORING_FILE, JSON.stringify(DEFAULT_MONITORING, null, 2));
  }
}

export function readMonitoring() {
  ensureMonitoringFile();
  const data = JSON.parse(fs.readFileSync(MONITORING_FILE, 'utf8'));
  return {
    users: data.users || DEFAULT_MONITORING.users,
    syncRuns: data.syncRuns || [],
    alerts: data.alerts || [],
    activity: data.activity || [],
  };
}

export function writeMonitoring(data) {
  ensureMonitoringFile();
  fs.writeFileSync(MONITORING_FILE, JSON.stringify(data, null, 2));
}

export function getUsers() {
  return readMonitoring().users;
}

export function getResponsibleUser(tenant = null) {
  const users = getUsers().filter((user) => user.active);
  if (tenant) {
    const tenantOwner = users.find(
      (user) => user.tenant === tenant && user.responsibleForScraping,
    );
    if (tenantOwner) return tenantOwner;
  }

  return users.find((user) => user.responsibleForScraping) || users[0] || null;
}

export function recordSyncRun({
  trigger,
  status,
  leadsAdded,
  durationMs,
  error = null,
  userId = null,
  sources = ['fb_mp'],
}) {
  const data = readMonitoring();
  const user = userId
    ? data.users.find((item) => item.id === userId)
    : getResponsibleUser();

  const run = {
    id: `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId: user?.id || null,
    userName: user?.name || 'Systém',
    tenant: user?.tenant || '—',
    trigger,
    status,
    leadsAdded,
    durationMs,
    error,
    sources,
    startedAt: new Date().toISOString(),
  };

  data.syncRuns = [run, ...data.syncRuns].slice(0, 100);
  data.activity = [
    {
      id: `act_${Date.now()}`,
      actor: `${sources.join(' + ')} sync`,
      text: status === 'ok'
        ? `Pridaných ${leadsAdded} nových leadov pre ${user?.name || 'systém'}`
        : `Sync zlyhal pre ${user?.name || 'systém'}: ${error || 'neznáma chyba'}`,
      when: relativeTime(run.startedAt),
      createdAt: run.startedAt,
      dot: status === 'ok' ? 'accent' : 'muted',
    },
    ...data.activity,
  ].slice(0, 50);

  writeMonitoring(data);
  return run;
}

export function createAlert({ type, userId, title, body }) {
  const data = readMonitoring();
  const user = data.users.find((item) => item.id === userId) || getResponsibleUser();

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

  data.alerts = [alert, ...data.alerts].slice(0, 200);
  writeMonitoring(data);
  return alert;
}

export function markAlertRead(alertId) {
  const data = readMonitoring();
  data.alerts = data.alerts.map((alert) =>
    alert.id === alertId ? { ...alert, read: true } : alert,
  );
  writeMonitoring(data);
  return data.alerts.find((alert) => alert.id === alertId);
}

export function getUnreadAlertCount() {
  return readMonitoring().alerts.filter((alert) => !alert.read).length;
}

export function evaluateScrapeResult({ ok, count, error, trigger, durationMs, sources }) {
  const user = getResponsibleUser();
  const status = ok ? 'ok' : 'error';

  const run = recordSyncRun({
    trigger,
    status,
    leadsAdded: count,
    durationMs,
    error,
    userId: user?.id,
    sources,
  });

  if (!ok) {
    createAlert({
      type: 'sync',
      userId: user?.id,
      title: 'Výpadok scrapingu',
      body: `Scraping zlyhal pre používateľa ${user?.name} (${user?.tenant}): ${error || 'neznáma chyba'}`,
    });
    return run;
  }

  if (count === 0) {
    createAlert({
      type: 'sync',
      userId: user?.id,
      title: 'Scraping bez leadov',
      body: `Scraping pre ${user?.name} (${user?.tenant}) skončil s 0 leadmi.`,
    });
  }

  return run;
}

export function getLastSuccessfulSync() {
  return readMonitoring().syncRuns.find((run) => run.status === 'ok') || null;
}

export function getLastSync() {
  return readMonitoring().syncRuns[0] || null;
}
