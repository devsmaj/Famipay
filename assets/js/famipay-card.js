/* Appearance only. This component never issues a card or supplies credentials. */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.FamipayCard = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
    'use strict';
    const preferenceKey = 'famipay_card_appearance';
    const designs = Object.freeze([
        {id:'emerald', name:'Emerald Green — Signature', color:'#005a46'},
        {id:'black', name:'Matte Black — Premium', color:'#151918'},
        {id:'mint', name:'Mint Green — Lifestyle', color:'#b9efd7'},
        {id:'midnight', name:'Midnight Blue', color:'#142a49'},
        {id:'gold', name:'Champagne Gold', color:'#e2c997'},
        {id:'silver', name:'Silver Platinum', color:'#d6dde1'},
        {id:'purple', name:'Royal Purple', color:'#503078'},
        {id:'rose', name:'Rose Gold', color:'#dfb3ab'}
    ]);
    function normalize(value) {
        const match = designs.find(d => d.id === value?.design);
        if (match) return {version:1, design:match.id, color:match.color};
        if (value?.design === 'custom' && /^#[0-9a-f]{6}$/i.test(value.color || ''))
            return {version:1, design:'custom', color:value.color.toLowerCase()};
        return {version:1, design:designs[0].id, color:designs[0].color};
    }
    function foreground(color) {
        const rgb = color.slice(1).match(/../g).map(x => parseInt(x,16)/255)
            .map(v => v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4);
        const luminance = .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
        return (luminance+.05)/.05 >= 1.05/(luminance+.05) ? '#000000' : '#ffffff';
    }
    function node(tag, text, className) {
        const element = document.createElement(tag);
        if (text != null) element.textContent = text;
        if (className) element.className = className;
        return element;
    }
    function render({appearance, holder, type='virtual'} = {}) {
        const pref = normalize(appearance), ink = foreground(pref.color);
        const card = node('section', null, 'fp-bank-card');
        card.dir = 'ltr';
        card.style.setProperty('--card-color', pref.color);
        card.style.setProperty('--card-ink', ink);
        card.dataset.design = pref.design;
        card.setAttribute('aria-label', type === 'physical' ? 'Physical Card' : 'Virtual Card');
        const top = node('div', null, 'fp-bank-card-top');
        const logo = node('img');
        logo.src = ink === '#ffffff' ? 'assets/branding/famipay-logo-white.svg' : 'assets/branding/famipay-logo.svg';
        logo.alt = 'FAMIPAY'; logo.width=156; logo.height=38;
        top.append(logo, node('span', type === 'physical' ? 'PHYSICAL CARD' : 'VIRTUAL CARD'));
        const chip = node('div', null, 'fp-bank-card-chip'); chip.setAttribute('aria-hidden','true');
        const number = node('div', '****  ****  ****  ****', 'fp-bank-card-number');
        number.setAttribute('translate','no');
        const expiry = node('div',null,'fp-bank-card-expiry');
        expiry.append(node('small','Valid thru'),node('span','— / —'));
        const bottom = node('div',null,'fp-bank-card-bottom');
        const person = node('div',null,'fp-bank-card-holder');
        const name = node('bdi',String(holder || 'FAMIPAY').slice(0,120));
        name.setAttribute('translate','no');
        person.append(node('small','Cardholder name'),name);
        const currency=node('strong','XAF');currency.setAttribute('translate','no');
        bottom.append(person,currency);
        card.append(top,chip,number,expiry,bottom);
        return card;
    }
    async function savePreference(client, expectedUserId, value) {
        if (!expectedUserId || !client?.auth?.getUser || !client?.auth?.updateUser)
            throw new Error('Sign in to save your card appearance.');
        const pref = normalize(value);
        const current = await client.auth.getUser();
        if (current.error || current.data?.user?.id !== expectedUserId)
            throw new Error('Your session changed. Sign in again.');
        // User-editable presentation metadata is never used for authorization.
        const updated = await client.auth.updateUser({data:{[preferenceKey]:pref}});
        if (updated.error) throw updated.error;
        const checked = await client.auth.getUser();
        const saved = checked.data?.user?.user_metadata?.[preferenceKey];
        if (checked.error || checked.data?.user?.id !== expectedUserId ||
            saved?.version !== 1 || saved?.design !== pref.design || saved?.color !== pref.color)
            throw new Error('Card appearance could not be confirmed. Please retry.');
        return {preference:pref, user:checked.data.user};
    }
    function editor({appearance, holder, onSave, onCancel}) {
        let draft = normalize(appearance), busy = false;
        const section=node('section',null,'fp-card-customizer');
        const preview=node('div',null,'fp-card-live-preview');
        const heading=node('h2','Customize Card');
        const hint=node('p','Choose an appearance. This does not issue or activate a card.');
        const options=node('fieldset',null,'fp-card-palette');
        const legend=node('legend','Card appearance');
        const rail=node('div',null,'fp-card-palette-rail');
        options.append(legend,rail);
        const buttons=[];
        const update=()=>{
            preview.replaceChildren(render({appearance:draft,holder}));
            buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.design===draft.design)));
            root.i18n?.updatePageTranslations();
        };
        designs.forEach(design=>{
            const button=node('button',null,'fp-card-swatch');button.type='button';
            button.dataset.design=design.id;button.setAttribute('aria-pressed','false');
            const sample=node('span',null,'fp-card-swatch-color');sample.style.backgroundColor=design.color;sample.setAttribute('aria-hidden','true');
            button.append(sample,node('span',design.name));
            button.onclick=()=>{if(!busy){draft=normalize({design:design.id});update();}};
            rail.append(button);buttons.push(button);
        });
        const custom=node('label',null,'fp-card-custom-color');
        const color=node('input');color.type='color';color.value=draft.color;
        color.setAttribute('aria-label','Custom card color');
        color.oninput=()=>{if(!busy){draft=normalize({design:'custom',color:color.value});update();}};
        custom.append(node('span','Custom color'),color);
        const status=node('p',null,'fp-card-save-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
        const actions=node('div',null,'fp-card-custom-actions');
        const cancel=node('button','Cancel','fp-card-cancel');cancel.type='button';cancel.onclick=()=>{if(!busy)onCancel();};
        const save=node('button','Confirm appearance','fp-card-submit');save.type='button';
        save.onclick=async()=>{
            if(busy)return;busy=true;save.disabled=cancel.disabled=color.disabled=true;options.disabled=true;
            section.setAttribute('aria-busy','true');status.textContent='Saving appearance…';
            try{await onSave(draft);}catch(error){
                status.textContent='Unable to save card appearance. Please try again.';
            }finally{
                busy=false;save.disabled=cancel.disabled=color.disabled=false;options.disabled=false;
                section.removeAttribute('aria-busy');root.i18n?.updatePageTranslations();
            }
        };
        actions.append(cancel,save);section.append(heading,hint,preview,options,custom,actions,status);update();
        return section;
    }
    const root = typeof window === 'undefined' ? globalThis : window;
    return Object.freeze({designs,preferenceKey,normalize,foreground,render,editor,savePreference});
});
