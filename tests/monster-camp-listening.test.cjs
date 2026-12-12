'use strict';

// Run: node --test tests/monster-camp-listening.test.cjs
// Requires the playwright package and its browser: npx playwright install chromium.
// CHROMIUM_PATH optionally selects a system Chromium executable instead.
// Media decoding/playback is tested with the embedded MP3s. Synthetic ended/error
// events exercise the state machine without replaying every recording in real time.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const gamePath = path.join(root, 'app/games/monster-camp-have-got.html');
const html = fs.readFileSync(gamePath, 'utf8');
const gameURL = process.env.MONSTER_TEST_URL || pathToFileURL(gamePath).href;
const artifactDirectory = process.env.MONSTER_TEST_ARTIFACTS;
const originalBank = {
  quiz: [20, 'dbc15c322e3bb7dd0154152532f58533af9965b144bc0db7326ae7d709fed657'],
  challenge: [16, '94799e0ed3a181d4c7dbdcab7046b00f27e9c5006da4e94fca08ff80a1c5b14b'],
  riddles: [12, 'd8110f0eaf17f7e552d9199f0171b2f92929dcd6e921ae805a9d418fa6401678'],
  rebus: [12, 'e087fed0cd38f0dc676e29dd1ea87c13047b7b624ef91f2c2baa9e07af3f5834'],
  bag: [12, '4ce176a4c460f7003ed98d59638cda3939345ac18119d51fbea9b7bfc102751e']
};
let browser;

test.before(async () => {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  if (artifactDirectory) fs.mkdirSync(artifactDirectory, { recursive: true });
});
test.after(async () => { await browser?.close(); });

async function openGame(t, viewport = { width: 1366, height: 900 }) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', locale: 'en-GB' });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, [], 'No uncaught JavaScript errors');
  });
  await page.goto(gameURL);
  await page.waitForSelector('.answer');
  return page;
}
async function listen(page) {
  await page.locator('.mode[data-mode="listening"]').click();
  await page.waitForSelector('#listenPlay');
}
async function finishAudio(page) {
  await page.evaluate(() => document.querySelector('#listenAudio').dispatchEvent(new Event('ended')));
  await page.waitForFunction(() => [...document.querySelectorAll('.answer')].some(button => !button.disabled));
}
async function selectSet(page, index) {
  await page.locator('#choose').click();
  await page.locator('[data-set="' + index + '"]').click();
}
async function answerCorrectly(page) {
  await page.locator('.answer[data-pick="0"]').click();
  await page.waitForSelector('#next');
}

test('preserves all 72 original tasks and adds twelve Listening tasks', async t => {
  const page = await openGame(t);
  const actualBank = await page.evaluate(() => bank);
  for (const [mode, [count, checksum]] of Object.entries(originalBank)) {
    assert.equal(actualBank[mode].length, count, mode + ' count');
    assert.equal(crypto.createHash('sha256').update(JSON.stringify(actualBank[mode])).digest('hex'), checksum, mode + ' unchanged');
  }
  assert.equal(actualBank.listening.length, 12);
  assert.equal(Object.values(actualBank).reduce((sum, tasks) => sum + tasks.length, 0), 84);
  assert.equal(await page.locator('.mode').count(), 6);
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'app/data/games.json'), 'utf8'));
  const entry = catalog.games.find(game => game.id === 'monster-camp-have-got');
  assert.deepEqual(entry.grades, ['3', '4', '5']);
  assert.equal(entry.level, 'A1');
  assert.equal(entry.url, 'games/monster-camp-have-got.html');
  assert.equal(entry.assetBytes, fs.statSync(gamePath).size);
  assert.match(entry.description, /84/);
  assert.ok(entry.topics.includes('listening'));
});

test('all embedded recordings decode as non-silent audio', async t => {
  const page = await openGame(t);
  const tracks = [...html.matchAll(/data:audio\/mpeg;base64,([A-Za-z0-9+/=]+)/g)].map(match => match[1]);
  assert.equal(tracks.length, 12, 'Exactly twelve embedded MP3 recordings');
  assert.equal(new Set(tracks).size, 12, 'Every task has its own recording');
  const decoded = await page.evaluate(async tracks => {
    const context = new AudioContext();
    const results = [];
    try {
      for (const track of tracks) {
        const bytes = Uint8Array.from(atob(track), character => character.charCodeAt(0));
        const buffer = await context.decodeAudioData(bytes.buffer);
        const channel = buffer.getChannelData(0);
        let energy = 0;
        for (const sample of channel) energy += sample * sample;
        results.push({ duration: buffer.duration, rms: Math.sqrt(energy / channel.length) });
      }
    } finally { await context.close(); }
    return results;
  }, tracks);
  decoded.forEach((track, index) => {
    assert.ok(track.duration > 1 && track.duration < 25, 'Track ' + (index + 1) + ' duration');
    assert.ok(track.rms > 0.001, 'Track ' + (index + 1) + ' contains audible speech');
  });
});

test('Quiz, Zagadki, Rebusy, Plecak and Challenge remain playable', async t => {
  const page = await openGame(t);
  for (const mode of ['quiz', 'riddles', 'rebus', 'bag', 'challenge']) {
    await page.locator('.mode[data-mode="' + mode + '"]').click();
    if (mode === 'bag') await page.locator('#pack').click();
    if (mode === 'rebus') await page.locator('.answer[data-pick="0"]').click();
    const wordCount = await page.locator('[data-word]').count();
    if (wordCount) {
      for (let index = 0; index < wordCount; index++) await page.locator('[data-word="' + index + '"]').click();
      await page.locator('#check').click();
    } else await answerCorrectly(page);
    assert.equal(await page.locator('#points').textContent(), '1', mode + ' awards a star');
    await page.locator('#next').click();
    assert.match(await page.locator('.count').textContent(), /2\//, mode + ' advances');
  }
});

test('Listening locks picture choices and keyboard answers until audio ends', async t => {
  const page = await openGame(t);
  await listen(page);
  assert.equal(await page.locator('.answer').count(), 3);
  assert.equal(await page.locator('.answer:disabled').count(), 3);
  assert.equal(await page.locator('#listenTranscript').count(), 0, 'No transcript before answering');
  assert.ok(await page.locator('.answer .pictogram').count() >= 3, 'Choices contain actual game illustrations');
  await page.keyboard.press('a');
  assert.equal(await page.locator('#points').textContent(), '0');
  assert.equal(await page.locator('#next').count(), 0);
  await page.locator('#listenPlay').focus();
  await finishAudio(page);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'listenPlay', 'Playback completion preserves keyboard focus');
  assert.equal(await page.locator('.answer:enabled').count(), 3);
  await answerCorrectly(page);
  assert.equal(await page.locator('#points').textContent(), '1');
  assert.equal(await page.locator('#listenTranscript').count(), 1);
});

test('real audio supports play, pause, replay and slower playback', async t => {
  const page = await openGame(t);
  await listen(page);
  await page.locator('#listenPlay').click();
  await page.waitForFunction(() => !document.querySelector('#listenAudio').paused && document.querySelector('#listenAudio').currentTime > 0.05);
  await page.locator('#listenPlay').click();
  assert.equal(await page.locator('#listenAudio').evaluate(audio => audio.paused), true);
  const pausedTime = await page.locator('#listenAudio').evaluate(audio => audio.currentTime);
  assert.ok(pausedTime > 0);
  await page.locator('#listenSpeed').click();
  assert.equal(await page.locator('#listenAudio').evaluate(audio => audio.playbackRate), 0.8);
  assert.equal(await page.locator('#listenAudio').evaluate(audio => audio.preservesPitch), true);
  await page.locator('#listenRestart').click();
  await page.waitForFunction(() => !document.querySelector('#listenAudio').paused);
  await page.waitForFunction(() => [...document.querySelectorAll('.answer')].some(button => !button.disabled), null, { timeout: 20000 });
  assert.equal(await page.locator('.answer:enabled').count(), 3, 'Actual playback completion unlocks answers');
});

test('all twelve Listening tasks support correct answers, retries and review', async t => {
  const page = await openGame(t);
  await listen(page);
  for (let set = 0; set < 2; set++) {
    if (set) await selectSet(page, set);
    for (let question = 0; question < 6; question++) {
      assert.equal(await page.locator('.answer:disabled').count(), 3, 'New task is locked');
      await finishAudio(page);
      if (set === 0 && question === 0) {
        await page.locator('.answer[data-pick="1"]').click();
        assert.equal(await page.locator('#points').textContent(), '0');
        assert.equal(await page.locator('.answer[data-pick="1"]').isDisabled(), true);
        assert.equal(await page.locator('#next').count(), 0);
      }
      await answerCorrectly(page);
      await page.locator('#next').click();
    }
    assert.match(await page.locator('.finalScore').textContent(), set ? /6\s*\/\s*6/ : /5\s*\/\s*6/);
    if (!set) {
      await page.locator('#review').click();
      assert.match(await page.locator('.count').textContent(), /Powtórka 1\/1/);
      assert.equal(await page.locator('.answer:disabled').count(), 3);
      await finishAudio(page);
      await answerCorrectly(page);
      await page.locator('#next').click();
      assert.match(await page.locator('.finalScore').textContent(), /1\s*\/\s*1/);
    }
  }
});

test('navigation stops playback and stale media callbacks cannot unlock another task', async t => {
  const page = await openGame(t);
  await listen(page);
  await page.locator('#listenPlay').click();
  await page.waitForFunction(() => !document.querySelector('#listenAudio').paused);
  await page.evaluate(() => {
    const audio = document.querySelector('#listenAudio');
    window.oldEnded = audio.onended;
    window.oldError = audio.onerror;
  });
  await page.locator('.mode[data-mode="quiz"]').click();
  assert.equal(await page.locator('#listenAudio').evaluate(audio => audio.paused), true);
  await listen(page);
  await selectSet(page, 1);
  await page.evaluate(() => { window.oldEnded?.(); window.oldError?.(); });
  assert.equal(await page.locator('.answer:disabled').count(), 3);
  assert.equal(await page.locator('#listenTranscript').count(), 0);
  assert.equal(await page.locator('#listenAudio').evaluate(audio => audio.paused), true);
  await page.locator('#listenPlay').click();
  await page.waitForFunction(() => !document.querySelector('#listenAudio').paused);
  await page.locator('#choose').click();
  assert.equal(await page.locator('#listenAudio').evaluate(audio => audio.paused), true, 'Set dialog pauses playback');
});

test('failed playback offers an explicit teacher transcript fallback', async t => {
  const page = await openGame(t);
  await listen(page);
  await page.locator('#listenAudio').evaluate(audio => {
    audio.play = () => Promise.reject(new DOMException('Blocked in regression test', 'NotAllowedError'));
  });
  await page.locator('#listenPlay').click();
  await page.waitForSelector('#listenTranscript');
  assert.equal(await page.locator('.answer:disabled').count(), 3, 'Error alone does not answer the exercise');
  await page.locator('#listenTranscript').click();
  await page.waitForSelector('#teacherRead');
  assert.match(await page.locator('#body').textContent(), /have got/);
  await page.locator('#teacherRead').click();
  assert.equal(await page.locator('.answer:enabled').count(), 3);
  await answerCorrectly(page);
  assert.equal(await page.locator('#points').textContent(), '1');
});

test('Listening can play after a pagehide/pageshow restoration', async t => {
  const page = await openGame(t);
  await listen(page);
  await page.locator('#listenPlay').click();
  await page.waitForFunction(() => !document.querySelector('#listenAudio').paused);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })));
  assert.equal(await page.locator('#listenAudio').evaluate(audio => audio.paused), true);
  assert.equal(await page.locator('#listenAudio').getAttribute('src'), null);
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
  await page.locator('#listenPlay').click();
  await page.waitForFunction(() => !document.querySelector('#listenAudio').paused && document.querySelector('#listenAudio').currentTime > 0);
  assert.equal(await page.locator('#listenTranscript').count(), 0, 'Restoration does not trigger a spurious media error');
  assert.equal(await page.locator('.answer:disabled').count(), 3, 'Restoration does not skip listening');
});

test('six tabs and picture controls fit desktop and narrow/mobile layouts', async t => {
  const page = await openGame(t);
  await listen(page);
  for (const size of [{ width: 1366, height: 800 }, { width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 390 }]) {
    await page.setViewportSize(size);
    const layout = await page.evaluate(() => ({
      viewport: window.innerWidth,
      pageWidth: document.documentElement.scrollWidth,
      tabs: [...document.querySelectorAll('.mode')].map(button => {
        const rect = button.getBoundingClientRect();
        return { label: button.textContent, left: rect.left, right: rect.right, width: rect.width, height: rect.height, scroll: button.scrollWidth, client: button.clientWidth };
      }),
      answers: [...document.querySelectorAll('.answer')].map(button => {
        const rect = button.getBoundingClientRect();
        return { left: rect.left, right: rect.right, width: rect.width, height: rect.height };
      })
    }));
    assert.ok(layout.pageWidth <= layout.viewport + 1, JSON.stringify(size) + ' no horizontal page overflow');
    for (const tab of layout.tabs) {
      assert.ok(tab.left >= 0 && tab.right <= size.width + 1, JSON.stringify(size) + ' tab is onscreen: ' + tab.label);
      assert.ok(tab.scroll <= tab.client + 1, JSON.stringify(size) + ' tab text fits: ' + tab.label);
    }
    for (const answer of layout.answers) {
      assert.ok(answer.width >= 44 && answer.height >= 44, 'Picture answer is large enough to tap');
      assert.ok(answer.left >= 0 && answer.right <= size.width + 1, 'Picture answer is onscreen');
    }
    if (artifactDirectory) await page.screenshot({ path: path.join(artifactDirectory, 'listening-' + size.width + 'x' + size.height + '.png'), fullPage: true });
  }
});
