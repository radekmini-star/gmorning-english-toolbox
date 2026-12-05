(()=>{
  'use strict';
  const $=id=>document.getElementById(id);if(!$('worksheetsPage'))return;
  const KEY='gmorning-live-worksheets-v1',MAX=15,MAX_FILE=250*1024;
  const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const clone=o=>JSON.parse(JSON.stringify(o));
  const templates={
    havegot:{title:'What have you got?',level:'A1 · have got',instructions:'Uzupełnij luki jednym słowem, wybierz poprawne odpowiedzi i napisz dwa własne zdania.',exercises:[
      {type:'short',prompt:'I ____ got a blue pencil case.',answer:'have'},
      {type:'short',prompt:'She ____ got a small dog.',answer:'has'},
      {type:'choice',prompt:'My friends ____ got two bikes.',options:['has','have','is'],correctIndex:1},
      {type:'choice',prompt:'____ he got a brother?',options:['Has','Have','Is'],correctIndex:0},
      {type:'short',prompt:'We ____ got a cat. (Przeczenie: jedno słowo ze skrótem.)',answer:"haven't"},
      {type:'open',prompt:'Write two sentences about things you have got.'}
    ]},
    food:{title:'A little food practice',level:'A1 · food and drinks',instructions:'Uzupełnij słowa i wybierz poprawne odpowiedzi. Na końcu napisz o jedzeniu, które lubisz.',exercises:[
      {type:'short',prompt:'Complete the word and write it in full: b_n_n_',answer:'banana'},
      {type:'choice',prompt:'There ____ some apples in the bag.',options:['is','are','am'],correctIndex:1},
      {type:'choice',prompt:'Choose the drink.',options:['bread','water','cheese'],correctIndex:1},
      {type:'short',prompt:'I ____ apples. (lubię)',answer:'like'},
      {type:'choice',prompt:'Choose the correct sentence.',options:['There is two bananas.','There are two bananas.','There am two bananas.'],correctIndex:1},
      {type:'open',prompt:'What do you like eating? Write two sentences.'}
    ]},
    past:{title:'What happened yesterday?',level:'A2 · Past Simple',instructions:'Uzupełnij luki formą Past Simple lub wybierz poprawną odpowiedź. Na końcu opisz swój wczorajszy dzień.',exercises:[
      {type:'short',prompt:'Yesterday I ____ to the park. (go)',answer:'went'},
      {type:'short',prompt:'We ____ a board game after lunch. (play)',answer:'played'},
      {type:'choice',prompt:'My friends ____ at the sports centre yesterday.',options:['was','were','is'],correctIndex:1},
      {type:'choice',prompt:'Did you ____ your homework yesterday?',options:['finished','finishes','finish'],correctIndex:2},
      {type:'short',prompt:'She ____ a funny film last night. (see)',answer:'saw'},
      {type:'open',prompt:'Write three sentences about yesterday. Say what you did and how you felt.'}
    ]}
  };
  const typeNames={short:'Krótka odpowiedź / luka',choice:'Wybór odpowiedzi',open:'Odpowiedź otwarta'};
  let library=[],draft,mode='editor',answers={},priorPrintMode=null,printMarked=[];
  function status(text,error=false){$('lwStatus').textContent=text;$('lwStatus').dataset.error=String(error);}
  function cleanExercise(q,index){
    if(!q||!Object.hasOwn(typeNames,q.type))throw new Error('Zadanie '+(index+1)+' ma nieobsługiwany typ.');
    const r={id:typeof q.id==='string'&&/^[a-zA-Z0-9_-]+$/.test(q.id)?q.id:uid(),type:q.type,prompt:String(q.prompt||'').slice(0,1800)};
    if(q.type==='short')r.answer=String(q.answer||'').slice(0,160);
    if(q.type==='choice'){if(!Array.isArray(q.options)||q.options.length!==3)throw new Error('Zadanie wyboru wymaga trzech odpowiedzi.');r.options=q.options.map(v=>String(v).slice(0,500));r.correctIndex=Number.isInteger(q.correctIndex)&&q.correctIndex>=0&&q.correctIndex<3?q.correctIndex:0;}
    return r;
  }
  function cleanWorksheet(data){
    if(!data||typeof data!=='object'||!Array.isArray(data.exercises)||data.exercises.length>MAX)throw new Error('Plik nie jest kartą pracy lub zawiera więcej niż 15 zadań.');
    const out={id:typeof data.id==='string'&&/^[a-zA-Z0-9_-]+$/.test(data.id)?data.id:uid(),title:String(data.title||'Moja karta pracy').slice(0,120),level:String(data.level||'').slice(0,60),instructions:String(data.instructions||'').slice(0,1200),exercises:data.exercises.map(cleanExercise)};
    const seen=new Set();out.exercises.forEach(q=>{if(seen.has(q.id))q.id=uid();seen.add(q.id);});return out;
  }
  try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved?.version===1&&Array.isArray(saved.worksheets))library=saved.worksheets.slice(0,50).map(cleanWorksheet);}catch{status('Nie udało się odczytać zapisu lokalnego. Gotowe karty nadal są dostępne.',true);}
  function fromTemplate(name){return cleanWorksheet({id:uid(),...clone(templates[name]),exercises:templates[name].exercises.map(q=>({...clone(q),id:uid()}))});}
  draft=fromTemplate('havegot');
  function storeLibrary(){try{localStorage.setItem(KEY,JSON.stringify({version:1,worksheets:library}));return true;}catch{status('Przeglądarka nie pozwala zapisać karty. Użyj „Pobierz kopię karty”, aby ją zachować.',true);return false;}}
  function renderLibrary(){
    const select=$('lwSaved'),chosen=select.value;select.replaceChildren();
    if(!library.length){const option=el('option','','Brak zapisanych kart');option.value='';select.append(option);}
    else library.forEach(w=>{const option=el('option','',w.title||'Karta bez tytułu');option.value=w.id;select.append(option);});
    if(library.some(w=>w.id===chosen))select.value=chosen;$('lwLoadSaved').disabled=!library.length;
  }
  function field(label,id,control){const wrap=el('div','lw-field'),l=el('label','',label);l.htmlFor=id;control.id=id;wrap.append(l,control);return wrap;}
  function textInput(value,max=160){const input=document.createElement('input');input.type='text';input.value=value;input.maxLength=max;return input;}
  function resetResult(){answers={};$('lwScore').textContent='';}
  function renderEditor(){
    $('lwTitle').value=draft.title;$('lwLevel').value=draft.level;$('lwInstructions').value=draft.instructions;
    const list=$('lwExercises');list.replaceChildren();$('lwCount').textContent=draft.exercises.length+' / '+MAX;$('lwAddExercise').disabled=draft.exercises.length>=MAX;
    if(!draft.exercises.length)list.append(el('p','lw-empty-editor','Twoja karta jest gotowa na pierwsze zadanie. Wybierz typ poniżej.'));
    draft.exercises.forEach((q,index)=>{
      const card=el('article','lw-edit-card'),top=el('div','lw-edit-top'),tools=el('div','lw-edit-tools');top.append(el('span','lw-edit-number','Zadanie '+(index+1)));
      [['↑',-1],['↓',1]].forEach(([label,delta])=>{const b=el('button','',label);b.type='button';b.disabled=index+delta<0||index+delta>=draft.exercises.length;b.setAttribute('aria-label',(delta<0?'Przenieś w górę zadanie ':'Przenieś w dół zadanie ')+(index+1));b.onclick=()=>{[draft.exercises[index],draft.exercises[index+delta]]=[draft.exercises[index+delta],draft.exercises[index]];resetResult();renderEditor();};tools.append(b);});
      const remove=el('button','','Usuń');remove.type='button';remove.setAttribute('aria-label','Usuń zadanie '+(index+1));remove.onclick=()=>{draft.exercises.splice(index,1);resetResult();renderEditor();status('Usunięto zadanie.');};tools.append(remove);top.append(tools);card.append(top);
      const fields=el('div','lw-edit-fields'),type=document.createElement('select');Object.entries(typeNames).forEach(([value,label])=>{const option=el('option','',label);option.value=value;type.append(option);});type.value=q.type;
      type.onchange=()=>{q.type=type.value;if(q.type==='short')q.answer=q.answer||'';if(q.type==='choice'){q.options=q.options||['','',''];q.correctIndex=Number.isInteger(q.correctIndex)?q.correctIndex:0;}resetResult();renderEditor();};fields.append(field('Rodzaj zadania','lwType-'+q.id,type));
      const prompt=document.createElement('textarea');prompt.rows=2;prompt.maxLength=1800;prompt.value=q.prompt;prompt.placeholder='Treść zadania dla ucznia';prompt.oninput=()=>{q.prompt=prompt.value;resetResult();};fields.append(field('Polecenie / zdanie','lwPrompt-'+q.id,prompt));
      if(q.type==='short'){
        const key=el('div','lw-answer-key'),input=textInput(q.answer||'');input.placeholder='Np. have';input.oninput=()=>{q.answer=input.value;resetResult();};key.append(field('Klucz nauczyciela — oczekiwane słowo','lwAnswer-'+q.id,input),el('p','small','Sprawdzanie pomija wielkość liter, odstępy na brzegach i końcową kropkę. Pusty klucz oznacza omówienie z nauczycielem.'));fields.append(key);
      }
      if(q.type==='choice'){
        const choices=el('div','lw-choice-editor');q.options.forEach((value,i)=>{const input=textInput(value,500);input.setAttribute('aria-label','Zadanie '+(index+1)+', odpowiedź '+String.fromCharCode(65+i));input.placeholder='Odpowiedź '+String.fromCharCode(65+i);input.oninput=()=>{q.options[i]=input.value;resetResult();};const row=el('div','lw-option-editor');row.append(el('span','',String.fromCharCode(65+i)),input);choices.append(row);});
        fields.append(choices);const correct=document.createElement('select');['A','B','C'].forEach((value,i)=>{const option=el('option','','Odpowiedź '+value);option.value=String(i);correct.append(option);});correct.value=String(q.correctIndex);correct.onchange=()=>{q.correctIndex=Number(correct.value);resetResult();};const key=el('div','lw-answer-key');key.append(field('Klucz nauczyciela — poprawna odpowiedź','lwCorrect-'+q.id,correct));fields.append(key);
      }
      if(q.type==='open')fields.append(el('p','small','Uczeń otrzyma większe pole do pisania. To zadanie nie jest oceniane automatycznie.'));
      card.append(fields);list.append(card);
    });
  }
  function validate(){
    if(!draft.title.trim()){status('Nadaj karcie tytuł.',true);$('lwTitle').focus();return false;}
    if(!draft.exercises.length){status('Dodaj przynajmniej jedno zadanie.',true);return false;}
    for(let i=0;i<draft.exercises.length;i++){const q=draft.exercises[i];if(!q.prompt.trim()){status('Uzupełnij polecenie w zadaniu '+(i+1)+'.',true);return false;}if(q.type==='choice'&&q.options.some(v=>!v.trim())){status('Wpisz wszystkie trzy odpowiedzi w zadaniu '+(i+1)+'.',true);return false;}}
    return true;
  }
  function renderStudent(){
    const paper=$('worksheetPrintable');paper.replaceChildren();paper.append(el('div','lw-paper-brand','GMORNING! ENGLISH · LIVE WORKSHEETS'),el('h2','',draft.title||'Moja karta pracy'));
    if(draft.level)paper.append(el('span','lw-paper-level',draft.level));
    if(draft.instructions)paper.append(el('p','lw-paper-instructions',draft.instructions));
    const identity=el('div','lw-paper-identity');identity.append(el('span','','Name: ________________________'),el('span','','Date: ______________'));paper.append(identity);
    draft.exercises.forEach((q,index)=>{
      const section=el('section','lw-student-question');section.id='lwStudentQ-'+q.id;
      const prompt=el(q.type==='choice'?'p':'label','lw-question-label',(index+1)+'. '+q.prompt);prompt.id='lwQuestionLabel-'+q.id;if(q.type!=='choice')prompt.htmlFor='lwResponse-'+q.id;section.append(prompt);
      if(q.type==='choice'){
        const group=el('fieldset','lw-options');group.append(el('legend','',q.prompt));q.options.forEach((value,i)=>{const label=el('label','lw-option'),radio=document.createElement('input');radio.type='radio';radio.name='lwChoice-'+q.id;radio.value=String(i);radio.checked=answers[q.id]===String(i);radio.onchange=()=>{answers[q.id]=radio.value;clearFeedback(q.id);};label.append(radio,el('span','',String.fromCharCode(65+i)+'. '+value));group.append(label);});section.append(group);
      }else{
        const input=document.createElement(q.type==='open'?'textarea':'input');if(q.type==='short')input.type='text';input.className='lw-answer-input'+(q.type==='open'?' lw-open-input':'');input.id='lwResponse-'+q.id;input.maxLength=q.type==='open'?5000:300;input.value=answers[q.id]||'';input.autocomplete='off';input.spellcheck=q.type==='open';input.setAttribute('aria-describedby','lwFeedback-'+q.id);input.oninput=()=>{answers[q.id]=input.value;clearFeedback(q.id);};section.append(input,el('div','lw-print-lines'+(q.type==='open'?' lw-long-lines':'')));
      }
      const feedback=el('p','lw-question-feedback');feedback.id='lwFeedback-'+q.id;section.append(feedback);paper.append(section);
    });
  }
  function clearFeedback(id){const section=$('lwStudentQ-'+id),feedback=$('lwFeedback-'+id);if(section)delete section.dataset.result;if(feedback){feedback.textContent='';delete feedback.dataset.result;}$('lwScore').textContent='';}
  function setMode(next,{check=true}={}){
    if(next==='student'&&check&&!validate())return false;mode=next;$('lwEditor').hidden=mode!=='editor';$('lwStudent').hidden=mode!=='student';$('lwEditorMode').setAttribute('aria-pressed',String(mode==='editor'));$('lwStudentMode').setAttribute('aria-pressed',String(mode==='student'));if(mode==='student')renderStudent();return true;
  }
  function loadWorksheet(w,message){draft=cleanWorksheet(w);resetResult();renderEditor();setMode('editor',{check:false});status(message);}
  $('lwTitle').addEventListener('input',()=>{draft.title=$('lwTitle').value;});$('lwLevel').addEventListener('input',()=>{draft.level=$('lwLevel').value;});$('lwInstructions').addEventListener('input',()=>{draft.instructions=$('lwInstructions').value;});
  $('lwLoadTemplate').onclick=()=>loadWorksheet(fromTemplate($('lwTemplate').value),'Wczytano gotową kartę. Możesz ją zmienić i zapisać własną wersję.');
  $('lwNew').onclick=()=>loadWorksheet({id:uid(),title:'Moja karta pracy',level:'',instructions:'',exercises:[]},'Dodaj pierwsze zadanie do swojej karty.');
  $('lwAddExercise').onclick=()=>{if(draft.exercises.length>=MAX)return;const type=$('lwNewType').value;draft.exercises.push(cleanExercise({id:uid(),type,prompt:'',answer:'',options:['','',''],correctIndex:0},draft.exercises.length));resetResult();renderEditor();$('lwPrompt-'+draft.exercises[draft.exercises.length-1].id).focus();};
  $('lwEditorMode').onclick=()=>setMode('editor');$('lwStudentMode').onclick=()=>setMode('student');
  const normalise=value=>String(value||'').trim().toLocaleLowerCase('en-GB').replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?,;:]+$/g,'').trim();
  $('lwCheck').onclick=()=>{
    let correct=0,total=0,review=0;draft.exercises.forEach(q=>{const text=$('lwFeedback-'+q.id),section=$('lwStudentQ-'+q.id),response=answers[q.id]||'';let result,message;
      if(q.type==='open'||(q.type==='short'&&!q.answer.trim())){review++;result='review';message='Do omówienia z nauczycielem.';}
      else{total++;const ok=q.type==='choice'?response===String(q.correctIndex):normalise(response)===normalise(q.answer);if(ok){correct++;result='correct';message='✓ Dobrze!';}else{result='incorrect';message=response.trim()?'Spróbuj jeszcze raz.':'Uzupełnij odpowiedź.';}}
      text.textContent=message;text.dataset.result=result;section.dataset.result=result;
    });$('lwScore').textContent=(total?'Wynik: '+correct+' / '+total+'.':'Ta karta zawiera zadania do wspólnego omówienia.')+(review?' Do omówienia: '+review+'.':'');
  };
  $('lwReset').onclick=()=>{resetResult();renderStudent();status('Odpowiedzi wyczyszczone. Możesz zacząć jeszcze raz.');};
  $('lwSave').onclick=()=>{if(!validate())return;const old=clone(library),index=library.findIndex(w=>w.id===draft.id);if(index>=0)library[index]=clone(draft);else{if(library.length>=50){status('Zapisano już 50 kart. Pobierz kopię nowej karty.',true);return;}library.unshift(clone(draft));}if(storeLibrary()){renderLibrary();$('lwSaved').value=draft.id;status('Zapisano kartę „'+draft.title+'” w tej przeglądarce.');}else library=old;};
  $('lwLoadSaved').onclick=()=>{const found=library.find(w=>w.id===$('lwSaved').value);if(found)loadWorksheet(clone(found),'Wczytano zapisaną kartę.');};
  $('lwExport').onclick=()=>{if(!validate())return;const payload={format:'gmorning-live-worksheet',version:1,worksheet:draft},blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=(draft.title.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,70)||'karta-pracy')+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);status('Pobrano kopię karty wraz z kluczem nauczyciela.');};
  $('lwImport').onclick=()=>$('lwImportFile').click();
  $('lwImportFile').onchange=async()=>{const file=$('lwImportFile').files[0];if(!file)return;try{if(file.size>MAX_FILE)throw new Error('Plik jest zbyt duży. Maksymalny rozmiar to 250 KB.');const data=JSON.parse(await file.text());if(data.format!=='gmorning-live-worksheet'||data.version!==1)throw new Error('Wybierz kopię karty pobraną z Live Worksheets.');const next=cleanWorksheet(data.worksheet);next.id=uid();loadWorksheet(next,'Wczytano kopię. Zapisz ją, aby dodać do swoich kart.');}catch(error){status(error.message||'Nie udało się odczytać pliku.',true);}finally{$('lwImportFile').value='';}};
  function finishPrint(){if(priorPrintMode===null)return;printMarked.forEach(([node,cls])=>node.classList.remove(cls));printMarked=[];if(document.body.dataset.print==='worksheet')delete document.body.dataset.print;const previous=priorPrintMode;priorPrintMode=null;setMode(previous,{check:false});}
  $('lwPrint').onclick=()=>{
    if(!validate())return;priorPrintMode=mode;setMode('student',{check:false});document.body.dataset.print='worksheet';
    let node=$('worksheetPrintable');while(node.parentElement&&node.parentElement!==document.documentElement){const parent=node.parentElement;Array.from(parent.children).forEach(sibling=>{if(sibling!==node&&!sibling.classList.contains('lw-print-hidden')){sibling.classList.add('lw-print-hidden');printMarked.push([sibling,'lw-print-hidden']);}});if(!parent.classList.contains('lw-print-ancestor')){parent.classList.add('lw-print-ancestor');printMarked.push([parent,'lw-print-ancestor']);}node=parent;}
    requestAnimationFrame(()=>{try{window.print();}catch{finishPrint();status('Nie udało się otworzyć drukowania. Spróbuj w przeglądarce systemowej.',true);}});
  };
  window.addEventListener('afterprint',finishPrint);
  window.addEventListener('gmorning:open-worksheet',e=>{
    const name=e.detail?.template;if(!Object.hasOwn(templates,name))return;
    if(location.hash.split('?')[0]!=='#karty')location.hash='#karty';
    $('lwTemplate').value=name;loadWorksheet(fromTemplate(name),'Wczytano gotową kartę. Możesz ją zmienić i zapisać własną wersję.');
  });
  renderLibrary();renderEditor();
})();
