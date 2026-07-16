const kpiRow = document.getElementById('kpiRow');
const usersTable = document.getElementById('usersTable');
const alertsList = document.getElementById('alertsList');
const runsList = document.getElementById('runsList');
const activityList = document.getElementById('activityList');
const sourcesList = document.getElementById('sourcesList');
const pipelineStatus = document.getElementById('pipelineStatus');
const lastSyncMeta = document.getElementById('lastSyncMeta');
const pipelineText = document.getElementById('pipelineText');
const miniKpis = document.getElementById('miniKpis');
const alertCount = document.getElementById('alertCount');
const alertsDrawer = document.getElementById('alertsDrawer');
const alertsDrawerList = document.getElementById('alertsDrawerList');

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pipelineLabel(status) {
  const map = {
    ok: 'Pipeline OK',
    warning: 'Upozornenie',
    error: 'Výpadok',
    paused: 'Pozastavené',
  };
  return map[status] || status;
}

function statusLabel(status) {
  const map = {
    ok: 'OK',
    warning: 'Upozornenie',
    error: 'Výpadok',
    paused: 'Pauza',
    idle: 'Neaktívny',
  };
  return map[status] || status;
}

function renderKpis(overview, users) {
  const totals = users.reduce(
    (acc, user) => ({
      leads: acc.leads + user.leadsMonth,
      contacted: acc.contacted + user.contacted,
      responded: acc.responded + user.responded,
      deals: acc.deals + user.deals,
    }),
    { leads: 0, contacted: 0, responded: 0, deals: 0 },
  );

  kpiRow.innerHTML = `
    <div class="kpi">
      <span class="k">Používatelia</span>
      <span class="v">${overview.activeUsers}</span>
      <span class="sp">${overview.totalUsers} celkovo</span>
    </div>
    <div class="kpi">
      <span class="k">Aktívne alerty</span>
      <span class="v">${overview.unreadAlerts}</span>
      <span class="sp">monitoring centrum</span>
    </div>
    <div class="kpi">
      <span class="k">Posledný sync</span>
      <span class="v" style="font-size:18px">${overview.lastSync ? `${overview.lastSync.leadsAdded} leadov` : '—'}</span>
      <span class="sp">${overview.lastSync?.userName || 'žiadny beh'}</span>
    </div>
    <div class="kpi">
      <span class="k">Pipeline</span>
      <span class="v" style="font-size:18px">${pipelineLabel(overview.pipelineStatus)}</span>
      <span class="sp">${overview.schedulePaused ? 'auto-refresh pozastavený' : overview.schedule}</span>
    </div>
  `;

  miniKpis.innerHTML = `
    <div class="item">
      <div class="k">Aktívni používatelia</div>
      <div class="v">${overview.activeUsers}</div>
      <div class="sp">${users.filter((user) => user.monitoring.pipelineOk).length} s OK pipeline</div>
    </div>
    <div class="item">
      <div class="k">Neprečítané alerty</div>
      <div class="v">${overview.unreadAlerts}</div>
      <div class="sp">per používateľ</div>
    </div>
    <div class="item">
      <div class="k">Scraping</div>
      <div class="v">${overview.isScraping ? 'Beží' : 'Idle'}</div>
      <div class="sp">${overview.schedulePaused ? 'pozastavený' : 'podľa cron'}</div>
    </div>
  `;
}

function renderUsers(users) {
  document.getElementById('usersMeta').textContent = `${users.length} používateľov monitorovaných`;

  if (!users.length) {
    usersTable.innerHTML = `<tr><td colspan="8" class="empty">Žiadni používatelia</td></tr>`;
    return;
  }

  usersTable.innerHTML = users
    .map((user) => `
      <tr>
        <td>
          <div class="user-cell">
            <span class="avatar">${escapeHtml(user.initials)}</span>
            <div>
              <div>${escapeHtml(user.name)}</div>
              <div style="font-size:11px;color:var(--text-faint)">${escapeHtml(user.email)}</div>
            </div>
          </div>
        </td>
        <td>${escapeHtml(user.tenant)}</td>
        <td>${escapeHtml(user.role)}</td>
        <td>
          <span class="status-badge ${user.monitoring.status}">
            <span class="dot ${user.monitoring.status === 'ok' ? 'ok' : user.monitoring.status === 'error' ? 'err' : 'warn'}"></span>
            ${escapeHtml(statusLabel(user.monitoring.status))}
          </span>
        </td>
        <td>${escapeHtml(user.monitoring.lastSyncRelative)}</td>
        <td class="num">${user.monitoring.leadsAdded}</td>
        <td class="num">${user.monitoring.alertCount}</td>
        <td>${user.active ? 'Aktívny' : 'Neaktívny'}</td>
      </tr>
    `)
    .join('');
}

function renderAlerts(alerts) {
  const unread = alerts.filter((alert) => !alert.read);
  document.getElementById('alertsMeta').textContent = `${unread.length} neprečítaných`;

  if (alertCount) {
    alertCount.textContent = String(unread.length);
    alertCount.classList.toggle('hidden', unread.length === 0);
  }

  const renderAlert = (alert) => `
    <div class="alert-item ${alert.read ? '' : 'unread'}" data-alert-id="${escapeHtml(alert.id)}">
      <div class="title">${escapeHtml(alert.title)}</div>
      <div class="body">${escapeHtml(alert.body)}</div>
      <div class="meta-row">
        <span>${escapeHtml(alert.userName)} · ${escapeHtml(alert.tenant)}</span>
        <span>${escapeHtml(alert.when || '')}</span>
      </div>
      ${alert.read ? '' : `<button type="button" class="btn btn-secondary btn-sm mark-read" data-alert-id="${escapeHtml(alert.id)}" style="margin-top:8px">Označiť prečítané</button>`}
    </div>
  `;

  if (!alerts.length) {
    alertsList.innerHTML = '<div class="empty">Žiadne alerty</div>';
    alertsDrawerList.innerHTML = '<div class="empty">Žiadne alerty</div>';
    return;
  }

  alertsList.innerHTML = unread.slice(0, 5).map(renderAlert).join('') || '<div class="empty">Všetky alerty sú prečítané</div>';
  alertsDrawerList.innerHTML = alerts.map(renderAlert).join('');

  document.querySelectorAll('.mark-read').forEach((button) => {
    button.addEventListener('click', () => markAlertRead(button.dataset.alertId));
  });
}

function renderRuns(runs) {
  document.getElementById('runsMeta').textContent = `${runs.length} posledných behov`;

  if (!runs.length) {
    runsList.innerHTML = '<div class="empty">Zatiaľ žiadne behy</div>';
    return;
  }

  runsList.innerHTML = runs
    .map((run) => `
      <div class="timeline-item ${run.status === 'ok' ? '' : 'muted'}">
        <span class="dot ${run.status === 'ok' ? 'ok' : 'err'}"></span>
        <div>
          <div class="nm">${run.status === 'ok' ? `${run.leadsAdded} nových leadov` : 'Beh zlyhal'} <span style="font-size:10px;color:var(--text-faint)">${escapeHtml(run.id)}</span></div>
          <div class="sub">${escapeHtml(run.userName)} · ${escapeHtml(run.tenant)} · ${Math.round(run.durationMs / 1000)} s</div>
        </div>
        <span class="when">${run.status === 'ok' ? 'OK' : 'CHYBA'}</span>
      </div>
    `)
    .join('');
}

function renderActivity(activity) {
  document.getElementById('activityMeta').textContent = `${activity.length} udalostí`;

  if (!activity.length) {
    activityList.innerHTML = '<div class="empty">Žiadna aktivita</div>';
    return;
  }

  activityList.innerHTML = activity
    .map((item) => `
      <div class="timeline-item ${item.dot === 'muted' ? 'muted' : ''}">
        <span class="dot ${item.dot === 'muted' ? 'warn' : 'ok'}"></span>
        <div>
          <div class="nm">${escapeHtml(item.actor)}</div>
          <div class="sub">${escapeHtml(item.text)}</div>
        </div>
        <span class="when">${escapeHtml(item.when)}</span>
      </div>
    `)
    .join('');
}

function renderSources(sources) {
  sourcesList.innerHTML = sources
    .map((source) => `
      <div class="source-row">
        <div>
          <div class="name">${escapeHtml(source.name)}</div>
          <div class="sub">
            <span class="dot ${source.active && !source.paused ? 'ok' : 'warn'}"></span>
            ${source.active && !source.paused ? 'Aktívny' : 'Pauznutý'} · ${source.count7d} / 7 dní
          </div>
        </div>
      </div>
    `)
    .join('');
}

function renderDashboard(data) {
  const { overview, users, alerts, syncRuns, activity, sources } = data;

  pipelineStatus.textContent = pipelineLabel(overview.pipelineStatus);
  pipelineStatus.className = `pipeline-pill ${overview.pipelineStatus}`;

  lastSyncMeta.textContent = overview.lastSync
    ? `Posledný beh · ${new Date(overview.lastSync.startedAt).toLocaleString('sk-SK')}`
    : 'Posledný beh · —';

  pipelineText.textContent = overview.schedulePaused
    ? 'Automatický scraping je pozastavený. Monitoring stále sleduje výpadky a stav používateľov.'
    : `Monitoring sleduje scraping podľa plánu ${overview.schedule}. Alerty sa generujú pri výpadku alebo 0 leadoch.`;

  renderKpis(overview, users);
  renderUsers(users);
  renderAlerts(alerts);
  renderRuns(syncRuns);
  renderActivity(activity);
  renderSources(sources);
}

async function loadDashboard() {
  const response = await fetch('/api/dashboard');
  const data = await response.json();
  renderDashboard(data);
}

async function markAlertRead(alertId) {
  await fetch(`/api/dashboard/alerts/${encodeURIComponent(alertId)}/read`, {
    method: 'PATCH',
  });
  await loadDashboard();
}

function openAlertsDrawer() {
  alertsDrawer.classList.remove('hidden');
  alertsDrawer.setAttribute('aria-hidden', 'false');
}

function closeAlertsDrawer() {
  alertsDrawer.classList.add('hidden');
  alertsDrawer.setAttribute('aria-hidden', 'true');
}

document.getElementById('refreshBtn').addEventListener('click', loadDashboard);
document.getElementById('openAlertsBtn').addEventListener('click', openAlertsDrawer);
document.getElementById('alertBtn').addEventListener('click', openAlertsDrawer);
alertsDrawer.querySelectorAll('[data-close-drawer]').forEach((el) => {
  el.addEventListener('click', closeAlertsDrawer);
});

loadDashboard();
setInterval(loadDashboard, 30000);
