(()=>{'use strict';
const $=id=>document.getElementById(id);
const fetchJSON=async path=>{const r=await fetch(path,{cache:'no-cache'});if(!r.ok)throw new Error('Nie udało się wczytać danych.');return r.json();};
const clean=s=>String(s||'').toLocaleLowerCase('pl').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l');
const shuffle=list=>{const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const gradeName=g=>g==='preschool'?'Przedszkole':g==='zero'?'Zerówka':'Klasa '+g;
const modeNames={question:'Pytanie',pair:'Rozmowa w parze',choice:'Wybierz i uzasadnij',challenge:'Małe wyzwanie'};
const pageMap={nowosci:'latestPage',szukaj:'searchPage',gry:'searchPage',materialy:'catalogPage',darmowe:'catalogPage',speaking:'toolsPage',odslon:'revealPage',lekcja:'lessonPage',kupony:'couponsPage',plan:'dailyPage',tablica:'whiteboardPage',klasy:'classesPage',kalendarz:'calendarPage',karty:'worksheetsPage'};
let routeName='materialy';let catalog=null;let category='all';let limit=12;let searchTimer;const thumbnailCache=new Map();
function route(){const [raw,query='']=location.hash.replace(/^#/,'').split('?');routeName=raw==='halas'?'speaking':pageMap[raw]?raw:'materialy';document.querySelectorAll('.studio-page').forEach(p=>p.hidden=p.id!==pageMap[routeName]);document.querySelectorAll('.studio-nav a[data-route]').forEach(a=>{const on=a.dataset.route===routeName;a.classList.toggle('active',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});if($('mobilePagePicker'))$('mobilePagePicker').value=routeName;
 if(routeName==='nowosci'){window.scrollTo({top:0,behavior:'instant'});renderLatest();}
 if(routeName==='materialy'||routeName==='darmowe'){const q=new URLSearchParams(query);category=q.get('klasa')||'all';$('catalogSearch').value=q.get('q')||'';$('catalogType').value=q.get('typ')||'all';limit=12;renderCatalog();}
 window.dispatchEvent(new CustomEvent('gmorning:page',{detail:{route:routeName,id:pageMap[routeName]}}));}
window.addEventListener('hashchange',route);$('mobilePagePicker').addEventListener('change',()=>{location.hash=$('mobilePagePicker').value;});
window.addEventListener('gmorning:class-loaded',()=>{location.hash='speaking';$('tab-groups').click();});
function catalogHash(){const qs=new URLSearchParams();if(category!=='all')qs.set('klasa',category);if($('catalogSearch').value.trim())qs.set('q',$('catalogSearch').value.trim());if($('catalogType').value!=='all')qs.set('typ',$('catalogType').value);history.replaceState(null,'','#'+routeName+(qs.size?'?'+qs.toString():''));}
function isTeacherStore(url) {
  return typeof url === 'string' && /^https:\/\/sklepnauczyciela\.pl\/downloads\/[a-z0-9-]+\/$/.test(url);
}
function offerLabel(url) {
  return isTeacherStore(url) ? 'Zobacz w Sklepie Nauczyciela' : 'Zobacz na Złotym Nauczycielu';
}
window.GMorningOffers = Object.freeze({isTeacherStore, offerLabel});
function safeOffer(url){if(isTeacherStore(url))return url;try{const u=new URL(url);return u.protocol==='https:'&&u.hostname==='zlotynauczyciel.pl'&&u.pathname.startsWith('/pl_PL/products/')?url:null;}catch{return null;}}
function makeEl(tag,cls,txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el;}
async function setThumbnail(img,p){let promise=thumbnailCache.get(p.thumbnailGroup);if(!promise){promise=fetchJSON('data/thumbnails-'+p.thumbnailGroup+'.json');thumbnailCache.set(p.thumbnailGroup,promise);}try{const data=await promise;const src=data[p.id];if(img.isConnected&&typeof src==='string'&&src.startsWith('data:image/webp;base64,'))img.src=src;}catch{if(img.isConnected){img.hidden=true;img.parentElement.append(makeEl('span','small','GMorning!English'));}}}
// Derive the newest items from the public catalogues. No separate list to maintain.
const latestDate = new Intl.DateTimeFormat('pl-PL', {day:'numeric', month:'long', year:'numeric', timeZone:'Europe/Warsaw'});
let latestRequest = 0;
function latestItems(products, games) {
  const candidates = [];
  function collect(source, game) {
    const entries = game ? source?.games : source?.products;
    if (!Array.isArray(entries)) return;
    // Games are prepended, while the materials catalogue appends new publications.
    for (const item of (game ? entries : entries.slice().reverse())) {
      if (!item?.id || !item.title || !item.url) continue;
      const download = !game && item.free && /^downloads\/[A-Za-z0-9_-]+\.pdf$/.test(item.url);
      if (game ? !/^games\/[a-z0-9-]+\.html$/.test(item.url) : !download && !safeOffer(item.url)) continue;
      const stamp = [item.addedAt, item.snapshotDate, source.updatedAt]
        .map(date => Date.parse(date)).find(Number.isFinite);
      if (stamp === undefined) continue;
      candidates.push({item, game, download, stamp});
    }
  }
  collect(games,true);
  collect(products,false);
  const keys = new Set(), urls = new Set(), items = [];
  for (const entry of candidates.sort((a,b) => b.stamp - a.stamp)) {
    const key = (entry.game ? 'game:' : 'product:') + entry.item.id;
    if (keys.has(key) || urls.has(entry.item.url)) continue;
    keys.add(key);
    urls.add(entry.item.url);
    items.push(entry);
    if (items.length === 10) break;
  }
  return items;
}
function latestGrades(item) {
  if (item.categories?.includes('dla-nauczyciela')) return 'Dla nauczyciela';
  const grades = item.grades?.length ? item.grades : item.primaryGrades || [];
  const labels = grades.filter(g=>['preschool','zero'].includes(g)).map(gradeName);
  const numbers = [...new Set(grades.map(Number).filter(n=>Number.isInteger(n) && n>=1 && n<=8))].sort((a,b)=>a-b);
  if (numbers.length === 1) labels.push(gradeName(numbers[0]));
  if (numbers.length > 1) labels.push('Klasy ' + (numbers.at(-1)-numbers[0]+1 === numbers.length
    ? numbers[0]+'–'+numbers.at(-1) : numbers.join(', ')));
  if (!labels.length && item.categories?.includes('zerowka')) labels.push('Zerówka');
  if (!labels.length && item.categories?.includes('przedszkole')) labels.push('Przedszkole');
  return labels.join(' · ');
}
function latestCard({item, game, download, stamp}, index) {
  const card = makeEl('article','latest-card');
  card.dataset.kind = game ? 'game' : download ? 'pdf' : 'material';
  const link = makeEl('a','latest-link');
  const film = download && /^[a-z0-9-]+[.]html$/.test(item.film || '');
  link.href = film ? item.film : item.url;
  if (download && !film) link.download = '';
  else { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
  const action = film ? 'Obejrzyj film i pobierz PDF' : game ? 'Otwórz grę' : download ? 'Pobierz PDF' : offerLabel(item.url);
  link.setAttribute('aria-label',action+' – '+item.title+(download?'':' (nowa karta)'));
  const wrap = makeEl('div','latest-picture');
  const img = makeEl('img');
  img.alt = '';
  img.decoding = 'async';
  if (index>3) img.loading = 'lazy';
  const fallback = () => { wrap.replaceChildren(makeEl('span','',game?'GMorning! Games':'GMorning!English')); };
  img.addEventListener('error',fallback,{once:true});
  wrap.append(img);
  const body = makeEl('div','latest-copy');
  const meta = makeEl('div','latest-meta');
  const label = film ? 'Film + bezpłatny PDF' : game ? 'Gra' : download ? 'Darmowy PDF' : item.free ? 'Bezpłatny materiał' : item.format || 'Materiał';
  const time = makeEl('time','',latestDate.format(stamp));
  time.dateTime = new Date(stamp).toISOString();
  meta.append(makeEl('span','latest-type',label),time);
  const details = [latestGrades(item),item.level || item.languageLevel].filter(Boolean).join(' · ');
  body.append(meta,makeEl('h2','',item.title));
  if (details) body.append(makeEl('p','latest-grades',details));
  if (!index && item.description) body.append(makeEl('p','latest-blurb',item.description));
  const cta = makeEl('span','latest-action',action);
  const arrow = document.createElementNS('http://www.w3.org/2000/svg','svg');
  arrow.setAttribute('viewBox','0 0 24 24');
  arrow.setAttribute('aria-hidden','true');
  const path = document.createElementNS(arrow.namespaceURI,'path');
  path.setAttribute('d',download?'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5':'M6 18 18 6M6 6h12v12');
  arrow.append(path);
  cta.append(arrow);
  body.append(cta);
  if (download && !film) window.GMorningDownloads?.attach(link, body);
  link.append(wrap,body);
  card.append(link);
  if (game && /^assets\/game-previews\/[a-z0-9-]+\.(?:jpg|jpeg|webp|png)$/.test(item.thumbnail)) img.src = item.thumbnail;
  else if (!game && Number.isInteger(item.thumbnailGroup)) setThumbnail(img,item).then(()=>{
    if (!img.hasAttribute('src')) fallback();
  });
  else fallback();
  return card;
}
async function renderLatest() {
  const request = ++latestRequest;
  const grid = $('latestGrid'), status = $('latestStatus');
  grid.setAttribute('aria-busy','true');
  if (!grid.children.length) status.textContent = 'Wczytuję nowości…';
  $('latestRetry').hidden = true;
  const sources = await Promise.allSettled(['catalog','games'].map(async name=>{
    const data = await fetchJSON('data/'+name+'.json');
    if (!Array.isArray(name==='catalog'?data.products:data.games)) throw new Error('Niepełny katalog');
    return data;
  }));
  if (request !== latestRequest) return;
  const latest = latestItems(sources[0].value,sources[1].value);
  const failed = sources.some(result=>result.status==='rejected');
  grid.replaceChildren(...latest.map(latestCard));
  grid.setAttribute('aria-busy','false');
  status.textContent = failed ? latest.length ? 'Część nowości jest chwilowo niedostępna.' : 'Nie udało się wczytać nowości.'
    : latest.length ? '' : 'Brak nowych materiałów.';
  $('latestRetry').hidden = !failed;
}
$('latestRetry').addEventListener('click',renderLatest);

function materialLabel(n){return n+' '+(n===1?'materiał':n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?'materiały':'materiałów');}
function renderCatalog(){if(!catalog)return;const free=routeName==='darmowe';$('catalogPage').classList.toggle('catalog-free',free);$('catalogEyebrow').textContent=free?'DOBRE POMYSŁY NA START':'GMORNINGENGLISH';
 const title=$('catalogTitle');
 if(free)title.replaceChildren(document.createTextNode('Darmowe materiały'), document.createElement('br'),makeEl('span','headline-accent','na lekcję'));
 else title.replaceChildren(document.createTextNode('Coś '),makeEl('span','headline-accent','dobrego'),document.createElement('br'),document.createTextNode('na następną lekcję'));
 $('catalogIntro').textContent=free?'Bezpłatne próbki, ćwiczenia i prezentacje.':'Karty pracy, gry i pomysły na lekcje angielskiego.';
 const base=catalog.products.filter(p=>!free||p.free);if(free&&category==='dla-nauczyciela')category='all';if(category!=='all'&&!catalog.categories.some(c=>c.id===category))category='all';const cats=$('categoryGrid');cats.replaceChildren();catalog.categories.forEach(c=>{if(free&&c.id==='dla-nauczyciela')return;const b=makeEl('button','category-tile');b.type='button';b.setAttribute('aria-pressed',String(category===c.id));const count=base.filter(p=>p.categories.includes(c.id)).length;const illustration=makeEl('img','category-illustration');const art=c.id==='przedszkole'||c.id==='zerowka'?'0':c.id.replace('klasa-','');if(c.id==='dla-nauczyciela')b.classList.add('teacher-tile');illustration.src=c.id==='dla-nauczyciela'?'assets/brand/teacher.svg':'assets/brand/'+art+'.webp';illustration.alt='';illustration.width=64;illustration.height=64;illustration.loading='lazy';const copy=makeEl('div','category-copy');copy.append(makeEl('strong','',c.label),makeEl('span','',materialLabel(count)));b.append(illustration,copy);b.onclick=()=>{category=category===c.id?'all':c.id;limit=12;catalogHash();renderCatalog();};cats.append(b);});
 const q=clean($('catalogSearch').value);const type=$('catalogType').value;const filtered=base.filter(p=>{if(category!=='all'&&!p.categories.includes(category))return false;const text=clean([p.title,p.description,...p.tags].join(' '));if(q&&!text.includes(q))return false;if(type==='speaking'&&!p.categories.includes('speaking')&&!text.includes('speaking')&&!text.includes('konwers'))return false;if(type==='grammar'&&!text.includes('gramaty')&&!text.includes('grammar'))return false;if(type==='revision'&&!['powtor','sprawdz','test','revision','egzamin'].some(t=>text.includes(t)))return false;return true;}).slice().reverse();
 if(category.startsWith('klasa-')){const grade=Number(category.split('-')[1]);filtered.sort((a,b)=>Number(b.primaryGrades.includes(grade))-Number(a.primaryGrades.includes(grade)));}
 const currentLabel=category==='all'?'Wszystkie kategorie':catalog.categories.find(c=>c.id===category).label;$('catalogResult').textContent=currentLabel+' · '+materialLabel(filtered.length);const grid=$('productGrid');grid.replaceChildren();filtered.slice(0,limit).forEach(p=>{const download=p.free && /^downloads\/[A-Za-z0-9_-]+\.pdf$/.test(p.url);const offer=download?p.url:safeOffer(p.url);if(!offer)return;const card=makeEl('article','product-card');const imageWrap=makeEl('div','product-image-wrap');const img=document.createElement('img');img.loading='lazy';img.decoding='async';img.alt='Okładka: '+p.title;imageWrap.append(img);if(p.free)imageWrap.append(makeEl('span','free-badge',download?'Freebie':'Bezpłatny'));card.append(imageWrap);const body=makeEl('div','product-body');let grades=p.primaryGrades.length?p.primaryGrades:p.grades;const labels=p.categories.includes('dla-nauczyciela')||grades.includes('zero')?latestGrades(p):grades.length===1?'Klasa '+grades[0]:grades.length?'Klasy '+grades.join(', '):p.categories.includes('zerowka')?'Zerówka':'Przedszkole';body.append(makeEl('p','product-meta',labels+' · '+(p.format||'Materiał')),makeEl('h3','',p.title),makeEl('p','product-description',p.description));const link=makeEl('a','product-link');link.href=offer;if(download){link.download='';link.textContent='Pobierz PDF ↓';}else{link.target='_blank';link.rel='noopener noreferrer';link.append(makeEl('span','',offerLabel(offer)),makeEl('span','','↗'));}if(download && /^[a-z0-9-]+[.]html$/.test(p.film || '')){
 const watch=makeEl('a','product-link','▶ Obejrzyj film');watch.href=p.film;watch.target='_blank';watch.rel='noopener';watch.style.background='#ffebca';link.style.marginTop='6px';body.append(watch);
}body.append(link);if(download)window.GMorningDownloads?.attach(link,body);card.append(body);grid.append(card);setThumbnail(img,p);});$('catalogEmpty').hidden=filtered.length>0;$('catalogMore').hidden=filtered.length<=limit;}
$('catalogSearch').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{limit=12;catalogHash();renderCatalog();},150);});$('catalogType').onchange=()=>{limit=12;catalogHash();renderCatalog();};$('catalogReset').onclick=()=>{category='all';$('catalogSearch').value='';$('catalogType').value='all';limit=12;catalogHash();renderCatalog();};$('catalogMore').onclick=()=>{limit+=12;renderCatalog();};
fetchJSON('data/catalog.json').then(data=>{catalog=data;$('catalogCount').textContent=String(data.categories.length);$('catalogTotal').textContent=String(data.products.length);$('freeTotal').textContent=String(data.products.filter(p=>p.free).length);renderCatalog();}).catch(()=>{$('catalogResult').textContent='Katalog nie wczytał się. Odśwież stronę, aby spróbować ponownie.';});
let pendingSpeakingId=null;let speakingCards=[],favorites=[],canSave=true,current=null,pool=[],dealt=0,poolSize=0;const key='gmorning-speaking-favorites-v2';
function validCards(){return speakingCards.filter(c=>c.grades.includes($('grade').value)&&($('speakingMode').value==='all'||c.type===$('speakingMode').value)&&($('speakingTopic').value==='all'||c.topic===$('speakingTopic').value));}
function updateTopics(){const select=$('speakingTopic'),prior=select.value;select.replaceChildren(new Option('Wszystkie tematy','all'));const topics=[...new Set(speakingCards.filter(c=>c.grades.includes($('grade').value)&&($('speakingMode').value==='all'||c.type===$('speakingMode').value)).map(c=>c.topic))].sort((a,b)=>a.localeCompare(b,'pl'));topics.forEach(t=>select.append(new Option(t,t)));select.value=topics.includes(prior)?prior:'all';}
function resetDeck(){pool=shuffle(validCards());poolSize=pool.length;dealt=0;drawCard();}
function drawCard(){if(!pool.length){pool=shuffle(validCards());poolSize=pool.length;dealt=0;if(pool.length>1&&current&&pool.at(-1).id===current.id)[pool[0],pool[pool.length-1]]=[pool[pool.length-1],pool[0]];}current=pool.pop()||null;dealt+=current?1:0;renderCard();}
function renderCard(){const no=!current;$('nextCard').disabled=no;$('saveCard').disabled=no;$('hintToggle').disabled=no;$('cardCount').textContent=no?'Brak zadań dla tych filtrów':'Zadanie '+dealt+' z '+poolSize;$('topic').textContent=no?'Wybierz inne filtry':gradeName($('grade').value)+' · '+current.topic+' · '+modeNames[current.type];$('question').textContent=no?'Wybierz wszystkie tematy lub inny rodzaj zadania.':current.question;
 $('question').classList.toggle('long-prompt', !no && current.question.length > 90);
 $('hint').textContent=no?'':current.hint;$('hint').hidden=true;$('hintToggle').setAttribute('aria-expanded','false');$('hintToggle').textContent='Pokaż początek odpowiedzi';$('pairPrompt').textContent=no?'Dla każdej klasy dostępne są pytania, dialogi i krótkie wyzwania.':current.instruction;renderSaved();}
function saveFavorites(){try{localStorage.setItem(key,JSON.stringify(favorites));}catch{canSave=false;$('saveMode').textContent='Karty są zapamiętywane na czas otwarcia strony.';}}
function renderSaved(){const active=!!current&&favorites.includes(current.id);$('saveCard').setAttribute('aria-pressed',String(active));$('saveCard').textContent=active?'★ Zapisana':'☆ Zapisz kartę';$('savedCount').textContent='('+favorites.length+')';$('savedEmpty').hidden=favorites.length>0;const list=$('savedList');list.replaceChildren();favorites.forEach(id=>{const c=speakingCards.find(v=>v.id===id);if(!c)return;const li=makeEl('li','');const open=makeEl('button','saved-open',gradeName(c.grades[0])+' · '+c.question);open.type='button';open.onclick=()=>openSpeakingCard(id);const remove=makeEl('button','','Usuń');remove.type='button';remove.setAttribute('aria-label','Usuń zapisaną kartę: '+c.question);remove.onclick=()=>{favorites=favorites.filter(f=>f!==id);saveFavorites();renderSaved();};li.append(open,remove);list.append(li);});}
function openSpeakingCard(id){if(!speakingCards.length){pendingSpeakingId=id;return;}const c=speakingCards.find(card=>card.id===id);if(!c)return;location.hash='speaking';$('tab-speaking').click();$('grade').value=c.grades[0];$('speakingMode').value='all';$('speakingTopic').value='all';updateTopics();pool=shuffle(validCards().filter(card=>card.id!==id));poolSize=pool.length+1;current=c;dealt=1;renderCard();$('question').scrollIntoView({block:'nearest'});}
window.addEventListener('gmorning:open-speaking',e=>{if(typeof e.detail?.id==='string')openSpeakingCard(e.detail.id);});
window.addEventListener('gmorning:open-tool',e=>{const tabId=e.detail?.tabId;if(['tab-speaking','tab-wheel','tab-timer','tab-groups'].includes(tabId)){location.hash='speaking';$(tabId).click();}});
$('grade').onchange=()=>{updateTopics();resetDeck();};$('speakingMode').onchange=()=>{updateTopics();resetDeck();};$('speakingTopic').onchange=resetDeck;$('nextCard').onclick=drawCard;$('hintToggle').onclick=()=>{const show=$('hint').hidden;$('hint').hidden=!show;$('hintToggle').setAttribute('aria-expanded',String(show));$('hintToggle').textContent=show?'Ukryj podpowiedź':'Pokaż początek odpowiedzi';};$('saveCard').onclick=()=>{if(!current)return;favorites=favorites.includes(current.id)?favorites.filter(id=>id!==current.id):[...favorites,current.id];saveFavorites();renderSaved();};
fetchJSON('data/speaking.json').then(data=>{speakingCards=data.cards;try{const raw=localStorage.getItem(key);if(raw){const parsed=JSON.parse(raw);if(Array.isArray(parsed))favorites=[...new Set(parsed.filter(id=>typeof id==='string'&&speakingCards.some(c=>c.id===id)))];}else{const old=JSON.parse(localStorage.getItem('gmorning-toolbox-favorites-v1')||'[]');if(Array.isArray(old))favorites=old.filter(x=>Number.isInteger(x)&&x>=0&&x<24).map(x=>'original-'+x);}}catch{canSave=false;}$('saveMode').textContent=canSave?'Zapisane karty zostają w tej przeglądarce.':'Zapisane karty zostają na czas otwarcia strony.';updateTopics();resetDeck();if(pendingSpeakingId){const id=pendingSpeakingId;pendingSpeakingId=null;openSpeakingCard(id);}}).catch(()=>{$('question').textContent='Nie udało się wczytać zadań. Odśwież stronę.';$('nextCard').disabled=true;});
route();
$('browseCatalog').addEventListener('click',()=>{$('catalogClassesHeading').scrollIntoView({block:'start'});$('catalogClassesHeading').focus({preventScroll:true});});
})();
