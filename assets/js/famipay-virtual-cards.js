'use strict';
(function () {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const api = (path, options = {}) => {
    if (!window.Famina?.api) return Promise.reject(new Error('Account service unavailable.'));
    return window.Famina.api(path, { method: options.method || 'GET', body: options.body, headers: options.headers, background: true });
  };
  const node = (tag, text, className) => { const el = document.createElement(tag); if (text != null) el.textContent = text; if (className) el.className = className; return el; };
  const countryCode = value => { const v=String(value||'').trim(); const names={chad:'TD',tchad:'TD',nigeria:'NG','république du tchad':'TD','republic of chad':'TD'}; return names[v.toLowerCase()]||v.toUpperCase(); };
  const newKey = () => crypto.randomUUID();
  const button = (label, action, className = 'fp-card-submit') => { const el = node('button', label, className); el.type = 'button'; el.addEventListener('click', action); return el; };
  const statusLine = () => { const el = node('p', '', 'fp-card-save-status'); el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); return el; };
  const money = cents => Number.isSafeInteger(Number(cents)) ? new Intl.NumberFormat(undefined, { style: 'currency', currency: 'USD' }).format(Number(cents) / 100) : 'Unavailable';

  function cardView(card) {
    const box = node('section', null, 'fp-card-detail');
    box.append(node('h3', `${String(card.network || 'Virtual').toUpperCase()} · ${card.status || 'unknown'}`));
    box.append(node('p', `Available balance: ${money(card.balance_minor)}`));
    box.append(node('p', `Card: ${card.masked_number || 'Number unavailable'}`));
    const activity = button('Transactions', async () => {
      try { const data = await api(`/cards/${encodeURIComponent(card.id)}/transactions`); box.replaceChildren(node('h3', 'Card transactions')); (data.transactions || []).forEach(tx => box.append(node('p', `${tx.merchant_name || tx.transaction_type || 'Card activity'} · ${money(tx.amount_minor)} · ${tx.status}`))); if (!data.transactions?.length) box.append(node('p', 'No card transactions yet.')); }
      catch (error) { feedback.textContent = error.message || 'Transaction history unavailable.'; }
    });
    const feedback = statusLine();
    const toggleLabel = card.status === 'frozen' ? 'Unfreeze card' : 'Freeze card';
    box.append(button(toggleLabel, async event => {
      const pin = window.prompt('Enter your six-digit payment PIN');
      if (!/^\d{6}$/.test(pin || '')) { feedback.textContent = 'A six-digit payment PIN is required.'; return; }
      const control = event.currentTarget; control.disabled = true;
      try { const action = card.status === 'frozen' ? 'unfreeze' : 'freeze'; const result = await api(`/cards/${encodeURIComponent(card.id)}/${action}`, { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { payment_pin: pin } }); card.status = result.card?.status || card.status; control.textContent = card.status === 'frozen' ? 'Unfreeze card' : 'Freeze card'; feedback.textContent = `Provider status: ${card.status}.`; }
      catch (error) { feedback.textContent = error.message || 'The provider did not confirm the card status.'; }
      finally { control.disabled = false; }
    }), activity, feedback);
    return box;
  }

  async function renderApplication(target) {
    target.replaceChildren();
    const account=window.Famina?.user?.id;
    const overlay=node('section',null,'fp-card-application-full');
    overlay.style.cssText='position:fixed;inset:0;z-index:2147483000;background:#fff;color:#19372e;overflow:auto;overscroll-behavior:contain;box-sizing:border-box;';
    target.append(overlay);
    const style=node('style',`
      .fp-card-application-full *{box-sizing:border-box}
      .fp-card-application-full .fp-app-networks{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:8px 0 16px}
      .fp-card-application-full .fp-app-networks button{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;min-width:0;min-height:0;height:44px;padding:6px 10px;margin:0;border:1px solid #dce4df;border-radius:8px;background:#fff;color:#19372e;font-size:13px;box-shadow:none}
      .fp-card-application-full .fp-app-networks button[aria-pressed=true]{border:2px solid #087d49;background:#f3faf5}
      .fp-card-application-full .fp-app-networks svg{width:34px;height:22px;flex:none}
      @keyframes fpApplicationSpin{to{transform:rotate(360deg)}}
      .fp-card-application-full .fp-app-spinner{display:inline-block;width:20px;height:20px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:fpApplicationSpin .75s linear infinite;vertical-align:middle;margin-inline-end:10px}
      .fp-card-application-full .fp-app-loading{text-align:center;padding:65px 0 30px}
      .fp-card-application-full .fp-app-loading .fp-app-spinner{width:46px;height:46px;border-width:4px;color:#087d49;margin:0 auto 20px;display:block}
      @media(prefers-reduced-motion:reduce){.fp-card-application-full .fp-app-spinner{animation-duration:2s}}
      .fp-card-application-full header{display:grid;grid-template-columns:44px minmax(0,1fr) 44px;align-items:center;gap:8px;padding:12px 16px;min-height:64px;border-bottom:1px solid #e5ebe7;background:#fff;position:sticky;top:0;z-index:1}
      .fp-card-application-full header button.fp-op-secondary{width:44px!important;min-width:0!important;max-width:44px!important;height:44px!important;min-height:0!important;padding:0!important;margin:0!important;border:0!important;background:transparent!important;box-shadow:none!important;color:#087d49!important;font-size:26px!important;display:grid;place-items:center}
      .fp-card-application-full header button[hidden]{visibility:hidden;pointer-events:none}
      .fp-card-application-full header strong{text-align:center;font-size:18px;line-height:1.25;letter-spacing:-.4px}
      .fp-card-application-full header>span{display:grid;place-items:center;color:#087d49;font-size:23px}
      .fp-card-application-full .fp-app-result{text-align:center;padding:40px 0 24px}
      .fp-card-application-full .fp-app-result-summary{border:1px solid #e1e9e4;border-radius:12px;padding:4px 16px;margin:12px 0 32px}
      .fp-card-application-full main{padding:20px 16px;max-width:680px;margin:auto;background:#fff}
      .fp-card-application-full h2{font-size:25px;margin:14px 0 8px;color:#19372e}
      .fp-card-application-full p{font-size:14px;line-height:1.5;color:#687b71}
      .fp-card-application-full label{display:block;font-size:13px;color:#65766c;margin:12px 0}
      .fp-card-application-full input:not([type=checkbox]){display:block;width:100%;height:44px;padding:10px 12px;border:1px solid #dce4df;border-radius:8px;background:#fff;color:#19372e;font-size:16px;margin-top:6px}
      .fp-card-application-full input[readonly]{background:#f6f9f7}
      .fp-card-application-full .fp-card-submit{width:100%;min-height:49px;background:#087d49;color:white;border:0;border-radius:9px;margin-top:16px;font-weight:700}
      .fp-card-application-full button:disabled{opacity:.5}
      .fp-card-application-full .fp-app-row{display:flex;justify-content:space-between;gap:12px;padding:15px 0;border-bottom:1px solid #e6ece8}
      .fp-card-application-full .fp-app-verified{background:#eaf6ee;color:#087d49;padding:12px;border-radius:8px;margin:16px 0}
      .fp-card-application-full .fp-app-keys{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;max-width:340px;margin:24px auto}
      .fp-card-application-full .fp-app-keys button{height:58px;border:0;background:#f4f8f5;border-radius:12px;font-size:24px;color:#19372e}
      .fp-card-application-full footer{text-align:center;padding:20px;color:#687b71;font-size:12px}
    `);overlay.append(style);
    const head=node('header');const back=button('←',()=>{if(busy)return;if(step>1){pin='';show(step-1);}else{overlay.remove();const outer=target.closest('.fp-operation-screen');outer?.querySelector('.fp-op-header button')?.click();}},'fp-op-secondary');back.setAttribute('aria-label','Back');const title=node('strong','Virtual card application');head.append(back,title,node('span','✓'));overlay.append(head);
    const main=node('main');overlay.append(main,node('footer','Secured by FAMIPAY'));
    let step=1, busy=false, pin='', amount='10', holder=null, profile={}, consent=false, issueKey=null, issueAttempted=false;
    const selected=target.closest('.fp-cards-redesign')?.querySelector('.fp-card-tab.active')?.getAttribute('aria-label')?.toLowerCase();
    let network=selected==='mastercard'?'mastercard':'visa';
    const active=()=>overlay.isConnected&&window.Famina?.user?.id===account;
    const feedback=statusLine();
    feedback.style.cssText='position:fixed;top:76px;left:16px;right:16px;z-index:5;margin:0 auto;max-width:640px;padding:14px 16px;background:#fff1f0;color:#a32121;border:1px solid #f1b9b5;border-radius:10px;box-shadow:0 5px 18px #0002;font-size:14px;display:none';
    const notice=node('div');notice.style.cssText='position:fixed;top:76px;left:16px;right:16px;z-index:6;max-width:640px;margin:auto;pointer-events:none';overlay.append(notice);
    const observer=new MutationObserver(()=>{notice.replaceChildren();if(!feedback.textContent)return;const alert=node('div');alert.setAttribute('role','alert');alert.style.cssText='pointer-events:auto;display:flex;align-items:center;gap:10px;padding:14px;background:#fff1f0;color:#a32121;border:1px solid #f1b9b5;border-radius:10px;box-shadow:0 5px 18px #0002;font-size:14px';const message=node('span',feedback.textContent);message.style.flex='1';const close=button('×',()=>{feedback.textContent='';},'fp-app-notice-close');close.style.cssText='width:28px;height:28px;min-width:0;min-height:0;padding:0;margin:0;border:0;background:transparent;color:inherit;font-size:22px';alert.append(message,close);notice.append(alert);});observer.observe(feedback,{childList:true,characterData:true,subtree:true});
    const spinner=()=>{const e=node('span',null,'fp-app-spinner');e.setAttribute('aria-hidden','true');return e;};
    const loadingButton=(control,label)=>{const original=control.textContent;control.disabled=true;control.setAttribute('aria-busy','true');control.replaceChildren(spinner(),document.createTextNode(label));return()=>{control.textContent=original;control.removeAttribute('aria-busy');control.disabled=false;};};
    const row=(label,value)=>{const r=node('div',null,'fp-app-row');r.append(node('span',label),node('strong',value));return r;};
    const field=(label,value,type='text')=>{const l=node('label',label);const i=node('input');i.type=type;i.value=value||'';i.readOnly=true;l.append(i);return l;};
    const verified=()=>holder?.status==='verified'||holder?.provider_status==='verified';
    function show(n){
      if(!active())return;step=n;main.replaceChildren();overlay.scrollTop=0;title.textContent=n===3?'Payment authorization':'Virtual card application';
      const progress=node('div');progress.style.cssText='display:flex;gap:6px;margin-bottom:12px';for(let j=1;j<=3;j++){const bar=node('span');bar.style.cssText='height:4px;flex:1;border-radius:4px;background:'+(j<=n?'#087d49':'#e4ebe6');progress.append(bar);}main.append(progress,node('small','STEP '+n+' OF 3'));feedback.textContent='';
      if(n===1){
        main.append(node('h2','Personal information'),node('p','Confirm the information retrieved from your KYC profile.'),node('div','Identity verification approved','fp-app-verified'));
        const fields=[['First name',profile.given_names||profile.first_name],['Last name',profile.surname||profile.last_name],['Date of birth',profile.date_of_birth,'date'],['Email address',profile.email],['Phone number',profile.phone],['Country of residence',profile.country_of_residence],['Street address',profile.residential_address||profile.street],['City',profile.city],['Region / Province',profile.region],['Postal code (optional)',profile.postal_code]];
        fields.forEach(([l,v,t],i)=>{if(i===5)main.append(node('h2','Residential address'));main.append(field(l,v,t));});
        const missing=fields.slice(0,-1).some(x=>!x[1]);
        if(missing)main.append(node('p','Some approved KYC information is missing. Update your identity verification before continuing.'));
        if(!verified()){const l=node('label',' I authorize sharing my approved identity documents with Monerails for card issuance.');const c=node('input');c.type='checkbox';c.checked=consent;c.onchange=()=>{consent=c.checked;};l.prepend(c);main.append(l);}
        const next=button('Continue',async()=>{if(busy)return;if(missing){feedback.textContent='Complete your approved KYC profile first.';return;}if(verified()){show(2);return;}if(!consent){feedback.textContent='Please confirm your consent.';return;}busy=true;const restore=loadingButton(next,'Verifying…');try{const r=await api('/cards/cardholder',{method:'POST',headers:{'Idempotency-Key':newKey()},body:{consent:true}});const fresh=await api('/cards/cardholder');holder=fresh.cardholder||r.cardholder;if(verified())show(2);else feedback.textContent='Issuer verification is pending. Refresh status before continuing.';}catch(e){feedback.textContent=e.message||'Registration could not be confirmed.';}finally{busy=false;restore();}});
        main.append(next,feedback);if(missing)main.append(button('Update identity verification',()=>{overlay.remove();location.hash='settings-identity-verification';},'fp-op-secondary'));return;
      }
      if(n===2){
        main.append(node('h2','Complete your application'),node('p','Choose your initial balance and review the application details.'),node('div','Cardholder information reviewed','fp-app-verified'));
        const networks=node('div',null,'fp-app-networks');networks.setAttribute('role','group');networks.setAttribute('aria-label','Card network');
        const choices=[];
        for(const value of ['visa','mastercard']){
          const choice=button('',()=>{if(issueAttempted)return;network=value;refreshNetwork();},'fp-app-network');
          const logo=node('span');if(value==='visa'){logo.textContent='VISA';logo.style.cssText='font-weight:800;font-style:italic;color:#17358b;font-size:16px';}else{logo.innerHTML='<svg viewBox="0 0 48 30" aria-hidden="true"><circle cx="17" cy="15" r="14" fill="#eb001b"/><circle cx="31" cy="15" r="14" fill="#f79e1b"/><path d="M24 2.88a14 14 0 0 1 0 24.24 14 14 0 0 1 0-24.24" fill="#ff5f00"/></svg>';}
          choice.append(logo);if(value==='mastercard')choice.append(node('span','Mastercard'));choice.setAttribute('aria-label',value==='visa'?'Visa':'Mastercard');choice.disabled=issueAttempted;choices.push([value,choice]);networks.append(choice);
        }
        const networkName=()=>network==='visa'?'Virtual Visa':'Virtual Mastercard';
        const networkRow=row('Card type',networkName());
        function refreshNetwork(){choices.forEach(([value,choice])=>choice.setAttribute('aria-pressed',String(value===network)));networkRow.lastChild.textContent=networkName();}
        refreshNetwork();main.append(node('label','Select card network'),networks);
        const l=node('label','Initial card balance (USD)');const input=node('input');input.type='number';input.min='1';input.step='0.01';input.value=amount;input.readOnly=issueAttempted;input.style.cssText='height:68px;font-size:30px;font-weight:650';l.append(input);main.append(l,node('p','Minimum initial balance: $1.00'),node('h3','Application summary'),networkRow,row('Initial balance',money(Math.round(Number(amount)*100))),row('Issuance fee','Confirm with issuer'),row('Total payable','Not quoted'),node('p','Sandbox provider-funded load only. Your XAF wallet is not debited. Confirm any separate issuer fee before continuing.'));
        const balance=main.querySelectorAll('.fp-app-row')[1].lastChild;input.oninput=()=>{amount=input.value;balance.textContent=money(Math.round(Number(amount)*100));};
        main.append(button('Confirm & continue',()=>{const cents=Math.round(Number(amount)*100);if(!input.checkValidity()||!Number.isSafeInteger(cents)||cents<100){feedback.textContent='Enter at least USD 1.00.';return;}if(!issueAttempted)issueKey=newKey();show(3);}),feedback);return;
      }
      main.append(node('h2','Enter payment PIN'),node('p','Enter your six-digit payment PIN to authorize your virtual card application.'),row('Initial balance',money(Math.round(Number(amount)*100))));
      const dots=node('div');dots.style.cssText='text-align:center;letter-spacing:15px;font-size:26px;color:#087d49;margin:32px 0';dots.setAttribute('aria-live','polite');main.append(dots);
      const keys=node('div',null,'fp-app-keys');const authorize=button('Authorize & issue card',async()=>{if(busy)return;if(!/^[0-9]{6}$/.test(pin)){feedback.textContent='Enter your six-digit payment PIN.';return;}if(!verified()){feedback.textContent='Cardholder verification is required before issuing a card.';return;}feedback.textContent='';busy=true;const restore=loadingButton(authorize,'Processing…');issueAttempted=true;const secret=pin;pin='';update();try{const result=await api('/cards',{method:'POST',headers:{'Idempotency-Key':issueKey},body:{network,initial_deposit_cents:Math.round(Number(amount)*100),payment_pin:secret}});if(!active())return;const card=result.card||{};const state=String(card.status||'pending').toLowerCase();const issued=state==='active';const pending=['pending','processing','submitted','issuing'].includes(state);title.textContent='Card application';back.hidden=true;main.replaceChildren();overlay.scrollTop=0;
        const hero=node('div',null,'fp-app-result');const mark=node('div',issued?'✓':pending?'…':'!');mark.style.cssText='display:grid;place-items:center;width:112px;height:112px;margin:0 auto 24px;border:14px solid #edf8f1;border-radius:50%;background:'+(issued?'#087d49':'#65766c')+';color:white;font-size:48px;font-weight:600';
        const heading=node('h2',issued?'Virtual card created!':pending?'Card issuance pending':'Card application status');heading.style.color=issued?'#087d49':'#19372e';
        hero.append(mark,heading,node('p',issued?'Your virtual card is ready. You can now manage your card and make online payments.':pending?'Your application is awaiting issuer confirmation. Check your Cards dashboard for updates.':'The issuer has not confirmed an active card. Check your application status before trying again.'));
        const summary=node('section',null,'fp-app-result-summary');const confirmedBalance=card.balance_minor;
        summary.append(row('Card type','Virtual card'),row('Card balance',confirmedBalance==null?'Awaiting confirmation':money(confirmedBalance)),row('Card status',issued?'Active':state));
        main.append(hero,summary,button('Go to my cards',()=>{overlay.remove();target.closest('.fp-operation-screen')?.querySelector('.fp-op-header button')?.click();window.dispatchEvent(new Event('famipay-cards-updated'));}));}catch(e){try{const existing=await api('/cards');const card=(existing.cards||[]).find(c=>['active','pending','frozen'].includes(c.status));if(card&&active()){feedback.textContent='You already have a virtual card. Return to My cards to view its status.';if(!main.querySelector('.fp-existing-card-return'))main.append(button('Go to my cards',()=>{overlay.remove();target.closest('.fp-operation-screen')?.querySelector('.fp-op-header button')?.click();window.dispatchEvent(new Event('famipay-cards-updated'));},'fp-existing-card-return fp-card-submit'));}else{feedback.textContent=e.message||'Card issuance was not confirmed. Retry with the same application.';}}catch{feedback.textContent=e.message||'Card issuance was not confirmed. Retry with the same application.';}}finally{busy=false;restore();update();}});
      function update(){dots.textContent='●'.repeat(pin.length)+'○'.repeat(6-pin.length);dots.setAttribute('aria-label',pin.length+' of 6 digits entered');authorize.disabled=busy||pin.length!==6;}
      for(const k of ['1','2','3','4','5','6','7','8','9','','0','⌫']){if(!k){keys.append(node('span'));continue;}keys.append(button(k,()=>{if(busy)return;pin=k==='⌫'?pin.slice(0,-1):(pin+k).slice(0,6);update();},'fp-app-key'));}
      main.append(keys,authorize,feedback);update();
    }
    const loading=node('div',null,'fp-app-loading');loading.setAttribute('role','status');loading.append(spinner(),node('h2','Retrieving your information'),node('p','Securely checking your saved KYC profile…'));main.append(loading);
    try{const identity=await api('/identity/status');if(!active())return;if(identity.status!=='verified'){main.replaceChildren(node('h2','Identity verification required'));feedback.textContent='Complete identity verification before applying for a card.';return;}const r=await api('/cards/cardholder');if(!active())return;holder=r.cardholder;profile={...(identity.profile||identity.user||identity.identity||{}),...(r.profile||{})};show(1);}catch(e){if(active()){main.replaceChildren(button('Retry',()=>renderApplication(target)));feedback.textContent=e.message||'Unable to retrieve your profile.';}}
  }

  async function loadCards() {
    const page = document.querySelector('.fp-cards-redesign'); if (!page || page.dataset.fpCardsLoaded === '1') return;
    page.dataset.fpCardsLoaded = '1';
    const host = page.querySelector('.fp-card-body'); if (!host) return;
    try { const result = await api('/cards'); if (!host.isConnected) return; const area = node('section', null, 'fp-card-detail'); if (Array.isArray(result.cards) && result.cards.length) { result.cards.forEach(card => area.append(cardView(card))); host.prepend(area); } }
    catch (error) { page.dataset.fpCardsLoaded = '0'; }
  }

  function mount() {
    const observer = new MutationObserver(() => {
      document.querySelectorAll('.fp-card-request').forEach(buttonEl => {
        if (buttonEl.dataset.fpCardsBound === '1') return;
        buttonEl.dataset.fpCardsBound = '1';
        buttonEl.addEventListener('click', event => {
          event.preventDefault(); event.stopImmediatePropagation();
          const body = document.querySelector('.fp-card-body'); if (!body) return;
          const application = node('section', null, 'fp-card-detail'); body.replaceChildren(application); renderApplication(application);
        }, true);
      });
      loadCards();
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
    // Bind controls already present when the script loads; do not wait for a DOM mutation.
    document.querySelectorAll('.fp-card-request').forEach(buttonEl => {
      if (buttonEl.dataset.fpCardsBound === '1') return;
      buttonEl.dataset.fpCardsBound = '1';
      buttonEl.addEventListener('click', event => {
        event.preventDefault(); event.stopImmediatePropagation();
        const body = document.querySelector('.fp-card-body'); if (!body) return;
        const application = node('section', null, 'fp-card-detail');
        body.replaceChildren(application); renderApplication(application);
      }, true);
    });
    loadCards();
    window.addEventListener('famipay-cards-updated', () => { const page = document.querySelector('.fp-cards-redesign'); if (page) { page.dataset.fpCardsLoaded = '0'; loadCards(); } });
  }
  window.FamipayVirtualCards = Object.freeze({ mount, renderApplication });
  mount();
})();
