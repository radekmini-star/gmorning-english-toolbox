(()=>{
  'use strict';
  const $=id=>document.getElementById(id),root=$('revealTiles');
  if(!root)return;
  const opened=new Set(),REFRESH_MS=5*60*1000;
  let scene=null,loading=false,lastChecked=0,imageSource='',notice='';
  const isActive=()=>location.hash.split('?')[0]==='#odslon';
  function paint(){
    root.querySelectorAll('button').forEach((b,i)=>{
      const on=opened.has(i);b.classList.toggle('is-open',on);b.disabled=on||!scene;b.setAttribute('aria-pressed',String(on));
    });
    $('revealCount').textContent='Odsłonięto '+opened.size+' z 20 kafelków';
    $('revealRandom').disabled=opened.size===20||!scene;
    $('revealAll').disabled=opened.size===20||!scene;
    $('revealReset').disabled=!scene;
    if(scene)$('revealImage').alt=opened.size===20?scene.altRevealed:scene.altCovered;
    $('revealNotice').textContent=notice||(opened.size===20&&scene?scene.revealedTitle:'');
  }
  function openTile(index){if(!scene)return;opened.add(index);notice='';paint();}
  for(let i=0;i<20;i++){
    const b=document.createElement('button');b.type='button';b.className='reveal-tile';b.textContent=String(i+1);b.setAttribute('aria-label','Odsłoń kafelek '+(i+1));b.onclick=()=>openTile(i);root.append(b);
  }
  $('revealRandom').onclick=()=>{const left=Array.from({length:20},(_,i)=>i).filter(i=>!opened.has(i));if(left.length)openTile(left[Math.floor(Math.random()*left.length)]);};
  $('revealAll').onclick=()=>{if(!scene)return;for(let i=0;i<20;i++)opened.add(i);notice='';paint();};
  $('revealReset').onclick=()=>{opened.clear();notice='';$('revealTeacher').open=false;paint();load();};
  $('revealFullscreen').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if($('revealFocus').requestFullscreen)await $('revealFocus').requestFullscreen();
      else{notice='W tej przeglądarce użyj powiększenia strony, aby wygodniej oglądać obrazek.';paint();}
    }catch{notice='Tryb pełnego ekranu jest niedostępny w tej przeglądarce.';paint();}
  };
  document.addEventListener('fullscreenchange',()=>{$('revealFullscreen').textContent=document.fullscreenElement===$('revealFocus')?'Wyjdź z pełnego ekranu':'Pełny ekran';});
  function validateScene(data){
    if(!data||typeof data!=='object'||!Array.isArray(data.questions)||!Array.isArray(data.exampleAnswers)||!/^\d{4}-\d{2}-\d{2}$/.test(data.date)||Number.isNaN(Date.parse(data.date+'T12:00:00')))throw Error('Nieprawidłowa scena.');
    if(data.questions.some(q=>!q||typeof q.question!=='string'||typeof q.hint!=='string'||typeof q.level!=='string')||data.exampleAnswers.some(a=>typeof a!=='string'))throw Error('Nieprawidłowe pytania.');
    const embedded=typeof data.imageData==='string'&&/^data:image\/(webp|png|jpeg);base64,/.test(data.imageData);
    const relative=typeof data.image==='string'&&/^reveal\/[a-zA-Z0-9._-]+\.(webp|png|jpg|jpeg)$/.test(data.image);
    if(!embedded&&!relative)throw Error('Nieprawidłowy obrazek.');
    return {...data,altCovered:String(data.altCovered||'Zakryta ilustracja do wspólnego zgadywania.'),altRevealed:String(data.altRevealed||'Odsłonięta ilustracja do opisania po angielsku.'),revealedTitle:String(data.revealedTitle||'Opowiedz, co widzisz.'),teacherInstruction:String(data.teacherInstruction||''),source:embedded?data.imageData:data.image};
  }
  function preload(source){
    return new Promise((resolve,reject)=>{
      const img=new Image();let timer;
      const finish=error=>{clearTimeout(timer);img.onload=null;img.onerror=null;error?reject(error):resolve();};
      img.onload=()=>finish(img.naturalWidth?null:Error('Pusty obrazek.'));
      img.onerror=()=>finish(Error('Nie udało się odczytać obrazka.'));
      timer=setTimeout(()=>finish(Error('Przekroczony czas ładowania.')),15000);img.src=source;
    });
  }
  function showScene(next){
    const changed=!scene||scene.id!==next.id||imageSource!==next.source;
    if(changed){opened.clear();$('revealTeacher').open=false;}
    imageSource=next.source;scene=next;$('revealImage').src=imageSource;
    $('revealInstructions').textContent=scene.teacherInstruction;
    $('revealDate').textContent='Scena z '+new Date(scene.date+'T12:00:00').toLocaleDateString('pl-PL');
    const list=$('revealQuestions');list.replaceChildren();
    scene.questions.forEach(q=>{
      const div=document.createElement('div');div.className='reveal-question';
      const title=document.createElement('strong');title.lang='en';title.textContent=q.question;
      const hint=document.createElement('span');hint.lang='en';hint.textContent=q.hint+' · '+q.level;div.append(title,hint);list.append(div);
    });
    $('revealAnswers').replaceChildren();scene.exampleAnswers.forEach(a=>{const p=document.createElement('p');p.style.marginBottom='9px';p.textContent=a;$('revealAnswers').append(p);});
    notice='';paint();
  }
  async function load(){
    if(loading||(scene&&Date.now()-lastChecked<REFRESH_MS))return;
    loading=true;if(!scene){notice='Wczytuję obrazek…';paint();}
    try{
      const r=await fetch('reveal/current.json',{cache:'no-cache'});if(!r.ok)throw Error('Brak sceny.');
      const next=validateScene(await r.json());
      if(next.source!==imageSource)await preload(next.source);
      showScene(next);lastChecked=Date.now();
    }catch{
      notice=scene?'Nie udało się sprawdzić aktualizacji. Możesz korzystać z wczytanego obrazka.':'Nie udało się wczytać obrazka. Wróć do tej zakładki, aby spróbować ponownie.';paint();
    }finally{loading=false;}
  }
  window.addEventListener('gmorning:page',e=>{if(e.detail.route==='odslon')load();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&isActive())load();});
  setInterval(()=>{if(!document.hidden&&isActive())load();},REFRESH_MS);
  if(isActive())load();paint();
})();
