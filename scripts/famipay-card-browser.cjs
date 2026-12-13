// Local browser fixtures only; no production writes or real-money operations.
const {chromium}=require('../backend/node_modules/playwright');
const http=require('node:http');
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const CARD='card-test-1';
const server=http.createServer((req,res)=>{
  const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
  fs.readFile(file,(error,body)=>{
    if(error){res.writeHead(404).end();return;}
    res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');
    res.end(body);
  });
});
const platformFixture=`window.Famina={ready:Promise.resolve(),user:{id:'customer',name:'Browser Customer',role:'customer',onboarding_complete:true},escape:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),retryAuth:async()=>{},api:async(path,opts)=>{window.testCalls??=[];window.testCalls.push({path,opts});if(path==='/security/app-unlock')return{ok:true};if(path==='/cards')return{sandbox:true,cards:[{id:'card-test-1',network:'visa',status:'active',masked_number:'•••• •••• •••• 1234',balance_minor:0,currency:'USD'}],limits:{concurrent:5,monthly:5}};if(path==='/cards/card-test-1/transactions'){await new Promise(resolve=>window.releaseCardHistory=resolve);if(window.detailsRequestStarted&&!window.detailsResponseFinished)window.transactionResponseDuringDetails=true;return{sandbox:true,transactions:[],balance_minor:0};}if(path==='/cards/card-test-1/details'&&opts?.method==='POST'){window.detailsRequestStarted=true;await new Promise(resolve=>setTimeout(resolve,900));window.detailsResponseFinished=true;return{sandbox:true,details:{number:'4242424242424242',cvc:'123',exp_month:12,exp_year:2030,cardholder_name:'Browser Customer'}};}if(path==='/cards/card-test-1/terminate'&&opts?.method==='POST'){window.closeStatusChecks=0;return{sandbox:true,operation:{id:'op-test-1',operation:'terminate',status:'pending'},card:{status:'active'}};}if(path==='/cards/operations/op-test-1'){window.closeStatusChecks++;return{sandbox:true,operation:{id:'op-test-1',operation:'terminate',status:'pending'}};}if(path==='/wallet')return{sandbox:true,available:0};return[];},client:{auth:{signOut:async()=>({})}}};`;
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try{
    browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome',headless:true});
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(()=>localStorage.setItem('famipay-web-lock:customer',JSON.stringify({minutes:5,away:0,locked:true})));
    await page.route('**/assets/js/platform.js*',route=>route.fulfill({contentType:'text/javascript',body:platformFixture}));
    const origin='http://127.0.0.1:'+server.address().port;

    await page.goto(origin+'/famipay-app.html#my-cards');
    await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
    const webLock=page.locator('dialog').filter({hasText:'Enter your PIN to continue'});
    await webLock.waitFor({timeout:10000});
    for(const digit of '123456') await webLock.getByRole('button',{name:digit,exact:true}).click();
    await webLock.waitFor({state:'detached',timeout:5000});
    await page.getByRole('button',{name:'Card details',exact:true}).waitFor({timeout:10000});
    await page.waitForFunction(()=>typeof window.releaseCardHistory==='function',{timeout:5000});
    await page.evaluate(()=>{
      window.detailsInitialCard=document.querySelector('.fp-owned-card-rail>.fp-card-preview');
      window.cardRedrawDuringDetailsPending=false;
      new MutationObserver(()=>{
        const card=document.querySelector('.fp-owned-card-rail>.fp-card-preview');
        if(window.detailsRequestStarted&&!window.detailsResponseFinished&&card&&card!==window.detailsInitialCard)
          window.cardRedrawDuringDetailsPending=true;
      }).observe(document.body,{childList:true,subtree:true});
    });
    await page.getByRole('button',{name:'Card details',exact:true}).evaluate(button=>button.click());
    await page.locator('.fp-pin-popup input[aria-label="Six-digit payment PIN"]').fill('123456');
    await page.getByRole('button',{name:'Confirm',exact:true}).evaluate(button=>button.click());
    await page.waitForFunction(()=>window.detailsRequestStarted===true,{timeout:5000});
    await page.evaluate(()=>window.releaseCardHistory());
    await page.locator('.fp-secure-card-back').waitFor({timeout:10000});
    assert((await page.locator('.fp-secure-card-back').innerText()).includes('4242424242424242'),'secure card number must be shown after PIN verification');
    assert.equal(await page.evaluate(()=>window.transactionResponseDuringDetails),true,'card-history response should finish while issuer details are pending');
    assert.equal(await page.evaluate(()=>window.cardRedrawDuringDetailsPending),true,'a card DOM redraw must not cancel a pending details reveal');
    await page.evaluate(()=>{
      const card=document.querySelector('.fp-owned-card-rail>.fp-card-preview');
      window.detachedSensitiveBack=card.querySelector('.fp-secure-card-back');
      card.replaceWith(card.cloneNode(true));
    });
    await page.waitForFunction(()=>window.detachedSensitiveBack?.textContent===''&&!document.querySelector('.fp-secure-card-back'),{timeout:5000});
    await page.goto(origin+'/famipay-app.html#my-cards');
    await page.getByRole('button',{name:'Settings',exact:true}).waitFor({timeout:10000});

    await page.getByRole('button',{name:'Settings',exact:true}).evaluate(button=>button.click());
    await page.getByRole('button',{name:/Close virtual card/}).waitFor({timeout:5000});
    await page.getByRole('button',{name:/Close virtual card/}).evaluate(button=>button.click());
    await page.locator('.fp-card-field input').fill('123456');
    page.once('dialog',dialog=>dialog.accept());
    await page.getByRole('button',{name:'Permanently close card',exact:true}).evaluate(button=>button.click());
    await page.getByRole('button',{name:'Check provider status',exact:true}).waitFor({timeout:8000});
    assert(await page.getByRole('button',{name:'Permanently close card',exact:true}).isDisabled(),'an uncertain close must not allow a duplicate request');
    await page.getByRole('button',{name:'Check provider status',exact:true}).evaluate(button=>button.click());
    await page.waitForFunction(()=>window.testCalls.filter(call=>call.path==='/cards/card-test-1/terminate').length===1);
    assert.equal(await page.evaluate(()=>window.testCalls.filter(call=>call.path==='/cards/card-test-1/terminate').length),1,'pending closure status must not resubmit termination');
    assert.deepEqual(errors,[]);
    console.log('PASS: secure card reveal survives a card-history redraw; pending permanent closure can be checked without a duplicate termination request.');
  }finally{
    await browser?.close();
    await new Promise(resolve=>server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
