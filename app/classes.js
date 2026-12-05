(function () {
  'use strict';
  const KEY = 'gmorning-class-lists-v1';
  const MAX_IMPORT_BYTES = 250 * 1024;
  let classes = [], editingId = null, editingUpdatedAt = null, undo = [], initialized = false, storeReadable = true;
  const $ = id => document.getElementById(id);
  const clone = item => ({ ...item, students: [...item.students] });
  const characters = value => Array.from(value).length;
  const uid = () => 'class-' + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12));
  function cleanText(value, max, label) {
    if (typeof value !== 'string') throw new Error(label + ': oczekiwano tekstu.');
    const text = value.trim();
    if (!text || characters(text) > max || /[\u0000-\u001f\u007f]/.test(text)) throw new Error(label + ': wpisz od 1 do ' + max + ' znaków w jednym wierszu.');
    return text;
  }
  function validRecord(item, importing) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Nieprawidłowy zapis klasy.');
    const name = cleanText(item.name, 60, 'Nazwa klasy');
    if (!Array.isArray(item.students) || !item.students.length || item.students.length > 60) throw new Error('Każda klasa musi zawierać od 1 do 60 osób.');
    const students = item.students.map((line, n) => cleanText(line, 80, 'Uczeń w wierszu ' + (n + 1)));
    const hasValidId = typeof item.id === 'string' && /^[a-zA-Z0-9._-]{1,100}$/.test(item.id);
    if (!importing && !hasValidId) throw new Error('Nieprawidłowy identyfikator klasy.');
    const now = new Date().toISOString();
    const date = value => typeof value === 'string' && value.length < 50 && Number.isFinite(Date.parse(value)) ? value : now;
    return { id: hasValidId ? item.id : uid(), name, students, createdAt: importing ? now : date(item.createdAt), updatedAt: importing ? now : date(item.updatedAt) };
  }
  function decode(raw, importing) {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data) || data.version !== 1 || !Array.isArray(data.classes)) throw new Error('Wybierz plik JSON wyeksportowany z „Moje klasy”.');
    if (data.classes.length > 500) throw new Error('Plik zawiera zbyt wiele list klas.');
    if (importing && data.classes.length === 0) throw new Error('Ten plik nie zawiera żadnych klas.');
    const result = data.classes.map(item => validRecord(item, importing));
    if (!importing && new Set(result.map(item => item.id)).size !== result.length) throw new Error('Zapis zawiera powtórzone identyfikatory klas.');
    return result;
  }
  function readStore() {
    const raw = localStorage.getItem(KEY);
    return raw === null ? [] : decode(raw, false);
  }
  function message(id, text) { const el = $(id); if (el) { el.textContent = text; el.hidden = !text; } }
  function setFormError(text, field) {
    message('classFormError', text);
    ['className', 'classRoster'].forEach(id => $(id)?.removeAttribute('aria-invalid'));
    if (text && field) { field.setAttribute('aria-invalid', 'true'); field.focus(); }
  }
  function announce(text) { if ($('classStatus')) $('classStatus').textContent = text; }
  function emitChange() { window.dispatchEvent(new CustomEvent('gmorning:classes-changed')); }
  function persist(next) {
    if (!storeReadable) throw new Error('Nie można teraz odczytać pamięci przeglądarki. Dotychczasowy zapis pozostał nienaruszony. Spróbuj odświeżyć stronę.');
    const checked = next.map(item => validRecord(item, false));
    localStorage.setItem(KEY, JSON.stringify({ version: 1, classes: checked }));
    classes = checked;
    render();
    emitChange();
  }
  function refreshBeforeMutation() {
    try { classes = readStore(); storeReadable = true; message('classStorageError', ''); }
    catch (_) { storeReadable = false; throw new Error('Nie udało się odczytać zapisanych klas. Nie zmieniono dotychczasowych danych.'); }
  }
  function rosterLines() { return $('classRoster').value.split(/\r?\n/).map(line => line.trim()).filter(Boolean); }
  function updateCount() { $('classRosterCount').textContent = rosterLines().length + ' / 60'; }
  function resetForm(focus) {
    editingId = null; editingUpdatedAt = null;
    $('classForm').reset(); $('classFormTitle').textContent = 'Dodaj klasę'; $('classSave').textContent = 'Zapisz klasę';
    $('classCancel').hidden = true; $('classNew').hidden = true;
    setFormError(''); updateCount(); if (focus) $('className').focus();
  }
  function editClass(id) {
    const item = classes.find(x => x.id === id); if (!item) return;
    editingId = id; editingUpdatedAt = item.updatedAt;
    $('className').value = item.name; $('classRoster').value = item.students.join('\n');
    $('classFormTitle').textContent = 'Edytuj klasę'; $('classSave').textContent = 'Zapisz zmiany'; $('classCancel').hidden = false; $('classNew').hidden = false;
    setFormError(''); updateCount(); $('className').focus();
  }
  function loadClass(id, fromCard) {
    const item = classes.find(x => x.id === id); const names = $('names');
    if (!item || !names) { if (fromCard) announce('Losowanie par będzie dostępne w sekcji Narzędzia.'); return; }
    names.value = item.students.join('\n'); names.dispatchEvent(new Event('input', { bubbles: true }));
    if ($('savedClassPicker')) $('savedClassPicker').value = id;
    if ($('groupNote')) $('groupNote').textContent = 'Wczytano klasę ' + item.name + ' (' + item.students.length + ' osób). Wybierz pary lub trójki i wylosuj skład.';
    if (fromCard) {
      announce('Lista „' + item.name + '” jest gotowa w Narzędziach → Losowanie par.');
      window.dispatchEvent(new CustomEvent('gmorning:class-loaded', { detail: { id: item.id, name: item.name, target: 'groups' } }));
    }
  }
  function button(label, className, action) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.className = className; b.addEventListener('click', action); return b; }
  function render() {
    const cards = $('classCards'); if (!cards) return; cards.replaceChildren();
    classes.forEach(item => {
      const card = document.createElement('article'); card.className = 'class-card'; card.setAttribute('role', 'listitem');
      const heading = document.createElement('h4'); heading.textContent = item.name;
      const count = document.createElement('p'); count.textContent = item.students.length + (item.students.length === 1 ? ' uczeń na liście' : ' osób na liście');
      const actions = document.createElement('div'); actions.className = 'class-card-actions';
      const edit = button('Edytuj', '', () => editClass(item.id)); edit.setAttribute('aria-label', 'Edytuj klasę ' + item.name);
      const remove = button('Usuń', 'class-delete', () => removeClass(item.id)); remove.setAttribute('aria-label', 'Usuń klasę ' + item.name);
      const exportOne = button('Eksportuj', '', () => exportClasses(item.id)); exportOne.setAttribute('aria-label', 'Eksportuj klasę ' + item.name);
      const load = button('Wczytaj do losowania', 'class-load', () => loadClass(item.id, true)); load.setAttribute('aria-label', 'Wczytaj klasę ' + item.name + ' do losowania');
      actions.append(edit, exportOne, remove, load); card.append(heading, count, actions); cards.append(card);
    });
    $('classEmpty').hidden = classes.length > 0; $('classTotal').textContent = String(classes.length); $('classExport').disabled = classes.length === 0;
    $('classUndo').hidden = undo.length === 0;
    if (undo.length) $('classUndo').textContent = 'Cofnij usunięcie: ' + undo[undo.length - 1].item.name;
    updatePicker();
  }
  function removeClass(id) {
    try {
      refreshBeforeMutation(); const index = classes.findIndex(x => x.id === id); if (index < 0) { render(); return; }
      const item = clone(classes[index]); const next = classes.filter(x => x.id !== id);
      persist(next); undo.push({ item, index }); if (undo.length > 20) undo.shift();
      if (editingId === id) resetForm(false); render(); announce('Usunięto klasę „' + item.name + '”. Możesz cofnąć usunięcie.'); $('classUndo').focus();
    } catch (error) { message('classStorageError', 'Nie udało się usunąć klasy. ' + error.message); }
  }
  function restoreLast() {
    if (!undo.length) return;
    try {
      refreshBeforeMutation(); const last = undo[undo.length - 1]; const item = clone(last.item);
      if (classes.some(x => x.id === item.id)) item.id = uid();
      const next = [...classes]; next.splice(Math.min(last.index, next.length), 0, item); persist(next); undo.pop(); render(); announce('Przywrócono klasę „' + item.name + '”.');
    } catch (error) { message('classStorageError', 'Nie udało się przywrócić klasy. ' + error.message); }
  }
  function installPicker() {
    const names = $('names'); if (!names || $('savedClassPicker')) return;
    const wrap = document.createElement('div'); wrap.className = 'class-picker-wrap';
    const label = document.createElement('label'); label.htmlFor = 'savedClassPicker'; label.textContent = 'Wczytaj zapisaną klasę';
    const select = document.createElement('select'); select.id = 'savedClassPicker'; select.setAttribute('aria-describedby', 'classPickerHint');
    const note = document.createElement('p'); note.id = 'classPickerHint'; note.textContent = 'Listy dodasz w „Moje klasy”. Zmiany wpisane poniżej dotyczą tylko bieżącego losowania.';
    select.addEventListener('change', () => { if (select.value) loadClass(select.value, false); });
    wrap.append(label, select, note);
    const labelForNames = names.parentElement.querySelector('label[for="names"]');
    names.parentElement.insertBefore(wrap, labelForNames || names);
    names.addEventListener('input', () => {
      const item = classes.find(x => x.id === select.value);
      if (item && names.value.trim() !== item.students.join('\n')) select.value = '';
    });
    updatePicker();
  }
  function updatePicker() {
    const select = $('savedClassPicker'); if (!select) return; const previous = select.value;
    select.replaceChildren(); const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = classes.length ? 'Wybierz klasę…' : 'Najpierw zapisz klasę w „Moje klasy”'; select.append(placeholder);
    classes.forEach(item => { const option = document.createElement('option'); option.value = item.id; option.textContent = item.name + ' · ' + item.students.length + ' osób'; select.append(option); });
    const previousClass = classes.find(item => item.id === previous);
    if (previousClass && (!$('names') || $('names').value.trim() === previousClass.students.join('\n'))) select.value = previous;
    select.disabled = classes.length === 0;
  }
  function exportClasses(classId) {
    message('classTransferError', '');
    try {
      refreshBeforeMutation(); if (!classes.length) { render(); return; }
      const selected = typeof classId === 'string' ? classes.filter(item => item.id === classId) : classes;
      if (!selected.length) return;
      const data = { format: 'GMorning class lists', version: 1, exportedAt: new Date().toISOString(), classes: selected.map(clone) };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
      if (blob.size > MAX_IMPORT_BYTES) throw new Error('Zestaw przekracza 250 KB. Wyeksportuj pojedyncze klasy przyciskami na ich kartach.');
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'gmorning-klasy-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      announce('Przygotowano plik z ' + selected.length + ' listami klas. Wczytaj go na drugim urządzeniu.');
    } catch (error) { message('classTransferError', 'Nie udało się wyeksportować klas. ' + error.message); }
  }
  async function importClasses(file) {
    message('classTransferError', ''); if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) { message('classTransferError', 'Ten plik przekracza 250 KB. Wybierz mniejszy eksport list klas.'); $('classImportFile').value = ''; return; }
    $('classImport').disabled = true;
    try {
      const text = await file.text(); const incoming = decode(text, true); refreshBeforeMutation();
      const ids = new Set(classes.map(item => item.id)); incoming.forEach(item => { while (ids.has(item.id)) item.id = uid(); ids.add(item.id); });
      if (classes.length + incoming.length > 500) throw new Error('W jednym miejscu można zapisać maksymalnie 500 list klas.');
      persist([...classes, ...incoming]); announce('Dodano ' + incoming.length + ' klas z pliku jako osobne kopie. Istniejące listy zachowano.');
    } catch (error) { const msg = error instanceof SyntaxError ? 'Plik nie jest poprawnym dokumentem JSON.' : error.message; message('classTransferError', 'Nie zaimportowano klas. ' + msg); }
    finally { $('classImport').disabled = false; $('classImportFile').value = ''; }
  }
  function init() {
    if (initialized || !$('classesPage')) return; initialized = true;
    try { classes = readStore(); } catch (_) { storeReadable = false; message('classStorageError', 'Nie udało się odczytać klas w tej przeglądarce. Dotychczasowy zapis pozostał nienaruszony. Sprawdź dostęp do pamięci przeglądarki lub odśwież stronę.'); }
    $('classRoster').addEventListener('input', updateCount);
    $('classNew').addEventListener('click', () => resetForm(true)); $('classCancel').addEventListener('click', () => resetForm(true));
    $('classUndo').addEventListener('click', restoreLast); $('classExport').addEventListener('click', exportClasses);
    $('classImport').addEventListener('click', () => $('classImportFile').click()); $('classImportFile').addEventListener('change', e => importClasses(e.target.files?.[0]));
    $('classForm').addEventListener('submit', event => {
      event.preventDefault(); setFormError(''); let name, students;
      try { name = cleanText($('className').value, 60, 'Nazwa klasy'); } catch (error) { setFormError(error.message, $('className')); return; }
      try { students = rosterLines(); if (!students.length || students.length > 60) throw new Error('Wpisz od 1 do 60 osób, po jednej w wierszu.'); students = students.map((s, i) => cleanText(s, 80, 'Wiersz ' + (i + 1))); } catch (error) { setFormError(error.message, $('classRoster')); return; }
      try {
        refreshBeforeMutation(); const old = classes.find(x => x.id === editingId);
        if (editingId && (!old || old.updatedAt !== editingUpdatedAt)) throw new Error('Ta klasa zmieniła się w innej karcie. Otwórz ją ponownie przez „Edytuj”, zanim zapiszesz zmiany.');
        if (!editingId && classes.length >= 500) throw new Error('Osiągnięto limit 500 zapisanych list klas.');
        const now = new Date().toISOString(); const item = { id: old?.id || uid(), name, students, createdAt: old?.createdAt || now, updatedAt: now };
        const next = old ? classes.map(x => x.id === old.id ? item : x) : [...classes, item]; persist(next); resetForm(false); announce('Zapisano klasę „' + name + '” — ' + students.length + ' osób.');
      } catch (error) { setFormError('Nie zapisano zmian. ' + error.message); }
    });
    window.addEventListener('storage', event => {
      if (event.key !== KEY && event.key !== null) return;
      try { classes = readStore(); storeReadable = true; message('classStorageError', ''); render(); emitChange(); announce('Listy klas zaktualizowano w innej karcie.'); }
      catch (_) { storeReadable = false; message('classStorageError', 'Nie udało się odczytać zmiany list klas w innej karcie. Odśwież stronę.'); }
    });
    installPicker(); render(); updateCount();
  }
  const api = Object.freeze({ read: () => { try { return readStore().map(clone); } catch (_) { return classes.map(clone); } } });
  Object.defineProperty(window, 'GMorningClasses', { value: api, writable: false, configurable: false });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
