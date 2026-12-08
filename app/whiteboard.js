(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const board=$('wbBoard'),shell=$('wbShell');
  if(!board||!shell)return;
  const STORAGE='gmorning-whiteboard-v1',MAX_BOXES=40,MAX_TEXT=10000;
  const fonts={'system-ui':'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif','Georgia':'Georgia, serif','Trebuchet MS':'"Trebuchet MS", sans-serif','Comic Sans MS':'"Comic Sans MS", "Comic Sans", cursive'};
  const clamp=(n,min,max)=>Math.min(Math.max(n,min),Math.max(min,max));
  const clone=value=>JSON.parse(JSON.stringify(value));
  let boxes=[],selected=null,history=[],saveTimer=null,storageOK=true,savedRange=null,drag=null,resize=null,fallback=false,colourCheckpoint=false;
  let defaults={font:'system-ui',size:32,colour:'#243830'};
  const elements=new Map();
  function announce(message){$('wbStatus').textContent=message;}
  function state(){return {boxes:clone(boxes),selected,defaults:clone(defaults)};}
  function remember(snapshot=state()){
    const serialized=JSON.stringify(snapshot);
    if(!history.length||history[history.length-1]!==serialized){history.push(serialized);if(history.length>30)history.shift();}
    $('wbUndo').disabled=!history.length;
  }
  function cleanBox(b){
    if(!b||typeof b!=='object')return null;
    return {id:typeof b.id==='string'&&/^[a-zA-Z0-9_-]+$/.test(b.id)?b.id:'wb-'+Math.random().toString(36).slice(2),text:String(b.text??'').slice(0,MAX_TEXT),x:clamp(Number(b.x)||0,0,.98),y:clamp(Number(b.y)||0,0,.98),w:clamp(Number(b.w)||.45,.05,1),h:Number.isFinite(Number(b.h))&&Number(b.h)>0?clamp(Number(b.h),.05,1):null,font:Object.hasOwn(fonts,b.font)?b.font:'system-ui',size:clamp(Number(b.size)||32,16,96),colour:/^#[0-9a-f]{6}$/i.test(b.colour||'')?b.colour:'#243830'};
  }
  function persist(){
    clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>{try{localStorage.setItem(STORAGE,JSON.stringify({version:1,boxes,defaults}));}catch{storageOK=false;$('wbStorage').textContent='Zapisywanie w tej przeglądarce jest niedostępne. Tablica pozostanie dostępna do zamknięcia strony.';}},180);
  }
  try{
    const saved=JSON.parse(localStorage.getItem(STORAGE)||'null');
    if(saved&&saved.version===1&&Array.isArray(saved.boxes)){
      const seen=new Set();boxes=saved.boxes.slice(0,MAX_BOXES).map(cleanBox).filter(b=>b&&!seen.has(b.id)&&seen.add(b.id));
      const d=cleanBox(saved.defaults||{});defaults={font:d.font,size:d.size,colour:d.colour};
    }
  }catch{storageOK=false;$('wbStorage').textContent='Tablica działa w pamięci tej karty. Jeśli zapis lokalny będzie dostępny, kolejne zmiany zostaną zachowane.';}
  function active(){return boxes.find(b=>b.id===selected)||null;}
  function updateToolbar(){
    const b=active(),style=b||defaults;
    $('wbFont').value=style.font;$('wbSize').value=String(style.size);$('wbColour').value=style.colour;
    document.querySelectorAll('[data-wb-colour]').forEach(s=>s.setAttribute('aria-pressed',String(s.dataset.wbColour===style.colour)));
    $('wbDelete').disabled=!b;$('wbClear').disabled=!boxes.length;$('wbUndo').disabled=!history.length;$('wbAdd').disabled=boxes.length>=MAX_BOXES;
    $('wbEmpty').hidden=!!boxes.length;
    $('wbSelection').textContent=b?'Wybrane pole '+(boxes.indexOf(b)+1)+' · '+style.size+' px':boxes.length?'Pola tekstowe: '+boxes.length+'. Kliknij tekst, aby go edytować.':'Dodaj pierwsze pole tekstowe.';
  }
  function select(id){
    selected=id;elements.forEach((entry,key)=>entry.box.classList.toggle('wb-selected',key===id));updateToolbar();
  }
  function styleBox(b){
    const entry=elements.get(b.id);if(!entry)return;
    entry.editor.style.fontFamily=fonts[b.font];entry.editor.style.fontSize=b.size+'px';entry.editor.style.color=b.colour;
    entry.editor.classList.toggle('wb-is-empty',!b.text.trim());placeBox(b);
  }
  function placeBox(b){
    const entry=elements.get(b.id),w=board.clientWidth,h=board.clientHeight;if(!entry||w<1||h<1)return;
    entry.box.style.width=clamp(b.w*w,Math.min(170,w-8),w-8)+'px';
    const fixed=b.h!==null;
    entry.box.classList.toggle('wb-resized',fixed);
    entry.box.style.height=fixed?clamp(b.h*h,Math.min(80,h-8),h-8)+'px':'';
    entry.editor.style.maxHeight=fixed?'none':Math.max(24,h-52)+'px';
    const x=clamp(b.x*w,0,w-entry.box.offsetWidth),y=clamp(b.y*h,0,h-entry.box.offsetHeight);
    entry.box.style.left=x+'px';entry.box.style.top=y+'px';
  }
  function resizeDimensions(entry,width,height,left,top){
    const w=board.clientWidth,h=board.clientHeight;
    const maxWidth=Math.max(1,Math.min(w-8,w-left)),maxHeight=Math.max(1,Math.min(h-8,h-top));
    return {width:clamp(width,Math.min(170,maxWidth),maxWidth),height:clamp(height,Math.min(80,maxHeight),maxHeight)};
  }
  function setDimensions(b,width,height,left,top){
    const w=board.clientWidth,h=board.clientHeight;if(!w||!h)return;
    b.x=left/w;b.y=top/h;b.w=width/w;b.h=height/h;placeBox(b);
  }
  function layout(){boxes.forEach(placeBox);}
  function editorText(editor){return editor.innerText.replace(/\r/g,'').replace(/\u00a0/g,' ').slice(0,MAX_TEXT);}
  function focusEditor(id,restore=true){
    const entry=elements.get(id);if(!entry)return;
    entry.editor.focus({preventScroll:true});
    const sel=window.getSelection();
    try{if(restore&&savedRange&&entry.editor.contains(savedRange.commonAncestorContainer)){sel.removeAllRanges();sel.addRange(savedRange);}else{const r=document.createRange();r.selectNodeContents(entry.editor);r.collapse(false);sel.removeAllRanges();sel.addRange(r);}}catch{}
  }
  function insertPlain(editor,text){
    const sel=window.getSelection();let range=sel&&sel.rangeCount?sel.getRangeAt(0):null;
    if(!range||!editor.contains(range.commonAncestorContainer)){range=document.createRange();range.selectNodeContents(editor);range.collapse(false);}
    range.deleteContents();const node=document.createTextNode(text.slice(0,MAX_TEXT));range.insertNode(node);range.setStartAfter(node);range.collapse(true);sel.removeAllRanges();sel.addRange(range);
    editor.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function makeBox(b){
    const el=document.createElement('div');el.className='wb-textbox';el.dataset.wbId=b.id;
    const handle=document.createElement('button');handle.type='button';handle.className='wb-handle';handle.setAttribute('aria-label','Przesuń pole tekstowe '+(boxes.indexOf(b)+1)+'. Możesz użyć klawiszy strzałek.');handle.innerHTML='<span aria-hidden="true">⠿⠿</span><span>Przesuń</span>';
    const editor=document.createElement('div');editor.className='wb-editor';editor.contentEditable='true';editor.setAttribute('role','textbox');editor.setAttribute('aria-multiline','true');editor.setAttribute('aria-label','Tekst pola '+(boxes.indexOf(b)+1));editor.dataset.placeholder='Kliknij i pisz…';editor.spellcheck=false;editor.textContent=b.text;
    const resizer=document.createElement('button');resizer.type='button';resizer.className='wb-resize-handle';resizer.setAttribute('aria-label','Zmień szerokość i wysokość pola tekstowego '+(boxes.indexOf(b)+1)+'. Przeciągnij róg albo użyj klawiszy strzałek.');resizer.title='Zmień rozmiar pola';resizer.innerHTML='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7 17 17 7M11 17h6v-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    el.append(handle,editor,resizer);board.append(el);elements.set(b.id,{box:el,editor,handle,resizer});
    let editCheckpoint=null;
    editor.addEventListener('focus',()=>{select(b.id);editCheckpoint=state();});
    editor.addEventListener('beforeinput',e=>{if(e.inputType&&e.inputType.startsWith('format'))e.preventDefault();});
    editor.addEventListener('input',()=>{
      if(editCheckpoint){remember(editCheckpoint);editCheckpoint=null;}
      b.text=editorText(editor);if(editor.innerText.length>MAX_TEXT){editor.textContent=b.text;focusEditor(b.id,false);announce('Jedno pole może zawierać maksymalnie 10 000 znaków.');}
      editor.classList.toggle('wb-is-empty',!b.text.trim());placeBox(b);persist();
    });
    editor.addEventListener('paste',e=>{e.preventDefault();insertPlain(editor,(e.clipboardData?.getData('text/plain')||'').slice(0,MAX_TEXT));});
    editor.addEventListener('drop',e=>{e.preventDefault();editor.focus();insertPlain(editor,(e.dataTransfer?.getData('text/plain')||'').slice(0,MAX_TEXT));});
    el.addEventListener('pointerdown',()=>select(b.id));
    handle.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;e.preventDefault();select(b.id);savedRange=null;
      const rect=el.getBoundingClientRect();drag={id:b.id,pointer:e.pointerId,offsetX:e.clientX-rect.left,offsetY:e.clientY-rect.top,start:state(),moved:false};
      handle.setPointerCapture(e.pointerId);el.classList.add('wb-dragging');
    });
    handle.addEventListener('pointermove',e=>{
      if(!drag||drag.id!==b.id||drag.pointer!==e.pointerId)return;
      const rect=board.getBoundingClientRect(),width=board.clientWidth,height=board.clientHeight;if(!width||!height)return;
      const x=clamp(e.clientX-rect.left-drag.offsetX,0,width-el.offsetWidth),y=clamp(e.clientY-rect.top-drag.offsetY,0,height-el.offsetHeight);
      if(Math.abs(x-b.x*width)+Math.abs(y-b.y*height)>1){if(!drag.moved){remember(drag.start);drag.moved=true;}b.x=x/width;b.y=y/height;placeBox(b);}
    });
    function finishDrag(e){if(!drag||drag.id!==b.id||drag.pointer!==e.pointerId)return;el.classList.remove('wb-dragging');if(handle.hasPointerCapture(e.pointerId))handle.releasePointerCapture(e.pointerId);if(drag.moved)persist();drag=null;}
    handle.addEventListener('pointerup',finishDrag);handle.addEventListener('pointercancel',finishDrag);
    handle.addEventListener('keydown',e=>{
      const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(!directions[e.key])return;
      e.preventDefault();select(b.id);remember();const step=e.shiftKey?30:8,[dx,dy]=directions[e.key],w=board.clientWidth,h=board.clientHeight;if(!w||!h)return;
      const left=parseFloat(el.style.left)||0,top=parseFloat(el.style.top)||0;b.x=clamp(left+dx*step,0,w-el.offsetWidth)/w;b.y=clamp(top+dy*step,0,h-el.offsetHeight)/h;placeBox(b);persist();
    });
    resizer.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;e.preventDefault();select(b.id);savedRange=null;resizer.focus({preventScroll:true});
      resize={id:b.id,pointer:e.pointerId,x:e.clientX,y:e.clientY,left:parseFloat(el.style.left)||0,top:parseFloat(el.style.top)||0,width:el.offsetWidth,height:el.offsetHeight,start:state(),moved:false};
      resizer.setPointerCapture(e.pointerId);el.classList.add('wb-resizing');
    });
    resizer.addEventListener('pointermove',e=>{
      if(!resize||resize.id!==b.id||resize.pointer!==e.pointerId)return;
      const next=resizeDimensions(el,resize.width+e.clientX-resize.x,resize.height+e.clientY-resize.y,resize.left,resize.top);
      if(Math.abs(next.width-el.offsetWidth)+Math.abs(next.height-el.offsetHeight)>1){if(!resize.moved){remember(resize.start);resize.moved=true;}setDimensions(b,next.width,next.height,resize.left,resize.top);}
    });
    function finishResize(e){
      if(!resize||resize.id!==b.id||resize.pointer!==e.pointerId)return;
      el.classList.remove('wb-resizing');if(resizer.hasPointerCapture(e.pointerId))resizer.releasePointerCapture(e.pointerId);
      if(resize.moved){persist();announce('Zmieniono rozmiar pola tekstowego.');}resize=null;
    }
    resizer.addEventListener('pointerup',finishResize);resizer.addEventListener('pointercancel',finishResize);
    resizer.addEventListener('keydown',e=>{
      const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};if(!directions[e.key])return;
      e.preventDefault();select(b.id);const step=e.shiftKey?30:8,[dx,dy]=directions[e.key],left=parseFloat(el.style.left)||0,top=parseFloat(el.style.top)||0;
      const next=resizeDimensions(el,el.offsetWidth+dx*step,el.offsetHeight+dy*step,left,top);
      if(Math.abs(next.width-el.offsetWidth)+Math.abs(next.height-el.offsetHeight)<=1)return;
      remember();setDimensions(b,next.width,next.height,left,top);persist();announce('Rozmiar pola: '+Math.round(next.width)+' × '+Math.round(next.height)+' pikseli.');
    });
    styleBox(b);
  }
  function render(){elements.forEach(e=>e.box.remove());elements.clear();boxes.forEach(makeBox);select(boxes.some(b=>b.id===selected)?selected:null);requestAnimationFrame(layout);}
  $('wbAdd').addEventListener('click',()=>{
    if(boxes.length>=MAX_BOXES){announce('Na tablicy może być maksymalnie 40 pól.');return;}remember();
    const offset=(boxes.length%7)*.035,b=cleanBox({id:'wb-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,7),text:'',x:.04+offset,y:.035+offset,w:.45,...defaults});
    boxes.push(b);makeBox(b);select(b.id);savedRange=null;focusEditor(b.id,false);persist();announce('Dodano nowe pole. Możesz pisać.');
  });
  function changeStyle(key,value,{rememberChange=true,focus=true}={}){
    const b=active();if(b&&b[key]!==value){if(rememberChange)remember();b[key]=value;styleBox(b);}defaults[key]=value;updateToolbar();persist();if(b&&focus)focusEditor(b.id);
  }
  $('wbFont').addEventListener('change',()=>changeStyle('font',$('wbFont').value));
  $('wbSize').addEventListener('change',()=>{const n=Number($('wbSize').value);if(!Number.isFinite(n)||n<16||n>96){$('wbSize').value=String((active()||defaults).size);announce('Wybierz rozmiar od 16 do 96.');return;}changeStyle('size',Math.round(n));});
  $('wbColour').addEventListener('focus',()=>{colourCheckpoint=false;});
  $('wbColour').addEventListener('input',()=>{changeStyle('colour',$('wbColour').value,{rememberChange:!colourCheckpoint,focus:false});colourCheckpoint=true;});
  $('wbColour').addEventListener('change',()=>{colourCheckpoint=false;persist();});
  document.querySelectorAll('[data-wb-colour]').forEach(btn=>btn.addEventListener('click',()=>changeStyle('colour',btn.dataset.wbColour)));
  $('wbDelete').addEventListener('click',()=>{if(!active())return;remember();const id=selected;boxes=boxes.filter(b=>b.id!==id);selected=null;savedRange=null;render();persist();announce('Pole usunięte. Przycisk Cofnij przywróci je.');});
  $('wbClear').addEventListener('click',()=>{if(!boxes.length)return;remember();boxes=[];selected=null;savedRange=null;render();persist();announce('Tablica wyczyszczona. Przycisk Cofnij przywróci jej zawartość.');});
  $('wbUndo').addEventListener('click',()=>{if(!history.length)return;const previous=JSON.parse(history.pop());boxes=previous.boxes.map(cleanBox).filter(Boolean);selected=previous.selected;defaults=previous.defaults;savedRange=null;render();persist();announce('Cofnięto ostatnią zmianę.');});
  board.addEventListener('pointerdown',e=>{if(e.target===board||e.target===$('wbEmpty')){select(null);savedRange=null;}});
  document.addEventListener('selectionchange',()=>{const b=active(),entry=b&&elements.get(b.id),s=window.getSelection();if(entry&&s?.rangeCount&&entry.editor.contains(s.anchorNode)&&entry.editor.contains(s.focusNode))savedRange=s.getRangeAt(0).cloneRange();});
  function updateFullscreen(){const on=fallback||document.fullscreenElement===shell;$('wbFullscreen').textContent=on?'Wyjdź z pełnego ekranu':'Pełny ekran';$('wbFullscreen').setAttribute('aria-pressed',String(on));requestAnimationFrame(layout);}
  function fallbackEnter(){fallback=true;shell.classList.add('wb-fallback-fullscreen');document.body.classList.add('wb-lock-scroll');updateFullscreen();}
  function fallbackExit(){fallback=false;shell.classList.remove('wb-fallback-fullscreen');document.body.classList.remove('wb-lock-scroll');updateFullscreen();}
  $('wbFullscreen').addEventListener('click',async()=>{
    if(fallback){fallbackExit();return;}
    if(document.fullscreenElement===shell){try{await document.exitFullscreen();}catch{}updateFullscreen();return;}
    if(shell.requestFullscreen){try{await shell.requestFullscreen();updateFullscreen();}catch{fallbackEnter();}}else fallbackEnter();
  });
  document.addEventListener('fullscreenchange',updateFullscreen);
  window.addEventListener('gmorning:page',e=>{
    if(e.detail.route==='tablica')return;
    if(fallback)fallbackExit();
    if(document.fullscreenElement===shell)document.exitFullscreen().catch(()=>{});
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&fallback){e.preventDefault();fallbackExit();}});
  window.addEventListener('pagehide',()=>{clearTimeout(saveTimer);try{localStorage.setItem(STORAGE,JSON.stringify({version:1,boxes,defaults}));}catch{}});
  if(typeof ResizeObserver==='function'){const observer=new ResizeObserver(layout);observer.observe(board);}else window.addEventListener('resize',layout);
  render();
})();
