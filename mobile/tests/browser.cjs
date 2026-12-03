const {chromium}=require(process.env.FAMIPAY_PLAYWRIGHT_MODULE||'../../backend/node_modules/playwright');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');

const root=path.resolve(process.env.FAMIPAY_BROWSER_ROOT||path.resolve(__dirname,'../www'));
const mime={
 '.css':'text/css',
 '.html':'text/html',
 '.js':'text/javascript',
 '.json':'application/json',
 '.png':'image/png',
 '.svg':'image/svg+xml',
};
const server=http.createServer((request,response)=>{
 const pathname=decodeURIComponent(new URL(request.url,'http://localhost').pathname);
 const file=path.resolve(root,'.'+pathname);
 if(!file.startsWith(root+path.sep)){response.writeHead(403).end();return;}
 fs.readFile(file,(error,body)=>{
  if(error){response.writeHead(404).end();return;}
  response.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
  response.end(body);
 });
});

(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try{
  browser=await chromium.launch({
   channel:process.env.BROWSER_CHANNEL||'chrome',
   headless:true,
   args:process.env.FAMIPAY_BROWSER_NO_GPU==='1'?['--disable-gpu']:[]
  });
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.addInitScript(()=>localStorage.setItem('language','en'));
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   window.__identityUploads=[];
   window.__identityApiCalls=[];
   window.__transferApiCalls=[];
   window.BarcodeDetector=class{
    async detect(){return [{rawValue:'famipay://transfer?account=00000002'}];}
   };
   Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
    getUserMedia:async()=>({getTracks:()=>[{stop(){}}]}),
   }});
   Object.defineProperty(HTMLVideoElement.prototype,'videoWidth',{configurable:true,get:()=>640});
   Object.defineProperty(HTMLVideoElement.prototype,'videoHeight',{configurable:true,get:()=>480});
   Object.defineProperty(HTMLMediaElement.prototype,'srcObject',{
    configurable:true,get(){return this.__testStream;},set(value){this.__testStream=value;},
   });
   HTMLMediaElement.prototype.play=()=>Promise.resolve();
   HTMLCanvasElement.prototype.toBlob=function(callback){callback(new Blob(['test image'],{type:'image/jpeg'}));};
  });
  const origin='http://127.0.0.1:'+server.address().port;
  await page.route('**/*',route=>{
   if(route.request().url().startsWith(origin+'/'))return route.continue();
   return route.abort();
  });
  await page.route('**/assets/js/platform.js*',route=>route.fulfill({
   contentType:'text/javascript',
   body:`window.__platformMockLoaded=true;
    const role=new URL(location.href).searchParams.get('role')||'customer';
    const user={id:'browser-test',role,name:'Test User',email:'test@example.invalid',
      email_verified:true,phone_verified:false,onboarding_complete:true};
    let testBalance=12000,transferUnread=0;
    window.Famina={user,authState:'authenticated',ready:Promise.resolve(),config:{},
      escape:value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])),
      money:value=>String(value),notify:()=>{},refreshUser:async()=>{},
      api:async (route,options={})=>{
        window.__identityApiCalls.push({route,options});
        window.__transferApiCalls.push({route,options});
        const transferId='10000000-0000-4000-8000-000000000093';
        const reference='fp_'+'c'.repeat(32);
        const receipt={payment:{id:transferId,user_id:'browser-test',
          counterparty_user_id:'receiver-test',direction:'internal_transfer',
          service:'internal_transfer',recipient:'00000002',amount:5000,fee:0,
          currency:'XAF',status:'successful',client_reference:reference,environment:'test'},
          sender:{name:'Test User',account_number:'00000001'},
          recipient:{name:'Bea Receiver',account_number:'00000002'},sandbox:true};
        if(route==='/receiving/account')
          return {account_number:'00000001',account_holder_name:'Test User',currency:'XAF',sandbox:true};
        if(route==='/receiving/qr')
          return {payload:'famipay://transfer?account=00000001',
            image_data_url:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=',
            account_number:'00000001',sandbox:true};
        if(route==='/transfers/quote')
          return {amount:5000,fee:0,total_debit:5000,currency:'XAF',available:12000,
            sufficient_balance:true,recipient:{account_number:'00000002',
            account_holder_name:'Bea Receiver'},sandbox:true};
        if(route==='/transfers'&&options.method==='POST'){
          const submitted=JSON.parse(options.body);
          if(submitted.payment_pin!=='123456')throw Error('Incorrect payment PIN.');
          testBalance=7000;transferUnread=1;
          return {transfer:receipt.payment,receipt,wallet:{available:7000,reserved:0,currency:'XAF',sandbox:true},sandbox:true};
        }
        if(route==='/transfers/'+transferId)return {receipt,sandbox:true};
        if(route==='/wallet')return {available:testBalance,reserved:0,currency:'XAF',sandbox:true};
        if(route==='/notifications/unread-count')return {unread_count:transferUnread};
        if(route==='/transactions')return [];
        if(route==='/identity-verifications/config')
          return {providerConfigured:new URL(location.href).searchParams.get('idv')==='1'};
        if(route==='/identity-verifications/drafts')
          return {id:'33333333-3333-4333-8333-333333333333',status:'draft'};
        if(route.endsWith('/submit'))
          return {id:'33333333-3333-4333-8333-333333333333',status:'submitted',
            provider_status:'not_checked',message:'Provider checks are pending.'};
        return [];
      },client:{storage:{from:()=>({upload:async(path)=>{window.__identityUploads.push(path);return {error:null};}})},
        auth:{getSession:async()=>({data:{session:null},error:null}),
        signOut:async()=>({error:null})}}};`,
  }));

  for(const role of ['customer','restaurant_owner','seller','rider','admin']){
   await page.goto(`${origin}/famipay-app.html?role=${role}`);
   await page.waitForFunction(()=>window.__platformMockLoaded===true,{timeout:10000});
   await page.locator('#app .app').waitFor({state:'attached'});
   assert(await page.locator('#app .app').count(),`missing shared app shell for ${role}`);
   if(role==='customer')assert(await page.locator('.fp-classic-dashboard').count(),'missing existing classic customer dashboard');
   if(role==='customer'){
    for(const size of [{width:320,height:568},{width:360,height:640},{width:390,height:844},{width:412,height:915},{width:768,height:1024},{width:844,height:390}]){
     await page.setViewportSize(size);
     const layout=await page.evaluate(()=>{
      const nav=document.querySelector('.bottom').getBoundingClientRect();
      const cards=[...document.querySelectorAll('.fp-shortcut-area .fp-premium-service')];
      return {count:cards.length,width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,
       headerTop:document.querySelector('.fp-classic-masthead').getBoundingClientRect().top,
       headerBottom:document.querySelector('.fp-classic-masthead').getBoundingClientRect().bottom,
       top:document.querySelector('.fp-classic-dashboard').getBoundingClientRect().top,navBottom:nav.bottom,
       fits:cards.every(card=>{const r=card.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&card.scrollHeight<=card.clientHeight+1;})};
     });
     assert.equal(layout.count,8);assert(layout.fits,JSON.stringify({size,layout}));
     // Home is intentionally vertically scrollable; the bottom navigation remains fixed.
     assert(layout.width<=size.width,JSON.stringify({size,layout}));
     assert(layout.height>=size.height,JSON.stringify({size,layout}));
     assert.equal(layout.headerTop,0);assert.equal(layout.top,layout.headerBottom);assert.equal(layout.navBottom,size.height);
    }
    await page.setViewportSize({width:390,height:844});
    // Respect the account's saved visibility preference; exercise both toggle states.
    if(await page.getByRole('button',{name:'Hide balance',exact:true}).count())
     await page.getByRole('button',{name:'Hide balance',exact:true}).click();
    assert.equal(await page.locator('.fp-classic-balance-value').textContent(),'******');
    await page.getByRole('button',{name:'Show balance',exact:true}).click();
    assert.equal((await page.locator('.fp-classic-balance-value').textContent()).replace(/\D/g,''),'12000');
    await page.getByRole('button',{name:'Hide balance',exact:true}).click();
    assert.equal(await page.locator('.fp-classic-balance-value').textContent(),'******');
    // Exercise a real private navigation click, not a manually forced loader.
    await page.evaluate(()=>{
     window.navigationLoaderWidths=[];
     window.navigationLoaderObserver=new MutationObserver(()=>{
      const ring=document.querySelector('.fp-global-loader:not([hidden]) .fp-global-loader-ring');
      if(ring)window.navigationLoaderWidths.push(getComputedStyle(ring).width);
     });
     window.navigationLoaderObserver.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden']});
    });
    await page.locator('.fp-shortcut-area .fp-premium-service').filter({hasText:'Send'}).click();
    await page.waitForFunction(()=>location.hash==='#send-money');
    await page.waitForFunction(()=>window.navigationLoaderWidths.includes('48px'));
    await page.locator('.fp-global-loader').waitFor({state:'hidden'});
    await page.evaluate(()=>window.navigationLoaderObserver.disconnect());
    await page.evaluate(()=>{location.hash='home';});
    await page.locator('.fp-classic-dashboard').waitFor();
    for(const [label,hash] of [['Send','send-money'],['Receive','receive-money'],['Mobile Money','mobile-money'],['Airtime','airtime'],['Data','mobile-data'],['Pay Bills','pay-bills'],['QR Pay','qr-payment']]){
     await page.locator('.fp-shortcut-area .fp-premium-service').filter({hasText:label}).click();
     await page.waitForFunction(hash=>location.hash==='#'+hash,hash);
     await page.evaluate(()=>{location.hash='home';});
     await page.locator('.fp-classic-dashboard').waitFor();
    }
    await page.evaluate(()=>{location.hash='receive-money';});
    await page.getByText('Receive with QR',{exact:true}).click();
    const qrImage=page.getByRole('img',{name:'FAMIPAY account receiving QR code'});
    await qrImage.waitFor();
    assert.match(await qrImage.getAttribute('src'),/^data:image\/png;base64,/);
    await page.getByRole('button',{name:'Done',exact:true}).click();
    await page.evaluate(()=>{location.hash='receive-send';});
    await page.getByRole('button',{name:'Scan QR code',exact:true}).click();
    await page.getByRole('button',{name:'Start camera',exact:true}).click();
    await page.waitForFunction(()=>location.hash==='#receive-send');
    const recipient=page.getByLabel('Recipient account number');
    await recipient.waitFor();
    assert.equal(await recipient.inputValue(),'00000002');
    await page.getByLabel('Amount to send').fill('5000');
    await page.getByRole('button',{name:'Review transfer',exact:true}).click();
    await page.getByRole('heading',{name:'Review transfer',exact:true}).waitFor();
    await page.getByRole('button',{name:'Authorize transfer',exact:true}).click();
    await page.getByLabel('Six-digit payment PIN').fill('000000');
    await page.getByRole('button',{name:'Confirm transfer',exact:true}).click();
    await page.getByText('Incorrect payment PIN.',{exact:true}).waitFor();
    assert.equal(await page.locator('.fp-receive-root').getByRole('heading',{name:'Money received successfully.',exact:true}).count(),0);
    await page.getByLabel('Six-digit payment PIN').fill('123456');
    await page.getByRole('button',{name:'Confirm transfer',exact:true}).click();
    await page.getByRole('heading',{name:'Transfer sent successfully.',exact:true}).waitFor();
    await page.getByText('Sandbox · test funds only',{exact:true}).waitFor();
    assert.equal(await page.getByText('fp_cccccccccccccccccccccccccccccccc',{exact:true}).count(),1);
    assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(key=>/pin|transfer/i.test(key))),false);
    assert.deepEqual(await page.evaluate(()=>window.__transferApiCalls.filter(call=>call.route==='/transfers').map(call=>JSON.parse(call.options.body).amount)),[5000,5000]);
    await page.evaluate(()=>{location.hash='home';});
    await page.locator('.fp-classic-dashboard').waitFor();
    await page.getByRole('button',{name:'Show balance',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('.fp-classic-balance-value')?.textContent.replace(/\D/g,'')==='7000');
    assert.equal((await page.locator('.fp-classic-balance-value').textContent()).replace(/\D/g,''),'7000');
    await page.evaluate(()=>window.dispatchEvent(new Event('famina-notifications-updated')));
    await page.getByRole('link',{name:/Notifications, 1 unread/}).waitFor();
   }
   if(role==='customer'){
    await page.evaluate(()=>{location.hash='settings-log-in-with-fingerprint';});
    await page.getByText('App Lock is available in the FAMIPAY Android app.',{exact:false}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Enable app lock',exact:true}).count(),0);
    await page.evaluate(()=>{
     window.deviceLockCalls=[];
     window.FaminaDeviceLock={status:async()=>({enabled:false,minutes:0,available:true}),configure:async options=>{
      window.deviceLockCalls.push(options);
      if(window.deviceLockCalls.length===1)throw Error('Device authentication cancelled');
      return {enabled:options.enabled,minutes:options.minutes,available:true};
     }};
     location.hash='settings-auto-logout-setting';
    });
    const delay=page.getByRole('combobox',{name:'Lock after leaving the app'});
    await delay.waitFor();assert.equal(await delay.locator('option').count(),3);
    await delay.selectOption('5');
    await page.getByRole('button',{name:'Enable app lock',exact:true}).click();
    await page.getByText('Device authentication cancelled',{exact:true}).waitFor();
    assert(await page.getByRole('button',{name:'Turn off app lock',exact:true}).isHidden());
    await page.getByRole('button',{name:'Enable app lock',exact:true}).click();
    await page.getByText('App lock is on.',{exact:true}).waitFor();
    await delay.selectOption('30');await page.getByRole('button',{name:'Save app lock settings',exact:true}).click();
    await page.getByRole('button',{name:'Turn off app lock',exact:true}).click();
    await page.getByText('App lock is off.',{exact:true}).waitFor();
    assert.deepEqual(await page.evaluate(()=>window.deviceLockCalls),[{enabled:true,minutes:5},{enabled:true,minutes:5},{enabled:true,minutes:30},{enabled:false,minutes:30}]);
    await page.evaluate(()=>{delete window.FaminaDeviceLock;location.hash='home';});
    await page.locator('.fp-classic-dashboard').waitFor();
   }
   assert(await page.locator('#app main').count(),`missing private content for ${role}`);
   const layout=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(node=>node.getBoundingClientRect().right>innerWidth+1).slice(0,6).map(node=>({tag:node.tagName,cls:node.className,width:node.getBoundingClientRect().width}))}));
   assert.equal(layout.scroll<=layout.width,true,`${role}: ${JSON.stringify(layout)}`);
  }

  await page.goto(`${origin}/famipay-app.html#identity-verification`);
  await page.locator('.fp-identity').waitFor({state:'attached'});
  assert.equal(await page.locator('.fp-idv-status.warning').count(),1,
   'identity capture must stay disabled until a real verification provider is configured');
  await page.goto(`${origin}/famipay-app.html?idv=1#identity-verification`);
  await page.getByLabel('Last four characters of document number').fill('A123');
  await page.getByLabel(/I consent to secure processing/).check();
  await page.getByRole('button',{name:'Continue to camera capture'}).click();
  const startRearCamera=page.getByRole('button',{name:'Start rear camera'});
  try{
   await startRearCamera.waitFor({state:'visible',timeout:5000});
  }catch(error){
   const state=await page.evaluate(()=>({
    identity:document.querySelector('.fp-identity')?.innerText,
    calls:window.__identityApiCalls.map(call=>call.route),
   }));
   throw new Error(`Rear camera control did not render: ${JSON.stringify(state)}; ${error.message}`);
  }
  await startRearCamera.click();
  await page.getByRole('button',{name:'Capture photo'}).click();
  await page.getByRole('button',{name:'Back side'}).click();
  await page.getByRole('button',{name:'Capture photo'}).click();
  await page.getByRole('button',{name:'Continue to face capture'}).click();
  await page.getByRole('button',{name:'Capture photo'}).click();
  await page.getByRole('button',{name:'Capture photo'}).click();
  await page.getByRole('button',{name:'Capture photo'}).click();
  await page.getByRole('button',{name:'Capture photo'}).click();
  assert.equal(await page.locator('.fp-idv-previews .fp-idv-preview').count(),6,
   'all captures should be reviewed before submission');
  await page.getByRole('button',{name:'Review photos',exact:true}).click();
  await page.getByRole('button',{name:'Submit securely'}).click();
  await page.getByRole('heading',{name:'Verification submitted'}).waitFor();
  assert.equal(await page.locator('.fp-idv-status.warning').innerText(),'Provider checks are pending.');
  assert.equal(await page.locator('.fp-idv-status.warning').filter({hasText:'verified'}).count(),0,
   'capturing photos must never produce a verification approval');
  assert.equal(await page.evaluate(()=>window.__identityUploads.length),6);
  await page.goto(`${origin}/famipay-app.html?role=admin#kyc-review`);
  await page.locator('.fp-identity-review').waitFor({state:'attached'});
  assert.equal(await page.locator('.fp-idv-status').count(),1,
   'reviewers should see the empty, live review queue');

  for(const route of ['login.html','register.html','verify-email.html']){
   await page.goto(`${origin}/${route}`);
   assert(await page.locator('main').count(),`missing page content in ${route}`);
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: shared web app loads for customer, restaurant, seller, rider and admin; auth pages load without script errors.');
 }finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
