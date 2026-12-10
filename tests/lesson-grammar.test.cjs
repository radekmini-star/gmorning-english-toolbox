'use strict';

// Run: node --test tests/lesson-grammar.test.cjs
// These dependency-free behavioral tests execute the real lesson.js against
// controls parsed from index.html. The small DOM below is a test adapter, not
// a browser or a layout engine; responsive layout still needs a browser check.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app/lesson.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'app/index.html'), 'utf8');
const originalBank = JSON.parse(fs.readFileSync(path.join(root, 'app/data/units.json'), 'utf8'));
const usefulId = 'english-class-a2-u4';
const useful = originalBank.units.find(unit => unit.id === usefulId);
const id = suffix => 'gm-eca2-u4-g' + suffix;
const expectedPools = {
  'past-continuous': ['01', '02', '03', '04', '05', '06'].map(id),
  'past-simple-continuous': ['07', '08', '09', '12'].map(id),
  other: ['10', '11'].map(id),
  mixed: Array.from({length: 12}, (_, i) => id(String(i + 1).padStart(2, '0')))
};

function decode(text) {
  return text.replace(/&#(x[0-9a-f]+|[0-9]+);|&(amp|quot|apos|lt|gt|nbsp);/gi, (_, numeric, name) => {
    if (numeric) return String.fromCodePoint(numeric[0].toLowerCase() === 'x' ? parseInt(numeric.slice(1), 16) : Number(numeric));
    return {amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: '\u00a0'}[name.toLowerCase()];
  });
}

class Events {
  constructor() { this.listeners = new Map(); }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  dispatchEvent(event) {
    event.target ??= this;
    event.currentTarget = this;
    event.preventDefault ??= () => { event.defaultPrevented = true; };
    const handler = this['on' + event.type];
    if (handler) handler.call(this, event);
    for (const fn of this.listeners.get(event.type) || []) fn.call(this, event);
    if (event.bubbles && this.parentElement) this.parentElement.dispatchEvent(event);
    return !event.defaultPrevented;
  }
}

class Element extends Events {
  constructor(tagName, document) {
    super();
    this.tagName = tagName.toUpperCase();
    this.ownerDocument = document;
    this.children = [];
    this.parentElement = null;
    this.attributes = {};
    this.dataset = {};
    this.style = {};
    this.hidden = false;
    this.disabled = false;
    this._text = '';
    this._value = '';
    this._selectedIndex = -1;
    this.className = '';
    this.classList = {
      contains: value => this.className.split(/\s+/).includes(value),
      add: value => { this.className = [...new Set([...this.className.split(/\s+/).filter(Boolean), value])].join(' '); },
      remove: value => { this.className = this.className.split(/\s+/).filter(item => item && item !== value).join(' '); }
    };
  }
  get textContent() { return this._text + this.children.map(node => node.textContent).join(''); }
  set textContent(value) { this.replaceChildren(); this._text = String(value); }
  get options() { return this.children.filter(node => node.tagName === 'OPTION'); }
  get value() {
    if (this.tagName === 'SELECT') return this.options[this._selectedIndex]?.value || '';
    if (this.tagName === 'OPTION' && !Object.hasOwn(this.attributes, 'value')) return this.textContent;
    if (this.tagName === 'TEXTAREA' && !this._value) return this._text;
    return this._value;
  }
  set value(value) {
    if (this.tagName === 'SELECT') {
      this._selectedIndex = this.options.findIndex(option => option.value === String(value));
    } else {
      this._value = String(value);
      if (this.tagName === 'OPTION') this.attributes.value = String(value);
    }
  }
  get selectedIndex() { return this._selectedIndex; }
  set selectedIndex(value) { this._selectedIndex = value; }
  setAttribute(name, value) {
    this.attributes[name] = String(value);
    if (name === 'id') { this.id = String(value); this.ownerDocument.ids.set(this.id, this); }
    else if (name === 'class') this.className = String(value);
    else if (name === 'hidden') this.hidden = true;
    else if (name === 'disabled') this.disabled = true;
    else if (name === 'value') this._value = String(value);
    else if (name.startsWith('data-')) this.dataset[name.slice(5)] = String(value);
  }
  getAttribute(name) { return this.attributes[name] ?? null; }
  append(...nodes) {
    for (const node of nodes) {
      if (typeof node === 'string') { this._text += node; continue; }
      node.parentElement = this;
      this.children.push(node);
      if (this.tagName === 'SELECT' && node.tagName === 'OPTION') {
        if (this._selectedIndex === -1 || Object.hasOwn(node.attributes, 'selected')) this._selectedIndex = this.options.length - 1;
      }
    }
  }
  replaceChildren(...nodes) {
    for (const node of this.children) node.parentElement = null;
    this.children = [];
    this._text = '';
    this._selectedIndex = -1;
    this.append(...nodes);
  }
  scrollIntoView(options) { this.scrollOptions = options; }
}

function createDocument() {
  const document = {ids: new Map()};
  document.createElement = tag => new Element(tag, document);
  document.getElementById = id => document.ids.get(id) || null;
  document.documentElement = document.createElement('html');
  document.body = document.createElement('body');
  document.documentElement.append(document.body);
  const navigation = document.createElement('nav');
  const main = document.createElement('main');
  document.body.append(navigation, main);
  const markup = html.match(/<section\b[^>]*\bid="lessonPage"[\s\S]*?<\/section>/)?.[0];
  assert.ok(markup, 'index.html must contain the Lesson Builder section');
  const stack = [main];
  for (const token of markup.matchAll(/<\/?([A-Za-z][\w:-]*)\b([^>]*)>|([^<]+)/g)) {
    if (token[3] !== undefined) { stack.at(-1)._text += decode(token[3]); continue; }
    const tag = token[1].toLowerCase();
    if (token[0].startsWith('</')) { stack.pop(); continue; }
    const node = document.createElement(tag);
    for (const attribute of token[2].matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g)) {
      node.setAttribute(attribute[1], decode(attribute[2] ?? attribute[3] ?? attribute[4] ?? ''));
    }
    stack.at(-1).append(node);
    if (!['input', 'br', 'img', 'hr', 'meta', 'link'].includes(tag) && !token[0].endsWith('/>')) stack.push(node);
  }
  main.append(document.createElement('aside'));
  return document;
}

function descendants(node) { return node.children.flatMap(child => [child, ...descendants(child)]); }
const flush = () => new Promise(resolve => setImmediate(resolve));

async function harness(data = originalBank, {deferred = false} = {}) {
  const bank = structuredClone(data);
  const document = createDocument();
  const window = new Events();
  const location = {hash: '#lekcja'};
  const clipboard = {text: '', calls: 0, async writeText(value) { this.text = value; this.calls++; }};
  const prints = [];
  window.print = () => prints.push({mode: document.body.dataset.print, hidden: descendants(document.body).filter(node => node.classList.contains('lesson-print-hidden')).length});
  let seed = 0x4c455353;
  const seededMath = Object.create(Math);
  seededMath.random = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / 0x100000000; };
  let release;
  const response = {ok: true, json: async () => bank};
  const pending = deferred ? new Promise(resolve => { release = () => resolve(response); }) : Promise.resolve(response);
  const sandbox = {
    document, window, location, navigator: {clipboard}, URL, console, Math: seededMath,
    matchMedia: () => ({matches: true}),
    requestAnimationFrame: callback => callback(),
    Option: function(text, value) { const option = document.createElement('option'); option.textContent = text; option.value = value; return option; },
    fetch: url => { assert.equal(url, 'data/units.json', 'test harness permits no network requests'); return pending; }
  };
  vm.runInNewContext(source, sandbox, {filename: 'app/lesson.js', timeout: 5000});
  if (!deferred) await flush();
  const get = id => { const node = document.getElementById(id); assert.ok(node, 'Missing interface control #' + id); return node; };
  return {
    bank, document, window, location, clipboard, prints, get,
    async release() { release(); await flush(); },
    change(id, value, event = 'change') {
      const node = get(id); node.value = String(value);
      assert.equal(node.value, String(value), 'Missing option in #' + id + ': ' + value);
      node.dispatchEvent({type: event, bubbles: true});
    },
    async click(id) { const node = get(id); if (!node.disabled) await node.onclick?.({type: 'click', preventDefault() {}}); },
    submit() {
      get('lessonForm').dispatchEvent({type: 'submit', preventDefault() {}});
      assert.equal(get('lessonPrintable').hidden, false, get('lessonStatus').textContent);
      return this.sheet();
    },
    sheet() {
      const sheet = get('lessonPrintable');
      return {
        text: sheet.textContent,
        header: sheet.children.find(node => node.tagName === 'HEADER')?.textContent || '',
        key: sheet.children.find(node => node.classList.contains('lesson-key'))?.textContent || '',
        tasks: sheet.children.filter(node => node.classList.contains('lesson-task')).map(section => {
          const heading = section.children.find(node => node.tagName === 'H3').textContent;
          return {
            title: heading.replace(/^\d+\. /, '').replace(/ · \d+ min$/, ''),
            minutes: Number(heading.match(/ · (\d+) min$/)[1]),
            items: section.children.find(node => node.tagName === 'OL').children.map(node => node.textContent)
          };
        })
      };
    }
  };
}

function choose(h, unitId = usefulId) {
  const unit = h.bank.units.find(unit => unit.id === unitId);
  assert.ok(unit, 'Unknown unit ' + unitId);
  h.change('lessonGrade', (unit.grades || [unit.grade])[0]);
  h.change('lessonBook', unit.textbook);
  h.change('lessonUnit', unit.id);
  return unit;
}

function grammarTasks(sheet, unit = useful) {
  return sheet.tasks.map(task => ({task, activity: unit.content.grammarActivities?.find(activity => activity.title_pl === task.title)})).filter(item => item.activity);
}

function assertAnswers(sheet, unit = useful) {
  for (const {task, activity} of grammarTasks(sheet, unit)) {
    assert.ok(sheet.key.includes(activity.answer_en), 'The answer key belongs to ' + activity.id);
    assert.ok(sheet.key.includes(activity.teacher_note_pl), 'The teacher note belongs to ' + activity.id);
    assert.deepEqual(task.items, activity.prompt_en.split('\n').filter(Boolean).map(line => line.replace(/^\d+[.)]\s*/, '')), 'The prompt belongs to ' + activity.id);
  }
}

function assertInvalidated(h) {
  assert.equal(h.get('lessonPrintable').hidden, true);
  assert.equal(h.get('lessonCopy').disabled, true);
  assert.equal(h.get('lessonPrint').disabled, true);
}

test('Useful Things exposes the exact 12 / 6 / 4 / 2 pools and an accessible label', async () => {
  const h = await harness(); choose(h);
  const control = h.get('lessonGrammar');
  assert.equal(control.disabled, false);
  assert.equal(control.value, 'mixed');
  assert.deepEqual(control.options.map(option => option.value), ['mixed', 'past-continuous', 'past-simple-continuous', 'other']);
  for (const option of control.options) assert.ok(option.textContent.includes('(' + expectedPools[option.value].length + ')'));
  assert.ok(descendants(h.document.body).some(node => node.tagName === 'LABEL' && node.getAttribute('for') === 'lessonGrammar'));
  assert.equal(control.getAttribute('aria-describedby'), 'lessonGrammarHint');
  assert.equal(new Set(Object.values(expectedPools).slice(0, 3).flat()).size, 12);
  assert.deepEqual([...useful.content.grammarActivities.map(activity => activity.id)].sort(), [...expectedPools.mixed].sort());
});

test('Generated activities and their answer keys stay in the selected real-data pool', async () => {
  const h = await harness(); choose(h); h.change('lessonType', 'gaps');
  for (const [filter, expected] of Object.entries(expectedPools)) {
    h.change('lessonGrammar', filter);
    const seen = new Set();
    for (let iteration = 0; iteration < 120; iteration++) {
      const sheet = h.submit();
      const tasks = grammarTasks(sheet);
      assert.equal(tasks.length, 1);
      assert.ok(expected.includes(tasks[0].activity.id), filter + ' incorrectly selected ' + tasks[0].activity.id);
      seen.add(tasks[0].activity.id);
      assertAnswers(sheet);
    }
    assert.deepEqual([...seen].sort(), [...expected].sort(), 'Every activity remains reachable in ' + filter);
  }
});

test('Specific grammar filters take effect in mixed lessons at every supported duration', async () => {
  const h = await harness(); choose(h); h.change('lessonType', 'mix');
  for (const filter of ['past-continuous', 'past-simple-continuous', 'other']) {
    h.change('lessonGrammar', filter);
    for (const duration of [5, 10, 15, 45]) {
      h.change('lessonDuration', duration);
      const sheet = h.submit();
      const matches = grammarTasks(sheet);
      assert.equal(matches.length, 1, filter + ' / ' + duration + ' must contain a grammar block');
      assert.ok(expectedPools[filter].includes(matches[0].activity.id));
      assert.equal(sheet.tasks.indexOf(matches[0].task), duration === 45 ? 2 : 0);
      assert.equal(sheet.tasks.reduce((sum, task) => sum + task.minutes, 0), duration);
      assert.ok(sheet.header.includes('Gramatyka: '));
      assertAnswers(sheet);
    }
  }
});

test('Mixed grammar preserves the existing 10/15-minute automatic schedules', async () => {
  const h = await harness(); choose(h); h.change('lessonType', 'mix');
  for (const duration of [10, 15, 45]) {
    h.change('lessonDuration', duration);
    const sheet = h.submit();
    assert.equal(grammarTasks(sheet).length, duration === 45 ? 1 : 0);
    assert.equal(sheet.tasks.length, {10: 2, 15: 3, 45: 6}[duration]);
    if (duration !== 45) {
      assert.equal(sheet.tasks[0].title, 'Połącz słowa');
      assert.equal(sheet.tasks[1].title, 'Porozmawiajmy');
    }
    assert.equal(sheet.header.includes('Gramatyka: '), false);
  }
});

test('Two grammar blocks do not repeat an activity when the selected pool has at least two', async () => {
  const h = await harness(); choose(h); h.change('lessonType', 'gaps'); h.change('lessonDuration', 45);
  for (const [filter, pool] of Object.entries(expectedPools)) {
    h.change('lessonGrammar', filter);
    for (let iteration = 0; iteration < 20; iteration++) {
      const sheet = h.submit();
      const ids = grammarTasks(sheet).map(item => item.activity.id);
      assert.equal(ids.length, 2);
      assert.equal(new Set(ids).size, 2);
      assert.ok(ids.every(id => pool.includes(id)));
      assertAnswers(sheet);
    }
  }
});

test('Speaking, vocabulary and pair work disable and ignore a remembered grammar choice', async () => {
  const h = await harness(); choose(h); h.change('lessonGrammar', 'past-continuous');
  for (const type of ['speaking', 'vocab', 'pair']) {
    h.change('lessonType', type);
    assert.equal(h.get('lessonGrammar').disabled, true);
    assert.equal(h.get('lessonGrammar').value, 'past-continuous');
    for (const duration of [5, 45]) {
      h.change('lessonDuration', duration);
      const sheet = h.submit();
      assert.equal(grammarTasks(sheet).length, 0);
      assert.equal(sheet.header.includes('Gramatyka: '), false);
    }
  }
  h.change('lessonType', 'gaps');
  assert.equal(h.get('lessonGrammar').disabled, false);
  assert.equal(h.get('lessonGrammar').value, 'past-continuous');
  assert.ok(grammarTasks(h.submit()).every(item => expectedPools['past-continuous'].includes(item.activity.id)));
});

test('Every existing unit still generates nonempty tasks for all five types and four durations', async () => {
  const h = await harness();
  for (const unit of originalBank.units) {
    choose(h, unit.id);
    assert.equal(h.get('lessonGrammar').value, 'mixed', unit.id);
    if (!unit.content.grammarActivities?.length) assert.equal(h.get('lessonGrammar').disabled, true, unit.id);
    for (const type of ['mix', 'speaking', 'vocab', 'gaps', 'pair']) {
      h.change('lessonType', type);
      for (const duration of [5, 10, 15, 45]) {
        h.change('lessonDuration', duration);
        const sheet = h.submit();
        const context = unit.id + ' / ' + type + ' / ' + duration;
        assert.equal(sheet.tasks.reduce((sum, task) => sum + task.minutes, 0), duration, context);
        assert.ok(sheet.tasks.every(task => task.items.length && task.items.every(Boolean)), context);
        assert.equal(sheet.text.includes('undefined'), false, context);
        if (type === 'gaps') {
          if (unit.content.grammarActivities?.length) {
            assert.equal(grammarTasks(sheet, unit).length, duration === 45 ? 2 : 1, context);
            assertAnswers(sheet, unit);
          } else assert.equal(sheet.tasks[0].title, 'Uzupełnij zdania', context);
        }
      }
    }
  }
});

test('Other enriched units filter by their own exact focus tags', async () => {
  const h = await harness();
  for (const unit of originalBank.units.filter(unit => unit.id !== usefulId && unit.content.grammarActivities?.length)) {
    choose(h, unit.id); h.change('lessonType', 'gaps'); h.change('lessonDuration', 5);
    const expected = [...new Set(unit.content.grammarActivities.map(activity => 'focus:' + activity.grammar_focus.trim().replace(/\s+/g, ' ').toLowerCase()))];
    assert.deepEqual(h.get('lessonGrammar').options.map(option => option.value), ['mixed', ...expected], unit.id);
    for (const activity of unit.content.grammarActivities) {
      h.change('lessonGrammar', 'focus:' + activity.grammar_focus.trim().replace(/\s+/g, ' ').toLowerCase());
      const sheet = h.submit();
      assert.deepEqual(grammarTasks(sheet, unit).map(item => item.activity.id), [activity.id]);
      assertAnswers(sheet, unit);
    }
  }
});

test('Case, whitespace, reverse tense order and missing focus do not misclassify activities', async () => {
  const fixture = structuredClone(originalBank);
  const unit = fixture.units.find(unit => unit.id === usefulId);
  unit.content.grammarActivities[0].grammar_focus = ' \n PAST   continuous: was / were \t ';
  delete unit.content.grammarActivities[1].grammar_focus;
  unit.content.grammarActivities[6].grammar_focus = 'Past Simple  and  PAST Continuous: when / while';
  unit.content.grammarActivities[8].grammar_focus = 'past simple / past continuous: form and spelling';
  const h = await harness(fixture); choose(h); h.change('lessonType', 'gaps');
  const pools = {
    'past-continuous': expectedPools['past-continuous'].filter(value => value !== id('02')),
    'past-simple-continuous': expectedPools['past-simple-continuous'],
    other: [...expectedPools.other, id('02')],
    mixed: expectedPools.mixed
  };
  for (const [filter, expected] of Object.entries(pools)) {
    const option = h.get('lessonGrammar').options.find(option => option.value === filter);
    assert.ok(option.textContent.includes('(' + expected.length + ')'));
    h.change('lessonGrammar', filter);
    const seen = new Set();
    for (let iteration = 0; iteration < 100; iteration++) {
      const selected = grammarTasks(h.submit(), unit)[0].activity.id;
      assert.ok(expected.includes(selected), filter + ': ' + selected);
      seen.add(selected);
    }
    assert.deepEqual([...seen].sort(), [...expected].sort());
  }
});

test('Missing metadata and a single normalized focus preserve the full pool with a disabled filter', async () => {
  const fixture = structuredClone(originalBank);
  const noFocus = fixture.units.find(unit => unit.id === usefulId);
  for (const activity of noFocus.content.grammarActivities) delete activity.grammar_focus;
  const oneFocus = fixture.units.find(unit => unit.id === 'gmorning-bank-g1');
  oneFocus.content.grammarActivities[0].grammar_focus = '  I   HAVE GOT  ';
  oneFocus.content.grammarActivities[1].grammar_focus = 'i have got';
  const h = await harness(fixture);
  for (const unit of [noFocus, oneFocus]) {
    choose(h, unit.id); h.change('lessonType', 'gaps'); h.change('lessonDuration', 45);
    assert.equal(h.get('lessonGrammar').disabled, true);
    assert.deepEqual(h.get('lessonGrammar').options.map(option => option.value), ['mixed']);
    const selected = grammarTasks(h.submit(), unit).map(item => item.activity.id);
    assert.equal(selected.length, 2);
    assert.equal(new Set(selected).size, 2);
  }
});

test('Every form change invalidates the old preview, copy and print; unit changes reset grammar', async () => {
  const h = await harness();
  for (const [control, value] of [
    ['lessonGrammar', 'other'], ['lessonType', 'speaking'], ['lessonDuration', '15'], ['lessonFormat', 'print'],
    ['lessonUnit', 'english-class-a2-u3'], ['lessonBook', 'Together 5'], ['lessonGrade', '6']
  ]) {
    choose(h); h.change('lessonType', 'gaps'); h.change('lessonGrammar', 'past-continuous'); h.submit();
    h.change(control, value);
    assertInvalidated(h);
    if (['lessonUnit', 'lessonBook', 'lessonGrade'].includes(control)) assert.equal(h.get('lessonGrammar').value, 'mixed');
  }
});

test('Custom topics keep their word-gap fallback and invalidate on each text edit', async () => {
  const h = await harness();
  h.change('lessonBook', 'custom');
  h.change('lessonCustomTitle', 'Animals', 'input');
  h.change('lessonCustomWords', 'cat = kot\ndog = pies\nbird = ptak\nfish = ryba', 'input');
  h.change('lessonType', 'gaps');
  assert.equal(h.get('lessonGrammar').disabled, true);
  assert.equal(h.get('lessonGrammar').value, 'mixed');
  for (const duration of [5, 10, 15, 45]) {
    h.change('lessonDuration', duration);
    const sheet = h.submit();
    assert.equal(sheet.tasks[0].title, 'Uzupełnij słowa');
    assert.ok(sheet.tasks[0].items.every(item => item.includes('_')));
    assert.equal(sheet.tasks.reduce((sum, task) => sum + task.minutes, 0), duration);
  }
  h.change('lessonCustomTitle', 'Pets', 'input'); assertInvalidated(h); h.submit();
  h.change('lessonCustomWords', 'cat = kot\ndog = pies\nbird = ptak\nfish = ryba\nhamster = chomik', 'input'); assertInvalidated(h);
});

test('External unit navigation, including a request before the bank loads, resets stale filters', async () => {
  const h = await harness(); choose(h); h.change('lessonType', 'gaps'); h.change('lessonGrammar', 'other');
  h.window.dispatchEvent({type: 'gmorning:open-unit', detail: {id: 'stay-brainy-4-u3', grade: 4}});
  assert.equal(h.get('lessonUnit').value, 'stay-brainy-4-u3');
  assert.equal(h.get('lessonGrammar').value, 'mixed');
  assert.equal(h.get('lessonGrade').value, '4');
  assert.equal(h.get('lessonPrintable').hidden, false);
  h.window.dispatchEvent({type: 'gmorning:open-unit', detail: {id: usefulId, grade: 6}});
  assert.equal(h.get('lessonGrammar').options.length, 4);
  assert.equal(h.get('lessonGrammar').value, 'mixed');
  assert.equal(h.get('lessonGrade').value, '6');

  const pending = await harness(originalBank, {deferred: true});
  pending.window.dispatchEvent({type: 'gmorning:open-unit', detail: {id: usefulId, grade: 6}});
  await pending.release();
  assert.equal(pending.get('lessonUnit').value, usefulId);
  assert.equal(pending.get('lessonGrammar').value, 'mixed');
  assert.equal(pending.get('lessonPrintable').hidden, false);
});

test('Copied text includes the selected scope and correct key; print cleanup remains reusable', async () => {
  const h = await harness(); choose(h); h.change('lessonType', 'gaps'); h.change('lessonGrammar', 'past-simple-continuous');
  const sheet = h.submit();
  const activity = grammarTasks(sheet)[0].activity;
  await h.click('lessonCopy');
  assert.ok(h.clipboard.text.includes('Gramatyka: Past Continuous + Past Simple'));
  assert.ok(h.clipboard.text.includes(activity.answer_en));
  assert.ok(h.clipboard.text.includes(activity.title_pl));
  assert.equal(h.clipboard.calls, 1);
  await h.click('lessonPrint');
  assert.equal(h.prints.length, 1);
  assert.equal(h.prints[0].mode, 'lesson');
  assert.ok(h.prints[0].hidden > 0);
  h.window.dispatchEvent({type: 'afterprint'});
  assert.equal(h.document.body.dataset.print, undefined);
  assert.equal(descendants(h.document.body).some(node => node.classList.contains('lesson-print-hidden') || node.classList.contains('lesson-print-ancestor')), false);
  await h.click('lessonPrint');
  assert.equal(h.prints.length, 2);
  h.window.dispatchEvent({type: 'afterprint'});
  h.change('lessonGrammar', 'past-continuous');
  await h.click('lessonCopy'); await h.click('lessonPrint');
  assert.equal(h.clipboard.calls, 1);
  assert.equal(h.prints.length, 2);
});
