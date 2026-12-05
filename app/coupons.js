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
  function preview(coupon=null){
    const c=coupon||formValues();
    $('couponPreviewClass').textContent=c.className?'Klasa '+c.className:'Wasza klasa';
    $('couponPreviewReward').textContent=c.reward||'Tu pojawi się Wasza nagroda';
    $('couponPreviewGoal').textContent=c.goal||'Wpisz cel, nad którym pracujecie razem.';
    $('couponPreviewTiming').textContent=c.timing||'Wspólnie ustalony termin';
    const state=coupon?(coupon.usedAt?'used':'earned'):'draft';
    $('couponPrintable').dataset.state=state;
    $('couponState').textContent=state==='draft'?'Projekt kuponu':state==='used'?'Wykorzystany':'Przyznany kupon';
    $('couponDateLabel').textContent=coupon?'PRZYZNANO':'MAŁE KROKI, DOBRA WSPÓŁPRACA';
    $('couponPreviewDate').textContent=coupon?dateLabel(coupon.issuedAt):'Każdy ma swój udział.';
    $('couponPrint').disabled=!coupon;
    $('couponPrintHelp').textContent=coupon?(coupon.usedAt?'Ten kupon został już wykorzystany.':'Kupon jest przyznany i gotowy do wydrukowania.'):'Najpierw ustal cel i nagrodę, a potem otwórz skrzynię.';
  }
  const reducedMotion=()=>typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  function closeChest(){clearTimeout(ceremonyTimeout);$('couponRevealStage').dataset.open='false';$('couponRevealStage').classList.remove('coupon-celebrate');$('couponTicketReveal').hidden=true;$('couponChest').setAttribute('aria-expanded','false');$('couponChestButtonText').textContent='Otwórz skrzynię z kuponem';$('couponChestMessage').textContent='W środku czeka Wasza nagroda. Gdy osiągniecie cel, otwórzcie skrzynię.';}
  function openChest(animate=true){
    const stage=$('couponRevealStage'),wasOpen=stage.dataset.open==='true';clearTimeout(ceremonyTimeout);stage.dataset.open='true';$('couponTicketReveal').hidden=false;$('couponChest').setAttribute('aria-expanded','true');$('couponChestButtonText').textContent='Wasz kupon jest już przyznany';$('couponChestMessage').textContent='Wspólny wysiłek, wspólny sukces. Oto Wasza nagroda!';
    stage.classList.remove('coupon-celebrate');if(animate&&!wasOpen&&!reducedMotion()){void stage.offsetWidth;stage.classList.add('coupon-celebrate');ceremonyTimeout=setTimeout(()=>stage.classList.remove('coupon-celebrate'),1100);}
  }
  function toggleCustom(){const custom=$('couponReward').value==='custom';$('couponCustomWrap').hidden=!custom;$('couponCustom').disabled=!custom;$('couponCustom').required=custom;}
  function draft(){activeId=null;toggleCustom();preview();closeChest();for(const id of ['couponClass','couponGoal','couponReward','couponCustom','couponTiming'])$(id).removeAttribute('aria-invalid');say('');}
  function loadCoupon(c,animate=true){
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
  function awardCoupon(){
    const c=formValues();
    const missing=[['couponClass',c.className,'Wpisz klasę.'],['couponGoal',c.goal,'Wpisz wspólny cel klasy.'],[$('couponReward').value==='custom'?'couponCustom':'couponReward',c.reward,'Wybierz nagrodę albo wpisz własną.'],['couponTiming',c.timing,'Wpisz termin wykorzystania kuponu.']].find(([,v])=>!v);
    if(missing){const [id,,message]=missing;$(id).setAttribute('aria-invalid','true');$(id).focus();say(message,true);return;}
    const existing=coupons.find(item=>item.id===roundCouponId);
    if(existing&&existing.className===c.className&&existing.goal===c.goal){loadCoupon(existing);say('Za ten cel kupon jest już przyznany. Aby nagrodzić kolejny sukces, wybierz „Przygotuj następny kupon” lub wpisz nowy cel.');return;}
    const coupon={...c,id:'coupon-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8),issuedAt:new Date().toISOString(),usedAt:null};
    coupons.push(coupon);activeId=coupon.id;roundCouponId=coupon.id;save();preview(coupon);renderHistory();openChest();say('Kupon dla klasy '+coupon.className+' został przyznany.'+(canStore?' Zapisano go w tej przeglądarce.':' Możesz go teraz wydrukować; zapis jest dostępny tylko podczas tej sesji.'));
  }
  $('couponForm').addEventListener('submit',event=>{event.preventDefault();awardCoupon();});
  $('couponChest').addEventListener('click',awardCoupon);
  $('couponNewDraft').addEventListener('click',()=>{roundCouponId=null;activeId=null;$('couponGoal').value='';$('couponReward').value='';$('couponCustom').value='';$('couponTiming').value='Na następnej lekcji';draft();say('Skrzynia czeka na kolejny wspólny sukces. Poprzednie kupony znajdziesz w historii.');$('couponGoal').focus();});
  $('couponPrint').addEventListener('click',()=>{const c=coupons.find(item=>item.id===activeId);if(c)printCoupon(c);});
  toggleCustom();storageInfo();preview();closeChest();renderHistory();
})();
