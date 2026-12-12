(()=>{
  'use strict';
  const root=document.getElementById('couponsPage');
  if(!root)return;
  const $=id=>document.getElementById(id);
  const key='gmorning-class-coupons-v1';
  let coupons=[],canStore=true,activeId=null,roundCouponId=null,ceremonyTimeout=null;
  const text=(value,max=500)=>typeof value==='string'?value.trim().slice(0,max):'';
  const dateLabel=value=>{const d=new Date(value);return Number.isNaN(d.getTime())?'':d.toLocaleDateString('pl-PL',{day:'numeric',month:'long',year:'numeric'});};
  const validDate=value=>typeof value==='string'&&!Number.isNaN(new Date(value).getTime());
  try{
    const saved=JSON.parse(localStorage.getItem(key)||'[]');
    if(Array.isArray(saved))coupons=saved.filter(c=>c&&text(c.id,80)&&text(c.className,32)&&text(c.goal,240)&&text(c.reward,100)&&validDate(c.issuedAt)).map(c=>({id:text(c.id,80),className:text(c.className,32),goal:text(c.goal,240),reward:text(c.reward,100),timing:text(c.timing,100)||'Do ustalenia',issuedAt:c.issuedAt,usedAt:validDate(c.usedAt)?c.usedAt:null}));
    const probe=key+'-check';localStorage.setItem(probe,'1');localStorage.removeItem(probe);
  }catch{canStore=false;}
  function storageInfo(){$('couponStorageInfo').textContent=canStore?'Kupony zapisują się tylko w tej przeglądarce. Nie synchronizują się z innymi urządzeniami.':'Ta przeglądarka nie pozwala zapisywać kuponów. Historia będzie dostępna podczas tej sesji — możesz wydrukować przyznany kupon.';}
  function save(){if(canStore)try{localStorage.setItem(key,JSON.stringify(coupons));}catch{canStore=false;}storageInfo();}
  function say(message,error=false){$('couponStatus').textContent=message;$('couponStatus').dataset.error=String(error);}
  function formValues(){return{className:text($('couponClass').value,32),goal:text($('couponGoal').value,240),reward:$('couponReward').value==='custom'?text($('couponCustom').value,100):text($('couponReward').value,100),timing:text($('couponTiming').value,100)};}
  function hideTeacherPanels(){$('couponTeacherSettings').open=false;$('couponHistoryPanel').open=false;}
  function preview(coupon=null){
    const c=coupon||formValues();
    $('couponAudienceClass').textContent=c.className?'Klasa '+c.className:'Wasza klasa';
    $('couponAudienceGoal').textContent=c.goal||'Każdy ma swój udział we wspólnym sukcesie.';
    $('couponPreviewClass').textContent=c.className?'Klasa '+c.className:'Wasza klasa';
    $('couponPreviewReward').textContent=coupon?c.reward:'Niespodzianka';
    $('couponPreviewGoal').textContent=c.goal||'Wpisz cel, nad którym pracujecie razem.';
    $('couponPreviewTiming').textContent=c.timing||'Wspólnie ustalony termin';
    const state=coupon?(coupon.usedAt?'used':'earned'):'draft';
    $('couponPrintable').dataset.state=state;
    $('couponState').textContent=state==='draft'?'Projekt kuponu':state==='used'?'Wykorzystany':'Przyznany kupon';
    $('couponDateLabel').textContent=coupon?'PRZYZNANO':'MAŁE KROKI, DOBRA WSPÓŁPRACA';
    $('couponPreviewDate').textContent=coupon?dateLabel(coupon.issuedAt):'Każdy ma swój udział.';
    $('couponPrint').disabled=!coupon;
    $('couponPrintHelp').textContent=coupon?(coupon.usedAt?'Ten kupon został już wykorzystany.':'Kupon jest przyznany i gotowy do wydrukowania.'):'Nagroda pozostaje tajemnicą aż do otwarcia skrzyni.';
  }
  const reducedMotion=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage=$('couponRevealStage'),confetti=stage.querySelector('.coupon-confetti');
  function stopCelebration(){
    clearTimeout(ceremonyTimeout);
    stage.classList.remove('coupon-celebrate');
    confetti.replaceChildren();
  }
  function celebrate(){
    const colors=['#ffdc4c','#ff92c2','#75f9e3','#ad97ff','#fff8d5','#ff8d52'];
    const pieces=document.createDocumentFragment();
    for(let i=0;i<48;i++){
      const piece=document.createElement('i');
      const x=Math.random()*96+2;
      piece.style.setProperty('--color',colors[i%colors.length]);
      piece.style.setProperty('--x',x+'%');
      piece.style.setProperty('--end',(x+(x<50?-1:1)*Math.random()*18)+'%');
      piece.style.setProperty('--peak',(Math.random()*36-12)+'%');
      piece.style.setProperty('--spin',(Math.random()*540-270)+'deg');
      piece.style.setProperty('--delay',(560+Math.random()*320)+'ms');
      piece.style.setProperty('--duration',(1300+Math.random()*680)+'ms');
      pieces.append(piece);
    }
    confetti.append(pieces);
    stage.classList.add('coupon-celebrate');
    ceremonyTimeout=setTimeout(stopCelebration,2900);
  }
  function closeChest(){
    stopCelebration();
    stage.dataset.open='false';
    $('couponTicketReveal').hidden=true;
    $('couponChest').setAttribute('aria-expanded','false');
    $('couponChest').removeAttribute('aria-disabled');
    $('couponChest').setAttribute('aria-label','Otwórz skrzynię z kuponem');
    $('couponChestButtonText').textContent='Otwórz skrzynię';
    $('couponChestMessage').textContent='Co kryje skrzynia?';
  }
  function openChest(animate=true){
    const wasOpen=stage.dataset.open==='true',closedHeight=stage.offsetHeight;
    stopCelebration();
    stage.dataset.open='true';
    $('couponTicketReveal').hidden=false;
    $('couponChest').setAttribute('aria-expanded','true');
    $('couponChest').setAttribute('aria-disabled','true');
    $('couponChest').setAttribute('aria-label','Skrzynia otwarta');
    $('couponChestMessage').textContent='Brawo, klaso!';
    if(animate&&!wasOpen&&!reducedMotion()){
      stage.style.setProperty('--cc-shift',(closedHeight-stage.offsetHeight)+'px');
      celebrate();
    }
  }
  function toggleCustom(){const custom=$('couponReward').value==='custom';$('couponCustomWrap').hidden=!custom;$('couponCustom').disabled=!custom;$('couponCustom').required=custom;}
  function draft(){activeId=null;toggleCustom();preview();closeChest();for(const id of ['couponClass','couponGoal','couponReward','couponCustom','couponTiming'])$(id).removeAttribute('aria-invalid');say('');}
  function loadCoupon(c,animate=true){
    hideTeacherPanels();
    $('couponClass').value=c.className;$('couponGoal').value=c.goal;$('couponTiming').value=c.timing;
    const match=[...$('couponReward').options].some(o=>o.value===c.reward&&o.value!=='custom');
    $('couponReward').value=match?c.reward:'custom';$('couponCustom').value=match?'':c.reward;toggleCustom();activeId=c.id;roundCouponId=c.id;preview(c);openChest(animate);
  }
  function printCoupon(c){loadCoupon(c,false);document.body.dataset.print='coupon';window.print();}
  function clearPrint(){if(document.body.dataset.print==='coupon')delete document.body.dataset.print;}
  window.addEventListener('afterprint',clearPrint);
  if(typeof matchMedia==='function'){const media=matchMedia('print');if(media.addEventListener)media.addEventListener('change',e=>{if(!e.matches)clearPrint();});}
  function button(label,fn,extraClass=''){const b=document.createElement('button');b.type='button';b.textContent=label;b.className=extraClass;b.addEventListener('click',fn);return b;}
  function renderHistory(){
    const history=$('couponHistory');history.replaceChildren();$('couponHistoryEmpty').hidden=coupons.length>0;
    $('couponHistoryCount').textContent='Przyznane: '+coupons.length;
    [...coupons].reverse().forEach(c=>{
      const card=document.createElement('article');card.className='coupon-history-card';card.dataset.used=String(!!c.usedAt);
      const top=document.createElement('div');top.className='coupon-history-card-top';
      const titleWrap=document.createElement('div'),className=document.createElement('p'),title=document.createElement('h4'),state=document.createElement('span');
      className.className='coupon-history-class';className.textContent='Klasa '+c.className;title.textContent=c.reward;
      titleWrap.append(className,title);state.className='coupon-state';state.textContent=c.usedAt?'Wykorzystany':'Do wykorzystania';top.append(titleWrap,state);
      const meta=document.createElement('p');meta.className='coupon-history-meta';meta.textContent='Przyznano '+dateLabel(c.issuedAt)+' · '+c.timing+(c.usedAt?' · wykorzystano '+dateLabel(c.usedAt):'');
      const actions=document.createElement('div');actions.className='coupon-history-actions';
      actions.append(button('Pokaż',()=>{if(activeId!==c.id)closeChest();loadCoupon(c);$('couponPrintable').scrollIntoView({behavior:reducedMotion()?'auto':'smooth',block:'center'});}),button('Drukuj',()=>printCoupon(c)),button(c.usedAt?'Cofnij wykorzystanie':'Oznacz jako wykorzystany',()=>{c.usedAt=c.usedAt?null:new Date().toISOString();save();renderHistory();if(activeId===c.id)preview(c);say(c.usedAt?'Kupon klasy '+c.className+' oznaczono jako wykorzystany. Możesz cofnąć tę zmianę.':'Kupon klasy '+c.className+' jest ponownie dostępny do wykorzystania.');},'coupon-use-button'));
      card.append(top,meta,actions);history.append(card);
    });
  }
  $('couponForm').addEventListener('input',draft);$('couponForm').addEventListener('change',draft);
  function validatedValues(showFields){
    const c=formValues();
    const missing=[['couponClass',c.className,'Wpisz klasę.'],['couponGoal',c.goal,'Wpisz wspólny cel klasy.'],[$('couponReward').value==='custom'?'couponCustom':'couponReward',c.reward,'Wybierz nagrodę albo wpisz własną.'],['couponTiming',c.timing,'Wpisz termin wykorzystania kuponu.']].find(([,v])=>!v);
    if(missing){const [id,,message]=missing;$(id).setAttribute('aria-invalid','true');if(showFields){$('couponTeacherSettings').open=true;$(id).focus();say(message,true);}else{say('Najpierw przygotuj skrzynię w ustawieniach nauczyciela.',true);}return null;}
    return c;
  }
  function prepareCoupon(){
    const c=validatedValues(true);if(!c)return;
    const existing=coupons.find(item=>item.id===roundCouponId);
    if(existing&&existing.className===c.className&&existing.goal===c.goal){say('Za ten cel kupon jest już przyznany. Aby przygotować nową niespodziankę, wybierz „Przygotuj następny kupon”.');return;}
    activeId=null;preview();closeChest();hideTeacherPanels();
    say('Skrzynia gotowa! Jej zawartość poznacie dopiero po osiągnięciu wspólnego celu.');
    $('couponChest').focus({preventScroll:true});
    stage.scrollIntoView({block:'center',behavior:reducedMotion()?'instant':'smooth'});
  }
  function awardCoupon(){
    if(stage.dataset.open==='true')return;
    const c=validatedValues(false);if(!c)return;
    hideTeacherPanels();
    const existing=coupons.find(item=>item.id===roundCouponId);
    if(existing&&existing.className===c.className&&existing.goal===c.goal){loadCoupon(existing);say('Za ten cel kupon jest już przyznany. Aby nagrodzić kolejny sukces, wybierz „Przygotuj następny kupon” lub wpisz nowy cel.');return;}
    const coupon={...c,id:'coupon-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),issuedAt:new Date().toISOString(),usedAt:null};
    coupons.push(coupon);activeId=coupon.id;roundCouponId=coupon.id;save();preview(coupon);renderHistory();openChest();
    stage.scrollIntoView({block:stage.offsetHeight>innerHeight?'start':'center',behavior:reducedMotion()?'instant':'smooth'});
    say('Kupon dla klasy '+coupon.className+' został przyznany.'+(canStore?' Zapisano go w tej przeglądarce.':' Możesz go teraz wydrukować; zapis jest dostępny tylko podczas tej sesji.'));
  }
  $('couponForm').addEventListener('submit',event=>{event.preventDefault();prepareCoupon();});
  $('couponChest').addEventListener('click',awardCoupon);
  $('couponNewDraft').addEventListener('click',()=>{roundCouponId=null;activeId=null;$('couponGoal').value='';$('couponReward').value='';$('couponCustom').value='';$('couponTiming').value='Na następnej lekcji';draft();hideTeacherPanels();say('Skrzynia czeka na kolejną niespodziankę. Przygotuj ją w ustawieniach nauczyciela przed pokazaniem ekranu klasie.');$('couponTeacherSummary').focus();});
  $('couponPrint').addEventListener('click',()=>{const c=coupons.find(item=>item.id===activeId);if(c)printCoupon(c);});
  window.addEventListener('gmorning:page',event=>{if(event.detail?.route==='kupony')hideTeacherPanels();});
  hideTeacherPanels();toggleCustom();storageInfo();preview();closeChest();renderHistory();
})();
