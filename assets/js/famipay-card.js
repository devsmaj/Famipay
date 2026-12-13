/* Appearance only. This component never issues a card or supplies credentials. */
(function (root, factory) {
    const api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.FamipayCard = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
    'use strict';
    const preferenceKey = 'famipay_card_appearance';
    const designs = Object.freeze([
        {id:'ennedi',name:'Ennedi Heritage',color:'#183d32',asset:'assets/images/cards/chad/ennedi.jpg',category:'Chad Exclusive'},
        {id:'ounianga',name:'Ounianga Oasis',color:'#183d32',asset:'assets/images/cards/chad/ounianga.jpg',category:'Chad Exclusive'},
        {id:'golden-waters',name:'Golden Waters',color:'#183d32',asset:'assets/images/cards/chad/golden-waters.jpg',category:'Chad Exclusive'},
        {id:'tibesti',name:'Tibesti Premium',color:'#183d32',asset:'assets/images/cards/chad/tibesti.jpg',category:'Chad Exclusive'},
        {id:'zakouma',name:'Zakouma Wildlife',color:'#183d32',asset:'assets/images/cards/chad/zakouma.jpg',category:'Chad Exclusive'},
        {id:'ndjamena',name:'N’Djamena Signature',color:'#183d32',asset:'assets/images/cards/chad/ndjamena.jpg',category:'Chad Exclusive'},

        {id:'emerald', name:'Emerald Green — Signature', color:'#008a2e'},
        {id:'black', name:'Matte Black — Premium', color:'#151918'},
        {id:'mint', name:'Mint Green — Lifestyle', color:'#b9efd7'},
        {id:'midnight', name:'Midnight Blue', color:'#142a49'},
        {id:'gold', name:'Champagne Gold', color:'#e2c997'},
        {id:'silver', name:'Silver Platinum', color:'#d6dde1'},
        {id:'purple', name:'Royal Purple', color:'#503078'},
        {id:'rose', name:'Rose Gold', color:'#dfb3ab'},
        {id:'carbon',name:'Carbon Fiber',color:'#20252b'},
        {id:'ocean',name:'Ocean Wave',color:'#073d70'},
        {id:'ruby',name:'Ruby',color:'#651329'},
        {id:'aurora',name:'Aurora',color:'#17445c'},
        {id:'copper',name:'Copper',color:'#713d28'},
        {id:'sapphire',name:'Sapphire',color:'#182b78'},
        {id:'forest',name:'Forest',color:'#23452e'},
        {id:'cosmic',name:'Cosmic',color:'#30204e'},
        {id:'titanium',name:'Titanium',color:'#424b56'},
        {id:'sunset',name:'Sunset',color:'#79334b'},
        {id:'onyx',name:'Onyx Marble',color:'#29242c'},
        {id:'holo',name:'Holographic',color:'#394968'}
    ]);
    function normalize(value) {
        const match = designs.find(d => d.id === value?.design);
        if (match) return {version:1, design:match.id, color:match.color};
        if (value?.design === 'custom' && /^#[0-9a-f]{6}$/i.test(value.color || ''))
            return {version:1, design:'custom', color:value.color.toLowerCase()};
        const fallback = designs.find(d => d.id === 'emerald') || designs[0];
        return {version:1, design:fallback.id, color:fallback.color};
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
    const textures=["repeating-radial-gradient(ellipse at 110% 140%,transparent 0 16px,#ffffff18 17px,transparent 19px 30px)","repeating-linear-gradient(125deg,#ffffff0b 0 1px,transparent 1px 5px)","radial-gradient(ellipse at 15% 10%,#ffffff42,transparent 65%)","repeating-linear-gradient(35deg,transparent 0 22px,#ffffff16 23px,transparent 25px 45px)","conic-gradient(from 45deg at 80% 80%,transparent,#ffffff44,transparent,#ffffff22,transparent)","repeating-linear-gradient(0deg,#ffffff12 0 1px,transparent 1px 3px)","conic-gradient(from 30deg at 75% 20%,#ffffff22,transparent,#ffffff15,transparent)","radial-gradient(circle at 85% 15%,#ffd4e965,transparent 50%)","repeating-conic-gradient(#ffffff12 0% 25%,transparent 0% 50%)","repeating-radial-gradient(ellipse at 0% 0%,transparent 0 12px,#8cdfff30 13px,transparent 15px 25px)","linear-gradient(35deg,transparent 40%,#ff8b9b44 41%,transparent 70%)","radial-gradient(ellipse at 20% 20%,#70e7c855,transparent 45%),radial-gradient(ellipse at 90% 90%,#b389ff55,transparent 55%)","repeating-linear-gradient(115deg,#ffffff15 0 2px,transparent 2px 8px)","conic-gradient(from 45deg at 50% 50%,#ffffff30,transparent 25%,#ffffff22 50%,transparent 75%)","repeating-linear-gradient(70deg,transparent 0 35px,#a4e7a225 36px,transparent 39px 65px)","radial-gradient(circle at 20% 30%,#ffffff65 0 1px,transparent 2px),radial-gradient(circle at 80% 60%,#ffffff65 0 1px,transparent 2px)","linear-gradient(165deg,#ffffff44,transparent 45%,#ffffff22 65%,transparent)","radial-gradient(ellipse at 90% 0%,#ffb45e88,transparent 65%)","repeating-linear-gradient(155deg,transparent 0 38px,#ffffff30 39px,transparent 42px 70px)","linear-gradient(115deg,#ff9bc855,transparent 30%,#a2fff955 50%,#c7aaff55 70%,transparent)"];
    function applyAppearance(card,value){
        const pref=normalize(value),index=designs.findIndex(d=>d.id===pref.design);
        card.classList.add('fp-premium-surface');
        card.style.setProperty('--card-color',pref.color); card.style.setProperty('background','linear-gradient(120deg,transparent 15%,#ffffff20 42%,transparent 65%),'+(textures[designs.slice(0,index).filter(d=>!d.asset).length]||textures[0])+',linear-gradient(145deg,'+pref.color+','+pref.color+')','important');
        const asset=designs[index]?.asset;
        if(asset){card.style.setProperty('background','linear-gradient(0deg,#0009,#0002),url("'+asset+'") center / cover no-repeat, '+pref.color,'important');card.style.setProperty('--card-ink','#ffffff');}
        if(card.matches('.fp-realistic-card')&&typeof matchMedia==='function'&&matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches){
            card.onpointermove=e=>{const r=card.getBoundingClientRect();card.style.transform='perspective(900px) rotateX('+((.5-(e.clientY-r.top)/r.height)*7)+'deg) rotateY('+(((e.clientX-r.left)/r.width-.5)*7)+'deg)';};
            card.onpointerleave=()=>{card.style.transform='';};
        }
        return card;
    }
    function editor({appearance, holder, onSave, onCancel, onBack, renderPreview}) {
        let draft = normalize(appearance), busy = false;
        const section=node('section',null,'fp-card-customizer');
        const preview=node('div',null,'fp-card-live-preview');
        
        const back=node('button',null,'fp-card-editor-back');back.setAttribute('aria-label','Back');back.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 5-7 7 7 7M5 12h14"/></svg>';back.type='button';back.onclick=()=>{if(!busy)(onBack||onCancel)();};
        
        const options=node('fieldset',null,'fp-card-palette');
        options.append(node('legend','Card appearance'));const rail=node('div',null,'fp-card-style-rail');options.append(rail);
        const buttons=[];
        const current=node('div',null,'fp-card-current-design');
        current.append(node('strong','My Current Design'),node('span',designs.find(d=>d.id===draft.design)?.name||draft.color));
        const update=()=>{
            color.value=draft.color;preview.replaceChildren(renderPreview?renderPreview(draft):applyAppearance(render({appearance:draft,holder}),draft));
            buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.design===draft.design)));
            root.i18n?.updatePageTranslations();
        };
        let group=null;
        designs.forEach(design=>{
            const category=design.category||'Default';
            if(category!==group){group=category;const heading=node('h3',category,'fp-card-gallery-heading');rail.append(heading);}
            const button=node('button',null,'fp-card-swatch');button.type='button';
            button.dataset.design=design.id;button.setAttribute('aria-pressed','false');
            const sample=node('span',null,'fp-card-swatch-color');sample.style.backgroundColor=design.color;applyAppearance(sample,{design:design.id});sample.setAttribute('aria-hidden','true');
            if(design.asset){const img=node('img');img.loading='lazy';img.decoding='async';img.alt='';img.src=design.asset;img.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit';sample.style.position='relative';img.onerror=()=>{img.remove();applyAppearance(sample,{design:design.id});};sample.append(img);button.append(node('span','New','fp-card-new'));}
            button.append(sample,node('span',design.name),node('span','Change','fp-card-gallery-change'));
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
        const save=node('button','Save','fp-card-submit');save.type='button';
        save.onclick=async()=>{
            if(busy)return;busy=true;save.disabled=cancel.disabled=color.disabled=true;options.disabled=true;
            section.setAttribute('aria-busy','true');status.textContent='Saving appearance…';
            try{await onSave(draft);}catch(error){
                status.textContent=error?.message || 'Unable to save card appearance. Please try again.';
            }finally{
                busy=false;save.disabled=cancel.disabled=color.disabled=false;options.disabled=false;
                section.removeAttribute('aria-busy');root.i18n?.updatePageTranslations();
            }
        };
        actions.append(cancel,save);section.append(back,current,preview,actions,status,options,custom);update();
        return section;
    }
    const root = typeof window === 'undefined' ? globalThis : window;
    return Object.freeze({designs,preferenceKey,normalize,foreground,render,editor,savePreference,applyAppearance});
});
