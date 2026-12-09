(() => {
  'use strict';
  const LOCK_KEY = 'famina-app-locked';
  let overlay = null, busy = false;
  const nativeLock = new Proxy({}, {get:(_,key)=>window.FaminaDeviceLock?.[key]});
  const isNative = Boolean(window.Capacitor?.isNativePlatform?.());
  const savedUser = () => window.FaminaSession?.user?.() || window.Famina?.user || null;
  function show() {
    if (!savedUser() || !window.Famina?.api || (isNative && !nativeLock.pinFallbackReady)) return false;
    if (overlay) { overlay.hidden = false; window.i18n?.updatePageTranslations(); if (isNative) nativeLock?.pinFallbackReady?.().catch(error => console.error('Could not show PIN fallback:', error)); document.getElementById('famina-unlock-pin')?.focus(); return true; }
    overlay = document.createElement('section');
    overlay.id = 'famina-app-lock';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'famina-lock-title');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:24px;background:#f5faf7;font-family:system-ui,sans-serif;color:#123d32;';
    const card = document.createElement('form');
    card.style.cssText = 'width:min(100%,390px);box-sizing:border-box;background:#fff;border-radius:24px;padding:30px 24px;box-shadow:0 18px 60px rgba(0,0,0,.12);text-align:center;';
    const brand = document.createElement('div'); const logo=document.createElement('img');logo.src=isNative?'data:image/svg+xml,'+encodeURIComponent("<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 60 64\" role=\"img\" aria-labelledby=\"title\"><title id=\"title\">FAMIPAY</title><defs><linearGradient id=\"g\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop stop-color=\"#26c456\"/><stop offset=\".6\" stop-color=\"#008a2e\"/><stop offset=\"1\" stop-color=\"#008a2e\"/></linearGradient><linearGradient id=\"leaf\" x2=\"1\" y2=\"1\"><stop stop-color=\"#9bff9d\"/><stop offset=\"1\" stop-color=\"#1acb56\"/></linearGradient></defs><path d=\"M10 40C12 26 16 19 28 17L51 13C49 22 46 25 39 26L27 28C18 29 13 33 10 40ZM10 52C11 39 16 31 28 30L45 28C44 35 41 38 35 38H26C18 38 13 43 10 52Z\" fill=\"url(#g)\"/><path d=\"M11 52C14 44 19 40 27 40H35C32 48 27 52 20 52Z\" fill=\"url(#leaf)\"/></svg>"):'assets/branding/famipay-mark.svg';logo.alt='FAMIPAY';logo.style.cssText='width:52px;height:52px;vertical-align:middle;margin-right:10px';brand.append(logo,document.createTextNode('FAMIPAY')); brand.style.cssText='font-size:25px;font-weight:800;letter-spacing:.04em;color:#008a2e;';
    const title = document.createElement('h1'); title.id='famina-lock-title'; title.textContent='Enter Payment PIN'; title.style.cssText='font-size:24px;margin:22px 0 8px;';
    const hint = document.createElement('p'); hint.textContent='Enter your six-digit FAMIPAY payment PIN to unlock your account.'; hint.style.cssText='color:#6b7b75;line-height:1.5;margin:0 0 22px;';
    const input = document.createElement('input'); input.id='famina-unlock-pin'; input.type='password'; input.inputMode='numeric'; input.autocomplete='off'; input.maxLength=6; input.pattern='[0-9]{6}'; input.placeholder='••••••'; input.setAttribute('aria-label','Six-digit FAMIPAY PIN'); input.required=true;
    input.style.cssText='display:block;width:100%;box-sizing:border-box;border:1px solid #cbd9d3;border-radius:13px;padding:17px;font-size:25px;letter-spacing:.55em;text-align:center;margin:0 0 16px;';
    const button = document.createElement('button'); button.type='submit'; button.textContent='Unlock FAMIPAY'; button.style.cssText='width:100%;border:0;border-radius:13px;background:#008a2e;color:#fff;padding:16px;font-size:17px;font-weight:700;';
    if(!document.getElementById('famina-pin-spinner-style')){const style=document.createElement('style');style.id='famina-pin-spinner-style';style.textContent='@keyframes famina-pin-spin{to{transform:rotate(360deg)}}';document.head.append(style);}
    const status = document.createElement('p'); status.setAttribute('role','status'); status.style.cssText='min-height:24px;color:#a33;margin:14px 0 0;';
    input.addEventListener('input',()=>{input.value=input.value.replace(/\D/g,'').slice(0,6);});
    card.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy || !/^\d{6}$/.test(input.value)) { status.textContent='Enter all six digits.'; return; }
      busy=true; button.disabled=true; button.setAttribute('aria-busy','true');
      const originalLabel='Unlock FAMIPAY';
      button.replaceChildren();
      const spinner=document.createElement('span');
      spinner.setAttribute('aria-hidden','true');
      spinner.style.cssText='display:inline-block;width:17px;height:17px;margin-right:10px;vertical-align:-3px;border:2px solid rgba(255,255,255,.45);border-top-color:#fff;border-radius:50%;animation:famina-pin-spin .75s linear infinite;';
      const label=document.createElement('span');label.textContent='Checking PIN…';
      button.append(spinner,label);
      status.textContent='Verifying your PIN securely…';
      try {
        const verified = await window.Famina.api('/security/app-unlock',{method:'POST',body:{pin:input.value}});
        if (verified?.ok !== true) throw new Error('PIN verification was not confirmed.');
        input.value=''; localStorage.removeItem(LOCK_KEY);
        if (nativeLock?.completePinUnlock) await nativeLock.completePinUnlock();
        overlay.remove(); overlay=null;
      } catch(error) {
        status.textContent=error.status===409?'Set up your secure six-digit PIN first.':(error.message||'Unable to unlock. Try again.');
        input.value=''; input.focus();
      } finally { busy=false; button.disabled=input.value.length!==6; button.removeAttribute('aria-busy'); button.textContent=originalLabel; }
    });
    const keypad=document.createElement('div');
    keypad.style.cssText='display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:18px 0';
    input.readOnly=true;input.inputMode='none';
    for(const key of ['1','2','3','4','5','6','7','8','9','','0','⌫']){
      const k=document.createElement('button');k.type='button';k.textContent=key;k.disabled=!key;
      k.style.cssText='border:1px solid #e4ebe7;border-radius:14px;background:#fff;color:#123d32;font-size:24px;height:54px;font-weight:600';
      k.onclick=()=>{if(busy)return;input.value=key==='⌫'?input.value.slice(0,-1):(input.value+key).slice(0,6);button.disabled=input.value.length!==6;};
      keypad.append(k);
    }
    button.disabled=true;
    if (isNative) {
      overlay.style.background='#f5f5f5';
      card.style.boxShadow='none';
      card.style.background='transparent';
      card.style.padding='18px 12px';
      overlay.animate([{transform:'translateX(-100%)'},{transform:'translateX(0)'}],{duration:260,easing:'ease-out'});
      for (const key of keypad.children) {
        key.addEventListener('pointerdown',()=>{key.style.background='#dcefe5';key.style.transform='scale(.95)';});
        const reset=()=>{key.style.background='#fff';key.style.transform='';};
        key.addEventListener('pointerup',reset);key.addEventListener('pointercancel',reset);key.addEventListener('pointerleave',reset);
      }
    }
    card.append(brand,title,hint,input,keypad,button,status); overlay.append(card); document.body.append(overlay);
    window.i18n?.updatePageTranslations();
    if (isNative) nativeLock?.pinFallbackReady?.().catch(error => console.error('Could not show PIN fallback:', error));
    input.focus();
    return true;
  }
  function lockForReturn() {
    if (!savedUser()) return;
    try { localStorage.setItem(LOCK_KEY,'1'); } catch (_) {}
  }
  // App lock is enforced by the native device-lock bridge on Android. A
  // browser visibility handler can mistake ordinary page navigation for an
  // app switch and block the next page with a PIN overlay.
  if (isNative && nativeLock) {
    window.Famina?.ready?.then(() => {
      if (window.Famina?.user?.onboarding_complete) nativeLock.enableDefault?.().catch(error => console.error('Could not enable app lock:', error));
    });
  }
  window.addEventListener('famipay:app-lock-required', show);
  window.FaminaAppLock = { show };
  if (localStorage.getItem(LOCK_KEY)==='1') {
    if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',show,{once:true});
    else show();
  }
})();
