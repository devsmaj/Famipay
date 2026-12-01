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
  browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.addInitScript(()=>localStorage.setItem('language','en'));
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
   window.__identityUploads=[];
   window.__identityApiCalls=[];
   window.__apiCalls=[];
   window.__clipboardWrites=[];
   try{Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
    writeText:async value=>window.__clipboardWrites.push(String(value)),
   }});}catch{}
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
      phone:'23500000001',email_verified:true,phone_verified:true,onboarding_complete:true};
    window.__paymentStatus='pending';
    window.__paymentCount=0;
    window.__currentPayment=null;
    window.__payments=[];
    window.__paymentBalance=0;
    window.Famina={user,authState:'authenticated',ready:Promise.resolve(),config:{},
      escape:value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])),
      money:value=>String(value),notify:()=>{},refreshUser:async()=>{},
      api:async (route,options={})=>{
        window.__apiCalls.push({route,options});
        window.__identityApiCalls.push({route,options});
        if(route==='/config')
          return {paymentQuotesEnabled:true,payments:[{id:'moov_money',enabled:true,sandbox:true}]};
        if(route==='/wallet')
          return {sandbox:true,available:window.__paymentBalance,currency:'XAF'};
        if(route==='/transactions')
          return window.__payments;
        if(route==='/payments/moov_money'){
          const amount=Number(options.body?.amount);
          const fee=Math.ceil(amount*50/10000);
          window.__paymentStatus='pending';
          window.__currentPayment={id:'browser-payment-'+(++window.__paymentCount),
            status:'initiated',amount,fee,recipient:options.body?.phone,
            client_reference:'fp_browser_'+window.__paymentCount,currency:'XAF',
            direction:'deposit',total_debit:amount,environment:'test',sandbox:true};
          return {payment:window.__currentPayment,
            quote:{amount,fee,currency:'XAF',wallet_credit:amount-fee},
            provider_enabled:true,sandbox:true};
        }
        if(route.endsWith('/authorize')){
          if(options.body?.payment_pin!=='123456')throw Error('Incorrect payment PIN.');
          window.__currentPayment={...window.__currentPayment,status:'pending'};
          return {payment:window.__currentPayment,sandbox:true};
        }
        if(route.startsWith('/payments/')){
          window.__currentPayment={...window.__currentPayment,status:window.__paymentStatus};
          if(['successful','failed','expired','cancelled'].includes(window.__paymentStatus)){
            const alreadyRecorded=window.__payments.some(item=>item.id===window.__currentPayment.id);
            if(!alreadyRecorded&&window.__paymentStatus==='successful')
              window.__paymentBalance+=window.__currentPayment.amount-window.__currentPayment.fee;
            window.__payments=[window.__currentPayment,...window.__payments.filter(item=>item.id!==window.__currentPayment.id)];
          }
          return {payment:window.__currentPayment,sandbox:true};
        }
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
       top:document.querySelector('.fp-classic-dashboard').getBoundingClientRect().top,navBottom:nav.bottom,
       fits:cards.every(card=>{const r=card.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&card.scrollHeight<=card.clientHeight+1;})};
     });
     assert.equal(layout.count,8);assert(layout.fits,JSON.stringify({size,layout}));
     // Home is intentionally vertically scrollable; the bottom navigation remains fixed.
     assert(layout.width<=size.width,JSON.stringify({size,layout}));
     assert(layout.height>=size.height,JSON.stringify({size,layout}));
     assert.equal(layout.top,0);assert.equal(layout.navBottom,size.height);
    }
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator('.fp-classic-balance-value').textContent(),'******');
    await page.getByRole('button',{name:'Show balance',exact:true}).click();
    assert.equal(await page.locator('.fp-classic-balance-value').textContent(),'—');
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
    await page.locator('.fp-shortcut-area .fp-premium-service').filter({hasText:'More'}).click();
    await page.waitForFunction(()=>location.hash==='#express-home');
    for(const [label,hash] of [['Food Delivery','restaurants'],['Online Shop','online-shop'],['Agriculture','agriculture']]){
     await page.locator('.fp-all-services .fp-premium-service').filter({hasText:label}).click();
     await page.waitForFunction(hash=>location.hash==='#'+hash,hash);
     await page.evaluate(()=>{location.hash='express-home';});
     await page.locator('.fp-all-services').waitFor();
    }
    await page.evaluate(()=>{location.hash='home';});
    await page.locator('.fp-classic-dashboard').waitFor();
   }
   if(role==='customer'){
    const screenshotDir=path.resolve(__dirname,'../dist/add-money-screenshots');
    fs.mkdirSync(screenshotDir,{recursive:true});
    const capture=async name=>page.screenshot({path:path.join(screenshotDir,name),fullPage:true});
    const paymentPage=screen=>page.locator(`.fp-add-money-flow[data-screen="${screen}"]`);
    const openAddMoney=async()=>{
     await page.locator('.fp-classic-add-money').click();
     await paymentPage('add-money').waitFor();
    };
    const chooseMoov=async()=>{
     await page.locator('.fp-add-money-method').filter({hasText:'Moov Money'}).click();
     await paymentPage('moov-money-deposit').waitFor();
    };
    const enterPin=async pin=>{
     for(const digit of pin)await page.getByRole('button',{name:`Digit ${digit}`,exact:true}).click();
    };
    await openAddMoney();
    assert.equal(await page.locator('.fp-add-money-flow').count(),1);
    assert.equal(await page.locator('.bottom').count(),0,'payment steps must not show dashboard navigation');
    await capture('01-add-money.png');
    assert.equal(await page.locator('.fp-add-money-account-number').innerText(),'00 00 00 01');
    await page.getByRole('button',{name:'Copy',exact:true}).click();
    await page.getByText('Account number copied.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.__clipboardWrites.at(-1)),'00000001');
    await page.locator('.fp-add-money-method').filter({hasText:'Receive from FAMIPAY'}).click();
    await paymentPage('funding-account-details').waitFor();
    await capture('02-account-details.png');
    assert.equal(await page.locator('.fp-add-money-account-holder').innerText(),'Test User');
    await page.getByRole('button',{name:'Copy account number',exact:true}).click();
    await page.getByText('Account number copied.',{exact:true}).waitFor();
    await page.locator('.fp-add-money-back').click();
    await chooseMoov();
    await capture('03-moov-money.png');
    const registeredPhone=page.getByLabel('Eight-digit Chad mobile number');
    assert.equal(await registeredPhone.inputValue(),'00000001');
    assert.equal(await page.getByRole('radio',{name:'Use my registered phone number'}).isChecked(),true);
    const quickAmounts=page.locator('.fp-add-money-quick-amount');
    assert.equal(await quickAmounts.count(),4);
    for(let index=0;index<4;index++){
     await quickAmounts.nth(index).click();
     assert.equal(await page.locator('input[aria-label="Amount to deposit"]').inputValue(),
      ['1000','2500','5000','10000'][index]);
     assert.equal(await quickAmounts.nth(index).getAttribute('aria-pressed'),'true');
    }
    await page.getByRole('radio',{name:'Use another Moov Money number'}).click();
    await registeredPhone.fill('0000000');
    await quickAmounts.nth(0).click();
    await page.getByRole('button',{name:'Continue',exact:true}).click();
    await page.getByText('Enter a valid eight-digit Chad mobile number.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.__paymentCount),0);
    await registeredPhone.fill('00000001');
    await page.locator('input[aria-label="Amount to deposit"]').fill('0');
    await page.getByRole('button',{name:'Continue',exact:true}).click();
    await page.getByText('Enter an amount between 100 and 1,000,000 FCFA.',{exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.__paymentCount),0);
    await quickAmounts.nth(0).click();
    await page.getByRole('button',{name:'Continue',exact:true}).click();
    await paymentPage('review-deposit').waitFor();
    assert.equal(await page.evaluate(()=>window.__currentPayment.recipient),'23500000001');
    const reviewText=await page.locator('.fp-add-money-summary').innerText();
    assert.match(reviewText,/Transaction fee[\s\S]*5/);
    assert.match(reviewText,/You receive[\s\S]*995/);
    await capture('04-review-payment.png');
    await page.getByRole('button',{name:'Confirm deposit',exact:true}).click();
    await paymentPage('authorize-deposit').waitFor();
    await capture('05-authorize-payment.png');
    const authorize=page.getByRole('button',{name:'Authorize payment',exact:true});
    assert.equal(await authorize.isDisabled(),true);
    await enterPin('111111');
    assert.equal(await page.locator('.fp-add-money-pin-box').nth(0).innerText(),'●');
    assert.equal(await authorize.isEnabled(),true);
    await authorize.click();
    await page.getByText('Incorrect payment PIN.',{exact:true}).waitFor();
    await enterPin('123456');
    await authorize.click();
    await paymentPage('process-deposit').waitFor();
    await page.getByText('Awaiting confirmation',{exact:true}).waitFor();
    assert.equal(await page.locator('.fp-add-money-progress-row').count(),3);
    await page.getByRole('button',{name:'Check status',exact:true}).click();
    await page.getByText('Payment status: Payment pending',{exact:true}).waitFor();
    await capture('06-payment-processing.png');
    await page.evaluate(()=>window.__paymentStatus='successful');
    await page.getByRole('button',{name:'Check status',exact:true}).click();
    await page.getByRole('heading',{name:'Money added successfully',exact:true}).waitFor();
    await capture('07-success-receipt.png');
    const receiptText=await page.locator('.fp-add-money-receipt').innerText();
    assert.match(receiptText,/Successful[\s\S]*Moov Money[\s\S]*00 00 00 01[\s\S]*fp_browser_1[\s\S]*Sandbox/);
    await page.getByRole('button',{name:'Copy receipt',exact:true}).click();
    await page.getByText('Receipt copied.',{exact:true}).waitFor();
    assert(await page.evaluate(()=>window.__clipboardWrites.at(-1).includes('fp_browser_1')));
    assert.equal(await page.evaluate(()=>window.__paymentBalance),995);
    assert(await page.evaluate(()=>window.__apiCalls.filter(call=>call.route==='/wallet').length>=2));
    assert(await page.evaluate(()=>window.__apiCalls.filter(call=>call.route==='/transactions').length>=2));
    await page.getByRole('button',{name:'Back to home',exact:true}).click();
    await page.locator('.fp-classic-dashboard').waitFor();
    await page.evaluate(()=>{location.hash='transaction-history';});
    await page.getByRole('button',{name:'Transaction Details',exact:true}).waitFor();
    await page.getByText('SANDBOX — no real funds',{exact:true}).waitFor();
    await page.getByText('Successful',{exact:true}).waitFor();
    await page.evaluate(()=>{location.hash='home';});
    await page.locator('.fp-classic-dashboard').waitFor();
    await openAddMoney();
    await chooseMoov();
    await page.locator('.fp-add-money-quick-amount').nth(1).click();
    await page.getByRole('button',{name:'Continue',exact:true}).click();
    await paymentPage('review-deposit').waitFor();
    await page.getByRole('button',{name:'Confirm deposit',exact:true}).click();
    await paymentPage('authorize-deposit').waitFor();
    await enterPin('123456');
    await page.getByRole('button',{name:'Authorize payment',exact:true}).click();
    await paymentPage('process-deposit').waitFor();
    await page.evaluate(()=>window.__paymentStatus='failed');
    await page.getByRole('button',{name:'Check status',exact:true}).click();
    await page.getByRole('heading',{name:'Deposit unsuccessful',exact:true}).waitFor();
    assert(await page.getByText('Your FAMIPAY balance has not changed.',{exact:true}).count());
    await capture('08-failed-receipt.png');
    assert.equal(await page.evaluate(()=>window.__paymentBalance),995);
    assert(await page.evaluate(()=>window.__payments.some(payment=>payment.status==='failed')));
    await page.getByRole('button',{name:'Back to home',exact:true}).click();
    await page.locator('.fp-classic-dashboard').waitFor();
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
