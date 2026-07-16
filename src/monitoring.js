import cron from 'node-cron';
import { config } from './config.js';
import { readStore } from './store.js';
import { createAlert, getLastSync, getResponsibleUser, readMonitoring, recordSyncRun } from './monitoring-store.js';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const GRACE_MINUTES = 20;

function getCronHours(expression) {
  if (!cron.validate(expression)) return [];

  const parts = expression.trim().split(/\s+/);
  if (parts.length < 5) return [];

  const hourPart = parts[1];
  if (hourPart.startsWith('*/')) {
    const step = Number.parseInt(hourPart.slice(2), 10);
    if (!Number.isFinite(step) || step <= 0) return [];
    return Array.from({ length: Math.ceil(24 / step) }, (_, index) => index * step);
  }

  if (/^\d+$/.test(hourPart)) {
    return [Number.parseInt(hourPart, 10)];
  }

  return [];
}

function getLatestExpectedRun(before = new Date()) {
  const hours = getCronHours(config.scrapeCron);
  if (!hours.length) return null;

  const candidate = new Date(before);
  candidate.setMinutes(0, 0, 0);

  for (let offset = 0; offset < 48; offset += 1) {
    const probe = new Date(candidate.getTime() - offset * 3600000);
    if (hours.includes(probe.getHours()) && probe <= before) {
      return probe;
    }
  }

  return null;
}

export async function checkMissedScrape() {
  const store = await readStore();
  if (store.schedulePaused) return null;

  const expectedAt = getLatestExpectedRun();
  if (!expectedAt) return null;

  const graceDeadline = new Date(expectedAt.getTime() + GRACE_MINUTES * 60000);
  if (new Date() < graceDeadline) return null;

  const lastSync = await getLastSync();
  const lastRunAt = lastSync?.startedAt ? new Date(lastSync.startedAt) : null;

  if (lastRunAt && lastRunAt >= expectedAt) {
    return null;
  }

  const user = await getResponsibleUser();
  return createAlert({
    type: 'sync',
    userId: user?.id,
    title: 'Zmeškaný scraping',
    body: `V plánovanom čase (${expectedAt.toLocaleString('sk-SK')}) nebežal scraping pre ${user?.name} (${user?.tenant}).`,
  });
}

export async function buildUserMonitoringRows(systemStatus) {
  const { users, alerts, syncRuns } = await readMonitoring();

  return users.map((user) => {
    const userAlerts = alerts.filter((alert) => alert.userId === user.id && !alert.read);
    const lastRun = syncRuns.find((run) => run.userId === user.id) || syncRuns[0] || null;

    let monitoringStatus = 'ok';
    if (userAlerts.some((alert) => alert.title.includes('Výpadok') || alert.title.includes('Zmeškaný'))) {
      monitoringStatus = 'error';
    } else if (userAlerts.length > 0) {
      monitoringStatus = 'warning';
    } else if (!user.active) {
      monitoringStatus = 'idle';
    } else if (systemStatus.schedulePaused) {
      monitoringStatus = 'paused';
    }

    return {
      ...user,
      initials: user.name
        .trim()
        .split(/\s+/)
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
      monitoring: {
        status: monitoringStatus,
        lastSync: lastRun?.startedAt || systemStatus.lastScrape,
        lastSyncRelative: lastRun?.startedAt
          ? new Date(lastRun.startedAt).toLocaleString('sk-SK')
          : '—',
        leadsAdded: lastRun?.leadsAdded ?? systemStatus.listingCount,
        schedulePaused: systemStatus.schedulePaused,
        alertCount: userAlerts.length,
        pipelineOk: monitoringStatus === 'ok',
      },
    };
  });
}

export function startMonitoringLoop() {
  (async () => {
    try {
      const store = await readStore();
      const monitoring = await readMonitoring();

      if (!monitoring.syncRuns.length && store.lastScrape) {
        const listings = store.listings || [];
        await recordSyncRun({
          trigger: 'imported',
          status: store.lastError ? 'error' : 'ok',
          leadsAdded: listings.length,
          durationMs: 0,
          error: store.lastError,
          sources: ['fb_mp'],
        });
      }

      await checkMissedScrape();
    } catch (error) {
      console.warn('Monitoring loop: DB nie je pripravená —', error.message);
    }
  })();

  setInterval(() => {
    checkMissedScrape().catch(() => {});
  }, CHECK_INTERVAL_MS);
}

export async function getDashboardPayload(systemStatus, sources) {
  const monitoring = await readMonitoring();
  const users = await buildUserMonitoringRows(systemStatus);
  const unreadAlerts = monitoring.alerts.filter((alert) => !alert.read);

  return {
    overview: {
      activeUsers: users.filter((user) => user.active).length,
      totalUsers: users.length,
      unreadAlerts: unreadAlerts.length,
      lastSync: monitoring.syncRuns[0] || null,
      pipelineStatus: unreadAlerts.some((alert) => alert.title.includes('Výpadok') || alert.title.includes('Zmeškaný'))
        ? 'error'
        : unreadAlerts.length
          ? 'warning'
          : systemStatus.schedulePaused
            ? 'paused'
            : 'ok',
      schedule: config.scrapeCron,
      schedulePaused: systemStatus.schedulePaused,
      isScraping: systemStatus.isScraping,
    },
    users,
    alerts: monitoring.alerts.slice(0, 50),
    syncRuns: monitoring.syncRuns.slice(0, 20),
    activity: monitoring.activity.slice(0, 20),
    sources,
  };
}
