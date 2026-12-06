/* Approximate site-wide visit counts. No visitor IDs or classroom data are sent. */
(() => {
  'use strict';
  const total = document.getElementById('visitTotal');
  const today = document.getElementById('visitToday');
  const note = document.getElementById('visitStatsNote');
  if (!total || !today || !note) return;
  if (location.hostname !== 'gmorning-toolbox-app.onrender.com') {
    total.textContent = '—'; today.textContent = '—';
    note.textContent = 'Licznik działa na opublikowanej stronie.';
    return;
  }
  const base = 'https://countapi.mileshilliard.com/api/v1';
  const key = 'gmorning_toolbox_srv_dca3j48m7kps739tnufg_visits_20261206';
  const interval = 30 * 60 * 1000;
  const dateParts = new Intl.DateTimeFormat('en-GB', {timeZone:'Europe/Warsaw',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const day = ['year','month','day'].map(name=>dateParts.find(part=>part.type===name).value).join('');
  const format = new Intl.NumberFormat('pl-PL');
  let errors = 0;
  async function showCount(counterKey, node, storageKey) {
    const now = Date.now();
    let last = 0;
    try { last = Number(localStorage.getItem(storageKey)) || 0; } catch {}
    const increment = now - last >= interval || last > now;
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(), 8000);
    try {
      const response = await fetch(`${base}/${increment?'hit':'get'}/${counterKey}`, {
        signal:controller.signal, cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer'
      });
      if (!response.ok) throw new Error('Counter unavailable');
      const data = await response.json();
      const count = Number(data.value);
      if (!Number.isSafeInteger(count) || count < 0 || data.value === null || data.value === '' || !['string','number'].includes(typeof data.value)) throw new Error('Invalid counter');
      node.textContent = format.format(count);
      if (increment) { try { localStorage.setItem(storageKey, String(now)); } catch {} }
    } catch {
      errors++;
      node.textContent = '—';
      note.textContent = errors > 1 ? 'Statystyki są chwilowo niedostępne.' : 'Część statystyk jest chwilowo niedostępna.';
    } finally { clearTimeout(timeout); }
  }
  // Daily and total use separate markers so a visit on a new day starts that day's tally.
  const loadCounts = () => Promise.allSettled([
    showCount(key, total, 'gmorning-visit-total-at-v1'),
    showCount(`${key}_${day}`, today, `gmorning-visit-day-at-v1-${day}`)
  ]);
  if (navigator.locks?.request) {
    navigator.locks.request('gmorning-visit-counter-v1', loadCounts).catch(() => {
      total.textContent = '—'; today.textContent = '—';
      note.textContent = 'Statystyki są chwilowo niedostępne.';
    });
  } else { loadCounts(); }
})();
