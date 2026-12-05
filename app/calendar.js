(function () {
  'use strict';
  const KEY = 'gmorning-teacher-calendar-v1', MAX_BYTES = 250 * 1024;
  const DAYS = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
  const TYPES = { quiz: 'Kartkówka', test: 'Sprawdzian', oral: 'Odpytywanie', presentation: 'Prezentacja', task: 'Zadanie', other: 'Inne' };
  const $ = id => document.getElementById(id);
  let state = { version: 1, slots: [], notes: [] }, history = [], weekStart, editingSlot = null, noteContext = null, ready = false, classChoices = [];
  const copy = value => JSON.parse(JSON.stringify(value));
  const uid = prefix => prefix + '-' + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12));
  const pad = n => String(n).padStart(2, '0');
  function localKey(date) { return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()); }
  function atNoon(key) { const date = new Date(key + 'T12:00:00'); if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || !Number.isFinite(date.getTime()) || localKey(date) !== key) throw new Error('Wybierz poprawną datę.'); return date; }
  function addDays(key, n) { const date = atNoon(key); date.setDate(date.getDate() + n); return localKey(date); }
  function weekday(key) { return ((atNoon(key).getDay() + 6) % 7) + 1; }
  function monday(key) { return addDays(key, 1 - weekday(key)); }
  function nowInPoland() {
    try { const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()); const p = Object.fromEntries(parts.map(x => [x.type, x.value])); return { date: p.year + '-' + p.month + '-' + p.day, time: p.hour + ':' + p.minute }; }
    catch (_) { const n = new Date(); return { date: localKey(n), time: pad(n.getHours()) + ':' + pad(n.getMinutes()) }; }
  }
  function displayDate(key, year) { return atNoon(key).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) }); }
  const normalize = s => s.trim().toLocaleLowerCase('pl');
  const validTime = time => typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
  function text(value, max, label, empty, multiline) { if (typeof value !== 'string') throw new Error(label + ': oczekiwano tekstu.'); const result = value.trim(); if ((!empty && !result) || Array.from(result).length > max || (multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/ : /[\u0000-\u001f\u007f]/).test(result)) throw new Error(label + ': maksymalnie ' + max + ' znaków.'); return result; }
  function identifier(value, nullable) { if (nullable && (value === null || value === undefined || value === '')) return null; if (typeof value !== 'string' || !/^[a-zA-Z0-9._-]{1,120}$/.test(value)) throw new Error('Nieprawidłowy identyfikator w pliku.'); return value; }
  function validate(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data) || data.version !== 1 || !Array.isArray(data.slots) || !Array.isArray(data.notes)) throw new Error('Wybierz kopię JSON wyeksportowaną z „Mój tydzień”.');
    if (data.slots.length > 80 || data.notes.length > 300) throw new Error('Plan może zawierać do 80 stałych lekcji i 300 notatek.');
    const slots = data.slots.map(s => { if (!s || typeof s !== 'object') throw new Error('Nieprawidłowa lekcja.'); if (!Number.isInteger(s.day) || s.day < 1 || s.day > 7 || !validTime(s.time)) throw new Error('Nieprawidłowy dzień lub godzina lekcji.'); return { id: identifier(s.id), day: s.day, time: s.time, className: text(s.className, 60, 'Nazwa klasy'), classId: identifier(s.classId, true) }; });
    const notes = data.notes.map(n => { if (!n || typeof n !== 'object' || !Object.hasOwn(TYPES, n.type) || !validTime(n.time)) throw new Error('Nieprawidłowy typ notatki lub godzina.'); atNoon(n.date); return { id: identifier(n.id), slotId: identifier(n.slotId, true), date: n.date, time: n.time, className: text(n.className, 60, 'Nazwa klasy'), classId: identifier(n.classId, true), type: n.type, text: text(n.text, 2000, 'Notatka', true, true) }; });
    if (new Set(slots.map(s => s.id)).size !== slots.length || new Set(notes.map(n => n.id)).size !== notes.length) throw new Error('Plik zawiera powtórzone identyfikatory.');
    return { version: 1, slots, notes };
  }
  function readStore() { const raw = localStorage.getItem(KEY); return raw === null ? { version: 1, slots: [], notes: [] } : validate(JSON.parse(raw)); }
  function setMessage(id, message) { const el = $(id); if (el) { el.textContent = message; el.hidden = !message; } }
  function status(message) { $('calStatus').textContent = message; }
  function sync() { state = readStore(); }
  function save(next, label) {
    const clean = validate(next), serialized = JSON.stringify(clean);
    if (new Blob([serialized]).size > MAX_BYTES - 256) throw new Error('Plan przekracza 250 KB. Skróć długie notatki lub usuń niepotrzebne terminy.');
    localStorage.setItem(KEY, serialized); history.push({ state: copy(state), label }); if (history.length > 15) history.shift(); state = clean; render(); window.dispatchEvent(new CustomEvent('gmorning:calendar-changed'));
  }
  function savedClasses() { try { const list = window.GMorningClasses?.read?.(); return Array.isArray(list) ? list.filter(x => x && typeof x.id === 'string' && typeof x.name === 'string') : []; } catch (_) { return []; } }
  function className(item) { return savedClasses().find(x => x.id === item.classId)?.name || item.className; }
  function sameClass(a, b) { return a.classId && b.classId ? a.classId === b.classId : normalize(className(a)) === normalize(className(b)); }
  function noteFor(slot, date) { return state.notes.find(n => n.slotId === slot.id && n.date === date && sameClass(slot, n)); }
  function matchesSlot(note) { const slot = state.slots.find(s => s.id === note.slotId); return slot && slot.day === weekday(note.date) && sameClass(slot, note); }
  function noteTime(note) { return matchesSlot(note) ? state.slots.find(s => s.id === note.slotId).time : note.time; }
  function choiceKey(item) { return item.classId ? 'saved:' + item.classId : 'manual:' + normalize(item.className); }
  function refreshClassSelectors() {
    const select = $('calSavedClass'), previous = select.value; select.replaceChildren(new Option('Wpiszę nazwę poniżej', ''));
    savedClasses().forEach(c => select.add(new Option(c.name, c.id))); if ([...select.options].some(o => o.value === previous)) select.value = previous;
    classChoices = savedClasses().map(c => ({ key: 'saved:' + c.id, classId: c.id, className: c.name }));
    state.slots.forEach(s => { const key = choiceKey(s); if (!classChoices.some(c => c.key === key)) classChoices.push({ key, classId: s.classId, className: className(s) }); });
    const next = $('calNextClass'), prior = next.value; next.replaceChildren(new Option('Wybierz klasę…', '')); classChoices.forEach(c => next.add(new Option(c.className, c.key))); if (classChoices.some(c => c.key === prior)) next.value = prior;
  }
  function makeButton(label, css, action) { const b = document.createElement('button'); b.type = 'button'; b.className = css; b.textContent = label; b.addEventListener('click', action); return b; }
  function lessonButton(item, date, isNote) {
    const note = isNote ? item : noteFor(item, date); const button = makeButton('', 'cal-lesson' + (isNote ? ' cal-dated' : ''), () => openNote(isNote ? null : item, date, isNote ? item : note));
    const time = document.createElement('span'); time.className = 'cal-lesson-time'; time.textContent = isNote ? noteTime(item) + ' · zapisany termin' : item.time;
    const name = document.createElement('span'); name.className = 'cal-lesson-name'; name.textContent = className(item); button.append(time, name);
    if (note) { button.dataset.type = note.type; const badge = document.createElement('span'); badge.className = 'cal-note-badge'; badge.textContent = TYPES[note.type]; button.append(badge); }
    button.setAttribute('aria-label', className(item) + ', ' + displayDate(date) + ', ' + (isNote ? noteTime(item) : item.time) + (note ? ', ' + TYPES[note.type] : ', dodaj notatkę')); return button;
  }
  function render() {
    if (!$('calGrid')) return; const today = nowInPoland().date; $('calWeekLabel').textContent = displayDate(weekStart) + ' – ' + displayDate(addDays(weekStart, 6), true);
    const grid = $('calGrid'); grid.replaceChildren();
    for (let day = 1; day <= 7; day++) {
      const date = addDays(weekStart, day - 1), column = document.createElement('div'); column.className = 'cal-day' + (date === today ? ' cal-today' : '');
      const heading = document.createElement('div'); heading.className = 'cal-day-heading'; const h = document.createElement('h4'); h.textContent = DAYS[day - 1]; const n = document.createElement('span'); n.textContent = String(atNoon(date).getDate()); heading.append(h, n); column.append(heading);
      const slots = state.slots.filter(s => s.day === day).sort((a, b) => a.time.localeCompare(b.time)); slots.forEach(slot => column.append(lessonButton(slot, date, false)));
      const extras = state.notes.filter(note => note.date === date && !matchesSlot(note)).sort((a, b) => a.time.localeCompare(b.time)); extras.forEach(note => column.append(lessonButton(note, date, true)));
      if (!slots.length && !extras.length) { const empty = document.createElement('p'); empty.className = 'cal-day-empty'; empty.textContent = 'Bez zapisanych lekcji'; column.append(empty); }
      column.append(makeButton('+ Stała lekcja', 'cal-add-day', () => { resetSlot(); $('calWeekday').value = String(day); $('calClassName').focus(); })); grid.append(column);
    }
    const now = nowInPoland(), upcoming = state.notes.filter(n => n.date > now.date || (n.date === now.date && noteTime(n) >= now.time)).sort((a, b) => (a.date + noteTime(a)).localeCompare(b.date + noteTime(b))).slice(0, 12);
    $('calUpcoming').replaceChildren(); upcoming.forEach(note => { const row = document.createElement('div'); row.className = 'cal-upcoming-item'; const body = document.createElement('div'); const title = document.createElement('strong'); title.textContent = className(note) + ' · ' + TYPES[note.type]; const date = document.createElement('p'); date.textContent = displayDate(note.date, true) + ', ' + noteTime(note); body.append(title, date); if (note.text) { const preview = document.createElement('p'); preview.textContent = note.text.length > 120 ? note.text.slice(0, 117) + '…' : note.text; body.append(preview); } row.append(body, makeButton('Otwórz', '', () => { weekStart = monday(note.date); render(); openNote(null, note.date, note); })); $('calUpcoming').append(row); });
    $('calUpcomingEmpty').hidden = upcoming.length > 0; $('calUndo').hidden = history.length === 0; if (history.length) $('calUndo').textContent = 'Cofnij: ' + history[history.length - 1].label; refreshClassSelectors();
  }
  function resetSlot() { editingSlot = null; $('calSlotForm').reset(); $('calSlotHeading').textContent = 'Dodaj stałą lekcję'; $('calSlotSave').textContent = 'Dodaj do planu'; ['calSlotNew', 'calSlotCancel', 'calSlotDelete'].forEach(id => $(id).hidden = true); setMessage('calSlotError', ''); }
  function editSlot(slot) { editingSlot = slot.id; $('calSlotHeading').textContent = 'Edytuj stałą lekcję'; $('calSlotSave').textContent = 'Zapisz plan'; $('calWeekday').value = String(slot.day); $('calTime').value = slot.time; $('calClassName').value = className(slot); $('calSavedClass').value = slot.classId || ''; ['calSlotNew', 'calSlotCancel', 'calSlotDelete'].forEach(id => $(id).hidden = false); setMessage('calSlotError', ''); $('calClassName').focus(); }
  function closeNote() { noteContext = null; $('calNoteForm').hidden = true; $('calNoteEmpty').hidden = false; setMessage('calNoteError', ''); }
  function openNote(slot, date, existing) {
    if (!slot && existing) slot = state.slots.find(s => s.id === existing.slotId) || null;
    const base = existing || slot; if (!base) return; noteContext = { noteId: existing?.id || null, slotId: slot?.id || existing?.slotId || null, time: existing ? noteTime(existing) : slot.time, classId: base.classId || null, className: className(base) };
    $('calNoteForm').hidden = false; $('calNoteEmpty').hidden = true; $('calNoteDate').value = date; $('calNoteClass').value = noteContext.className; $('calNoteType').value = existing?.type || 'quiz'; $('calNoteText').value = existing?.text || ''; $('calNoteDelete').hidden = !existing; $('calEditSlot').hidden = !slot; setMessage('calNoteError', ''); $('calNoteHeading').textContent = noteContext.className + ' · ' + noteContext.time; $('calNoteType').focus();
  }
  function nextLesson() {
    const selected = classChoices.find(c => c.key === $('calNextClass').value); if (!selected) { status('Wybierz klasę, dla której szukasz następnej lekcji.'); $('calNextClass').focus(); return; }
    const now = nowInPoland(); const candidates = state.slots.filter(s => sameClass(s, selected)).map(slot => { let offset = (slot.day - weekday(now.date) + 7) % 7; if (offset === 0 && slot.time < now.time) offset = 7; return { slot, date: addDays(now.date, offset) }; }).sort((a, b) => (a.date + a.slot.time).localeCompare(b.date + b.slot.time));
    if (!candidates.length) { status('Dodaj najpierw stałą lekcję dla klasy „' + selected.className + '”.'); $('calClassName').value = selected.className; $('calSavedClass').value = selected.classId || ''; $('calClassName').focus(); return; }
    const next = candidates[0]; weekStart = monday(next.date); render(); openNote(next.slot, next.date, noteFor(next.slot, next.date)); status('Następna lekcja: ' + className(next.slot) + ', ' + displayDate(next.date, true) + ' o ' + next.slot.time + '.');
  }
  function exportPlan() {
    setMessage('calTransferError', ''); try { sync(); const payload = JSON.stringify({ ...state, format: 'GMorning teacher calendar', exportedAt: new Date().toISOString() }); const blob = new Blob([payload], { type: 'application/json;charset=utf-8' }); if (blob.size > MAX_BYTES) throw new Error('Kopia przekracza 250 KB.'); const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = 'gmorning-moj-tydzien-' + nowInPoland().date + '.json'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000); status('Przygotowano kopię planu i notatek.'); } catch (error) { setMessage('calTransferError', 'Nie udało się wyeksportować planu. ' + error.message); }
  }
  async function importPlan(file) {
    setMessage('calTransferError', ''); if (!file) return; if (file.size > MAX_BYTES) { setMessage('calTransferError', 'Wybierz plik JSON do 250 KB.'); $('calImportFile').value = ''; return; } $('calImport').disabled = true;
    const mode = $('calImportMode').value;
    try { const incoming = validate(JSON.parse(await file.text())); sync(); let next; if (mode === 'replace') next = incoming; else { const map = new Map(); const slots = incoming.slots.map(slot => { const id = uid('slot'); map.set(slot.id, id); return { ...slot, id }; }); const notes = incoming.notes.map(note => ({ ...note, id: uid('note'), slotId: map.get(note.slotId) || null })); next = { version: 1, slots: [...state.slots, ...slots], notes: [...state.notes, ...notes] }; } save(next, 'import planu'); resetSlot(); closeNote(); status(mode === 'replace' ? 'Wczytano plan z kopii. Możesz cofnąć tę zmianę.' : 'Dodano lekcje i notatki z kopii. Dotychczasowy plan zachowano.'); }
    catch (error) { setMessage('calTransferError', 'Nie wczytano planu. ' + (error instanceof SyntaxError ? 'Plik nie jest poprawnym JSON.' : error.message)); }
    finally { $('calImport').disabled = false; $('calImportFile').value = ''; }
  }
  function init() {
    if (ready || !$('calendarPage')) return; ready = true; weekStart = monday(nowInPoland().date);
    try { sync(); } catch (_) { setMessage('calStorageError', 'Nie udało się odczytać planu z pamięci przeglądarki. Istniejący zapis nie został zmieniony. Spróbuj odświeżyć stronę.'); }
    $('calPrevious').onclick = () => { weekStart = addDays(weekStart, -7); render(); }; $('calNext').onclick = () => { weekStart = addDays(weekStart, 7); render(); }; $('calToday').onclick = () => { weekStart = monday(nowInPoland().date); render(); }; $('calNextLesson').onclick = nextLesson;
    $('calSavedClass').onchange = () => { const chosen = savedClasses().find(c => c.id === $('calSavedClass').value); if (chosen) $('calClassName').value = chosen.name; };
    $('calClassName').addEventListener('input', () => { const selected = savedClasses().find(c => c.id === $('calSavedClass').value); if (selected && $('calClassName').value.trim() !== selected.name) $('calSavedClass').value = ''; });
    $('calSlotNew').onclick = resetSlot; $('calSlotCancel').onclick = resetSlot;
    $('calSlotForm').onsubmit = event => { event.preventDefault(); setMessage('calSlotError', ''); try { sync(); const name = text($('calClassName').value, 60, 'Nazwa klasy'), time = $('calTime').value, day = Number($('calWeekday').value); if (!validTime(time)) throw new Error('Podaj godzinę w formacie HH:MM.'); if (editingSlot && !state.slots.some(s => s.id === editingSlot)) throw new Error('Ta lekcja została usunięta w innej karcie. Dodaj nową lekcję.'); const item = { id: editingSlot || uid('slot'), day, time, className: name, classId: $('calSavedClass').value || null }; if (state.slots.some(s => s.id !== item.id && s.day === day && s.time === time && sameClass(s, item))) throw new Error('Ta klasa ma już lekcję w tym dniu i o tej godzinie.'); const next = copy(state); next.slots = editingSlot ? next.slots.map(s => s.id === editingSlot ? item : s) : [...next.slots, item]; save(next, editingSlot ? 'edycję lekcji' : 'dodanie lekcji'); resetSlot(); status('Zapisano cotygodniową lekcję: ' + name + ', ' + DAYS[day - 1] + ', ' + time + '. Notatki zachowują swoje daty.'); } catch (error) { setMessage('calSlotError', 'Nie zapisano lekcji. ' + error.message); } };
    $('calSlotDelete').onclick = () => { if (!editingSlot) return; try { sync(); const next = copy(state); next.slots = next.slots.filter(s => s.id !== editingSlot); save(next, 'usunięcie lekcji'); resetSlot(); closeNote(); status('Usunięto stałą lekcję. Zapisane notatki do konkretnych dat pozostają w kalendarzu. Możesz cofnąć usunięcie.'); } catch (error) { setMessage('calSlotError', 'Nie usunięto lekcji. ' + error.message); } };
    $('calNoteClose').onclick = closeNote; $('calEditSlot').onclick = () => { const slot = state.slots.find(s => s.id === noteContext?.slotId); if (slot) editSlot(slot); };
    $('calNoteForm').onsubmit = event => { event.preventDefault(); if (!noteContext) return; setMessage('calNoteError', ''); try { sync(); const date = $('calNoteDate').value; atNoon(date); const textValue = text($('calNoteText').value, 2000, 'Notatka', true, true); const item = { id: noteContext.noteId || uid('note'), slotId: noteContext.slotId, date, time: noteContext.time, className: noteContext.className, classId: noteContext.classId, type: $('calNoteType').value, text: textValue }; if (state.notes.some(n => n.id !== item.id && n.slotId === item.slotId && n.date === date && sameClass(n, item))) throw new Error('Ta lekcja ma już notatkę na wybraną datę. Otwórz ją w kalendarzu.'); const next = copy(state); next.notes = next.notes.some(n => n.id === item.id) ? next.notes.map(n => n.id === item.id ? item : n) : [...next.notes, item]; save(next, 'zapis notatki'); weekStart = monday(date); render(); openNote(null, date, item); status('Zapisano: ' + TYPES[item.type] + ', ' + item.className + ', ' + displayDate(date, true) + '.'); } catch (error) { setMessage('calNoteError', 'Nie zapisano notatki. ' + error.message); } };
    $('calNoteDelete').onclick = () => { if (!noteContext?.noteId) return; try { sync(); const next = copy(state); next.notes = next.notes.filter(n => n.id !== noteContext.noteId); save(next, 'usunięcie notatki'); closeNote(); status('Usunięto notatkę. Możesz cofnąć tę zmianę.'); } catch (error) { setMessage('calNoteError', 'Nie usunięto notatki. ' + error.message); } };
    $('calUndo').onclick = () => { if (!history.length) return; try { const previous = history[history.length - 1]; localStorage.setItem(KEY, JSON.stringify(previous.state)); state = copy(previous.state); history.pop(); resetSlot(); closeNote(); render(); status('Cofnięto ostatnią zmianę.'); } catch (error) { setMessage('calStorageError', 'Nie udało się cofnąć zmiany. ' + error.message); } };
    $('calExport').onclick = exportPlan; $('calImport').onclick = () => $('calImportFile').click(); $('calImportFile').onchange = event => importPlan(event.target.files?.[0]);
    window.addEventListener('gmorning:classes-changed', () => { render(); if (noteContext) $('calNoteClass').value = className(noteContext); });
    window.addEventListener('storage', event => { if (event.key !== KEY && event.key !== null) return; try { sync(); history = []; resetSlot(); closeNote(); setMessage('calStorageError', ''); render(); status('Plan zaktualizowano w innej karcie.'); } catch (_) { setMessage('calStorageError', 'Nie udało się odczytać aktualizacji planu w innej karcie.'); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); }); render();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true }); else init();
})();
