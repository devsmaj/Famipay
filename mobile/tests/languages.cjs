const {chromium}=require(process.env.FAMIPAY_PLAYWRIGHT_MODULE||'../../backend/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.FAMIPAY_BROWSER_ROOT||path.resolve(__dirname,'../www'));
const source=fs.readFileSync(path.join(root,'assets/js/famipay-app.js'),'utf8');
const routes=[...source.matchAll(/group:\s*['"]([^'"]+)['"],\s*title:\s*['"]([^'"]+)['"],\s*id:\s*['"]([^'"]+)['"]/g)].map(m=>({group:m[1],title:m[2],id:m[3]}));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json','.png':'image/png'};
const server=http.createServer((q,s)=>{const file=path.resolve(root,'.'+new URL(q.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))return s.writeHead(403).end();fs.readFile(file,(e,b)=>e?s.writeHead(404).end():s.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}).end(b));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,...(process.env.BROWSER_CHANNEL?{channel:process.env.BROWSER_CHANNEL}:{})});let checks=0;try{
 const context=await browser.newContext({viewport:{width:390,height:844}});
 const page=await context.newPage(),origin='http://127.0.0.1:'+server.address().port;
 await page.addInitScript(()=>localStorage.setItem('language','en'));
 await page.context().route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 await page.context().route('**/assets/js/platform.js*',r=>r.fulfill({contentType:'text/javascript',body:`
 const isPrivate=location.pathname.endsWith('famipay-app.html');
 const user=isPrivate?{id:'language-test',role:new URL(location.href).searchParams.get('role')||'customer',name:'Home',email:'customer@example.invalid',email_verified:true,onboarding_complete:true}:null;
 window.Famina={user,authState:user?'authenticated':'signed_out',ready:Promise.resolve(),config:{},
 escape:v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
 money:v=>new Intl.NumberFormat(window.i18n?.currentLanguage||'en',{style:'currency',currency:'XAF'}).format(v),safeImage:v=>v||'',notify:()=>{},refreshUser:async()=>{},
 api:async p=>p.endsWith('/status')?{enabled:false}:p==='/me'?window.Famina.user:[],
 client:{from:()=>({select(){return this;},eq(){return this;},single:async()=>({data:{},error:null}),maybeSingle:async()=>({data:{},error:null})}),auth:{getSession:async()=>({data:{session:null},error:null}),getUser:async()=>({data:{user},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})}}};` }));
 // Test static onboarding copy without advancing or submitting its authenticated flow.
 await page.context().route('**/assets/js/famipay-onboarding.js',r=>r.fulfill({contentType:'text/javascript',body:''}));
 const missing=new Set();
 for(const [role,group] of [['customer',null],['restaurant_owner','Merchant'],['agent','Agent'],['rider','Rider'],['admin','Admin']]){
  await page.goto(origin+'/famipay-app.html?role='+role+'&login=1');await page.locator('#app .app').waitFor();await page.evaluate(()=>i18nReady);
  const selected=[{id:'home',title:'Home'},...routes.filter(r=>r.group==='Account'||(group?r.group===group:['Money','Payments','Cards','FA-MINNA Express','Getting started'].includes(r.group))),...(role==='customer'?['receive-account','receive-qr','receive-request','receive-send','receive-scan','receive-history','receive-requests-history'].map(id=>({id,title:id})):[])];
  for(const locale of ['fr-TD','ar-TD','en']){
   await page.evaluate(locale=>i18n.setLanguage(locale),locale);
   for(const route of selected){
    await page.evaluate(async id=>{location.hash=id;await new Promise(r=>setTimeout(r,25));i18n.updatePageTranslations();},route.id);
    const result=await page.evaluate(({locale,title})=>{
     const en=FAMINA_TRANSLATIONS.en,known=new Set([...Object.keys(en.text),...(en.preserved||[])]);
     const currentRendered=new Set(['Select bank','Clear','All Types ▾','All Status ▾','Analysis','In: FCFA 0 Out: FCFA 0','A verified phone number is not available on your account.','50 - 1,000,000 FCFA','Activities','App Security','Protect your account','Automatically lock FAMIPAY when you leave the application.','After 1 minute','Require your six-digit payment PIN when returning to FAMIPAY.','After 1 minutes','After 10 minutes']);
     const visit=o=>Object.values(o||{}).forEach(v=>typeof v==='string'?known.add(v):v&&typeof v==='object'&&visit(v));visit(en);
     const patterns=Object.keys(en.patterns).map(p=>new RegExp('^'+p.split(/\{\d+\}/).map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('.+')+'$'));
     const content=document.querySelector('.fp-receive-root')||document.querySelector('main');
     const missing=[];const walker=document.createTreeWalker(content,NodeFilter.SHOW_TEXT);
     while(walker.nextNode()){const n=walker.currentNode,t=n.nodeValue.replace(/\s+/g,' ').trim();if(locale!=='en'||n.parentElement.closest('script,style,textarea,code,[translate="no"],[data-no-translate]')||!/[A-Za-z]{3}/.test(t)||known.has(t)||currentRendered.has(t)||patterns.some(p=>p.test(t))||/^(?:FCFA\s+[\d,.\s]+|[\d,.\s]+ FCFA)$/.test(t))continue;missing.push(t);}
     if(locale==='en') content.querySelectorAll('[placeholder],[title],[aria-label],[alt],input[type="submit"],input[type="button"]').forEach(element=>{
      if(element.closest('[translate="no"],[data-no-translate]'))return;
      for(const attribute of ['placeholder','title','aria-label','alt',...(element.matches('input[type="submit"],input[type="button"]')?['value']:[])]){
       const t=(element.getAttribute(attribute)||'').replace(/\s+/g,' ').trim();
       if(/[A-Za-z]{3}/.test(t)&&!known.has(t)&&!currentRendered.has(t)&&!patterns.some(p=>p.test(t))&&!/^https?:|@|example\./.test(t))missing.push(attribute+': '+t);
      }
     });
     return {language:document.documentElement.lang,direction:document.documentElement.dir,overflow:document.documentElement.scrollWidth>innerWidth,missing};
    },{locale,title:route.title});
    assert.equal(result.language,locale);assert.equal(result.direction,locale==='ar-TD'?'rtl':'ltr');
    assert.equal(result.overflow,false,role+'/'+route.id+'/'+locale+' horizontal overflow');
    if(role==='customer'&&route.id==='home'){
     const heading=await page.locator('.fp-shortcut-heading span').first().textContent();
     assert.equal(heading,locale==='en'?'Services':await page.evaluate(l=>FAMINA_TRANSLATIONS[l].text.Services,locale));
    }
    result.missing.forEach(t=>missing.add(role+'/'+route.id+': '+t));checks++;
   }
  }
 }
 assert.deepEqual([...missing],[],'Uncatalogued rendered private UI');
 for(const file of ['index.html','services.html','about.html','faq.html','contact.html','privacy.html','terms.html','login.html','register.html','verify-email.html','famipay-onboarding.html']){
  await page.goto(origin+'/'+file);await page.evaluate(()=>i18nReady);
  for(const locale of ['fr-TD','ar-TD','en']){assert(await page.evaluate(l=>i18n.setLanguage(l),locale));assert.equal(await page.locator('html').getAttribute('dir'),locale==='ar-TD'?'rtl':'ltr');checks++;}
  if(['login.html','register.html'].includes(file)){
   // A language switch must translate labels/placeholders, never typed credentials.
   await page.locator('#auth-email').fill('member@example.invalid');
   await page.locator('#auth-password').fill('Home');
   for(const locale of ['fr-TD','ar-TD','en']){
    await page.evaluate(l=>i18n.setLanguage(l),locale);
    assert.equal(await page.locator('#auth-email').inputValue(),'member@example.invalid');
    assert.equal(await page.locator('#auth-password').inputValue(),'Home');
    const failures=await page.evaluate(()=>{
     const failures=[];
     document.querySelectorAll('main input,main button,main label').forEach(element=>{
      for(const key of ['placeholder','aria-label','title','text']){
       const record=i18n.records.get(element)?.[key];
       if(!record?.source||!/[A-Za-z]{3}/.test(record.source))continue;
       const expected=i18n.translateText(record.source);
       const current=key==='text'?element.textContent:element.getAttribute(key);
       if(current!==expected)failures.push(record.source);
      }
     });return failures;
    });
    assert.deepEqual(failures,[],file+'/'+locale+' translated form controls');
   }
  }
 }
 // Actual settings selection, persistence on reload, and names that match UI labels.
 await page.goto(origin+'/famipay-app.html?login=1#settings-language');await page.locator('[data-lang="ar-TD"]').click();
 await page.waitForFunction(()=>document.documentElement.lang==='ar-TD');
 assert.equal(await page.evaluate(()=>localStorage.getItem('language')),'ar-TD');
 // Remove the test's initial-language hook by loading the same persistent context in another tab.
 const restored=await page.context().newPage();await restored.goto(origin+'/famipay-app.html?login=1#my-profile');
 await restored.locator('.fp-me-identity-copy strong').waitFor();
 await restored.waitForFunction(()=>document.documentElement.lang==='ar-TD');
 assert.equal(await restored.locator('.fp-me-identity-copy strong').textContent(),'Home');
 await restored.close();
 console.log('PASS: '+checks+' route/language checks; English, French and Arabic; five account roles; RTL, public/auth/onboarding copy, persistence and personal-data preservation.');
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
