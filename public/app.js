const scrapeBtn = document.getElementById('scrapeBtn');
const scrapeMarketplaceBtn = document.getElementById('scrapeMarketplaceBtn');
const statusScrapeMarketplaceBtn = document.getElementById('statusScrapeMarketplaceBtn');
const pauseBtn = document.getElementById('pauseBtn');
const exportBtn = document.getElementById('exportBtn');
const newLeadBtn = document.getElementById('newLeadBtn');
const statusBar = document.getElementById('statusBar');
const statusText = document.getElementById('statusText');
const tableBody = document.getElementById('tableBody');
const cardsView = document.getElementById('cardsView');
const tableView = document.getElementById('tableView');
const mapView = document.getElementById('mapView');
const searchInput = document.getElementById('searchInput');
const periodSelect = document.getElementById('periodSelect');
const statusTabs = document.getElementById('statusTabs');
const sourceChips = document.getElementById('sourceChips');
const viewToggle = document.getElementById('viewToggle');
const manageGroupsBtn = document.getElementById('manageGroupsBtn');
const groupsModal = document.getElementById('groupsModal');
const groupForm = document.getElementById('groupForm');
const groupUrlInput = document.getElementById('groupUrlInput');
const groupFormError = document.getElementById('groupFormError');
const groupList = document.getElementById('groupList');

let allListings = [];
let facebookGroups = [];

const uiState = {
  activeTab: 'all',
  activeSources: new Set(['fb-marketplace']),
  period: 'all',
  view: 'table',
  search: '',
};

function formatDate(value) {
  if (!value) return 'Neuvedené';
  return new Date(value).toLocaleString('sk-SK');
}

function formatRelativeTime(value) {
  if (!value) return '—';

  const date = new Date(value);
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'práve teraz';
  if (diffMin < 60) return `pred ${diffMin} min`;
  if (diffHours < 24) return `pred ${diffHours} h`;
  if (diffDays === 1) return 'včera';
  if (diffDays < 7) return `pred ${diffDays} dňami`;
  return formatDate(value);
}

function kindLabel(kind) {
  if (kind === 'rent') return { key: 'rent', label: 'PRONÁJOM' };
  if (kind === 'demand_buy' || kind === 'demand_rent') return { key: 'inquiry', label: 'POPTÁVKA' };
  return { key: 'sale', label: 'PREDAJ' };
}

function statusLabel(status) {
  const map = {
    new: 'Nový',
    waiting: 'Čaká',
    rk: 'RK',
    scheduled: 'Domluv. hovor',
    responded: 'Odpovedalo',
    callback: 'Callback',
    none: '—',
  };
  return map[status] || 'Nový';
}

function rkLabel(rk) {
  const map = {
    ok: 'OK',
    waiting: 'Čaká',
    rk: 'RK',
    contested: 'Sporné',
  };
  return map[rk] || 'Čaká';
}

function getSellerLine(listing) {
  const person = listing.person || 'Neznámy';
  const role = listing.role || 'neznáme';
  return `${person} · ${role}`;
}

function renderSourceIcon(listing) {
  if (listing.source === 'fb') {
    return '<span class="source-icon group" title="FB skupiny">sk</span>';
  }
  if (listing.source === 'fb_mp') {
    return '<span class="source-icon fb" title="FB Marketplace">f</span>';
  }
  return '<span class="source-icon web" title="Zdroj">@</span>';
}

function renderContact(listing) {
  const phone = listing.phone;

  if (phone) {
    return `<a class="contact-link phone-link" href="tel:${escapeHtml(phone.replace(/\s/g, ''))}">${escapeHtml(phone)}</a>`;
  }

  const messengerUrl = listing.messengerUrl || listing.profileUrl;
  if (messengerUrl) {
    return `<a class="contact-link messenger-link" href="${escapeHtml(messengerUrl)}" target="_blank" rel="noopener">Messenger →</a>`;
  }

  return '<span class="contact-empty">—</span>';
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderTableRow(listing) {
  const type = kindLabel(listing.kind);

  return `
    <tr>
      <td>
        <div class="lead-cell">
          <span class="type-badge ${type.key}">${type.label}</span>
          <div class="lead-info">
            <h3>${escapeHtml(listing.title)}</h3>
            <p>${escapeHtml(getSellerLine(listing))}</p>
          </div>
        </div>
      </td>
      <td class="phone-cell">${renderContact(listing)}</td>
      <td>
        ${renderSourceIcon(listing)}
      </td>
      <td class="price-cell">${escapeHtml(listing.price || '—')}</td>
      <td>
        <span class="status-pill">
          <span class="status-dot new"></span>
          ${escapeHtml(statusLabel(listing.status))}
        </span>
      </td>
      <td>
        <span class="rk-pill">
          <span class="status-dot wait"></span>
          ${escapeHtml(rkLabel(listing.rk))}
        </span>
      </td>
      <td class="time-cell">${escapeHtml(listing.addedAt || '—')}</td>
      <td>
        <a class="open-link" href="${escapeHtml(listing.listingUrl)}" target="_blank" rel="noopener">Otvoriť →</a>
      </td>
    </tr>
  `;
}

function renderCard(listing) {
  const type = kindLabel(listing.kind);

  return `
    <article class="lead-card">
      <span class="type-badge ${type.key}">${type.label}</span>
      <h3>${escapeHtml(listing.title)}</h3>
      <p>${escapeHtml(getSellerLine(listing))}</p>
      <div class="meta">
        <span class="price">${escapeHtml(listing.price || '—')}</span>
        <span class="contact-meta">${renderContact(listing)}</span>
        <span>${escapeHtml(listing.addedAt || '—')}</span>
      </div>
      <a class="open-link" href="${escapeHtml(listing.listingUrl)}" target="_blank" rel="noopener">Otvoriť →</a>
    </article>
  `;
}

function updateTabCounts(listings) {
  document.querySelectorAll('[data-count]').forEach((el) => {
    const key = el.dataset.count;
    if (key === 'all') {
      el.textContent = listings.length;
      return;
    }
    if (key === 'new') {
      el.textContent = listings.length;
      return;
    }
    el.textContent = '0';
  });
}

function renderListings(listings) {
  updateTabCounts(listings);

  if (!listings.length) {
    tableBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="8">
          Zatiaľ žiadne leady. Pridajte Facebook skupiny a spustite sync, alebo počkajte na automatický beh.
        </td>
      </tr>
    `;
    cardsView.innerHTML = `
      <div class="placeholder-view" style="grid-column: 1 / -1">
        Zatiaľ žiadne leady. Pridajte Facebook skupiny a spustite sync, alebo počkajte na automatický beh.
      </div>
    `;
    return;
  }

  tableBody.innerHTML = listings.map(renderTableRow).join('');
  cardsView.innerHTML = listings.map(renderCard).join('');
}

function setView(view) {
  uiState.view = view;
  viewToggle.querySelectorAll('.view-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });

  tableView.classList.toggle('hidden', view !== 'table');
  cardsView.classList.toggle('hidden', view !== 'cards');
  mapView.classList.toggle('hidden', view !== 'map');
}

function bindFilterControls() {
  statusTabs.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      statusTabs.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      uiState.activeTab = tab.dataset.tab;
    });
  });

  sourceChips.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const source = chip.dataset.source;
      if (uiState.activeSources.has(source)) {
        uiState.activeSources.delete(source);
        chip.classList.remove('active');
      } else {
        uiState.activeSources.add(source);
        chip.classList.add('active');
      }
    });
  });

  periodSelect.addEventListener('change', () => {
    uiState.period = periodSelect.value;
  });

  searchInput.addEventListener('input', () => {
    uiState.search = searchInput.value;
  });

  viewToggle.querySelectorAll('.view-btn').forEach((btn) => {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  });

  exportBtn.addEventListener('click', () => {
    statusText.textContent = 'Export CSV bude dostupný čoskoro.';
  });

  newLeadBtn.addEventListener('click', () => {
    statusText.textContent = 'Pridanie nového leadu bude dostupné čoskoro.';
  });

  manageGroupsBtn.addEventListener('click', openGroupsModal);
  groupsModal.querySelectorAll('[data-close-modal]').forEach((el) => {
    el.addEventListener('click', closeGroupsModal);
  });
  groupForm.addEventListener('submit', handleAddGroup);
}

function openGroupsModal() {
  groupsModal.classList.remove('hidden');
  groupsModal.setAttribute('aria-hidden', 'false');
  groupUrlInput.focus();
}

function closeGroupsModal() {
  groupsModal.classList.add('hidden');
  groupsModal.setAttribute('aria-hidden', 'true');
  groupFormError.classList.add('hidden');
  groupFormError.textContent = '';
  groupForm.reset();
}

function renderGroupList() {
  if (!facebookGroups.length) {
    groupList.innerHTML = '<li class="group-empty">Zatiaľ nemáte pridané žiadne skupiny.</li>';
    return;
  }

  groupList.innerHTML = facebookGroups
    .map(
      (group) => `
        <li class="group-item">
          <div class="group-item-info">
            <strong>${escapeHtml(group.name || group.id)}</strong>
            <a href="${escapeHtml(group.url)}" target="_blank" rel="noopener">${escapeHtml(group.url)}</a>
          </div>
          <button type="button" class="group-remove" data-group-id="${escapeHtml(group.id)}">Odstrániť</button>
        </li>
      `,
    )
    .join('');

  groupList.querySelectorAll('.group-remove').forEach((button) => {
    button.addEventListener('click', () => removeGroup(button.dataset.groupId));
  });
}

async function loadGroups() {
  const response = await fetch('/api/groups');
  const data = await response.json();
  facebookGroups = data.groups || [];
  renderGroupList();
}

async function handleAddGroup(event) {
  event.preventDefault();
  groupFormError.classList.add('hidden');
  groupFormError.textContent = '';

  const url = groupUrlInput.value.trim();
  if (!url) return;

  try {
    const response = await fetch('/api/groups', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const result = await response.json();

    if (!result.ok) {
      groupFormError.textContent = result.message;
      groupFormError.classList.remove('hidden');
      return;
    }

    groupForm.reset();
    await loadGroups();
    await loadStatus();
  } catch (error) {
    groupFormError.textContent = error.message;
    groupFormError.classList.remove('hidden');
  }
}

async function removeGroup(id) {
  try {
    const response = await fetch(`/api/groups/${encodeURIComponent(id)}`, { method: 'DELETE' });
    const result = await response.json();

    if (!result.ok) {
      statusText.textContent = result.message;
      statusBar.classList.add('error');
      return;
    }

    await loadGroups();
    await loadStatus();
  } catch (error) {
    statusText.textContent = error.message;
    statusBar.classList.add('error');
  }
}

function setScrapeButtonsDisabled(disabled) {
  scrapeBtn.disabled = disabled;
  scrapeMarketplaceBtn.disabled = disabled;
  statusScrapeMarketplaceBtn.disabled = disabled;
}

async function loadStatus() {
  const response = await fetch('/api/status');
  const status = await response.json();

  if (!response.ok || status.ok === false) {
    statusBar.classList.add('error');
    statusText.textContent = status.message
      || 'Server nevrátil stav. Skontroluj, či je nastavená databáza (npm run db:setup).';
    setScrapeButtonsDisabled(true);
    return;
  }

  const parts = [
    `Posledný sync: ${formatDate(status.lastScrape)}`,
    `Leadov: ${status.listingCount}`,
    `Skupín: ${status.groupCount ?? 0}`,
    status.schedulePaused
      ? 'Auto-refresh: pozastavený'
      : `Auto-refresh: každé 2 hodiny`,
  ];

  pauseBtn.textContent = status.schedulePaused
    ? 'Obnoviť auto-refresh'
    : 'Pozastaviť auto-refresh';
  pauseBtn.classList.toggle('active', status.schedulePaused);

  if (!status.hasApiKey) {
    parts.push('Chýba BRIGHTDATA_API_KEY v .env');
  }

  if (status.lastError) {
    parts.push(`Chyba: ${status.lastError}`);
    statusBar.classList.add('error');
  } else {
    statusBar.classList.remove('error');
  }

  if (status.isScraping) {
    setScrapeButtonsDisabled(true);
    parts.push('Scraping prebieha…');
  } else {
    setScrapeButtonsDisabled(false);
  }

  statusText.textContent = parts.join(' · ');
}

async function loadListings() {
  const response = await fetch('/api/listings');
  const data = await response.json();

  if (!response.ok || data.ok === false) {
    allListings = [];
    renderListings([]);
    if (data.message) {
      statusBar.classList.add('error');
      statusText.textContent = data.message;
    }
    return;
  }

  allListings = data.listings || [];
  renderListings(allListings);
}

async function runScrape(endpoint = '/api/scrape', label = 'Sync') {
  setScrapeButtonsDisabled(true);
  statusText.textContent = `${label} prebieha, môže trvať 2–4 minúty…`;

  try {
    const response = await fetch(endpoint, { method: 'POST' });
    const result = await response.json();

    if (!response.ok || result.ok === false) {
      statusBar.classList.add('error');
      statusText.textContent = result.message || `Scraping zlyhal (HTTP ${response.status})`;
    } else {
      statusBar.classList.remove('error');
      statusText.textContent = result.message;
    }
  } catch (error) {
    statusBar.classList.add('error');
    statusText.textContent = error.message === 'Failed to fetch'
      ? 'Nepodarilo sa spojiť so serverom. Skontroluj, či beží npm start na porte 3001.'
      : error.message;
  }

  await loadStatus();
  await loadListings();
}

async function runMarketplaceScrape() {
  return runScrape('/api/scrape/marketplace', 'Scraping FB Marketplace');
}

async function toggleSchedulePause() {
  const response = await fetch('/api/status');
  const status = await response.json();
  const nextPaused = !status.schedulePaused;

  pauseBtn.disabled = true;

  try {
    const toggleResponse = await fetch('/api/schedule/pause', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paused: nextPaused }),
    });
    const result = await toggleResponse.json();

    if (!result.ok) {
      statusBar.classList.add('error');
      statusText.textContent = result.message;
    }
  } catch (error) {
    statusBar.classList.add('error');
    statusText.textContent = error.message;
  }

  pauseBtn.disabled = false;
  await loadStatus();
}

bindFilterControls();
scrapeBtn.addEventListener('click', () => runScrape('/api/scrape', 'Sync všetkých zdrojov'));
scrapeMarketplaceBtn.addEventListener('click', runMarketplaceScrape);
statusScrapeMarketplaceBtn.addEventListener('click', runMarketplaceScrape);
pauseBtn.addEventListener('click', toggleSchedulePause);

loadStatus();
loadListings();
loadGroups();
setInterval(loadStatus, 15000);
