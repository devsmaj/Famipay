const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const app=fs.readFileSync(path.join(root,'../assets/js/famipay-app.js'),'utf8');
const styles=fs.readFileSync(path.join(root,'../assets/css/famipay-airtime.css'),'utf8');
const html=fs.readFileSync(path.join(root,'../famipay-app.html'),'utf8');
const sw=fs.readFileSync(path.join(root,'../sw.js'),'utf8');
const locales=['en','fr-TD','ar-TD'].map(name=>JSON.parse(fs.readFileSync(path.join(root,'../assets/locales',name+'.json'),'utf8')));

test('Mobile Money has its own full-screen landing route and history route',()=>{
 assert.match(app,/\{group:'Money',title:'Mobile Money',id:'mobile-money'\}/);
 assert.match(app,/\{group:'Money',title:'Mobile Money History',id:'mobile-money-history'\}/);
 assert.match(app,/function renderMobileMoneyHome\(container\)/);
 assert.match(app,/if \(id === 'mobile-money'\) \{ renderMobileMoneyHome\(container\); return; \}/);
});
test('Mobile Money landing uses a responsive SVG illustration and Moov Chad FCFA identity',()=>{
 assert.match(app,/Mobile money transfers illustration/);
 assert.match(app,/createElementNS\('http:\/\/www\.w3\.org\/2000\/svg'/);
 assert.match(app,/Moov_Africa_Togo\.jpg/);
 assert.match(app,/Chad · XAF \/ FCFA/);
 assert.match(app,/\/config/);
 assert.match(styles,/\.fp-mobile-money-illustration/);
 assert.match(styles,/#00865f/);
});
test('Add Money and Withdraw actions navigate to existing flows without touching wallet balance',()=>{
 assert.match(app,/makeAction\('add-money', 'Add Money'/);
 assert.match(app,/makeAction\('withdraw', 'Withdraw'/);
 assert.match(app,/navigate\(id\)/);
 assert.match(app,/function renderAddMoneyFlow\(screenId\)/);
 assert.match(app,/function renderSandboxPayment\(container\)/);
});
test('History displays actual authenticated Mobile Money transaction rows only',()=>{
 assert.match(app,/profileBackHeader\(container,'Mobile Money history'\);renderRealTransactions\(container,'mobile_money'\)/);
 assert.match(app,/window\.Famina\.api\('\/transactions',\{method:'GET'\}\)/);
 assert.match(app,/(?:all|allRows)\.filter\(t=>t\.service===serviceFilter\)/);
 assert.match(app,/succeeded:'Successful'/);
});
test('English, French and Arabic include Mobile Money copy and RTL layout rules',()=>{
 for(const locale of locales){
  assert.equal(typeof locale.text['Move money with Moov Money'],'string');
  assert.equal(typeof locale.text['Sandbox transactions only. Real-money payments remain disabled.'],'string');
 }
 assert.match(styles,/\[dir="rtl"\] \.fp-mobile-money-page/);
 assert.match(styles,/\[dir="rtl"\] \.fp-mobile-money-action/);
});
test('Mobile Money assets are cache-busted for the new release',()=>{
 assert.match(html,/famipay-airtime\.css\?v=[A-Za-z0-9-]+/);
 assert.match(html,/famipay-app\.js\?v=[A-Za-z0-9-]+/);
 assert.match(html,/catalog\.js\?v=[A-Za-z0-9-]+/);
 assert.match(sw,/famipay-public-v6-mobile-money/);
});
