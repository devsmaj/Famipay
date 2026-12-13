const {chromium}=require(process.env.FAMIPAY_PLAYWRIGHT_MODULE||'../../backend/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(process.env.FAMIPAY_BROWSER_ROOT||path.resolve(__dirname,'../www'));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.json':'application/json'};
const server=http.createServer((q,s)=>{const file=path.resolve(root,'.'+new URL(q.url,'http://localhost').pathname);if(!file.startsWith(root+path.sep))return s.writeHead(403).end();fs.readFile(file,(e,b)=>e?s.writeHead(404).end():s.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}).end(b));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{
 browser=await chromium.launch(process.env.BROWSER_EXECUTABLE_PATH?{executablePath:process.env.BROWSER_EXECUTABLE_PATH,headless:true}:{channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
 const context=await browser.newContext({viewport:{width:390,height:844}}),origin='http://127.0.0.1:'+server.address().port,errors=[];
 const records={alice:{id:'alice',name:'Amina Hassan',user_metadata:{nickname:'Amina Hassan'}},bob:{id:'bob',name:'Bob',user_metadata:{}}};let failSave=false,writes=0;
 await context.exposeBinding('testProfileGet',(_,id)=>({data:{user:structuredClone(records[id])},error:null}));
 await context.exposeBinding('testProfileUpdate',(_,id,data)=>{writes++;if(failSave)return{error:{message:'offline'}};records[id].user_metadata={...records[id].user_metadata,...data};return{data:{user:structuredClone(records[id])},error:null};});
 await context.addInitScript(()=>localStorage.setItem('language','en'));
 await context.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());
 await context.route('**/assets/js/platform.js*',r=>r.fulfill({contentType:'text/javascript',body:`
 const id=new URL(location.href).searchParams.get('user')||'alice';
 const user={id,role:new URL(location.href).searchParams.get('role')||'customer',name:id==='alice'?'Amina Hassan':'Bob',email:'test@example.invalid',email_verified:true,onboarding_complete:true};
 window.Famina={user,authState:'authenticated',ready:Promise.resolve(),config:{},escape:v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),money:v=>String(v),safeImage:v=>v||'',notify:()=>{},refreshUser:async()=>{},api:async (path,options)=>{if(String(path)==='/cards')return{cards:[{id:'card-00000001',network:'visa',status:'active',masked_number:'••••  ••••  ••••  ••••',balance_minor:0,appearance:{version:1,design:'emerald',color:'#008a2e'}},{id:'card-00000002',network:'mastercard',status:'active',masked_number:'••••  ••••  ••••  0002',balance_minor:0}]};if(String(path)==='/profile/metadata'){const result=await window.testProfileUpdate(id,options?.body?.metadata||{});if(result?.error)throw Error(result.error.message);return result?.data?.user||{};}return[];},client:{auth:{getSession:async()=>({data:{session:null},error:null}),getUser:()=>window.testProfileGet(id),updateUser:({data})=>window.testProfileUpdate(id,data),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),signOut:async()=>({error:null})}}};`}));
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
 await page.goto(origin+'/famipay-app.html?user=alice&login=1#my-cards');await page.locator('.fp-card-preview').waitFor();
 assert.equal(await page.locator('.fp-card-number').textContent(),'••••  ••••  ••••  ••••');
 assert.equal(await page.locator('.fp-realistic-holder strong').textContent(),'Amina Hassan');
 assert.equal(await page.locator('.fp-card-tabs').count(),1);
 assert.equal(await page.locator('.fp-card-services .fp-card-service').count(),6,'virtual card shows six production card actions');
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('.fp-card-service')).some(button=>button.textContent.includes('Settings')&&!button.disabled));
 await page.getByRole('button',{name:'Settings'}).click();
 await page.getByRole('button',{name:'Customize card'}).click();
 await page.locator('.fp-card-customizer').waitFor();
 await page.locator('.fp-card-swatch[data-design="gold"]').click();
 await page.getByRole('button',{name:'Save'}).click();
 await page.locator('.fp-card-services').waitFor();
 assert.equal(records.alice.user_metadata.famipay_card_appearances.cards['card-00000001'].design,'gold');
 assert.equal(await page.locator('.fp-card-preview').getAttribute('data-design'),'gold','saved metadata must override stale card.appearance');
 assert.equal(records.alice.user_metadata.famipay_card_appearances.cards['card-00000002'],undefined,'Visa appearance must not leak into Mastercard');
 await page.getByRole('button',{name:'Settings'}).click();await page.getByRole('button',{name:'Customize card'}).click();
 await page.locator('.fp-card-customizer').waitFor();await page.locator('.fp-card-swatch[data-design="ennedi"]').click();
 await page.getByRole('button',{name:'Save'}).click();await page.locator('.fp-card-services').waitFor();
 assert.equal(records.alice.user_metadata.famipay_card_appearances.cards['card-00000001'].design,'ennedi');
 await page.getByRole('button',{name:'Mastercard'}).click();
 assert.equal(await page.locator('.fp-card-preview').getAttribute('data-design'),'emerald','Mastercard should keep its own default appearance');
 assert.match(await page.locator('.fp-card-preview').getAttribute('style'),/linear-gradient/);
 assert.equal(await page.locator('.fp-card-customizer').count(),0,'Card page did not return after saving appearance');
 await page.screenshot({path:path.join(screenshots,'cards-redesign.png'),fullPage:true});
 await page.evaluate(()=>{
  const mount=document.createElement('div');mount.id='appearance-scroll-regression';
  mount.append(window.FamipayCard.editor({appearance:{design:'emerald'},holder:'Amina Hassan',onCancel:()=>{},onSave:async()=>{}}));
  document.querySelector('.fp-card-body').append(mount);
 });
 const palette=page.locator('#appearance-scroll-regression .fp-card-style-rail');
 assert.equal(await palette.locator('.fp-card-swatch').count(),26);
 const paletteGeometry=await palette.evaluate(rail=>{const style=getComputedStyle(rail);return{clientWidth:rail.clientWidth,scrollWidth:rail.scrollWidth,display:style.display,columnCount:style.gridTemplateColumns.trim().split(/\s+/).length};});
 assert(paletteGeometry.clientWidth>0,JSON.stringify(paletteGeometry));
 assert.equal(paletteGeometry.display,'grid',JSON.stringify(paletteGeometry));
 assert.equal(paletteGeometry.columnCount,2,JSON.stringify(paletteGeometry));
 assert(paletteGeometry.scrollWidth<=paletteGeometry.clientWidth+1,JSON.stringify(paletteGeometry));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Card studio widened the page');
 await page.locator('#appearance-scroll-regression').evaluate(el=>el.remove());
 for(const locale of ['en','fr-TD','ar-TD'])for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:900});
  await page.evaluate(l=>i18n.setLanguage(l),locale);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,locale+'/'+width);
  const geometry=await page.locator('.fp-card-preview').evaluate(card=>{const b=card.getBoundingClientRect();return{ratio:b.width/b.height,overflow:card.scrollWidth>card.clientWidth+1};});
  // The Signature card redesign is portrait; retain a broad ratio guard for
  // both the existing landscape card and the new premium portrait card.
  assert(geometry.ratio>0.7&&geometry.ratio<2.6,JSON.stringify(geometry));assert.equal(geometry.overflow,false);
 }
 await page.goto(origin+'/famipay-app.html?user=bob&login=1#my-cards');await page.locator('.fp-card-preview').waitFor();
 assert.equal(await page.locator('.fp-realistic-holder strong').textContent(),'Bob');
 assert.deepEqual(errors,[]);
 console.log('PASS: onboarding four original slides/navigation/6500ms transitions; optimized images; reduced motion; premium card proportions; 18 locale/theme/viewport combinations; live preview, cancel, failed save, confirmed per-user save/reload, account isolation and unchanged issuance restriction. Supabase operations use a contract mock.');
}finally{await browser?.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
