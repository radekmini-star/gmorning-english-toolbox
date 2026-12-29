/* GMorning! Lesson Studio — public resources search. No class or student data is indexed. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  if (!$('searchPage')) return;
  const TYPE_LABELS = {material:'Materiał', game:'Gra', speaking:'Speaking', lesson:'Zadanie', tool:'Narzędzie'};
  const TYPE_FILTERS = new Set(['all', ...Object.keys(TYPE_LABELS)]);
  const PAGE_SIZE = 24;
  const filters = Array.from($('searchFilters').querySelectorAll('[data-search-type]'), button =>
    ({button, key:button.dataset.searchType, label:button.textContent}));
  let docs = [], loaded = false, missing = [], query = '', type = 'all', limit = PAGE_SIZE, debounce;

  function normalize(value) {
    return String(value || '').toLocaleLowerCase('pl').replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’‘]/g, "'");
  }
  function searchable(value) {
    if (Array.isArray(value)) return value.map(searchable).join(' ');
    if (value && typeof value === 'object') return Object.values(value).map(searchable).join(' ');
    return String(value ?? '');
  }
  function gradeLabel(grade) {
    const key = String(grade);
    return key === 'preschool' ? 'Przedszkole' : key === 'zero' ? 'Zerówka' : /^[1-8]$/.test(key) ? `Klasa ${key}` : '';
  }
  function gradesLabel(grades) { return [...new Set((grades || []).map(gradeLabel).filter(Boolean))].join(' · '); }
  function textbookLabel(value) {
    if (typeof value === 'string') return value.trim();
    if (!value || typeof value !== 'object') return '';
    return [value.series, value.grade].filter(part => typeof part === 'string' || (typeof part === 'number' && Number.isFinite(part))).map(part => String(part).trim()).filter(Boolean).join(' ');
  }
  function externalMaterialURL(value) {
    if (window.GMorningOffers.isTeacherStore(value)) return value;
    try { const url = new URL(value); return url.protocol === 'https:' && ['zlotynauczyciel.pl','www.zlotynauczyciel.pl'].includes(url.hostname) ? url.href : null; }
    catch { return null; }
  }
  function addDoc(item, extra) {
    const text = searchable([item.title, item.description, item.meta, TYPE_LABELS[item.type], extra]);
    const gradeTags = [...String(item.meta || '').matchAll(/\bKlasa\s+([1-8])\b/gi)].map(match => match[1]);
    docs.push({...item, gradeTags, searchText:normalize(text), searchTitle:normalize(item.title)});
  }
  function addCatalog(products) {
    // Match the newest-first order and tie break used in "Co nowego".
    const published = p => Date.parse(p.addedAt) || Date.parse(p.snapshotDate) || 0;
    (products || []).slice().reverse().sort((a,b) => published(b) - published(a)).forEach(p => {
      const download = p.free && /^downloads\/[A-Za-z0-9_-]+\.pdf$/.test(p.url);
      const url = download ? p.url : externalMaterialURL(p.url); if (!url || !p.title) return;
      const grades = p.categories?.includes("dla-nauczyciela") ? "Dla nauczyciela" : gradesLabel(p.grades?.length ? p.grades : p.primaryGrades);
      const textbook = textbookLabel(p.textbook);
      const categories = (p.categories || []).map(c => c === 'przedszkole' ? 'przedszkole' : c === 'zerowka' ? 'zerówka' : c.replace(/-/g,' '));
      addDoc({id:`material:${p.id}`, type:'material', title:p.title, description:p.description || '', meta:[grades,p.format,textbook].filter(Boolean).join(' · '), free:!!p.free, url, download, film:p.film, external:!download, action:download ? 'Pobierz PDF ↓' : window.GMorningOffers.offerLabel(url)}, [p.tags,categories,textbook,p.languageLevel,p.free?'darmowe za darmo bezpłatne free':'', 'materiały karta pracy karty worksheets']);
    });
  }
  function addSpeaking(cards) {
    const labels = {question:'Pytanie',pair:'Rozmowa w parze',choice:'Wybór i uzasadnienie',challenge:'Wyzwanie'};
    (cards || []).forEach(c => {
      if (!c.id || !c.question) return;
      addDoc({id:`speaking:${c.id}`,type:'speaking', title:c.question, description:c.instruction || c.hint || '', meta:[c.topic,labels[c.type],gradesLabel(c.grades)].filter(Boolean).join(' · '),route:'speaking',event:'gmorning:open-speaking',detail:{id:c.id},action:'Otwórz tę kartę speaking'}, [c.topic,c.hint,'angielski mówienie rozmowa konwersacje speaking']);
    });
  }
  function addUnits(units) {
    (units || []).forEach(u => {
      if (!u.id || !u.textbook) return;
      const grades = u.grades?.length ? u.grades : (u.grade ? [u.grade] : []);
      addDoc({id:`lesson:${u.id}`,type:'lesson',title:u.curriculumBank?`${u.textbook} · ${u.title}`:`${u.textbook} · Unit ${u.unit}`,description:u.title || (u.topics || []).join(', '),meta:[gradesLabel(grades),'Zadanie na 5 minut lub zastępstwo'].filter(Boolean).join(' · '),route:'lekcja',event:'gmorning:open-unit',detail:{id:u.id,grade:Number(u.grade || grades[0]) || null},action:u.curriculumBank?'Przygotuj zadanie z tego tematu':'Przygotuj zadanie z tego unitu'}, [u.topics,u.content,'podręcznik podręczniki bank temat unit lekcja zadanie ćwiczenie pięć minut 5 minut zastępstwo']);
    });
  }
  function addGames(games) {
    (games || []).forEach(g => {
      if (!g.title || !/^games\/[a-z0-9-]+\.html$/.test(g.url || '')) return;
      const thumbnail = /^assets\/game-previews\/[a-z0-9-]+\.(?:jpg|jpeg|webp|png)$/.test(g.thumbnail || '') ? g.thumbnail : null;
      const dimension = (value, fallback) => Number.isInteger(value) && value > 0 && value <= 4096 ? value : fallback;
      addDoc({id:`game:${g.id}`,type:'game',title:g.title,description:g.description || '',meta:[gradesLabel(g.grades),g.level,'Otwiera się w nowej karcie'].filter(Boolean).join(' · '),url:g.url,external:true,action:'Otwórz grę',thumbnail,thumbnailAlt:typeof g.thumbnailAlt === 'string' && g.thumbnailAlt.trim() ? g.thumbnailAlt : `Podgląd gry ${g.title}`,thumbnailWidth:dimension(g.thumbnailWidth,1280),thumbnailHeight:dimension(g.thumbnailHeight,800)}, [g.topics,'gra gry game games zabawa']);
    });
  }
  const TOOLS = [
    {id:'latest',title:'Co nowego w Toolboxie?',description:'10 ostatnio dodanych gier i materiałów do lekcji angielskiego.',route:'nowosci',keywords:'nowości ostatnie najnowsze nowo dodane materiały gry toolbox'},
    {id:'reveal',title:'Odsłoń i opowiedz',description:'Odsłaniaj fragmenty obrazka. Uczniowie zgadują po angielsku, co widzą i co się dzieje.',route:'odslon',keywords:'obrazek odsłanianie obrazka zgadywanie speaking picture reveal'},
    {id:'wheel',title:'Koło tematów',description:'Zakręć kołem i wylosuj temat do rozmowy po angielsku.',route:'speaking',tabId:'tab-wheel',keywords:'koło losowanie tematy speaking wheel spin'},
    {id:'noise',title:'Miernik hałasu',description:'Ustaw próg głośności i licz dzwoneczki podczas pracy w klasie. Włącz mikrofon lub wypróbuj demo.',route:'halas',keywords:'hałas hałasu miernik cisza głośność głośno mikrofon licznik dzwoneczków dzwonek dźwięk noise meter bell'},
    {id:'timer',title:'Minutnik',description:'Ustaw czas zadania i wyświetl odliczanie dla klasy.',route:'speaking',tabId:'tab-timer',keywords:'timer czas zegar odliczanie licznik minutnik'},
    {id:'daily',title:'Daily Activities',description:'Ułóż plan lekcji i odmierzaj czas kolejnych aktywności, korzystając ze świateł i sygnału dźwiękowego.',route:'plan',keywords:'plan lekcji aktywności timer minutnik światła zielone pomarańczowe czerwone dźwięk daily activities'},
    {id:'whiteboard',title:'Biała tablica',description:'Pisz na klawiaturze, dodawaj pola tekstowe i dobieraj czcionki, kolory oraz wielkość tekstu.',route:'tablica',keywords:'tablica tekst pisanie czcionka kolor pełny ekran whiteboard'},
    {id:'coupons',title:'Skrzynia kuponów klasy',description:'Otwórz skrzynię i odkryj nagrodę za dobre zachowanie lub aktywność całej klasy.',route:'kupony',keywords:'kupon kupony nagroda skarb skrzynia zachowanie aktywność kahoot bez kartkówki'},
    {id:'worksheets',title:'Live Worksheets',description:'Uzupełniaj interaktywne karty pracy lub utwórz własną kartę i przygotuj ją do wydruku albo zapisu jako PDF.',route:'karty',keywords:'live leave worksheets karta karty pracy uzupełnianie PDF druk drukowanie'},
    {id:'classes',title:'Moje klasy',description:'Zapisuj listy klas i wracaj do nich podczas kolejnych lekcji.',route:'klasy',keywords:'klasa klasy lista uczniowie uczeń imiona nazwiska zapisz'},
    {id:'calendar',title:'Mój tydzień',description:'Wpisz swój plan i zanotuj, co przygotować na następną lekcję danej klasy.',route:'kalendarz',keywords:'kalendarz plan tygodnia harmonogram kartkówka sprawdzian pytanie prezentacja następna lekcja'},
    {id:'groups',title:'Losowanie par',description:'Podziel klasę na pary lub grupy do wspólnego zadania.',route:'speaking',tabId:'tab-groups',keywords:'losowanie pary grupy drużyny uczniowie podział'},
    {id:'speaking',title:'Karty speaking',description:'Wybieraj pytania, rozmowy w parach i wyzwania dopasowane do klasy oraz tematu.',route:'speaking',tabId:'tab-speaking',keywords:'speaking mówienie rozmowa konwersacje pytania'},
    {id:'quick-lesson',title:'Lekcja na szybko',description:'Wybierz klasę, podręcznik lub bank zadań i temat, a następnie przygotuj krótkie zadanie na lekcję lub zastępstwo.',route:'lekcja',keywords:'zastępstwo ostatnie 5 pięć minut podręcznik unit generowanie zadania'},
    {id:'free',title:'Darmowe materiały',description:'Pobierz darmowe pliki PDF i zobacz bezpłatne materiały na Złotym Nauczycielu.',route:'darmowe',keywords:'darmowe bezpłatne za darmo free materiały'}
  ];
  function addTools() {
    TOOLS.forEach(t => addDoc({id:`tool:${t.id}`,type:'tool',title:t.title,description:t.description,meta:'Narzędzie Lesson Studio',route:t.route,event:t.tabId?'gmorning:open-tool':null,detail:t.tabId?{tabId:t.tabId,route:t.route}:null,action:'Otwórz narzędzie'},t.keywords));
    [
      {id:'havegot',title:'What have you got?',description:'Interaktywna karta pracy z have got i has got.',meta:'A1 · have got',keywords:'have got has got rzeczy przedmioty'},
      {id:'food',title:'A little food practice',description:'Uzupełniaj zadania dotyczące jedzenia i napojów.',meta:'A1 · food and drinks',keywords:'jedzenie żywność napoje food drinks'},
      {id:'past',title:'What happened yesterday?',description:'Przećwicz opowiadanie o przeszłości w zadaniach z Past Simple.',meta:'A2 · Past Simple',keywords:'Past Simple wczoraj przeszłość czasowniki'}
    ].forEach(t => addDoc({id:`worksheet:${t.id}`,type:'lesson',title:t.title,description:t.description,meta:`Live Worksheets · ${t.meta}`,route:'karty',event:'gmorning:open-worksheet',detail:{template:t.id},action:'Otwórz kartę pracy'}, [t.keywords,'karta karty pracy worksheets live interaktywne PDF']));
  }
  function termsFor(value) {
    const aliases = {klasy:'klasa',klasie:'klasa',klase:'klasa',material:'material',materialy:'material',materialow:'material',darmowy:'darmow',darmowe:'darmow',darmowych:'darmow',zwierzat:'zwierz',zwierzeta:'zwierz',zwierzecy:'zwierz',narzedzia:'narzedz',narzedzie:'narzedz',zadania:'zadan',zadanie:'zadan',zadaniu:'zadan',uczniowie:'uczni',uczniow:'uczni',ucznia:'uczni'};
    return normalize(value).split(/[^a-z0-9]+/).filter(Boolean).map(t => aliases[t] || t).slice(0,20);
  }
  function browseAll(items) {
    // Keep pairs together on desktop and show every category in the first batch.
    const groups = ['material','game','tool','speaking','lesson'].map(kind =>
      items.filter(doc => doc.type === kind));
    const ordered = [];
    const longest = Math.max(...groups.map(group => group.length));
    for (let i = 0; i < longest; i += 2) {
      for (const group of groups) ordered.push(...group.slice(i, i + 2));
    }
    return ordered;
  }
  function findMatches() {
    const tokens = termsFor(query), terms = [], grades = [];
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i] === 'klasa' && /^[1-8]$/.test(tokens[i + 1] || '')) grades.push(tokens[++i]);
      else terms.push(tokens[i]);
    }
    const matches = docs.filter(d => grades.every(g => d.gradeTags.includes(g)) && terms.every(t => d.searchText.includes(t)));
    const counts = {all:matches.length};
    for (const doc of matches) counts[doc.type] = (counts[doc.type] || 0) + 1;
    let result = type === 'all' ? matches : matches.filter(d => d.type === type);
    if (tokens.length) result = result.map(d => ({doc:d,score:(d.searchTitle.includes(normalize(query))?50:0)+terms.reduce((s,t)=>s+(d.searchTitle.includes(t)?5:0),0)})).sort((a,b)=>b.score-a.score || a.doc.title.localeCompare(b.doc.title,'pl')).map(r=>r.doc);
    return {result, counts};
  }
  function el(tag, className, value) {
    const node = document.createElement(tag); if (className) node.className = className; if (value != null) node.textContent = value; return node;
  }
  function openResult(item) {
    const emit = () => { if (item.event) window.dispatchEvent(new CustomEvent(item.event,{detail:item.detail})); };
    const hash = `#${item.route}`;
    if (location.hash === hash) emit();
    else {
      window.addEventListener('hashchange',emit,{once:true});
      location.hash = hash;
    }
  }
  let previewDialog, previewOpener;
  function getPreviewDialog() {
    if (previewDialog) return previewDialog;
    const dialog = el('dialog','game-preview-dialog');
    dialog.id = 'gamePreviewDialog';
    dialog.setAttribute('aria-labelledby','gamePreviewTitle');
    dialog.setAttribute('aria-describedby','gamePreviewNote');
    const header = el('div','game-preview-header');
    const heading = el('h2',''); heading.id = 'gamePreviewTitle';
    const close = el('button','game-preview-close','Zamknij ×'); close.type = 'button';
    close.setAttribute('aria-label','Zamknij podgląd gry');
    close.addEventListener('click',()=>dialog.close());
    header.append(heading,close);
    const picture = el('img','game-preview-large'); picture.id = 'gamePreviewImage'; picture.decoding = 'async';
    const failed = el('p','game-preview-unavailable','Podgląd jest chwilowo niedostępny. Możesz otworzyć grę poniżej.');
    failed.id = 'gamePreviewUnavailable'; failed.hidden = true;
    picture.addEventListener('error',()=>{picture.hidden=true;failed.hidden=false;});
    const footer = el('div','game-preview-footer');
    const note = el('p','','Rzeczywisty widok gry. Otwórz ją, aby rozpocząć zabawę.'); note.id = 'gamePreviewNote';
    const open = el('a','game-preview-open','Otwórz grę'); open.id = 'gamePreviewOpen'; open.target = '_blank'; open.rel = 'noopener noreferrer';
    footer.append(note,open); dialog.append(header,picture,failed,footer);
    dialog.addEventListener('close',()=>{
      document.body.classList.remove('game-preview-is-open');
      if (previewOpener?.isConnected) previewOpener.focus({preventScroll:true});
      previewOpener=null;
    });
    dialog.addEventListener('click',event=>{
      if(event.target!==dialog)return;
      const bounds=dialog.getBoundingClientRect();
      if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close();
    });
    document.body.append(dialog); previewDialog=dialog; return dialog;
  }
  function showGamePreview(item, opener) {
    const dialog=getPreviewDialog();
    if(typeof dialog.showModal!=='function'){window.open(item.url,'_blank','noopener,noreferrer');return;}
    previewOpener=opener;
    $('gamePreviewTitle').textContent=item.title;
    const image=$('gamePreviewImage');image.hidden=false;image.alt=item.thumbnailAlt;image.width=item.thumbnailWidth;image.height=item.thumbnailHeight;
    $('gamePreviewUnavailable').hidden=true;
    const open=$('gamePreviewOpen');open.href=item.url;open.setAttribute('aria-label',`Otwórz grę ${item.title} (nowa karta)`);
    image.src=item.thumbnail;
    dialog.showModal();document.body.classList.add('game-preview-is-open');
    dialog.querySelector('.game-preview-close').focus({preventScroll:true});
  }
  function gameThumbnail(item) {
    const button=el('button','game-thumbnail');button.type='button';
    button.setAttribute('aria-label',`Powiększ podgląd: ${item.title}`);button.setAttribute('aria-haspopup','dialog');
    const image=el('img','');image.alt=item.thumbnailAlt;image.width=item.thumbnailWidth;image.height=item.thumbnailHeight;image.loading='lazy';image.decoding='async';
    const label=el('span','game-thumbnail-label','Powiększ podgląd');
    const unavailable=el('span','game-thumbnail-fallback');unavailable.hidden=true;
    unavailable.append(el('strong','',item.title),el('span','','Podgląd chwilowo niedostępny'));
    image.addEventListener('error',()=>{image.hidden=true;label.hidden=true;unavailable.hidden=false;button.disabled=true;button.classList.add('is-unavailable');button.setAttribute('aria-label',`Podgląd gry ${item.title} jest chwilowo niedostępny`);});
    image.src=item.thumbnail;
    button.append(image,label,unavailable);
    button.addEventListener('click',()=>showGamePreview(item,button));
    return button;
  }
  function card(item) {
    const article=el('article','search-result');article.dataset.kind=item.type;
    if(item.type==='game'&&item.thumbnail){article.classList.add('has-game-thumbnail');article.append(gameThumbnail(item));}
    const badges=el('div','search-result-badges'),badge=el('span','search-result-kind',TYPE_LABELS[item.type]);badge.dataset.kind=item.type;badges.append(badge);
    if(item.free)badges.append(el('span','search-result-extra',item.download?'Freebie':'Darmowy'));
    article.append(badges,el('h2','',item.title));
    if(item.description)article.append(el('p','search-result-description',item.description));
    if(item.meta)article.append(el('p','search-result-meta',item.meta));
    const action=el('a','',item.action);action.href=item.url || `#${item.route}`;
    const arrow=el('span','',item.external?'↗':'→');arrow.setAttribute('aria-hidden','true');action.append(arrow);
    if(item.download) action.download='';
    if(item.external){action.target='_blank';action.rel='noopener noreferrer';action.setAttribute('aria-label',`${item.action}: ${item.title} (nowa karta)`);}
    else if(item.event)action.addEventListener('click',e=>{if(e.button===0&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();openResult(item);}});
    if(item.download && /^[a-z0-9-]+[.]html$/.test(item.film || '')){
      const watch=el('a','','▶ Obejrzyj film');watch.href=item.film;watch.target='_blank';watch.rel='noopener';article.append(watch);
    }
    article.append(action);
    if(item.download) window.GMorningDownloads?.attach(action, article);
    return article;
  }
  function render() {
    const {result, counts}=findMatches();
    $('searchResults').replaceChildren(...result.slice(0,limit).map(card));
    $('searchEmpty').hidden=!loaded || result.length>0;
    $('searchMore').hidden=result.length<=limit;
    for (const {button, key, label} of filters) {
      button.setAttribute('aria-pressed', String(key === type));
      button.textContent = loaded ? `${label} (${counts[key] || 0})` : label;
    }
    $('searchSuggestions').hidden=!!query.trim();
    if(!loaded)$('searchStatus').textContent='Wczytuję materiały i pomysły…';
    else $('searchStatus').textContent=`Wyniki${query.trim()?` dla „${query.trim()}”`:''} · ${result.length>limit?`${limit} z `:''}${result.length}`;
    if(loaded&&missing.length)$('searchStatus').textContent+=` Nie udało się wczytać: ${missing.join(', ')}. Odśwież stronę, aby spróbować ponownie.`;
  }
  function getRoute() { return location.hash.slice(1).split('?')[0]; }
  function updateHash(replace=false) {
    const current=getRoute(),route=current==='gry'&&type==='game'?'gry':'szukaj';
    const params=new URLSearchParams();if(query.trim())params.set('q',query.trim());if(type!=='all'&&route!=='gry')params.set('type',type);
    const hash=`#${route}${params.size?'?'+params.toString():''}`;
    if(replace)history.replaceState(null,'',hash);else if(location.hash!==hash)location.hash=hash;
    setPageHeading(route);
  }
  function setPageHeading(route) {
    const isGames=route==='gry';
    $('searchEyebrow').textContent=isGames?'CZAS NA WSPÓLNĄ ZABAWĘ':'JEDNO HASŁO, WIELE POMYSŁÓW';
    $('searchHeading').textContent=isGames?'Gry na dobrą lekcję.':'Szukaj w Lesson Studio.';
    $('searchIntro').textContent=isGames?'Zobacz, jak wyglądają gry. Kliknij miniaturę, aby powiększyć podgląd, lub otwórz grę w nowej karcie. Szukaj po temacie lub klasie.':'Materiały, gry, speaking i narzędzia. Wpisz temat, podręcznik albo pomysł na lekcję.';
  }
  function syncFromHash() {
    clearTimeout(debounce);
    const route=getRoute();if(!['szukaj','gry'].includes(route))return;
    const params=new URLSearchParams(location.hash.split('?').slice(1).join('?'));
    query=(params.get('q')||'').slice(0,120);const chosen=params.get('type');type=TYPE_FILTERS.has(chosen)?chosen:route==='gry'?'game':'all';limit=PAGE_SIZE;
    $('siteSearchInput').value=query;if($('globalSearchInput'))$('globalSearchInput').value=query;
    setPageHeading(route);render();
  }
  function submitQuery(value) {
    clearTimeout(debounce);query=String(value||'').slice(0,120);limit=PAGE_SIZE;
    $('siteSearchInput').value=query;if($('globalSearchInput'))$('globalSearchInput').value=query;
    updateHash();render();
  }
  $('siteSearchForm').addEventListener('submit',e=>{e.preventDefault();submitQuery($('siteSearchInput').value);});
  $('globalSearchForm')?.addEventListener('submit',e=>{e.preventDefault();type='all';submitQuery($('globalSearchInput').value);});
  $('siteSearchInput').addEventListener('input',()=>{clearTimeout(debounce);debounce=setTimeout(()=>{query=$('siteSearchInput').value.slice(0,120);limit=PAGE_SIZE;if($('globalSearchInput'))$('globalSearchInput').value=query;updateHash(true);render();},160);});
  $('searchFilters').addEventListener('click',e=>{const b=e.target.closest('[data-search-type]');if(!b)return;clearTimeout(debounce);query=$('siteSearchInput').value.slice(0,120);type=b.dataset.searchType;limit=PAGE_SIZE;updateHash();render();});
  $('searchSuggestions').addEventListener('click',e=>{const b=e.target.closest('[data-search-query]');if(b)submitQuery(b.dataset.searchQuery);});
  $('searchMore').addEventListener('click',()=>{limit+=PAGE_SIZE;render();});
  window.addEventListener('gmorning:page',syncFromHash);
  window.addEventListener('hashchange',syncFromHash);
  window.addEventListener('hashchange',()=>{if(previewDialog?.open)previewDialog.close();});

  syncFromHash();
  const sources=[
    ['data/catalog.json','products','materiały',addCatalog],
    ['data/speaking.json','cards','speaking',addSpeaking],
    ['data/units.json','units','zadania z unitów',addUnits],
    ['data/games.json','games','gry',addGames]
  ];
  Promise.allSettled(sources.map(async([url,key])=>{const response=await fetch(url,{cache:'no-cache'});if(!response.ok)throw new Error(`HTTP ${response.status}`);const data=await response.json();if(!Array.isArray(data[key]))throw new Error('Invalid data');return data[key];})).then(results=>{
    results.forEach((result,index)=>{if(result.status==='fulfilled')sources[index][3](result.value);else missing.push(sources[index][2]);});
    addTools();
    docs = browseAll(docs);
    loaded=true;render();
  });
})();
