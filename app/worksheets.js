(()=>{
  'use strict';
  const $=id=>document.getElementById(id);if(!$('worksheetsPage'))return;
  const KEY='gmorning-live-worksheets-v1',MAX=15,MAX_FILE=250*1024;
  const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const clone=o=>JSON.parse(JSON.stringify(o));
  const owns=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const templates={
    animals:{
      title:'Animals & to be', level:'Class 4   •   A1', style:'natural', art:'savanna',
      instructions:'', reminder:'I am / I’m / I’m not\nhe/she/it is / it’s / it isn’t\nyou/we/they are / they’re / they aren’t',
      exercises:[
        {heading:'Animal gallery',layout:'gallery',prompt:'Write the names under the pictures.',
          note:'lion   •   monkey   •   giraffe   •   zebra   •   crocodile   •   elephant',
          items:['lion','giraffe','elephant','zebra','crocodile','monkey'].map((art,i)=>({type:'short',art,prompt:'Animal '+(i+1),answer:art}))},
        {heading:'Am, is or are?',prompt:'Complete the sentences.',items:[
          short('I ____ at the zoo.','am'),short('The giraffe ____ tall.','is'),short('We ____ animal lovers.','are'),
          short('It ____ a monkey.','is'),short('The lions ____ big.','are'),short('You ____ my friend.','are')]},
        {heading:'Choose the word',prompt:'Pick one word for each gap.',items:[
          {type:'choice',prompt:'The elephant ____ grey.',options:['is','am','are'],correctIndex:0},
          {type:'choice',prompt:'They ____ monkeys.',options:['am','is','are'],correctIndex:2}]},
        {heading:'That’s not true!',layout:'wide',prompt:'Look at the animals in the gallery. Correct the sentences.',
          note:'The lion is green.   /   The lion isn’t green. It’s brown and yellow.',
          items:['The elephant is pink.','The giraffe is short.','The zebras are green.'].map(prompt=>({type:'open',prompt}))},
        {heading:'Ask the keeper',newPage:true,prompt:'Put the words in order.',items:[
          short('tall / Is / the giraffe / ?','Is the giraffe tall?'),short('lions / Are / big / ?','Are lions big?'),
          short('you / Are / a keeper / ?','Are you a keeper?')]},
        {heading:'Grammar detective',prompt:'Correct the verb. Rewrite the sentence.',items:[
          short('The monkeys is funny.','The monkeys are funny.'),short('I are a student.','I am a student.'),
          short('Is they zebras?','Are they zebras?')]},
        {heading:'A day at the zoo',layout:'reading',prompt:'Read the text. Give short answers, e.g. “Yes, they are.”',
          art:'cubs',note:'Hello! I am Alex. I am at the zoo today.\nThese are two lion cubs, Leo and Mia. They are six months old. Leo is sleepy, but Mia is very playful. Their mum is near them. She is big, but the cubs are small. They are my favourite animals!',
          items:[short('Are the cubs at the zoo?','Yes, they are.'),short('Are Leo and Mia big?','No, they aren’t.','No, they are not.','No, they’re not.'),
            short('Is Leo sleepy?','Yes, he is.'),short('Is their mum near them?','Yes, she is.')]},
        {heading:'Who am I?',layout:'pair',prompt:'Choose an animal from the gallery. Give clues to your partner. Then swap roles.',
          note:'A: I’m tall. I’m not grey.\nB: Are you a giraffe?\nA: Yes, I am!',items:[{type:'open',prompt:'My clues'}]}
      ]},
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
  let library=[],draft,mode='editor',answers=Object.create(null),priorPrintMode=null,printMarked=[];
  function status(text,error=false){$('lwStatus').textContent=text;$('lwStatus').dataset.error=String(error);}
  function short(prompt,answer,...alternatives){return {type:'short',prompt,answer,alternatives};}
  const styles={natural:'Natural',navy:'Warm Navy',apricot:'Apricot Sketch',classic:'Klasyczny'};
  const pictures={leaf:'Gałązka',savanna:'Sawanna',cubs:'Lwiątka',lion:'Lew',giraffe:'Żyrafa',elephant:'Słoń',zebra:'Zebra',crocodile:'Krokodyl',monkey:'Małpka'};
  const pictureKey=value=>typeof value==='string'&&owns(pictures,value)?value:'';
  function picture(key,alt=''){
    const img=el('img','lw-watercolour');
    img.src='assets/soft-sketch/'+key+'.webp';img.alt=alt;
    return img;
  }
  function selectField(label,id,values,current,change){
    const select=el('select');
    for(const [key,name] of Object.entries(values))select.add(new Option(name,key));
    select.value=current;select.onchange=()=>change(select.value);
    return field(label,id,select);
  }
  function editText(label,id,object,key,limit=1200){
    const input=el('textarea');input.rows=2;input.maxLength=limit;input.value=object[key]||'';
    input.oninput=()=>{object[key]=input.value;resetResult();};
    return field(label,id,input);
  }
  function answersToCheck(){return draft.exercises.flatMap(q=>q.items||[q]);}
  // A set counts as one exercise. Only its individual items take part in marking.
  // Keep the v1 envelope and flat exercise types compatible with existing files.
  function cleanBlock(q,index){
    const block=cleanExercise(q?.items?{...q,type:'open'}:q,index);
    block.heading=String(q.heading||'').slice(0,100);
    block.newPage=q.newPage===true;
    if(q.items){
      if(!Array.isArray(q.items)||!q.items.length||q.items.length>12)throw new Error('Zadanie musi mieć od 1 do 12 podpunktów.');
      block.items=q.items.map(cleanExercise);
      block.layout=['gallery','wide','reading','pair'].includes(q.layout)?q.layout:'normal';
      block.note=String(q.note||'').slice(0,1800);
    }
    return block;
  }
  function cleanExercise(q,index){
    if(!q||!owns(typeNames,q.type))throw new Error('Zadanie '+(index+1)+' ma nieobsługiwany typ.');
    const r={id:typeof q.id==='string'&&/^[a-zA-Z0-9_-]+$/.test(q.id)?q.id:uid(),type:q.type,prompt:String(q.prompt||'').slice(0,1800)};
    r.art=pictureKey(q.art);
    if(q.type==='short'){
      r.answer=String(q.answer||'').slice(0,160);
      if(Array.isArray(q.alternatives))r.alternatives=q.alternatives.slice(0,5).map(a=>String(a).trim().slice(0,160)).filter(Boolean);
    }
    if(q.type==='choice'){if(!Array.isArray(q.options)||q.options.length!==3)throw new Error('Zadanie wyboru wymaga trzech odpowiedzi.');r.options=q.options.map(v=>String(v).slice(0,500));r.correctIndex=Number.isInteger(q.correctIndex)&&q.correctIndex>=0&&q.correctIndex<3?q.correctIndex:0;}
    return r;
  }
  function cleanWorksheet(data){
    if(!data||typeof data!=='object'||!Array.isArray(data.exercises)||data.exercises.length>MAX)throw new Error('Plik nie jest kartą pracy lub zawiera więcej niż 15 zadań.');
    const out={id:typeof data.id==='string'&&/^[a-zA-Z0-9_-]+$/.test(data.id)?data.id:uid(),title:String(data.title||'Moja karta pracy').slice(0,120),level:String(data.level||'').slice(0,60),instructions:String(data.instructions||'').slice(0,1200),exercises:data.exercises.map(cleanBlock)};
    out.style=typeof data.style==='string'&&owns(styles,data.style)?data.style:'classic';
    out.art=data.art===undefined?undefined:pictureKey(data.art);
    out.reminder=String(data.reminder||'').slice(0,600);
    const seen=new Set();
    for(const q of out.exercises.flatMap(b=>[b,...(b.items||[])])){
      if(seen.has(q.id)||owns(Object.prototype,q.id))q.id=uid();
      seen.add(q.id);
    }
    return out;
  }
  try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved?.version===1&&Array.isArray(saved.worksheets))library=saved.worksheets.slice(0,50).map(cleanWorksheet);}catch{status('Nie udało się odczytać zapisu lokalnego. Gotowe karty nadal są dostępne.',true);}
  function fromTemplate(name){return cleanWorksheet({id:uid(),style:'natural',art:'leaf',...clone(templates[name]),exercises:templates[name].exercises.map(q=>({...clone(q),id:uid()}))});}
  $('lwTemplate').add(new Option('Animals and to be · A1','animals'));
  // Only process a direct link on initial load, so navigation never replaces a draft.
  const showAnimals=location.hash.startsWith('#karty?')&&new URLSearchParams(location.hash.slice(7)).get('template')==='animals';
  $('lwTemplate').value=showAnimals?'animals':'havegot';
  draft=fromTemplate($('lwTemplate').value);
  const preferences=el('div','lw-sketch-settings');
  $('lwEditor').querySelector('.lw-meta').after(preferences);
  const palette=el('div','lw-palette');
  palette.setAttribute('role','group');palette.setAttribute('aria-label','Wygląd karty');
  palette.append(el('strong','','Soft Sketch'));
  for(const [value,name] of Object.entries(styles)){
    const button=el('button','',name);button.type='button';button.dataset.style=value;
    button.onclick=()=>{
      draft.style=value;
      if(value!=='classic'&&draft.art===undefined)draft.art='leaf';
      syncStyle();
      if(mode==='student'){
        const checked=!!$('lwScore').textContent;renderStudent();if(checked)$('lwCheck').click();
      }
    };
    palette.append(button);
  }
  $('worksheetsPage').querySelector('.lw-topbar').after(palette);
  function syncStyle(){
    for(const b of palette.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.style===draft.style));
    $('lwArt').value=draft.art||'none';
  }
  function storeLibrary(){try{localStorage.setItem(KEY,JSON.stringify({version:1,worksheets:library}));return true;}catch{status('Przeglądarka nie pozwala zapisać karty. Użyj „Pobierz kopię karty”, aby ją zachować.',true);return false;}}
  function renderLibrary(){
    const select=$('lwSaved'),chosen=select.value;select.textContent='';
    if(!library.length){const option=el('option','','Brak zapisanych kart');option.value='';select.append(option);}
    else library.forEach(w=>{const option=el('option','',w.title||'Karta bez tytułu');option.value=w.id;select.append(option);});
    if(library.some(w=>w.id===chosen))select.value=chosen;$('lwLoadSaved').disabled=!library.length;
  }
  function field(label,id,control){const wrap=el('div','lw-field'),l=el('label','',label);l.htmlFor=id;control.id=id;wrap.append(l,control);return wrap;}
  function textInput(value,max=160){const input=document.createElement('input');input.type='text';input.value=value;input.maxLength=max;return input;}
  function resetResult(){answers=Object.create(null);$('lwScore').textContent='';}
  function renderEditor(){
    preferences.textContent='';preferences.append(
      selectField('Akwarela w nagłówku','lwArt',{none:'Bez ilustracji',...pictures},draft.art||'none',key=>{draft.art=pictureKey(key);}),
      editText('Remember! • kolumny w osobnych wierszach, formy oddziel „ / ”','lwReminder',draft,'reminder',600));
    syncStyle();
    $('lwTitle').value=draft.title;$('lwLevel').value=draft.level;$('lwInstructions').value=draft.instructions;
    const list=$('lwExercises');list.textContent='';$('lwCount').textContent=draft.exercises.length+' / '+MAX;$('lwAddExercise').disabled=draft.exercises.length>=MAX;
    if(!draft.exercises.length)list.append(el('p','lw-empty-editor','Twoja karta jest gotowa na pierwsze zadanie. Wybierz typ poniżej.'));
    draft.exercises.forEach((q,index)=>{
      const card=el('article','lw-edit-card'),top=el('div','lw-edit-top'),tools=el('div','lw-edit-tools');top.append(el('span','lw-edit-number','Zadanie '+(index+1)));
      [['↑',-1],['↓',1]].forEach(([label,delta])=>{const b=el('button','',label);b.type='button';b.disabled=index+delta<0||index+delta>=draft.exercises.length;b.setAttribute('aria-label',(delta<0?'Przenieś w górę zadanie ':'Przenieś w dół zadanie ')+(index+1));b.onclick=()=>{[draft.exercises[index],draft.exercises[index+delta]]=[draft.exercises[index+delta],draft.exercises[index]];resetResult();renderEditor();};tools.append(b);});
      const remove=el('button','','Usuń');remove.type='button';remove.setAttribute('aria-label','Usuń zadanie '+(index+1));remove.onclick=()=>{draft.exercises.splice(index,1);resetResult();renderEditor();status('Usunięto zadanie.');};tools.append(remove);top.append(tools);card.append(top);
      const settings=el('div','lw-block-settings');
      const heading=textInput(q.heading||'',100);
      heading.oninput=()=>{q.heading=heading.value;};
      settings.append(field('Nagłówek ćwiczenia (opcjonalny)','lwHeading-'+q.id,heading),
        selectField('Układ','lwBreak-'+q.id,{'0':'Kontynuuj','1':'Nowa strona'},q.newPage?'1':'0',v=>{q.newPage=v==='1';}));
      card.append(settings);
      if(!q.items){card.append(questionFields(q,index));}
      else{
        card.append(editText('Polecenie','lwPrompt-'+q.id,q,'prompt',1800),
          editText('Tekst, przykład lub bank słów','lwNote-'+q.id,q,'note',1800));
        q.items.forEach((item,i)=>{
          const sub=el('details','lw-subedit');
          const summary=el('summary','', (i+1)+'. '+item.prompt);
          sub.append(summary,questionFields(item,(index+1)+'.'+(i+1)));
          sub.addEventListener('input',()=>{summary.textContent=(i+1)+'. '+item.prompt;});
          card.append(sub);
        });
      }
      list.append(card);
    });
  }
  function questionFields(q,index){
      const fields=el('div','lw-edit-fields'),type=document.createElement('select');Object.entries(typeNames).forEach(([value,label])=>{const option=el('option','',label);option.value=value;type.append(option);});type.value=q.type;
      type.onchange=()=>{q.type=type.value;delete q.alternatives;if(q.type==='short')q.answer=q.answer||'';if(q.type==='choice'){q.options=q.options||['','',''];q.correctIndex=Number.isInteger(q.correctIndex)?q.correctIndex:0;}resetResult();renderEditor();};fields.append(field('Rodzaj zadania','lwType-'+q.id,type));
      const prompt=document.createElement('textarea');prompt.rows=2;prompt.maxLength=1800;prompt.value=q.prompt;prompt.placeholder='Treść zadania dla ucznia';prompt.oninput=()=>{q.prompt=prompt.value;resetResult();};fields.append(field('Polecenie / zdanie','lwPrompt-'+q.id,prompt));
      if(q.type==='short'){
        const key=el('div','lw-answer-key'),input=textInput(q.answer||'');input.placeholder='Np. have';input.oninput=()=>{q.answer=input.value;resetResult();};key.append(field('Klucz nauczyciela — oczekiwana odpowiedź','lwAnswer-'+q.id,input),el('p','small','Sprawdzanie pomija wielkość liter, odstępy na brzegach i końcową kropkę. Pusty klucz oznacza omówienie z nauczycielem.'));fields.append(key);
      }
      if(q.type==='choice'){
        const number=typeof index==='number'?index+1:index;const choices=el('div','lw-choice-editor');q.options.forEach((value,i)=>{const input=textInput(value,500);input.setAttribute('aria-label','Zadanie '+number+', odpowiedź '+String.fromCharCode(65+i));input.placeholder='Odpowiedź '+String.fromCharCode(65+i);input.oninput=()=>{q.options[i]=input.value;resetResult();};const row=el('div','lw-option-editor');row.append(el('span','',String.fromCharCode(65+i)),input);choices.append(row);});
        fields.append(choices);const correct=document.createElement('select');['A','B','C'].forEach((value,i)=>{const option=el('option','','Odpowiedź '+value);option.value=String(i);correct.append(option);});correct.value=String(q.correctIndex);correct.onchange=()=>{q.correctIndex=Number(correct.value);resetResult();};const key=el('div','lw-answer-key');key.append(field('Klucz nauczyciela — poprawna odpowiedź','lwCorrect-'+q.id,correct));fields.append(key);
      }
      if(q.type==='open')fields.append(el('p','small','Uczeń otrzyma większe pole do pisania. To zadanie nie jest oceniane automatycznie.'));
      if(q.type==='short'){
        const alt=textInput((q.alternatives||[]).join(' | '),812);
        alt.oninput=()=>{q.alternatives=alt.value.split('|').map(v=>v.trim().slice(0,160)).filter(Boolean).slice(0,5);resetResult();};
        fields.append(field('Inne poprawne odpowiedzi (maks. 5, oddziel znakiem |)','lwAlt-'+q.id,alt));
      }
      fields.append(selectField('Ilustracja','lwImg-'+q.id,{'':'Bez ilustracji',...pictures},q.art,key=>{q.art=key;}));
      return fields;
  }
  function validate(){
    if(!draft.title.trim()){status('Nadaj karcie tytuł.',true);$('lwTitle').focus();return false;}
    if(!draft.exercises.length){status('Dodaj przynajmniej jedno zadanie.',true);return false;}
    const all=draft.exercises.flatMap((b,i)=>[[b,i+1],...(b.items||[]).map((q,j)=>[q,(i+1)+'.'+(j+1)])]);
    for(const [q,n] of all){if(!q.prompt.trim()){status('Uzupełnij polecenie w zadaniu '+n+'.',true);return false;}if(q.type==='choice'&&q.options.some(v=>!v.trim())){status('Wpisz wszystkie trzy odpowiedzi w zadaniu '+n+'.',true);return false;}}
    return true;
  }
  function renderStudent(){
    const paper=$('worksheetPrintable');
    paper.textContent='';
    paper.dataset.style=draft.style;
    paper.classList.toggle('lw-sketch',draft.style!=='classic');
    const pages=[];
    for(const block of draft.exercises){
      if(!pages.length||block.newPage)pages.push([]);
      pages[pages.length-1].push(block);
    }
    let number=0;
    pages.forEach((blocks,pageIndex)=>{
      const page=el('div','lw-sheet'),head=el('div','lw-sheet-head'),title=el('div');
      if(draft.style==='classic')title.append(el('div','lw-paper-brand','GMORNING! ENGLISH · LIVE WORKSHEETS'));
      title.append(el('h2','',draft.title||'Moja karta pracy'));
      if(draft.level)title.append(el('span','lw-paper-level',draft.level));
      head.append(title);
      if(draft.art)head.append(picture(pageIndex&&draft.art==='savanna'?'leaf':draft.art));
      page.append(head);
      const identity=el('div','lw-paper-identity');
      for(const name of ['Name','Date'])identity.append(el('span','',name));
      page.append(identity);
      if(!pageIndex&&draft.instructions)page.append(el('p','lw-paper-instructions',draft.instructions));
      if(!pageIndex&&draft.reminder.trim()){
        const box=el('div','lw-reminder');
        box.append(el('strong','','Remember!'));
        for(const line of draft.reminder.split('\n').filter(Boolean)){
          const col=el('div');
          line.split(' / ').forEach((value,i)=>col.append(el(i?'div':'b','',value.trim())));
          box.append(col);
        }
        page.append(box);
      }
      const grid=el('div','lw-grid');
      blocks.forEach(block=>{
        const area=el('div','lw-area');
        area.dataset.layout=block.layout||(block.type==='open'?'wide':'normal');
        number++;
        const heading=block.heading||({short:'Complete',choice:'Choose',open:'Write'})[block.type];
        if(block.items||block.heading||draft.style!=='classic'){
          const h=el('h3','lw-brush');
          h.append(el('span','lw-number',number),document.createTextNode(heading));
          area.append(h);
        }
        if(block.items){
          area.append(el('p','lw-directions',block.prompt));
          const body=el('div','lw-set-body');
          if(block.note||block.art){
            const note=el('div','lw-set-note');
            if(block.note)note.append(el('div','',block.note));
            if(block.art)note.append(picture(block.art));
            body.append(note);
          }
          const items=el('div','lw-items');
          block.items.forEach((q,i)=>items.append(studentQuestion(q,block.layout==='pair'?'':i+1,block.layout)));
          body.append(items);area.append(body);
        }else area.append(studentQuestion(block,draft.style==='classic'&&!block.heading?number:''));
        grid.append(area);
      });
      page.append(grid);
      if(draft.style!=='classic'){
        const foot=el('div','lw-signature');
        foot.append(el('span','','Radosław Minicki'),el('strong','','GMorning!English'),el('span','',pages.length>1?(pageIndex+1)+' / '+pages.length:''));
        page.append(foot);
      }
      paper.append(page);
    });
  }
  function studentQuestion(q,number,layout){
      const section=el('section','lw-student-question');section.id='lwStudentQ-'+q.id;
      const prompt=el(q.type==='choice'?'p':'label','lw-question-label');
      prompt.id='lwQuestionLabel-'+q.id;
      if(q.type!=='choice')prompt.htmlFor='lwResponse-'+q.id;
      if(q.art)section.append(picture(q.art,layout==='gallery'?q.prompt:''));
      if(number)prompt.append(el('span','lw-index',number));
      const inline=q.type==='short'&&q.answer.length<=6&&draft.style!=='classic'&&q.prompt.match(/_{3,}/g)?.length===1;
      const gallery=layout==='gallery'&&q.art&&q.type==='short'&&draft.style!=='classic';
      if(!inline&&(!gallery||q.prompt!=='Animal '+number))prompt.append(document.createTextNode(q.prompt));
      section.append(prompt);
      if(q.type==='choice'){
        const group=el('fieldset','lw-options');group.append(el('legend','',q.prompt));q.options.forEach((value,i)=>{const label=el('label','lw-option'),radio=document.createElement('input');radio.type='radio';radio.name='lwChoice-'+q.id;radio.value=String(i);radio.checked=answers[q.id]===String(i);radio.onchange=()=>{answers[q.id]=radio.value;clearFeedback(q.id);};label.append(radio,el('span','',String.fromCharCode(65+i)+'. '+value));group.append(label);});section.append(group);
      }else{
        const input=document.createElement(q.type==='open'?'textarea':'input');if(q.type==='short')input.type='text';input.className='lw-answer-input'+(q.type==='open'?' lw-open-input':'');input.id='lwResponse-'+q.id;input.maxLength=q.type==='open'?5000:300;input.value=answers[q.id]||'';input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-describedby','lwFeedback-'+q.id);input.oninput=()=>{answers[q.id]=input.value;clearFeedback(q.id);};
        if(inline||gallery){
          section.classList.add('lw-inplace');
          input.setAttribute('aria-label',q.prompt);
          const parts=inline?q.prompt.split(/_{3,}/):['',''];
          prompt.append(document.createTextNode(parts[0]),input,el('span','lw-print-lines'),document.createTextNode(parts[1]));
        }else section.append(input,el('div','lw-print-lines'+(q.type==='open'?' lw-long-lines':'')));
      }
      const feedback=el('p','lw-question-feedback');feedback.id='lwFeedback-'+q.id;section.append(feedback);return section;
  }
  function clearFeedback(id){const section=$('lwStudentQ-'+id),feedback=$('lwFeedback-'+id);if(section)delete section.dataset.result;if(feedback){feedback.textContent='';delete feedback.dataset.result;}$('lwScore').textContent='';}
  function setMode(next,{check=true}={}){
    if(next==='student'&&check&&!validate())return false;mode=next;$('lwEditor').hidden=mode!=='editor';$('lwStudent').hidden=mode!=='student';$('lwEditorMode').setAttribute('aria-pressed',String(mode==='editor'));$('lwStudentMode').setAttribute('aria-pressed',String(mode==='student'));if(mode==='student'){renderStudent();if($('lwScore').textContent)$('lwCheck').click();}return true;
  }
  function loadWorksheet(w,message){draft=cleanWorksheet(w);resetResult();renderEditor();setMode('editor',{check:false});status(message);}
  $('lwTitle').addEventListener('input',()=>{draft.title=$('lwTitle').value;});$('lwLevel').addEventListener('input',()=>{draft.level=$('lwLevel').value;});$('lwInstructions').addEventListener('input',()=>{draft.instructions=$('lwInstructions').value;});
  $('lwLoadTemplate').onclick=()=>loadWorksheet(fromTemplate($('lwTemplate').value),'Wczytano gotową kartę. Możesz ją zmienić i zapisać własną wersję.');
  $('lwNew').onclick=()=>loadWorksheet({id:uid(),title:'Moja karta pracy',style:'natural',art:'leaf',level:'',instructions:'',exercises:[]},'Dodaj pierwsze zadanie do swojej karty.');
  $('lwAddExercise').onclick=()=>{if(draft.exercises.length>=MAX)return;const type=$('lwNewType').value;draft.exercises.push(cleanExercise({id:uid(),type,prompt:'',answer:'',options:['','',''],correctIndex:0},draft.exercises.length));resetResult();renderEditor();$('lwPrompt-'+draft.exercises[draft.exercises.length-1].id).focus();};
  $('lwEditorMode').onclick=()=>setMode('editor');$('lwStudentMode').onclick=()=>setMode('student');
  const normalise=value=>String(value||'').trim().toLocaleLowerCase('en-GB').replace(/[’‘]/g,"'").replace(/\s+/g,' ').replace(/[.!?,;:]+$/g,'').trim().replace(/^(yes|no), /,'$1 ');
  $('lwCheck').onclick=()=>{
    let correct=0,total=0,review=0;answersToCheck().forEach(q=>{const text=$('lwFeedback-'+q.id),section=$('lwStudentQ-'+q.id),response=answers[q.id]||'';let result,message;
      if(q.type==='open'||(q.type==='short'&&!q.answer.trim())){review++;result='review';message='Do omówienia z nauczycielem.';}
      else{total++;const ok=q.type==='choice'?response===String(q.correctIndex):[q.answer,...(q.alternatives||[])].some(a=>normalise(response)===normalise(a));if(ok){correct++;result='correct';message='✓ Dobrze!';}else{result='incorrect';message=response.trim()?'Spróbuj jeszcze raz.':'Uzupełnij odpowiedź.';}}
      text.textContent=message;text.dataset.result=result;section.dataset.result=result;
    });$('lwScore').textContent=(total?'Wynik: '+correct+' / '+total+'.':'Ta karta zawiera zadania do wspólnego omówienia.')+(review?' Do omówienia: '+review+'.':'');
  };
  $('lwReset').onclick=()=>{resetResult();renderStudent();status('Odpowiedzi wyczyszczone. Możesz zacząć jeszcze raz.');};
  $('lwSave').onclick=()=>{if(!validate())return;const old=clone(library),index=library.findIndex(w=>w.id===draft.id);if(index>=0)library[index]=clone(draft);else{if(library.length>=50){status('Zapisano już 50 kart. Pobierz kopię nowej karty.',true);return;}library.unshift(clone(draft));}if(storeLibrary()){renderLibrary();$('lwSaved').value=draft.id;status('Zapisano kartę „'+draft.title+'” w tej przeglądarce.');}else library=old;};
  $('lwLoadSaved').onclick=()=>{const found=library.find(w=>w.id===$('lwSaved').value);if(found)loadWorksheet(clone(found),'Wczytano zapisaną kartę.');};
  $('lwExport').onclick=()=>{if(!validate())return;const payload={format:'gmorning-live-worksheet',version:1,worksheet:draft},blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=(draft.title.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,70)||'karta-pracy')+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);status('Pobrano kopię karty wraz z kluczem nauczyciela.');};
  $('lwImport').onclick=()=>$('lwImportFile').click();
  $('lwImportFile').onchange=async()=>{const file=$('lwImportFile').files[0];if(!file)return;try{if(file.size>MAX_FILE)throw new Error('Plik jest zbyt duży. Maksymalny rozmiar to 250 KB.');const data=JSON.parse(await file.text());if(data.format!=='gmorning-live-worksheet'||data.version!==1)throw new Error('Wybierz kopię karty pobraną z Live Worksheets.');const next=cleanWorksheet(data.worksheet);next.id=uid();loadWorksheet(next,'Wczytano kopię. Zapisz ją, aby dodać do swoich kart.');}catch(error){status(error.message||'Nie udało się odczytać pliku.',true);}finally{$('lwImportFile').value='';}};
  function finishPrint(){if(priorPrintMode===null)return;printMarked.forEach(([node,cls])=>node.classList.remove(cls));printMarked=[];if(document.body.dataset.print==='worksheet')delete document.body.dataset.print;const previous=priorPrintMode;priorPrintMode=null;if(previous!==mode)setMode(previous,{check:false});}
  function preparePrint(){
    if(priorPrintMode!==null)return;
    priorPrintMode=mode;
    if(mode!=='student')setMode('student',{check:false});
    document.body.dataset.print='worksheet';
    let node=$('worksheetPrintable');while(node.parentElement&&node.parentElement!==document.documentElement){const parent=node.parentElement;Array.from(parent.children).forEach(sibling=>{if(sibling!==node&&!sibling.classList.contains('lw-print-hidden')){sibling.classList.add('lw-print-hidden');printMarked.push([sibling,'lw-print-hidden']);}});if(!parent.classList.contains('lw-print-ancestor')){parent.classList.add('lw-print-ancestor');printMarked.push([parent,'lw-print-ancestor']);}node=parent;}
  }
  window.addEventListener('beforeprint',()=>{
    if(!$('worksheetsPage').hidden&&!document.body.dataset.print&&draft.exercises.length)preparePrint();
  });
  $('lwPrint').onclick=async()=>{
    if(priorPrintMode!==null||!validate())return;
    preparePrint();
    try{
      const paper=$('worksheetPrintable');
      paper.getBoundingClientRect(); // Resolve styles before waiting for the fonts used by this sheet.
      const images=Array.from(paper.querySelectorAll('img'),img=>new Promise((resolve,reject)=>{
        if(img.complete){if(img.naturalWidth)resolve();else reject();return;}
        img.addEventListener('load',resolve,{once:true});
        img.addEventListener('error',reject,{once:true});
      }));
      await Promise.all([document.fonts.ready,...images]);
      if(priorPrintMode!==null)window.print();
    }catch{finishPrint();status('Nie udało się przygotować wydruku. Sprawdź ilustracje i spróbuj ponownie.',true);}
  };
  window.addEventListener('afterprint',finishPrint);
  window.addEventListener('gmorning:open-worksheet',e=>{
    const name=e.detail?.template;if(!owns(templates,name))return;
    if(location.hash.split('?')[0]!=='#karty')location.hash='#karty';
    $('lwTemplate').value=name;loadWorksheet(fromTemplate(name),'Wczytano gotową kartę. Możesz ją zmienić i zapisać własną wersję.');
  });
  renderLibrary();renderEditor();
  if(showAnimals)setMode('student');
})();
