(() => {
'use strict';
const $ = id => document.getElementById(id);
const F = window.Famina, check = $('check-verification'), resend = $('resend-verification'), next = $('verification-continue'), status = $('verification-status');
const lang = () => (document.documentElement.lang || 'en').slice(0,2);
const tr = (en,fr,ar) => ({fr,ar}[lang()] || en);
const msg = (en,fr,ar,state='pending') => {status.removeAttribute('data-i18n');status.textContent=tr(en,fr,ar);status.dataset.state=state;};
let auth, busy=false, checking=false, finished=false, until=0, timer;
const nativeAuth = window.Capacitor?.isNativePlatform?.() ? window.FaminaNativeFirebaseAuth : null;
function nativeUser(user) {
 if(!user)return null;
 return {...user,
  async reload(){
   await nativeAuth.reload();
   const latest=(await nativeAuth.getCurrentUser()).user;
   auth.currentUser=nativeUser(latest);
   this.emailVerified=Boolean(latest?.emailVerified);
  },
  async getIdToken(forceRefresh){return (await nativeAuth.getIdToken({forceRefresh:Boolean(forceRefresh)})).token;},
  async sendEmailVerification(){await nativeAuth.setLanguageCode({languageCode:lang()});await nativeAuth.sendEmailVerification({});}
 };
}
const pending='famina-pending-email-verification';
const confirmationText=(key,fallback)=>window.i18n?.t?.('auth.'+key,fallback)||fallback;
const url=new URL('verify-email.html',location.href).href;
function controls(){
 if(!busy&&!finished)check.textContent=tr('Check verification','Vérifier la confirmation','التحقق من التأكيد');
 const remaining=Math.max(0,Math.ceil((until-Date.now())/1000));
 check.disabled=busy||finished;resend.disabled=busy||finished||remaining>0;
 const template=window.i18n?.t?.('auth.confirmation_countdown','Resend in {seconds} seconds.')||'Resend in {seconds} seconds.';
 resend.textContent=remaining?template.replace('{seconds}',String(remaining)):tr('Resend Confirmation Email','Renvoyer l’e-mail de confirmation','إعادة إرسال رسالة التأكيد');
}
function success(target){
 finished=true; controls(); check.hidden=true; resend.hidden=true;
 $('verification-title').removeAttribute('data-i18n');
 $('verification-title').textContent=tr('Email Verified!','E-mail vérifié !','تم تأكيد بريدك الإلكتروني!');
 document.querySelector('.fp-verification-intro').hidden=true;
 document.querySelector('.fp-verification-icon').innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="m7 12 3 3 7-7"/></svg>';
 msg('Verification successful. Redirecting…','Vérification réussie. Redirection…','تم التحقق بنجاح. جارٍ التحويل…','success');
 next.href=target;next.hidden=false;next.textContent=tr('Continue','Continuer','متابعة');
 try{sessionStorage.removeItem(pending);}catch(_){}
 clearInterval(timer);setTimeout(()=>location.replace(target),1800);
}
async function inspect(manual=false){
 const user=auth.currentUser;
 if(!user){if(manual) location.replace('login.html');return;}
 $('verification-destination').textContent=user.email||'';
 await user.reload();
 if(!user.emailVerified){if(manual)msg('Email not verified yet. Open the link in your inbox.','E-mail non vérifié. Ouvrez le lien reçu.','لم يتم التحقق بعد. افتح الرابط في بريدك.');return;}
 try {
 await F.ready;
 await F.refreshUser({access_token:await user.getIdToken(true),user});
 if(F.authState!=='authenticated'||!F.user||F.authError)throw Error('profile unavailable');
 success(F.user.onboarding_complete?'famipay-app.html':'famipay-onboarding.html');
 } catch(e) {
 success('login.html');
 }
}
async function run(fn,button){
 if(busy||checking||finished)return;busy=true;controls();
 const done=button?window.FaminaLoading?.button?.(button):null;
 try{await fn();}catch(e){
  if(e?.code==='auth/expired-action-code'){
   msg(confirmationText('confirmation_expired','This confirmation link has expired. Request a new email.'),'Ce lien de confirmation a expiré. Demandez un nouvel e-mail.','انتهت صلاحية رابط التأكيد. اطلب رسالة جديدة.','error');
  }else if(e?.code==='auth/invalid-action-code'){
   let alreadyUsed=false;
   try{await auth?.currentUser?.reload();alreadyUsed=Boolean(auth?.currentUser?.emailVerified);}catch(_){}
   if(alreadyUsed)msg(confirmationText('confirmation_used','This confirmation link was already used. Sign in if verification is complete.'),'Ce lien a déjà été utilisé. Connectez-vous si la vérification est terminée.','تم استخدام رابط التأكيد من قبل. سجّل الدخول إذا اكتمل التحقق.','success');
   else msg(confirmationText('confirmation_invalid','This confirmation link is invalid. Request a new email.'),'Ce lien de confirmation est invalide. Demandez un nouvel e-mail.','رابط التأكيد غير صالح. اطلب رسالة جديدة.','error');
  }else msg('Unable to complete verification. Please try again.','Impossible de terminer la vérification. Réessayez.','تعذر إكمال التحقق. حاول مجدداً.','error');
 }
 finally{done?.();busy=false;controls();}
}
async function silentCheck(){
 if(!auth||busy||checking||finished)return;
 checking=true;
 try{await inspect();}catch(e){console.warn('Verification check failed',e.code||e.name);}
 finally{checking=false;}
}
check.addEventListener('click',()=>{if(!auth)return;run(()=>inspect(true),check);});
resend.addEventListener('click',()=>run(async()=>{
 if(!auth.currentUser){location.replace('login.html');return;}
 if(!nativeAuth)auth.languageCode=lang();
 await auth.currentUser.sendEmailVerification({url});until=Date.now()+60000;
 msg('Verification email sent again.','E-mail de vérification renvoyé.','تم إرسال رسالة التحقق مجدداً.');
},resend));
(async()=>{
 controls();
 try{ $('verification-destination').textContent=sessionStorage.getItem(pending)||'';}catch(_){}
 await run(async()=>{
 if(nativeAuth){
  auth={currentUser:nativeUser((await nativeAuth.getCurrentUser()).user),applyActionCode:code=>nativeAuth.applyActionCode({oobCode:code})};
 }else{
  if(!firebase.apps.length)firebase.initializeApp(window.FAMINA_FIREBASE_CONFIG);
  auth=firebase.auth();
  await new Promise((resolve,reject)=>{const off=auth.onAuthStateChanged(()=>{off();resolve();},reject);});
 }
 const params=new URLSearchParams(location.search);
 if(['verifyEmail','verifyAndChangeEmail'].includes(params.get('mode'))&&params.get('oobCode')){
 await auth.applyActionCode(params.get('oobCode'));
 history.replaceState(null,'',location.pathname);
 if(!auth.currentUser){success('login.html');return;}
 }
 if(!auth.currentUser){location.replace('login.html');return;}
 await inspect();
 });
 if(!finished)timer=setInterval(()=>{controls();if(auth?.currentUser&&!document.hidden)silentCheck();},5000);
})();
new MutationObserver(()=>controls()).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
window.addEventListener('focus',()=>{controls();silentCheck();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)silentCheck();});
window.addEventListener('pagehide',()=>clearInterval(timer));
})();
