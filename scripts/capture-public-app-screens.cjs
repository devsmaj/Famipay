// Marketing screenshots: current application code, isolated empty account fixtures.
// No credentials, live accounts, payment requests or production authentication bypass.
const {chromium}=require('../backend/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
await page.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:5500/assets/')?r.continue():r.abort());
await page.route('**/__capture_document', r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="en"><head><base href="http://127.0.0.1:5500/"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body class="fp-app"><div id="app"></div></body></html>'}));
await page.goto('http://127.0.0.1:5500/__capture_document');
for(const css of ['famipay-app','famipay-airtime','famipay-bottom-nav','famipay-language-settings','famipay-identity','famipay-card','famipay-virtual-cards','famipay-receive'])await page.addStyleTag({path:path.join(root,'assets/css/'+css+'.css')});
await page.evaluate(()=>{window.FAMIPAY_AUTH_ROLE='customer';localStorage.setItem('famipay-balance-hidden:marketing-fixture:wallet','true');window.Famina={ready:Promise.resolve(),user:{id:'marketing-fixture',nickname:'FAMIPAY',name:'FAMIPAY',role:'customer'},escape:s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),api:async(path)=>path==='/wallet'?{sandbox:true,available:0}:[],client:{auth:{signOut:async()=>({})}}};window.FaminaSession={getPreference:()=> 'en',setPreference(){}};});
await page.addScriptTag({path:path.join(root,'assets/js/famipay-app.js')});
for(const [file,route] of [['home','home'],['send','send-money'],['wallet','wallet']]){await page.evaluate(r=>{location.hash=r},route);await page.waitForTimeout(850);await page.screenshot({path:path.join(root,'assets/images/famipay-current-'+file+'.png')});console.log('Captured current '+route);}
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
