'use strict';
(function(){
  const ns='https://api.monerails.com/v1';
  async function request(path,options={}){const response=await window.Famina.api(path,{method:options.method||'GET',body:options.body,headers:options.headers,background:options.background});return response;}
  function element(tag,text,className){const n=document.createElement(tag);if(text!=null)n.textContent=text;if(className)n.className=className;return n;}
  function key(){if(window.crypto?.randomUUID)return window.crypto.randomUUID();return ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));}
  function mount(){
    const observer=new MutationObserver(()=>{
      document.querySelectorAll('.fp-card-request').forEach(button=>{
        if(button.dataset.fpRealCards==='1')return;button.dataset.fpRealCards='1';
        button.onclick=async()=>{
          button.disabled=true;
          try{
            if(!window.Famina?.api)throw new Error('Account service unavailable');
            const status=await window.Famina.api('/identity/status',{background:true});
            const holder=await window.Famina.api('/cards/cardholder',{background:true});
            const page=document.querySelector('.fp-card-detail')||document.querySelector('.fp-card-body');
            if(!page)throw new Error('Cards page is unavailable');
            page.replaceChildren();
            const head=element('h2','Virtual Card Application');
            const identity=element('p','Identity status: '+(status?.status||'unavailable'));
            const network=element('div');
            for(const name of ['Visa','Mastercard']){const b=element('button',name,'fp-card-submit');b.type='button';b.onclick=()=>{application.dataset.network=name.toLowerCase();network.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));};network.append(b);}
            const application=element('section',null,'fp-card-detail');
            application.append(head,identity,network);
            if(status?.status!=='verified'){application.append(element('p','Complete and pass identity verification before continuing.'));const link=element('a','Open Identity Verification');link.href='#settings-identity-verification';application.append(link);page.append(application);return;}
            if(!holder?.cardholder){const consent=element('label','I consent to submitting my identity information to the card issuing provider.');const check=document.createElement('input');check.type='checkbox';consent.prepend(check);const create=element('button','Create cardholder','fp-card-submit');create.type='button';create.onclick=async()=>{if(!check.checked){createStatus.textContent='Consent is required.';return;}create.disabled=true;try{await window.Famina.api('/cards/cardholder',{method:'POST',headers:{'Idempotency-Key':key()},body:{identity_consent:true}});createStatus.textContent='Cardholder submitted.';location.reload();}catch(e){createStatus.textContent=e?.message||'Cardholder creation failed.';}finally{create.disabled=false;}};const createStatus=element('p','','fp-card-save-status');application.append(consent,create,createStatus);}else{const holderStatus=element('p','Cardholder status: '+(holder.cardholder.status||holder.cardholder.provider_status||'pending'));application.append(holderStatus);if(holder.cardholder.status==='verified'||holder.cardholder.provider_status==='verified'){const cents=element('input');cents.type='number';cents.min='100';cents.step='1';cents.placeholder='Minimum USD 100 cents (USD 1)';const deposit=element('button','Issue card','fp-card-submit');deposit.type='button';const receipt=element('p','','fp-card-save-status');deposit.onclick=async()=>{const amount=Number(cents.value);if(!Number.isSafeInteger(amount)||amount<100){receipt.textContent='Minimum initial load is 100 cents.';return;}const chosen=application.dataset.network||'visa';deposit.disabled=true;try{const result=await window.Famina.api('/cards',{method:'POST',headers:{'Idempotency-Key':key()},body:{network:chosen,initial_deposit_cents:amount}});receipt.textContent='Card '+(result.card?.status||'pending')+' · balance '+(Number.isFinite(Number(result.balance))?(Number(result.balance)/100).toFixed(2)+' USD':'unavailable');location.reload();}catch(e){receipt.textContent=e?.message||'Card issuance failed.';}finally{deposit.disabled=false;}};application.append(cents,deposit,receipt);}else{application.append(element('p','Cardholder verification is not approved yet. Provider status: '+(holder.cardholder.status||'pending')));}}
            page.append(application);
          }catch(e){window.FaminaNotifications?.show(e?.message||'Cards could not be loaded.','error');}
          finally{button.disabled=false;}
        };
      });
      document.querySelectorAll('.fp-card-service').forEach(item=>{if(item.dataset.fpRealCards)return;item.dataset.fpRealCards='1';});
    });
    observer.observe(document.documentElement,{childList:true,subtree:true});
  }
  window.FamipayVirtualCards={mount};
  mount();
})();
