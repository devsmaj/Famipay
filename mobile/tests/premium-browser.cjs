const {chromium}=require(process.env.FAMIPAY_PLAYWRIGHT_MODULE||'../../backend/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.FAMIPAY_BROWSER_ROOT||path.resolve(__dirname,'../www'));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.json':'application/json'};
const server=http.createServer((q,s)=>{const file=path.resolve(root,'.'+new URL(q.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))return s.writeHead(403).end();fs.readFile(file,(e,b)=>e?s.writeHead(404).end():s.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}).end(b));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{
 browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844}}),origin='http://127.0.0.1:'+server.address().port,errors=[];
 const records={alice:{id:'alice',name:'Amina Hassan',user_metadata:{nickname:'Amina Hassan'}},bob:{id:'bob',name:'Bob',user_metadata:{}}};let failSave=false,writes=0;
 await context.exposeBinding('testProfileGet',(_,id)=>({data:{user:structuredClone(records[id])},error:null}));
 await context.exposeBinding('testProfileUpdate',(_,id,data)=>{writes++;if(failSave)return{error:{message:'offline'}};records[id].user_metadata={...records[id].user_metadata,...data};return{data:{user:structuredClone(records[id])},error:null};});
 await context.addInitScript(()=>localStorage.setItem('language','en'));
 await context.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 await context.route('**/assets/js/platform.js*',r=>r.fulfill({contentType:'text/javascript',body:`
 const id=new URL(location.href).searchParams.get('user')||'alice';
 const user={id,role:new URL(location.href).searchParams.get('role')||'customer',name:id==='alice'?'Amina Hassan':'Bob',email:'test@example.invalid',email_verified:true,onboarding_complete:true};
 window.Famina={user,authState:'authenticated',ready:Promise.resolve(),config:{},escape:v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money:v=>String(v),safeImage:v=>v||'',notify:()=>{},refreshUser:async()=>{},api:async()=>[],client:{auth:{getSession:async()=>({data:{session:null},error:null}),getUser:()=>window.testProfileGet(id),updateUser:({data})=>window.testProfileUpdate(id,data),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})}}};`}));
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 const screenshots=path.resolve(__dirname,'../dist/design-review');fs.mkdirSync(screenshots,{recursive:true});
 const layoutContext=await browser.newContext({javaScriptEnabled:false});
 await layoutContext.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 const registration=await layoutContext.newPage();
 for(const size of [{width:390,height:844},{width:576,height:1280},{width:1440,height:900},{width:320,height:480}]){
  await registration.setViewportSize(size);await registration.goto(origin+'/register.html');
  const box=await registration.locator('.auth-card').boundingBox();
  assert(Math.abs(box.x+box.width/2-size.width/2)<1,'Registration horizontal center');
  if(box.height+40<=size.height)assert(Math.abs(box.y+box.height/2-size.height/2)<1,'Registration vertical center');
  else assert(box.y>=19,'Tall registration form starts within the scrollable page');
  assert(await registration.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(size.width===390)await registration.screenshot({path:path.join(screenshots,'register-centered.png'),fullPage:true});
 }
 await layoutContext.close();
 const titles=['Built for your everyday life.','Your money. Your freedom.','One wallet. More possibilities.','Discover more with FAMIPAY.'];
 const colors=['rgb(0, 60, 48)','rgb(7, 91, 69)','rgb(16, 45, 59)','rgb(8, 110, 98)'];
 await page.clock.install({time:new Date('2026-11-29T00:00:00Z')});
 await page.clock.pauseAt(new Date('2026-11-29T00:00:01Z'));await page.goto(origin+'/android-welcome.html');
 assert.equal(await page.locator('#bars button').count(),4);
 assert.equal(await page.locator('.welcome-logo').getAttribute('src'),'assets/branding/famipay-logo-white.svg');
 for(let n=0;n<4;n++){
  await page.locator('#bars button').nth(n).click();await page.locator('#art img').evaluate(img=>img.decode());
  assert.equal(await page.locator('#title').textContent(),titles[n]);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),colors[n]);
  await page.screenshot({path:path.join(screenshots,'onboarding-'+(n+1)+'.png'),fullPage:true});
 }
 await page.locator('#bars button').first().click();await page.clock.runFor(6501);assert.equal(await page.locator('#title').textContent(),titles[1]);
 assert.equal(await page.locator('#pause').count(),0);
 assert.deepEqual(await page.locator('main>a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),['register.html','login.html','famipay-app.html']);
 await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('#art img').evaluate(el=>getComputedStyle(el).animationName),'none');
 await page.clock.runFor(6501);assert.equal(await page.locator('#title').textContent(),titles[1]);
 await page.clock.resume();
 await page.goto(origin+'/famipay-app.html?user=alice#my-cards');await page.locator('.fp-bank-card').waitFor();
 await page.getByRole('button',{name:'Virtual Card',exact:true}).click();
 assert.equal(await page.locator('.fp-bank-card-number').textContent(),'****  ****  ****  ****');
 assert.equal(await page.locator('.fp-bank-card-expiry>span').textContent(),'— / —');
 assert.equal(await page.locator('.fp-bank-card-holder bdi').textContent(),'Amina Hassan');
 await page.getByRole('button',{name:'Customize Card',exact:true}).click();
 assert.equal(await page.locator('.fp-card-swatch').count(),8);
 assert.equal(await page.locator('.fp-card-tabs').isVisible(),false);
 await page.screenshot({path:path.join(screenshots,'card-customizer.png'),fullPage:true});
 for(const mode of ['light','dark'])for(const locale of ['en','fr-TD','ar-TD'])for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:900});await page.emulateMedia({colorScheme:mode});
  await page.evaluate(l=>i18n.setLanguage(l),locale);
  // Locale changes rerender private pages; reopen the customizer from the same real Cards page.
  const customize=await page.evaluate(()=>i18n.translateText('Customize Card'));
  if(!await page.locator('.fp-card-customizer').count())await page.getByRole('button',{name:customize,exact:true}).click();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,mode+'/'+locale+'/'+width);
  const geometry=await page.locator('.fp-bank-card').evaluate(card=>{const b=card.getBoundingClientRect();return{ratio:b.width/b.height,overflow:card.scrollWidth>card.clientWidth+1};});
  assert(Math.abs(geometry.ratio-85.60/53.98)<.02,JSON.stringify(geometry));assert.equal(geometry.overflow,false);
 }
 await page.evaluate(()=>i18n.setLanguage('en'));await page.getByRole('button',{name:'Customize Card',exact:true}).click();
 await page.locator('[data-design=gold].fp-card-swatch').click();assert.equal(await page.locator('.fp-bank-card').getAttribute('data-design'),'gold');
 await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(writes,0);
 await page.getByRole('button',{name:'Customize Card',exact:true}).click();
 await page.locator('input[type=color]').fill('#ffffff');
 assert.equal(await page.locator('.fp-bank-card').evaluate(c=>c.style.getPropertyValue('--card-ink')),'#000000');
 await page.locator('input[type=color]').fill('#000000');
 assert.equal(await page.locator('.fp-bank-card').evaluate(c=>c.style.getPropertyValue('--card-ink')),'#ffffff');
 await page.locator('[data-design=purple].fp-card-swatch').click();
 failSave=true;await page.getByRole('button',{name:'Confirm appearance',exact:true}).click();await page.getByText('Unable to save card appearance. Please try again.',{exact:true}).waitFor();
 assert.equal(records.alice.user_metadata.famipay_card_appearance,undefined);
 failSave=false;await page.getByRole('button',{name:'Confirm appearance',exact:true}).click();await page.getByText('Card appearance saved.',{exact:true}).waitFor();
 assert.equal(records.alice.user_metadata.famipay_card_appearance.design,'purple');assert.equal(records.bob.user_metadata.famipay_card_appearance,undefined);
 await page.reload();await page.locator('.fp-bank-card').waitFor();await page.getByRole('button',{name:'Virtual Card',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('.fp-bank-card')?.dataset.design==='purple');
 await page.goto(origin+'/famipay-app.html?user=bob#my-cards');await page.locator('.fp-bank-card').waitFor();await page.getByRole('button',{name:'Virtual Card',exact:true}).click();
 assert.equal(await page.locator('.fp-bank-card').getAttribute('data-design'),'emerald');
 await page.getByRole('button',{name:/Request Virtual Card/}).click();
 await page.getByText('Enter your contact and delivery details. Card issuing is not yet available.',{exact:true}).waitFor();
 for(const role of ['restaurant_owner','agent','rider','admin']){
  await page.goto(origin+'/famipay-app.html?user=bob&role='+role+'#my-cards');
  await page.locator('.fp-bank-card').waitFor();await page.getByRole('button',{name:'Customize Card',exact:true}).click();
  assert.equal(await page.locator('.fp-card-swatch').count(),8,role+' appearance access');
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: onboarding four original slides/navigation/6500ms transitions; optimized images; reduced motion; premium card proportions; 18 locale/theme/viewport combinations; live preview, cancel, failed save, confirmed per-user save/reload, account isolation and unchanged issuance restriction. Supabase operations use a contract mock.');
}finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
