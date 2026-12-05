(()=>{
  'use strict';
  const root=document.getElementById('dailyPage');if(!root)return;
  const $=id=>document.getElementById(id),key='gmorning-daily-activities-v1';
  const makeId=()=> 'daily-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7);
  let tasks=[{id:'daily-warmup',name:'Rozgrzewka',minutes:5},{id:'daily-pairs',name:'Praca w parach',minutes:10},{id:'daily-check',name:'Wspólne sprawdzanie',minutes:5}],canStore=true;
  try{const raw=localStorage.getItem(key);if(raw!==null){const saved=JSON.parse(raw);if(Array.isArray(saved)){const seen=new Set();tasks=saved.filter(t=>t&&typeof t.id==='string'&&!seen.has(t.id)&&seen.add(t.id)&&typeof t.name==='string'&&t.name.trim()&&Number.isInteger(t.minutes)&&t.minutes>=1&&t.minutes<=60).slice(0,12).map(t=>({id:t.id.slice(0,80),name:t.name.trim().slice(0,80),minutes:t.minutes}));}}const probe=key+'-check';localStorage.setItem(probe,'1');localStorage.removeItem(probe);}catch{canStore=false;}
  let activeId=tasks[0]?.id||null,duration=tasks[0]?tasks[0].minutes*60000:0,remaining=duration,deadline=0,running=false,interval=null,lastRemoved=null,lastStatus='',audioContext=null;
  const activeTask=()=>tasks.find(t=>t.id===activeId);
  function note(message,error=false){$('dailyPlanStatus').textContent=message;$('dailyPlanStatus').dataset.error=String(error);}
  function storageInfo(){$('dailyStorageInfo').textContent=canStore?'Plan zapisuje się tylko w tej przeglądarce. Odliczanie nie jest wznawiane po zamknięciu strony.':'Zapis w tej przeglądarce jest niedostępny. Plan pozostanie dostępny podczas tej sesji.';}
  function save(){if(canStore)try{localStorage.setItem(key,JSON.stringify(tasks));}catch{canStore=false;}storageInfo();}
  function timeText(ms){const secs=Math.ceil(Math.max(0,ms)/1000);return String(Math.floor(secs/60)).padStart(2,'0')+':'+String(secs%60).padStart(2,'0');}
  function announce(message){if(message!==lastStatus){$('dailyTimeStatus').textContent=message;lastStatus=message;}}
  function paint(){
    const active=activeTask(),fraction=duration?Math.max(0,remaining/duration):1,colour=remaining===0&&active?'red':fraction<=.1?'red':fraction<=.3?'orange':'green';
    $('dailyClock').textContent=timeText(remaining);$('dailyTimerBox').dataset.colour=colour;$('dailyProgressFill').style.width=(fraction*100)+'%';
    $('dailyActiveName').textContent=active?active.name:'Wybierz aktywność';$('dailyActiveNumber').textContent=active?(tasks.findIndex(t=>t.id===activeId)+1)+' / '+tasks.length:'—';
    $('dailyStart').disabled=!active;$('dailyReset').disabled=!active;$('dailyNext').disabled=!active||tasks.findIndex(t=>t.id===activeId)>=tasks.length-1;
    $('dailyStart').textContent=running?'Pauza':remaining===0&&active?'Jeszcze raz':remaining<duration?'Wznów':'Start';
    if(!active)announce('Dodaj zadanie do planu i wybierz je.');
    else if(remaining===0)announce('Kończymy i sprawdzamy!');
    else if(!running)announce(remaining<duration?'Pauza — wracamy do zadania po wznowieniu.':'Gotowi? Zaczynamy, kiedy wybierzesz Start.');
    else if(colour==='red')announce('Ostatnia chwila — domykamy zadanie.');
    else if(colour==='orange')announce('Zbliżamy się do końca. Dokończ najważniejsze.');
    else announce('Mamy jeszcze czas. Pracujemy spokojnie.');
  }
  function stop(){clearInterval(interval);interval=null;running=false;}
  function choose(id){if(id===activeId)return;stop();activeId=id;duration=(activeTask()?.minutes||0)*60000;remaining=duration;deadline=0;paint();renderTasks();}
  async function unlockAudio(){
    if(!$('dailySound').checked)return false;
    try{const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw new Error('unsupported');if(!audioContext)audioContext=new Audio();if(audioContext.state!=='running')await audioContext.resume();if(audioContext.state!=='running')throw new Error('suspended');return true;}
    catch{$('dailySoundStatus').textContent='Dźwięk jest niedostępny. Zakończenie zadania pokażemy wyraźnym komunikatem.';return false;}
  }
  function bell(){
    if(!$('dailySound').checked)return;
    if(!audioContext||audioContext.state!=='running'){$('dailySoundStatus').textContent='Przeglądarka wstrzymała dźwięk. Na ekranie pojawi się komunikat końcowy. Przed kolejnym zadaniem możesz użyć testu dźwięku.';return;}
    try{[523.25,659.25,783.99].forEach((frequency,i)=>{const start=audioContext.currentTime+.03+i*.19,osc=audioContext.createOscillator(),gain=audioContext.createGain();osc.type='sine';osc.frequency.value=frequency;gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.065,start+.025);gain.gain.exponentialRampToValueAtTime(.0001,start+.25);osc.connect(gain);gain.connect(audioContext.destination);osc.start(start);osc.stop(start+.27);osc.onended=()=>{osc.disconnect();gain.disconnect();};});}
    catch{$('dailySoundStatus').textContent='Nie udało się odtworzyć dźwięku. Komunikat na ekranie nadal działa.';}
  }
  function finish(){remaining=0;stop();paint();renderTasks();bell();}
  function tick(){if(!running)return;remaining=Math.max(0,deadline-Date.now());if(remaining===0)finish();else paint();}
  function reset(){stop();duration=(activeTask()?.minutes||0)*60000;remaining=duration;deadline=0;paint();renderTasks();}
  function makeButton(label,action,className=''){const b=document.createElement('button');b.type='button';b.textContent=label;b.className=className;b.addEventListener('click',action);return b;}
  function renderTasks(){
    const list=$('dailyTasks');list.replaceChildren();$('dailyEmpty').hidden=tasks.length>0;$('dailyAdd').disabled=tasks.length>=12;
    $('dailyTotal').textContent=tasks.reduce((n,t)=>n+t.minutes,0)+' min · '+tasks.length+' '+(tasks.length===1?'aktywność':'aktywności');
    $('dailyUndo').hidden=!lastRemoved;$('dailyUndo').disabled=tasks.length>=12;
    tasks.forEach((task,index)=>{
      const card=document.createElement('article');card.className='daily-task';card.dataset.active=String(task.id===activeId);
      const number=document.createElement('span');number.className='daily-task-number';number.textContent=String(index+1);number.setAttribute('aria-hidden','true');
      const content=document.createElement('div');content.className='daily-task-body';const fields=document.createElement('div');fields.className='daily-task-fields';
      const nameWrap=document.createElement('div'),nameLabel=document.createElement('label'),nameInput=document.createElement('input');nameInput.type='text';nameInput.id='dailyName-'+task.id;nameInput.value=task.name;nameInput.maxLength=80;nameLabel.htmlFor=nameInput.id;nameLabel.textContent='Aktywność '+(index+1);
      nameInput.addEventListener('change',()=>{const name=nameInput.value.trim();if(!name){nameInput.value=task.name;note('Nazwa zadania nie może być pusta.',true);return;}task.name=name.slice(0,80);nameInput.value=task.name;save();paint();note('Nazwa aktywności została zapisana.');});nameWrap.append(nameLabel,nameInput);
      const minutesWrap=document.createElement('div'),minutesLabel=document.createElement('label'),minutesInput=document.createElement('input');minutesInput.type='number';minutesInput.id='dailyMinutes-'+task.id;minutesInput.min='1';minutesInput.max='60';minutesInput.step='1';minutesInput.value=String(task.minutes);minutesInput.disabled=running&&task.id===activeId;minutesLabel.htmlFor=minutesInput.id;minutesLabel.textContent='Minuty';
      minutesInput.addEventListener('change',()=>{const minutes=Number(minutesInput.value);if(!Number.isInteger(minutes)||minutes<1||minutes>60){minutesInput.value=String(task.minutes);note('Czas zadania musi wynosić od 1 do 60 pełnych minut.',true);return;}task.minutes=minutes;save();if(task.id===activeId)reset();else renderTasks();note('Czas został zapisany.'+(task.id===activeId?' Minutnik tego zadania ustawiono od początku.':''));});minutesWrap.append(minutesLabel,minutesInput);fields.append(nameWrap,minutesWrap);
      const actions=document.createElement('div');actions.className='daily-task-actions';const select=makeButton(task.id===activeId?'Wybrane':'Wybierz',()=>choose(task.id),'daily-select');select.setAttribute('aria-pressed',String(task.id===activeId));
      const up=makeButton('↑',()=>{[tasks[index-1],tasks[index]]=[tasks[index],tasks[index-1]];save();renderTasks();paint();},'daily-move');up.disabled=index===0;up.setAttribute('aria-label','Przenieś '+task.name+' w górę');
      const down=makeButton('↓',()=>{[tasks[index],tasks[index+1]]=[tasks[index+1],tasks[index]];save();renderTasks();paint();},'daily-move');down.disabled=index===tasks.length-1;down.setAttribute('aria-label','Przenieś '+task.name+' w dół');
      const remove=makeButton('Usuń',()=>{const wasActive=task.id===activeId;lastRemoved={task:{...task},index};tasks.splice(index,1);if(wasActive){stop();activeId=tasks[Math.min(index,tasks.length-1)]?.id||null;duration=(activeTask()?.minutes||0)*60000;remaining=duration;deadline=0;}save();renderTasks();paint();note('Usunięto „'+task.name+'”. Możesz cofnąć ostatnie usunięcie.');},'daily-remove');remove.setAttribute('aria-label','Usuń aktywność '+task.name);
      actions.append(select,up,down,remove);content.append(fields,actions);card.append(number,content);list.append(card);
    });
  }
  $('dailyAddForm').addEventListener('submit',e=>{e.preventDefault();if(tasks.length>=12){note('Plan może zawierać maksymalnie 12 aktywności.',true);return;}const name=$('dailyNewName').value.trim(),minutes=Number($('dailyNewMinutes').value);if(!name){note('Wpisz nazwę aktywności.',true);$('dailyNewName').focus();return;}if(!Number.isInteger(minutes)||minutes<1||minutes>60){note('Wpisz od 1 do 60 pełnych minut.',true);$('dailyNewMinutes').focus();return;}const task={id:makeId(),name:name.slice(0,80),minutes};tasks.push(task);if(!activeId){activeId=task.id;duration=minutes*60000;remaining=duration;}save();renderTasks();paint();$('dailyNewName').value='';note('Dodano aktywność „'+task.name+'”.');$('dailyNewName').focus();});
  $('dailyUndo').addEventListener('click',()=>{if(!lastRemoved||tasks.length>=12)return;const {task,index}=lastRemoved;tasks.splice(Math.min(index,tasks.length),0,task);lastRemoved=null;if(!activeId){activeId=task.id;duration=task.minutes*60000;remaining=duration;}save();renderTasks();paint();note('Aktywność została przywrócona.');});
  $('dailyStart').addEventListener('click',()=>{if(!activeTask())return;if(running){remaining=Math.max(0,deadline-Date.now());if(remaining===0){finish();return;}stop();paint();renderTasks();return;}if(remaining===0)remaining=duration;deadline=Date.now()+remaining;running=true;interval=setInterval(tick,200);paint();renderTasks();void unlockAudio();});
  $('dailyReset').addEventListener('click',reset);
  $('dailyNext').addEventListener('click',()=>{const index=tasks.findIndex(t=>t.id===activeId);if(index>=0&&tasks[index+1]){choose(tasks[index+1].id);note('Wybrano kolejne zadanie. Naciśnij Start, gdy klasa będzie gotowa.');}});
  $('dailySoundTest').addEventListener('click',async()=>{if(!$('dailySound').checked){$('dailySoundStatus').textContent='Włącz „Dźwięk po zakończeniu”, aby wykonać test.';return;}if(await unlockAudio()){bell();$('dailySoundStatus').textContent='Odtworzono trzy łagodne dźwięki. Sprawdź głośność urządzenia.';}});
  $('dailySound').addEventListener('change',()=>{if($('dailySound').checked){void unlockAudio();$('dailySoundStatus').textContent='Dźwięk jest włączony. Możesz sprawdzić go przyciskiem testu.';}else $('dailySoundStatus').textContent='Dźwięk wyłączony. Zakończenie zadania pokażemy na ekranie.';});
  $('dailyFullscreen').addEventListener('click',async()=>{try{if(document.fullscreenElement){await document.exitFullscreen();}else if(root.requestFullscreen){await root.requestFullscreen();}else note('Pełny ekran nie jest dostępny w tej przeglądarce. Tablica działa w zwykłym widoku.');}catch{note('Nie udało się włączyć pełnego ekranu. Tablica działa w zwykłym widoku.');}});
  document.addEventListener('fullscreenchange',()=>{$('dailyFullscreen').textContent=document.fullscreenElement===root?'Zamknij pełny ekran':'Pełny ekran';});
  document.addEventListener('visibilitychange',tick);window.addEventListener('focus',tick);
  storageInfo();renderTasks();paint();
})();
