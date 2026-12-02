'use strict';
(function () {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const api = (path, options = {}) => {
    if (!window.Famina?.api) return Promise.reject(new Error('Account service unavailable.'));
    return window.Famina.api(path, { method: options.method || 'GET', body: options.body, headers: options.headers, background: true });
  };
  const node = (tag, text, className) => { const el = document.createElement(tag); if (text != null) el.textContent = text; if (className) el.className = className; return el; };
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
    target.replaceChildren(node('h2', 'Virtual Card Application'));
    const status = statusLine(); status.textContent = 'Checking your verified identity and cardholder status…'; target.append(status);
    try {
      const [identity, holderResult] = await Promise.all([api('/identity/status'), api('/cards/cardholder')]);
      if (!target.isConnected) return;
      status.textContent = `FAMIPAY identity: ${identity.status || 'unavailable'}`;
      if (identity.status !== 'verified') { target.append(node('p', 'Complete identity verification before applying for a card.')); const link = node('a', 'Open identity verification'); link.href = '#settings-identity-verification'; target.append(link); return; }
      const holder = holderResult.cardholder;
      const verified = identity.profile || identity.user || identity.identity || {};
      const verifiedAddress = verified.address || {};
      const verifiedFields = { first_name: verified.first_name, last_name: verified.last_name, date_of_birth: verified.date_of_birth, email: verified.email, phone: verified.phone, street: verifiedAddress.line1 || verified.street, city: verifiedAddress.city || verified.city, region: verifiedAddress.state || verified.region, postal_code: verifiedAddress.postal_code || verified.postal_code };
      if (!holder) {
        target.append(node('p', 'Your verified account details will be shared with the issuing provider only after you consent. Review the information already available; provide only details that are missing.'));
        const form = node('form', null, 'fp-card-form'); form.noValidate = true;
        const fields = {};
        for (const [name, label, type] of [['first_name','First name','text'],['last_name','Last name','text'],['date_of_birth','Date of birth','date'],['email','Email address','email'],['phone','Phone number','tel'],['street','Street address','text'],['city','City','text'],['region','State or region','text'],['postal_code','Postal code (optional)','text']]) {
          const wrap = node('label', null, 'fp-card-field'); wrap.append(node('span', label)); const input = document.createElement('input'); input.type = type; input.name = name; input.required = name !== 'postal_code'; if (typeof verifiedFields[name] === 'string' && verifiedFields[name].trim()) { input.value = verifiedFields[name].trim(); input.readOnly = true; wrap.hidden = true; } wrap.append(input); form.append(wrap); fields[name] = input;
        }
        const consentWrap = node('label', null, 'fp-card-field'); const consent = document.createElement('input'); consent.type = 'checkbox'; consent.required = true; consentWrap.append(consent, node('span', 'I consent to sharing these details with the issuing provider for cardholder verification.')); form.append(consentWrap);
        const feedback = statusLine(); const submit = button('Submit cardholder application', async () => {
          if (!form.reportValidity() || !consent.checked) { feedback.textContent = 'Complete required fields and consent to continue.'; return; }
          submit.disabled = true;
          try { const result = await api('/cards/cardholder', { method: 'POST', headers: { 'Idempotency-Key': newKey() }, body: { identity_consent: true, first_name: fields.first_name.value.trim(), last_name: fields.last_name.value.trim(), date_of_birth: fields.date_of_birth.value, email: fields.email.value.trim(), phone: fields.phone.value.trim(), address: { line1: fields.street.value.trim(), city: fields.city.value.trim(), state: fields.region.value.trim(), postal_code: fields.postal_code.value.trim(), country: 'TD' } } }); feedback.textContent = `Cardholder status: ${result.cardholder?.status || 'submitted'}.`; await renderApplication(target); }
          catch (error) { feedback.textContent = error.message || 'Application was not confirmed.'; }
          finally { submit.disabled = false; }
        });
        form.append(submit, feedback); target.append(form); return;
      }
      status.textContent = `Cardholder verification status: ${holder.status || holder.provider_status || 'unknown'}.`;
      if (holder.status !== 'verified' && holder.provider_status !== 'verified') { target.append(node('p', 'Card issuance is unavailable until the provider confirms verification.')); return; }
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
    } catch (error) { status.textContent = error.message || 'The card application could not be loaded.'; }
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
  window.FamipayVirtualCards = Object.freeze({ mount });
  mount();
})();
