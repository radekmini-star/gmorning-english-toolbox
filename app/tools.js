(()=>{'use strict';
const $=id=>document.getElementById(id);
const shuffle=list=>{const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const tabs=[...document.querySelectorAll('#toolsPage [data-tab]')];
function showTab(tab) {
  tabs.forEach(t=>{
    const on=t===tab;
    t.setAttribute('aria-selected',String(on));
    t.tabIndex=on?0:-1;
    $(t.dataset.tab).hidden=!on;
  });
  const noise=tab.id==='tab-noise';
  if (noise && location.hash==='#speaking') history.replaceState(null,'','#halas');
  if (!noise && location.hash==='#halas') history.replaceState(null,'','#speaking');
}
function followToolLink() {
  if (location.hash==='#halas') {
    showTab($('tab-noise'));
    document.querySelector('#toolsPage .tabs').scrollIntoView({block:'start'});
  } else if (location.hash==='#speaking' && !$('noisePanel').hidden) {
    showTab($('tab-speaking'));
  }
}
window.addEventListener('gmorning:page', followToolLink);
followToolLink();
tabs.forEach((tab,i)=>{tab.addEventListener('click',()=>showTab(tab));tab.addEventListener('keydown',e=>{let n=i;if(e.key==='ArrowRight')n=(i+1)%tabs.length;else if(e.key==='ArrowLeft')n=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')n=0;else if(e.key==='End')n=tabs.length-1;else return;e.preventDefault();showTab(tabs[n]);tabs[n].focus();});});
const svgNS='http://www.w3.org/2000/svg';const colors=['#d9e9da','#eee2cc','#e2dcf2','#f4dacd','#cfe6e2','#f3e8b8','#dbe4ee','#eadce6','#d9e5cd','#f0dfc7','#dbdff0','#d3e6dc'];let topics=$('wheelItems').value.split('\n');let rotation=0;let spinning=false;
function renderWheel(){const svg=$('wheel');svg.replaceChildren();const step=360/topics.length;topics.forEach((item,i)=>{const a=(-90+i*step)*Math.PI/180,b=(-90+(i+1)*step)*Math.PI/180;const path=document.createElementNS(svgNS,'path');path.setAttribute('d','M180 180 L'+(180+174*Math.cos(a))+' '+(180+174*Math.sin(a))+' A174 174 0 0 1 '+(180+174*Math.cos(b))+' '+(180+174*Math.sin(b))+' Z');path.setAttribute('fill',colors[i]);path.setAttribute('stroke','#fff');path.setAttribute('stroke-width','2');svg.append(path);const mid=-90+(i+.5)*step;const rad=mid*Math.PI/180;const x=180+112*Math.cos(rad),y=180+112*Math.sin(rad);const text=document.createElementNS(svgNS,'text');text.setAttribute('x',String(x));text.setAttribute('y',String(y));text.setAttribute('text-anchor','middle');text.setAttribute('dominant-baseline','middle');text.setAttribute('fill','#243830');text.setAttribute('font-size',topics.length>9?'12':'14');text.setAttribute('font-weight','650');text.setAttribute('transform','rotate('+(mid+(mid>90?180:0))+' '+x+' '+y+')');text.textContent=item.length>16?item.slice(0,15)+'…':item;svg.append(text);});}
$('applyWheel').onclick=()=>{if(spinning)return;const next=$('wheelItems').value.split('\n').map(s=>s.trim()).filter(Boolean);if(next.length<2||next.length>12){$('wheelNote').textContent='Wpisz od 2 do 12 pozycji.';return;}if(next.some(s=>s.length>40)){$('wheelNote').textContent='Skróć każdą pozycję do maksymalnie 40 znaków.';return;}topics=next;rotation=0;$('wheel').style.transition='none';$('wheel').style.transform='rotate(0deg)';renderWheel();$('wheelNote').textContent='Gotowe: '+topics.length+' pozycji.';$('wheelResult').textContent='Jaki temat tym razem?';};
$('spin').onclick=()=>{if(spinning)return;spinning=true;$('spin').disabled=true;$('applyWheel').disabled=true;$('wheelItems').disabled=true;const chosen=Math.floor(Math.random()*topics.length),target=360-(chosen+.5)*360/topics.length;rotation+=360*5+((target-rotation%360+360)%360);const reduced=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;$('wheel').style.transition=reduced?'none':'transform 3s cubic-bezier(.15,.7,.15,1)';$('wheel').style.transform='rotate('+rotation+'deg)';$('wheelResult').textContent='Losowanie…';setTimeout(()=>{$('wheelResult').textContent=topics[chosen];spinning=false;$('spin').disabled=false;$('applyWheel').disabled=false;$('wheelItems').disabled=false;},reduced?30:3050);};renderWheel();
let duration=300000,remainingMs=duration,deadline=0,running=false,interval=null;
function clockText(ms){const secs=Math.ceil(Math.max(0,ms)/1000);return String(Math.floor(secs/60)).padStart(2,'0')+':'+String(secs%60).padStart(2,'0');}
function paintClock(){$('clock').textContent=clockText(remainingMs);$('timerBadge').textContent=running?'Minutnik · '+clockText(remainingMs):remainingMs===0?'Czas minął!':'Gotowe do lekcji';}
function stopInterval(){clearInterval(interval);interval=null;}
function finish(){remainingMs=0;running=false;stopInterval();$('timerStart').textContent='Jeszcze raz';$('timerStatus').textContent='Czas minął! Dokończ zdanie.';$('timerBox').classList.add('finished');paintClock();}
function tick(){if(!running)return;remainingMs=Math.max(0,deadline-Date.now());if(remainingMs===0)finish();else paintClock();}
function setTimer(minutes){stopInterval();running=false;duration=minutes*60000;remainingMs=duration;$('minutes').value=String(minutes);$('timerStart').textContent='Start';$('timerStatus').textContent='Wybierz czas i rozpocznij.';$('timerBox').classList.remove('finished');$('timerNote').textContent='';paintClock();}
$('timerStart').onclick=()=>{if(running){remainingMs=Math.max(0,deadline-Date.now());if(remainingMs===0){finish();return;}running=false;stopInterval();$('timerStart').textContent='Wznów';$('timerStatus').textContent='Pauza';paintClock();return;}if(remainingMs===0)remainingMs=duration;deadline=Date.now()+remainingMs;running=true;$('timerStart').textContent='Pauza';$('timerStatus').textContent='Pracujemy. Masz czas.';$('timerBox').classList.remove('finished');interval=setInterval(tick,200);paintClock();};
$('timerReset').onclick=()=>setTimer(duration/60000);document.querySelectorAll('[data-minutes]').forEach(b=>b.onclick=()=>setTimer(Number(b.dataset.minutes)));$('setMinutes').onclick=()=>{const m=Number($('minutes').value);if(!Number.isInteger(m)||m<1||m>60){$('timerNote').textContent='Wpisz pełną liczbę minut od 1 do 60.';return;}setTimer(m);};document.addEventListener('visibilitychange',tick);paintClock();
$('makeGroups').onclick=()=>{const names=$('names').value.split('\n').map(n=>n.trim()).filter(Boolean);if(names.length<2||names.length>60){$('groupNote').textContent='Podaj od 2 do 60 uczniów, po jednym w wierszu.';return;}const size=Number($('groupSize').value),mixed=shuffle(names),groups=[];for(let i=0;i<mixed.length;i+=size)groups.push(mixed.slice(i,i+size));if(groups.length>1&&groups[groups.length-1].length===1)groups[groups.length-2].push(...groups.pop());const container=$('groups');container.replaceChildren();groups.forEach((members,i)=>{const box=document.createElement('div');box.className='group';const title=document.createElement('h3');title.textContent=(members.length===2?'Para ':'Grupa ')+(i+1);const text=document.createElement('p');text.textContent=members.join('\n');box.append(title,text);container.append(box);});$('groupNote').textContent='Uczniowie: '+names.length+' · zespoły: '+groups.length+(groups.some(g=>g.length>size)?'. Ostatni zespół jest większy, żeby nikt nie pracował sam.':'.');};

})();
