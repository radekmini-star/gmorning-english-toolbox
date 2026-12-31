'use strict';
// Run with node --test tests/public-links.test.cjs. No requests to the live counters.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const app = file => path.join(__dirname, '..', 'app', file);
const read = file => fs.readFileSync(app(file), 'utf8');
const origin = 'https://gmorning-english-toolbox.onrender.com';

// Only the static opening tags on these two pages. Attribute order and quoting may vary.
function tags(html, name) {
  const found = html.matchAll(new RegExp('<' + name + '\\s+([^>]+)>', 'gi'));
  return Array.from(found, ([, body]) => {
    const attrs = body.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g);
    return Object.fromEntries(Array.from(attrs, ([, key, a, b, c]) => [key.toLowerCase(), a ?? b ?? c ?? '']));
  });
}

test('Public PDF pages share one origin, local downloads and historical counters', () => {
  for (const [page, image, files] of [
    ['off-duty', 'off-duty.jpg', ['Off_Duty_z_kluczem', 'Off_Duty', 'Off_Duty_klucz']],
    ['ferie', 'Winter_Camp.webp', ['Ferie', 'Winter_Camp_Las', 'Beat_the_Boredom']]
  ]) {
    const html = read(page + '/index.html');
    const url = origin + '/' + page + '/';
    const meta = key => tags(html, 'meta').filter(m => (m.property || m.name) === key).map(m => m.content);
    assert.deepEqual(tags(html, 'link').filter(l => l.rel === 'canonical').map(l => l.href), [url]);
    assert.deepEqual(meta('og:url'), [url]);
    const src = tags(html, 'img').find(i => i.src.split('?')[0] === '/' + page + '/' + image)?.src;
    assert.ok(src && fs.statSync(app(src.split('?')[0])).size, image);
    for (const key of ['og:image', 'twitter:image']) assert.deepEqual(meta(key), [origin + src]);
    const links = tags(html, 'a');
    for (const link of links) assert.match(link.href, /^\/(?!\/)/);
    const pdfs = links.filter(a => Object.hasOwn(a, 'download')).map(a => a.href);
    assert.deepEqual(pdfs.sort(), files.map(f => '/downloads/' + f + '.pdf').sort());
    for (const pdf of pdfs) assert.ok(fs.statSync(app(pdf)).size, pdf);
    const scripts = name => tags(html, 'script').filter(s => s.src?.split('?')[0] === name);
    assert.equal(scripts('/downloads.js').length, 1);
    assert.match(html, /GMorningDownloads\??\.attach\s*\(/);
    assert.equal(scripts('/visits.js').length, 1);
    assert.ok(Object.hasOwn(scripts('/visits.js')[0], 'data-track-only'));
  }
  for (const [file, suffix] of [['downloads.js', 'downloads_v1_'], ['visits.js', 'visits_20261206']]) {
    const code = read(file);
    assert.equal(code.match(/location\.origin\s*[!=]==\s*['"]([^'"]+)['"]/)?.[1], origin, file);
    const storedKey = code.match(/['"](gmorning_toolbox_\w+)['"]/)?.[1];
    assert.equal(storedKey, 'gmorning_toolbox_srv_dca3j48m7kps739tnufg_' + suffix, file);
  }
});

test('Direct visits share markers during navigation, recover on failure and roll over in Warsaw', async () => {
  const vm = require('node:vm');
  const visits = read('visits.js');
  const store = new Map(), requests = [];
  let now = Date.parse('2026-12-31T22:59:30Z');
  class Clock extends Date {
    constructor() { super(now); }
    static now() { return now; }
  }
  function openPage(trackOnly, site = origin) {
    let ready, hide;
    const nodes = {visitTotal: {}, visitToday: {}, visitStatsNote: {}};
    vm.runInNewContext(visits, {
      location: {origin: site}, Date: Clock, AbortController, setTimeout, clearTimeout,
      window: {addEventListener(type, handler) { if (type === 'pagehide') hide = handler; }},
      localStorage: {getItem: k => store.get(k), setItem: (k,v) => store.set(k,v), removeItem: k => store.delete(k)},
      document: {currentScript: {hasAttribute: () => trackOnly}, getElementById: id => trackOnly ? null : nodes[id]},
      navigator: {locks: {request: (_, run) => (ready = run())}},
      fetch: url => new Promise(resolve => requests.push({
        path: new URL(url).pathname.split('/').slice(-2).join('/'),
        finish: ok => resolve({ok, json: async () => ({value: 42})})
      }))
    });
    return {nodes, ready, hide};
  }
  const total = 'gmorning_toolbox_srv_dca3j48m7kps739tnufg_visits_20261206';
  const day = total + '_20261231';
  openPage(true, 'http://localhost:8000');
  assert.equal(requests.length, 0);
  const first = openPage(true);
  await openPage(true).ready; // The first page's hits are still in flight.
  assert.deepEqual(requests.map(r => r.path), ['hit/' + total, 'hit/' + day]);
  requests.shift().finish(true);
  requests.shift().finish(false);
  await first.ready;
  const home = openPage(false);
  assert.deepEqual(requests.map(r => r.path), ['get/' + total, 'hit/' + day]);
  requests.splice(0).forEach(r => r.finish(true));
  await home.ready;
  assert.equal(home.nodes.visitTotal.textContent, '42');
  now += 60_000;
  const nextDay = openPage(true);
  assert.deepEqual(requests.map(r => r.path), ['hit/' + total + '_20270101']);
  nextDay.hide(); // The response disappears on navigation, but the hit may have arrived.
  requests.shift().finish(false);
  await nextDay.ready;
  await openPage(true).ready;
  assert.equal(requests.length, 0);
});
