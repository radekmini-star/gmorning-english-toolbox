(()=>{'use strict';const $=id=>document.getElementById(id);let bank=null;let plainText='';let currentTasks=[];const shuffle=a=>{const out=[...a];for(let i=out.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[out[i],out[j]]=[out[j],out[i]];}return out;};const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
function unitsForGrade(){return bank?bank.units.filter(u=>(u.grades||[u.grade]).includes(Number($('lessonGrade').value))):[];}
function updateBooks(){const g=Number($('lessonGrade').value);const defaults=g<=3?['Kids Can '+g]:g<=7?['Together '+g]:['English Class A2'];const names=[...new Set([...defaults,...unitsForGrade().map(u=>u.textbook)])];const select=$('lessonBook');select.replaceChildren();names.forEach(n=>select.append(new Option(n,n)));select.append(new Option('Własny temat','custom'));updateUnits();}
function updateUnits(){const book=$('lessonBook').value;const units=unitsForGrade().filter(u=>u.textbook===book).sort((a,b)=>Number(a.unit)-Number(b.unit));const select=$('lessonUnit');select.replaceChildren();units.forEach(u=>select.append(new Option(u.curriculumBank?u.title:'Unit '+u.unit+' · '+u.title,u.id)));select.append(new Option(book==='custom'?'Własny temat':'Inny unit lub własny temat','custom'));if(!units.length)select.value='custom';updateUnit();}
function selectedUnit(){return bank?.units.find(u=>u.id===$('lessonUnit').value)||null;}
const grammarLabels={
  'past-continuous':'Past Continuous',
  'past-simple-continuous':'Past Continuous + Past Simple',
  other:'Pozostała gramatyka'
};
function grammarFocus(activity){return typeof activity?.grammar_focus==='string'?activity.grammar_focus.trim().replace(/\s+/g,' '):'';}
function grammarModel(unit){
  const activities=Array.isArray(unit?.content?.grammarActivities)?unit.content.grammarActivities:[];
  const hasFocus=activities.some(a=>grammarFocus(a));
  const hasContinuous=activities.some(a=>/\bpast continuous\b/i.test(grammarFocus(a)));
  const groups=new Map();
  activities.forEach(activity=>{
    const focus=grammarFocus(activity);
    let value,label;
    if(hasContinuous){
      const continuous=/\bpast continuous\b/i.test(focus),simple=/\bpast simple\b/i.test(focus);
      value=continuous?(simple?'past-simple-continuous':'past-continuous'):'other';
      label=grammarLabels[value];
    }else{
      value=focus?'focus:'+focus.toLowerCase():'other';
      label=focus||grammarLabels.other;
    }
    if(!groups.has(value))groups.set(value,{value,label,activities:[]});
    groups.get(value).activities.push(activity);
  });
  const ordered=hasContinuous?Object.keys(grammarLabels).filter(key=>groups.has(key)).map(key=>groups.get(key)):[...groups.values()];
  return {activities,groups:ordered,canFilter:hasFocus&&ordered.length>1};
}
function grammarEnabled(){return ['mix','gaps'].includes($('lessonType').value);}
function updateGrammar(reset=false){
  const unit=selectedUnit(),model=grammarModel(unit),select=$('lessonGrammar');
  const previous=reset?'mixed':select.value;
  select.replaceChildren(new Option('Tryb mieszany · cała gramatyka'+(model.activities.length?' ('+model.activities.length+')':''),'mixed'));
  if(model.canFilter)model.groups.forEach(group=>select.append(new Option(group.label+' ('+group.activities.length+')',group.value)));
  select.value=model.canFilter&&model.groups.some(group=>group.value===previous)?previous:'mixed';
  select.disabled=!model.canFilter||!grammarEnabled();
  let hint;
  if(!unit)hint='Dla własnego tematu zadania powstają z podanych słówek.';
  else if(!model.canFilter)hint='Ten temat korzysta z całego zestawu ćwiczeń. Nie ma jeszcze osobnego podziału na zagadnienia.';
  else if(!grammarEnabled())hint='Wybierz „Gramatyka i zdania z lukami” lub „Dobierz zestaw”, aby użyć filtra.';
  else if(select.value==='mixed')hint='Bloki gramatyczne losują z całej puli ('+model.activities.length+' aktywności). Wybierz konkretny zakres lub rodzaj „Gramatyka i zdania z lukami”, aby uwzględnić gramatykę także w krótkim zestawie.';
  else{
    const group=model.groups.find(group=>group.value===select.value);
    hint='Dostępne aktywności: '+group.activities.length+'. Zestaw uwzględni blok z wybranej gramatyki. Speaking i rozmowy pozostają związane z tematem.';
  }
  $('lessonGrammarHint').textContent=hint;
}
function invalidateLesson(){
  plainText='';currentTasks=[];
  $('lessonPrintable').hidden=true;
  $('lessonCopy').disabled=true;$('lessonPrint').disabled=true;
}
function updateUnit(){const unit=selectedUnit();$('lessonCustom').hidden=!!unit;$('lessonStatus').textContent=unit?'Temat: '+unit.title+(unit.curriculumBank?'. Zadania z banku GMorning!English. Dobierz poziom do swojej grupy.':'. Autorskie ćwiczenia do tematu Twojego materiału.'):'Dla innego rozdziału podaj temat i co najmniej cztery słowa. Bank rozdziałów jest rozbudowywany.';updateGrammar(true);invalidateLesson();}
$('lessonGrade').onchange=updateBooks;$('lessonBook').onchange=updateUnits;$('lessonUnit').onchange=updateUnit;
function settingsChanged(){
  updateGrammar();invalidateLesson();
  $('lessonStatus').textContent='Ustawienia zmienione. Kliknij „Przygotuj zadanie”, aby utworzyć aktualny zestaw.';
}
['lessonGrammar','lessonType','lessonDuration','lessonFormat'].forEach(id=>$(id).onchange=settingsChanged);
['lessonCustomTitle','lessonCustomWords'].forEach(id=>$(id).oninput=settingsChanged);
function maskWord(word){const masked=word.replace(/[aeiou]/gi,'_');return masked===word?word.replace(/[a-z]/i,'_'):masked;}
function customUnit(){const title=$('lessonCustomTitle').value.trim();const rows=$('lessonCustomWords').value.split('\n').map(s=>s.trim()).filter(Boolean);if(!title||rows.length<4||rows.length>20)throw new Error('Wpisz temat i od 4 do 20 słów, po jednym w wierszu.');const vocab=rows.map(s=>{const [en,...pl]=s.split('=');return {en:en.trim(),pl:pl.join('=').trim()};});if(vocab.some(v=>!v.en||v.en.length>60||v.pl.length>80))throw new Error('Sprawdź słowa: maksymalnie 60 znaków na słowo i 80 na tłumaczenie.');return {id:'custom',textbook:'Własny temat',unit:'',title,grades:[Number($('lessonGrade').value)],sourceUrls:[],content:{vocab,sentences:vocab.map(v=>({full:v.en,gap:maskWord(v.en)+(v.pl?' ('+v.pl+')':''),answer:v.en})),questions:[{q:'Say three words about '+title+'.',hint:vocab.slice(0,3).map(v=>v.en).join(', ')},{q:'Choose a word and make a sentence.',hint:'I like ... / I have got ... / I can see ...'}],roleplay:{title:'Zgadnij słowo',instructions:'Wybierz słowo z listy i pokaż je gestem albo opisz. Partner zgaduje. Zamieńcie się rolami.',studentA:'Wybierz słowo. Nie mów go na głos.',studentB:'Zgadnij, a potem zamieńcie się rolami.',usefulPhrases:['Is it ...?','Yes, it is.','No, it isn’t.']}}};}
function taskFor(type,u,index,duration,grammar){const c=u.content,small=Number($('lessonGrade').value)<=3;const v=shuffle(c.vocab).slice(0,type==='vocab'?Math.min(duration<=5?4:6,c.vocab.length):4);if(type==='vocab'){if(u.curriculumBank&&small)return {title:'Powiedz, pokaż, narysuj',instruction:'Nauczyciel czyta słowa. Powtórz je, a potem pokaż gestem lub narysuj. Partner nazywa to, co widzi.',items:v.map(x=>x.en),answers:v.map(x=>x.en+' — '+x.pl)};const trans=v.every(x=>x.pl);if(trans){const right=shuffle(v);return {title:'Połącz słowa',instruction:'Dopasuj angielskie słowa do polskich znaczeń. Potem przeczytaj je partnerowi.',items:v.map((x,i)=>(i+1)+'. '+x.en+' — ____'),bank:right.map((x,i)=>String.fromCharCode(65+i)+'. '+x.pl).join('   ·   '),answers:v.map(x=>x.en+' — '+x.pl)};}return {title:'Słowo w zdaniu',instruction:small?'Przeczytaj słowa. Wskaż je na obrazku, narysuj lub pokaż gestem.':'Ułóż po jednym zdaniu z każdym słowem. Następnie przeczytaj zdania partnerowi.',items:v.map(x=>x.en),answers:['Odpowiedzi otwarte. Sprawdź poprawność użycia słów i sens wypowiedzi.'],lines:true};}
if(type==='gaps'&&grammar.activities.length){const a=grammar.next();return {title:a.title_pl,instruction:a.instruction_pl+(a.setup_pl&&a.setup_pl!=='Bez materiałów dodatkowych.'?' '+a.setup_pl:''),items:a.prompt_en.split('\n').filter(Boolean),bank:a.support_en,answers:[(a.answer_type==='open'?'Przykładowa odpowiedź: ':'Klucz: ')+a.answer_en,a.teacher_note_pl,'Łatwiej: '+a.easier_pl,'Trudniej: '+a.harder_pl],lines:!small};}
if(type==='gaps'){const sentences=shuffle(c.sentences).slice(0,duration<=5?3:4);return {title:u.id==='custom'?'Uzupełnij słowa':'Uzupełnij zdania',instruction:u.id==='custom'?'Uzupełnij brakujące litery. Zapisz całe słowo.':'Uzupełnij luki zgodnie ze wskazówką w nawiasie. Przeczytaj całe zdania.',items:sentences.map(x=>x.gap),answers:sentences.map(x=>x.answer),lines:false};}
if(type==='pair'&&c.pairActivities?.length){const a=shuffle(c.pairActivities)[0];return {title:a.title_pl,instruction:a.instruction_pl+(a.setup_pl&&a.setup_pl!=='Bez materiałów dodatkowych.'?' '+a.setup_pl:''),items:a.prompt_en.split('\n').filter(Boolean),bank:a.support_en,answers:['Przykładowa odpowiedź: '+a.answer_en,a.teacher_note_pl,'Łatwiej: '+a.easier_pl,'Trudniej: '+a.harder_pl]};}
if(type==='pair'){const r=c.roleplay;return {title:r.title,instruction:r.instructions,items:['Osoba A: '+r.studentA,'Osoba B: '+r.studentB],bank:r.usefulPhrases.join('   ·   '),answers:['Odpowiedzi otwarte. Obie osoby powinny zabrać głos i wykorzystać przynajmniej dwa zwroty.']};}
if(type==='exit'){return {title:'Exit ticket',instruction:small?'Powiedz lub narysuj, co pamiętasz.':'Zapisz krótkie odpowiedzi. Porównaj je z partnerem.',items:['Trzy słowa z dzisiejszego tematu.','Jedno zdanie z wybranym słowem.','Jedno pytanie do kolegi lub koleżanki.'],answers:['Odpowiedzi otwarte związane z tematem: '+u.title+'.'],lines:true};}
if(type==='challenge'){return {title:small?'Pokaż i zgadnij':'60 sekund na rozmowę',instruction:small?'Wybierz słowo z listy. Pokaż je, a klasa niech zgadnie po angielsku.':'Przez minutę opowiadaj o temacie, wykorzystując przynajmniej trzy słowa. Partner zadaje jedno pytanie.',items:[u.title],bank:v.map(x=>x.en).join('   ·   '),answers:['Odpowiedzi otwarte. Doceniaj przekazanie informacji; po zadaniu omów wybrane przykłady językowe.']};}
const questions=shuffle(c.questions).slice(0,duration<=5?2:3);return {title:'Porozmawiajmy',instruction:small?'Posłuchaj pytań. Odpowiedz słowem lub krótkim zdaniem.':'Odpowiedz na pytania. Potem zamień się z partnerem rolami i zadaj dodatkowe pytanie.',items:questions.map(x=>[x.instruction,x.setup&&!['Bez materiałów dodatkowych.','Bez dodatkowych materiałów.'].includes(x.setup)?'Przygotowanie: '+x.setup:'',x.q].filter(Boolean).join('\n')),bank:questions.map(x=>x.hint).join('   ·   '),answers:questions.map(x=>x.answer?'Przykładowa odpowiedź: '+x.answer:x.hint+' — przykładowy początek; dalsza odpowiedź jest otwarta.')};}
function build(u){
  const minutes=Number($('lessonDuration').value),type=$('lessonType').value,model=grammarModel(u);
  const group=model.canFilter&&grammarEnabled()?model.groups.find(group=>group.value===$('lessonGrammar').value):null;
  const activities=group?group.activities:model.activities;
  // A fresh shuffled pool per lesson prevents repeated grammar activities in one plan.
  let remaining=shuffle(activities);
  const grammar={activities,next:()=>{if(!remaining.length)remaining=shuffle(activities);return remaining.shift();}};
  let kinds,times;
  if(minutes===45){kinds=type==='mix'?['speaking','vocab','gaps','pair','challenge','exit']:[type,'speaking',type,'pair','challenge','exit'];times=[5,8,7,10,10,5];}
  else if(minutes===15){kinds=type==='mix'?['vocab','speaking','pair']:[type,'speaking','exit'];times=[5,5,5];}
  else if(minutes===10){kinds=type==='mix'?['vocab','speaking']:[type,'exit'];times=[5,5];}
  else{kinds=[type==='mix'?shuffle(['speaking','vocab','gaps','pair'])[0]:type];times=[5];}
  // A specific scope must also take effect in short automatically chosen sets.
  if(type==='mix'&&group&&!kinds.includes('gaps'))kinds[0]='gaps';
  currentTasks=kinds.map((kind,i)=>({...taskFor(kind,u,i,minutes,grammar),minutes:times[i]}));
const sheet=$('lessonPrintable');sheet.replaceChildren();sheet.hidden=false;const header=el('header');header.append(el('p','GMorning! Lesson Studio','eyebrow'),el('h2',u.title),el('p','Klasa '+$('lessonGrade').value+' · '+u.textbook+(u.unit&&!u.curriculumBank?' · Unit '+u.unit:'')+' · '+minutes+' min','small'));const scope=group&&kinds.includes('gaps')?'Gramatyka: '+group.label:'';if(scope)header.append(el('p',scope,'small'));sheet.append(header);const text=['GMorning! Lesson Studio',u.title,'Klasa '+$('lessonGrade').value+' · '+u.textbook+(u.unit&&!u.curriculumBank?' · Unit '+u.unit:'')+' · '+minutes+' min',...(scope?[scope]:[]),''];currentTasks.forEach((t,i)=>{const s=el('section',undefined,'lesson-task');s.append(el('h3',(i+1)+'. '+t.title+' · '+t.minutes+' min'),el('p',t.instruction));if(t.bank)s.append(el('p',t.bank,'lesson-wordbank'));const list=el('ol');t.items.forEach(q=>{const li=el('li',q.replace(/^\d+[.)]\s*/,''));li.style.whiteSpace='pre-line';if(t.lines||$('lessonFormat').value==='print')li.append(el('div',undefined,'lesson-writing-line'));list.append(li);});s.append(list);sheet.append(s);text.push((i+1)+'. '+t.title+' ('+t.minutes+' min)',t.instruction,...(t.bank?[t.bank]:[]),...t.items,'');});
const details=el('details',undefined,'lesson-key');details.append(el('summary','Klucz i wskazówki dla nauczyciela'));const keyList=el('ol');currentTasks.forEach(t=>keyList.append(el('li',t.title+': '+t.answers.join(' / '))));details.append(keyList);sheet.append(details);text.push('KLUCZ I WSKAZÓWKI',...currentTasks.map(t=>t.title+': '+t.answers.join(' / ')));plainText=text.join('\n');
if(u.sourceUrls?.length){const source=el('p','Powiązany materiał autora: ','lesson-source');u.sourceUrls.forEach((url,i)=>{
  const option=u.sourceOptions?.[u.sourceProductIds?.[i]];
  if(i>=2&&!option)return;
  if(option?.grades&&!option.grades.includes(Number($('lessonGrade').value)))return;
  try{const parsed=new URL(url);if(parsed.hostname!=='zlotynauczyciel.pl'||parsed.protocol!=='https:')return;const a=el('a',option?.label||(i?'Druga oferta':'Zobacz ofertę'));a.href=url;a.target='_blank';a.rel='noopener noreferrer';source.append(a);}catch{}});sheet.append(source);}$('lessonCopy').disabled=false;$('lessonPrint').disabled=false;$('lessonStatus').textContent='Gotowe. Kolejne kliknięcie przygotuje nowy układ zadań z tego tematu.';}
$('lessonForm').onsubmit=e=>{e.preventDefault();try{const u=selectedUnit()||customUnit();build(u);$('lessonPrintable').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});}catch(err){$('lessonStatus').textContent=err.message;}};
let printMarked=[];
function finishPrint(){printMarked.forEach(([node,cls])=>node.classList.remove(cls));printMarked=[];if(document.body.dataset.print==='lesson')delete document.body.dataset.print;}
$('lessonPrint').onclick=()=>{
  if($('lessonPrintable').hidden||printMarked.length)return;
  document.body.dataset.print='lesson';let node=$('lessonPrintable');
  while(node.parentElement&&node.parentElement!==document.documentElement){
    const parent=node.parentElement;
    Array.from(parent.children).forEach(sibling=>{if(sibling!==node&&!sibling.classList.contains('lesson-print-hidden')){sibling.classList.add('lesson-print-hidden');printMarked.push([sibling,'lesson-print-hidden']);}});
    if(!parent.classList.contains('lesson-print-ancestor')){parent.classList.add('lesson-print-ancestor');printMarked.push([parent,'lesson-print-ancestor']);}node=parent;
  }
  requestAnimationFrame(()=>{try{window.print();}catch{finishPrint();$('lessonStatus').textContent='Drukowanie jest niedostępne. Użyj przycisku Kopiuj treść.';}});
};
window.addEventListener('afterprint',finishPrint);$('lessonCopy').onclick=async()=>{try{await navigator.clipboard.writeText(plainText);$('lessonStatus').textContent='Skopiowano zadania i wskazówki dla nauczyciela.';}catch{$('lessonStatus').textContent='Kopiowanie jest niedostępne. Zaznacz treść karty lub użyj opcji drukowania.';}};
let pendingUnit=null;
function openRequestedUnit(request){
  if(!bank){pendingUnit=request;return;}
  const unit=bank.units.find(u=>u.id===request.id);if(!unit){$('lessonStatus').textContent='Ten rozdział nie jest już dostępny. Wybierz inny temat.';return;}
  const grades=unit.grades||[unit.grade],grade=grades.includes(Number(request.grade))?Number(request.grade):grades[0];
  if(location.hash.split('?')[0]!=='#lekcja')location.hash='#lekcja';
  $('lessonGrade').value=String(grade);updateBooks();$('lessonBook').value=unit.textbook;updateUnits();$('lessonUnit').value=unit.id;updateUnit();build(unit);
  requestAnimationFrame(()=>$('lessonPrintable').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'}));
}
window.addEventListener('gmorning:open-unit',e=>{if(typeof e.detail?.id==='string')openRequestedUnit({id:e.detail.id,grade:e.detail.grade});});
fetch('data/units.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{bank=data;updateBooks();if(pendingUnit){const request=pendingUnit;pendingUnit=null;openRequestedUnit(request);}$('lessonUpdated').textContent='Bank: '+new Date(data.updatedAt+'T12:00:00').toLocaleDateString('pl-PL');}).catch(()=>{$('lessonStatus').textContent='Bank zadań nie wczytał się. Odśwież stronę.';$('lessonGenerate').disabled=true;});
})();
