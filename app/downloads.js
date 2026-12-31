/* Shared counts of PDF download clicks. Never blocks or replaces the PDF link. */
(() => {
  'use strict';
  const live = location.origin === 'https://gmorning-english-toolbox.onrender.com';
  const base = 'https://countapi.mileshilliard.com/api/v1';
  const prefix = 'gmorning_toolbox_srv_dca3j48m7kps739tnufg_downloads_v1_';
  const note = 'Kliknięcia „Pobierz PDF” od 13 grudnia 2026.';
  const format = new Intl.NumberFormat('pl-PL');
  const entries = new Map();
  const bindings = new WeakMap();
  const refreshAfter = 30000;

  function fileFor(link) {
    try {
      const url = new URL(link.href, location.href);
      return url.origin === location.origin && !url.search && !url.hash &&
        /^\/downloads\/[A-Za-z0-9_-]+\.pdf$/.test(url.pathname) ? url.pathname : null;
    } catch { return null; }
  }

  function render(row, entry) {
    const value = row.querySelector('strong');
    if (!live) {
      value.textContent = '—';
      row.title = 'Licznik jest dostępny na opublikowanej stronie.';
    } else if (entry.error) {
      value.textContent = '—';
      row.title = 'Licznik jest chwilowo niedostępny. ' + note;
    } else {
      value.textContent = entry.value === null ? '…' : format.format(entry.value);
      row.title = note;
    }
  }

  function renderAll(entry) {
    document.querySelectorAll('.download-count').forEach(row => {
      if (row.dataset.downloadFile === entry.file) render(row, entry);
    });
  }

  async function request(entry, hit) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(`${base}/${hit ? 'hit' : 'get'}/${encodeURIComponent(entry.key)}`, {
        method: hit ? 'POST' : 'GET', keepalive: hit,
        signal: controller.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer'
      });
      const data = await response.json();
      if (!hit && response.status === 404 && data.error === 'Key not found') return 0;
      if (!response.ok || (data.key && data.key !== entry.key)) throw new Error('Counter unavailable');
      const valid = typeof data.value === 'number' || typeof data.value === 'string' && /^\d+$/.test(data.value);
      const value = Number(data.value);
      if (!valid || !Number.isSafeInteger(value) || value < 0) throw new Error('Invalid counter');
      return value;
    } finally { clearTimeout(timeout); }
  }

  function refresh(entry) {
    if (!live || entry.reading || entry.pending || Date.now() - entry.checked < refreshAfter) return;
    const version = entry.version;
    entry.checked = Date.now();
    entry.reading = request(entry, false).then(value => {
      // A read started before a click must not overwrite that click's newer result.
      if (entry.version !== version) return;
      entry.value = value;
      entry.error = false;
      renderAll(entry);
    }).catch(() => {
      if (entry.version !== version) return;
      entry.error = true;
      renderAll(entry);
    }).finally(() => { entry.reading = null; });
  }

  function countClick(event, entry) {
    if (!live || !event.isTrusted || event.defaultPrevented || ![0, 1].includes(event.button)) return;
    const now = Date.now();
    // Ignore the accidental second activation of a double click.
    if (now - entry.lastClick < 1500) return;
    entry.lastClick = now;
    const version = ++entry.version;
    entry.pending++;
    // No preventDefault, await or retry: the PDF still opens if statistics fail.
    request(entry, true).then(value => {
      entry.value = Math.max(entry.value ?? 0, value);
      entry.error = false;
      entry.checked = Date.now();
      renderAll(entry);
    }).catch(() => {
      if (entry.version !== version) return;
      entry.error = true;
      renderAll(entry);
    }).finally(() => { entry.pending--; });
  }

  function attach(link, container) {
    const file = fileFor(link);
    if (!file || !container) return null;
    if (bindings.has(link)) return bindings.get(link);
    let entry = entries.get(file);
    if (!entry) {
      entry = {file, key: prefix + file.split('/').pop().slice(0, -4), value: null,
        checked: 0, version: 0, reading: null, pending: 0, lastClick: -Infinity, error: false};
      entries.set(file, entry);
    }
    const row = document.createElement('p');
    row.className = 'download-count';
    row.dataset.downloadFile = file;
    row.setAttribute('role', 'status');
    row.setAttribute('aria-live', 'polite');
    row.setAttribute('aria-atomic', 'true');
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(icon.namespaceURI, 'path');
    path.setAttribute('d', 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5');
    icon.append(path);
    const label = document.createElement('span');
    label.textContent = 'Pobrano: ';
    row.append(icon, label, document.createElement('strong'));
    container.append(row);
    render(row, entry);
    bindings.set(link, row);
    link.addEventListener('click', event => { if (event.button === 0) countClick(event, entry); });
    link.addEventListener('auxclick', event => { if (event.button === 1) countClick(event, entry); });
    refresh(entry);
    return row;
  }

  function refreshVisible() {
    if (document.visibilityState !== 'visible') return;
    document.querySelectorAll('.download-count').forEach(row => {
      if (row.getClientRects().length) refresh(entries.get(row.dataset.downloadFile));
    });
  }

  window.GMorningDownloads = Object.freeze({attach});
  document.addEventListener('visibilitychange', refreshVisible);
  window.addEventListener('gmorning:page', refreshVisible);
  setInterval(refreshVisible, 60000);
})();
