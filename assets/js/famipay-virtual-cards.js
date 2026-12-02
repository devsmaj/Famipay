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
    const style=node('style',`@keyframes fpCardCheckSpin{to{transform:rotate(360deg)}} .fp-card-check-spinner{display:inline-block;width:20px;height:20px;border:3px solid #dcebe3;border-top-color:#087c50;border-radius:50%;animation:fpCardCheckSpin .7s linear infinite;margin-right:10px;vertical-align:middle}.fp-card-confirm-field{padding:12px 0;border-bottom:1px solid #e2e9e5;display:grid;gap:5px}.fp-card-confirm-field small{color:#63736b}.fp-card-confirm-panel{border:1px solid #dce6e0;border-radius:16px;padding:18px;margin:16px 0}.fp-card-confirm-title{color:#087c50;font-size:20px;font-weight:700}`);target.append(style);
    const status = statusLine(); status.textContent = 'Checking your verified identity and cardholder status…'; const spinner=node('span',null,'fp-card-check-spinner');spinner.setAttribute('aria-hidden','true');target.append(spinner,status);
    try {
      const identity = await api('/identity/status');
      if (!target.isConnected) return;
      status.textContent = `FAMIPAY identity: ${identity.status || 'unavailable'}`;
      if (identity.status !== 'verified') { target.append(node('p', 'Complete identity verification before applying for a card.')); const link = node('a', 'Open identity verification'); link.href = '#settings-identity-verification'; target.append(link); return; }
      spinner.remove();
      status.textContent = '✓ Identity successfully verified'; status.style.color='#087c50';
      const verified = identity.profile || identity.user || identity.identity || {};
      const verifiedAddress = verified.address || {};
      const verifiedFields = { first_name: verified.first_name, last_name: verified.last_name, date_of_birth: verified.date_of_birth, email: verified.email, phone: verified.phone, street: verifiedAddress.line1 || verified.street, city: verifiedAddress.city || verified.city, region: verifiedAddress.state || verified.region, postal_code: verifiedAddress.postal_code || verified.postal_code };
      const panel=node('section',null,'fp-card-confirm-panel');
      panel.append(node('h3','Confirm your information','fp-card-confirm-title'));
        for (const [label,value] of Object.entries(verifiedFields)) {
          const row=node('div',null,'fp-card-confirm-field');row.append(node('small',label.replaceAll('_',' ')),node('strong',value || 'Not available in saved profile'));panel.append(row);
        }
      target.append(panel);
      const holderResult = await api('/cards/cardholder');
      const holder = holderResult.cardholder;
      if (!holder || ['pending','rejected'].includes(holder.status)) {
        panel.replaceChildren(node('h3','Confirm your information','fp-card-confirm-title'));
        const details={};
        const details={};
        const profile=holderResult.profile||{};
        const cardFields=[['first_name','First name',String(profile.given_names||'').trim()],['last_name','Surname',profile.surname],['email','Email',profile.email],['phone','Phone (international)',profile.phone],['birth_date','Date of birth',profile.date_of_birth],['country','Country of residence (2-letter code)',profile.country_of_residence],['id_number','Document number',profile.document_number],['place_of_birth','Place of birth',profile.place_of_birth],['street','Residential address',profile.residential_address],['city','City',profile.city],['region','Region / province',profile.region],['postal_code','Postal code (optional)',profile.postal_code]];
        for(const [name,label,value] of cardFields){const labelEl=node('label',label,'fp-card-confirm-field');const input=document.createElement('input');input.type=name==='birth_date'?'date':name==='email'?'email':name==='phone'?'tel':'text';input.value=name==='country'?countryCode(value):value||'';input.autocomplete='off';input.readOnly=true;input.setAttribute('aria-readonly','true');labelEl.append(input);panel.append(labelEl);details[name]=input;}
        panel.append(node('p','These details are loaded from your saved, approved encrypted KYC profile. If anything is incorrect, update your identity profile and complete review before continuing.'));
        const consent=document.createElement('input');consent.type='checkbox';const consentLabel=node('label',' I confirm my details and authorize sharing my approved identity documents with Monerails for card issuance.');consentLabel.prepend(consent);panel.append(consentLabel);
        const feedback=statusLine();feedback.setAttribute('role','alert');feedback.style.color='#a52b28';panel.prepend(feedback);const idem=newKey();
        panel.append(button('Confirm and register cardholder',async event=>{
          if(!consent.checked){feedback.textContent='Please confirm your consent.';return;}
          const values=Object.fromEntries(Object.entries(details).map(([k,v])=>[k,v.value.trim()]));
          values.country=countryCode(values.country);
          if(!/^[A-Z]{2}$/.test(values.country)){feedback.textContent='Enter your country of residence as a two-letter code (TD for Chad, NG for Nigeria).';feedback.scrollIntoView({block:'center'});return;}
          if(Object.entries(values).some(([k,v])=>k!=='postal_code'&&!v)){feedback.textContent='Complete the missing required information.';return;}
          const control=event.currentTarget;control.disabled=true;const loading=node('span',null,'fp-card-check-spinner');control.prepend(loading);feedback.textContent='Registering securely with the card issuer…';
          try{await api('/cards/cardholder',{method:'POST',headers:{'Idempotency-Key':idem},body:{consent:true}});await renderApplication(target);}catch(error){feedback.textContent=error.message||'Registration could not be confirmed.';feedback.scrollIntoView({block:'center'});}finally{loading.remove();control.disabled=false;}
        }));
        return;
      }
      status.textContent = `Cardholder verification status: ${holder.status || holder.provider_status || 'unknown'}.`;
      if (holder.status !== 'verified' && holder.provider_status !== 'verified') { target.append(node('p', 'Card issuer verification is in progress.'),button('Refresh issuer status',()=>renderApplication(target))); return; }
      target.append(node('p', 'The sandbox card API accepts a provider-funded USD initial load. This does not debit your FAMIPAY XAF wallet.'));
      const network = document.createElement('select'); network.setAttribute('aria-label', 'Card network'); for (const value of ['visa','mastercard']) { const option = document.createElement('option'); option.value = value; option.textContent = value === 'visa' ? 'Visa' : 'Mastercard'; network.append(option); }
      const amount = document.createElement('input'); amount.type = 'number'; amount.min = '100'; amount.step = '1'; amount.value = '100'; amount.setAttribute('aria-label', 'Initial load in USD cents');
      target.append(network, node('p', 'Minimum load USD 1. The provider may charge a separate issuance fee; verify current fees in the provider dashboard before confirming.'), amount);
      const pin = document.createElement('input'); pin.type = 'password'; pin.inputMode = 'numeric'; pin.maxLength = 6; pin.autocomplete = 'off'; pin.placeholder = 'Six-digit payment PIN'; pin.setAttribute('aria-label', pin.placeholder); target.append(pin);
      const feedback = statusLine(); target.append(button('Issue virtual card', async event => {
        const cents = Number(amount.value); if (!Number.isSafeInteger(cents) || cents < 100 || !/^\d{6}$/.test(pin.value)) { feedback.textContent = 'Enter a USD amount of at least 100 cents and your six-digit payment PIN.'; return; }
        const action = event.currentTarget; action.disabled = true;
        try { const result = await api('/cards', { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { network: network.value, initial_deposit_cents: cents, payment_pin: pin.value } }); pin.value = ''; feedback.textContent = `Provider card status: ${result.card?.status || 'pending'} · balance ${money(result.balance)}.`; window.dispatchEvent(new Event('famipay-cards-updated')); }
        catch (error) { pin.value = ''; feedback.textContent = error.message || 'Card issuance was not confirmed.'; }
        finally { action.disabled = false; }
      }), feedback);
    } catch (error) { const feedback=statusLine();feedback.textContent=error.message || 'The card application could not be loaded.';feedback.setAttribute('role','alert');target.append(feedback,button('Retry',()=>renderApplication(target))); } finally { spinner.remove(); }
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
