const scrapeBtn = document.getElementById('scrapeBtn');
const pauseBtn = document.getElementById('pauseBtn');
const statusBar = document.getElementById('statusBar');
const statusText = document.getElementById('statusText');
const listingsEl = document.getElementById('listings');

function formatDate(value) {
  if (!value) return 'Neuvedené';
  return new Date(value).toLocaleString('sk-SK');
}

function renderListings(listings) {
  if (!listings.length) {
    listingsEl.innerHTML = `
      <div class="empty">
        Zatiaľ žiadne inzeráty. Kliknite na „Spustiť scraping“ alebo počkajte na automatický beh (každé 2 hodiny).
      </div>
    `;
    return;
  }

  listingsEl.innerHTML = listings
    .map((listing) => {
      const image = listing.images?.[0]
        ? `<img src="${listing.images[0]}" alt="" />`
        : '<div class="placeholder">Bez fotky</div>';

      const seller = listing.seller || {};
      const contactRows = [
        seller.name ? `<p><strong>Meno:</strong> ${seller.name}</p>` : '',
        seller.profileUrl
          ? `<p><strong>Profil:</strong> <a href="${seller.profileUrl}" target="_blank" rel="noopener">${seller.profileUrl}</a></p>`
          : '',
        seller.messengerUrl
          ? `<p><strong>Messenger:</strong> <a href="${seller.messengerUrl}" target="_blank" rel="noopener">Otvoriť chat</a></p>`
          : '',
        seller.phone ? `<p><strong>Telefón:</strong> ${seller.phone}</p>` : '',
        seller.location ? `<p><strong>Lokalita predajcu:</strong> ${seller.location}</p>` : '',
      ].join('');

      return `
        <article class="card">
          ${image}
          <div>
            <h2>${listing.title}</h2>
            <div class="meta">
              <span class="price">${listing.priceLabel}</span>
              <span>${listing.location || 'Lokalita neuvedená'}</span>
              <span>Inzerát: ${formatDate(listing.listingDate)}</span>
            </div>
            <p class="description">${listing.description || 'Bez popisu'}</p>
            <div class="contact">
              <h3>Kontakt na predajcu</h3>
              ${contactRows || '<p>Kontaktné údaje nie sú verejne dostupné.</p>'}
            </div>
            <p><a href="${listing.url}" target="_blank" rel="noopener">Otvoriť inzerát na Facebooku</a></p>
          </div>
        </article>
      `;
    })
    .join('');
}

async function loadStatus() {
  const response = await fetch('/api/status');
  const status = await response.json();

  const parts = [
    `Posledný scraping: ${formatDate(status.lastScrape)}`,
    `Inzerátov: ${status.listingCount}`,
    status.schedulePaused
      ? 'Auto-refresh: pozastavený'
      : `Auto-refresh: každé 2 hodiny (${status.schedule})`,
  ];

  pauseBtn.textContent = status.schedulePaused
    ? 'Obnoviť auto-refresh'
    : 'Pozastaviť auto-refresh';
  pauseBtn.classList.toggle('active', status.schedulePaused);

  if (!status.hasApiKey) {
    parts.push('⚠ Chýba BRIGHTDATA_API_KEY v .env');
  }

  if (status.lastError) {
    parts.push(`Chyba: ${status.lastError}`);
    statusBar.classList.add('error');
  } else {
    statusBar.classList.remove('error');
  }

  if (status.isScraping) {
    scrapeBtn.disabled = true;
    parts.push('Scraping prebieha…');
  } else {
    scrapeBtn.disabled = false;
  }

  statusText.textContent = parts.join(' · ');
}

async function loadListings() {
  const response = await fetch('/api/listings');
  const data = await response.json();
  renderListings(data.listings || []);
}

async function runScrape() {
  scrapeBtn.disabled = true;
  statusText.textContent = 'Scraping prebieha, môže trvať 2–4 minúty…';

  try {
    const response = await fetch('/api/scrape', { method: 'POST' });
    const result = await response.json();

    if (!result.ok) {
      statusBar.classList.add('error');
      statusText.textContent = result.message;
    }
  } catch (error) {
    statusBar.classList.add('error');
    statusText.textContent = error.message;
  }

  await loadStatus();
  await loadListings();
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

scrapeBtn.addEventListener('click', runScrape);
pauseBtn.addEventListener('click', toggleSchedulePause);

loadStatus();
loadListings();
setInterval(loadStatus, 15000);
