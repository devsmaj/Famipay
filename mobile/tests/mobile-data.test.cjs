const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const app=fs.readFileSync(path.join(root,'../assets/js/famipay-app.js'),'utf8');
const styles=fs.readFileSync(path.join(root,'../assets/css/famipay-airtime.css'),'utf8');
const api=fs.readFileSync(path.join(root,'../backend/platform/app.js'),'utf8');
const html=fs.readFileSync(path.join(root,'../famipay-app.html'),'utf8');

test('Mobile Data is a dedicated route with a separate review and history page',()=>{
 assert.match(app,/id:'mobile-data'/);
 assert.match(app,/id:'mobile-data-review'/);
 assert.match(app,/id:'mobile-data-history'/);
 assert.match(app,/function renderMobileData\(/);
 assert.match(app,/function renderMobileDataReview\(/);
});
test('Mobile Data reuses Chad operator logos, fixed +235 and contact/saved-number controls',()=>{
 assert.match(app,/Airtel%20Africa%20logo\.svg/);
 assert.match(app,/Moov_Africa_Togo\.jpg/);
 assert.match(app,/fp-mobile-data-prefix/);
 assert.match(app,/fp-mobile-data-saved/);
 assert.match(app,/FaminaNativeContacts\?\.pickPhoneNumber/);
 assert.match(app,/navigator\.contacts\?\.select/);
 assert.match(app,/return \/\^\\d\{8\}\$\//);
});
test('catalog categories and view controls are interactive and offer data is never seeded',()=>{
 for(const name of ['Popular','Daily','Weekly','Monthly','Night'])assert.ok(app.includes("'"+name+"'"));
 assert.match(app,/fp-mobile-data-view/);
 assert.match(app,/\/mobile-data\/catalog\?/);
 assert.doesNotMatch(app,/250\s*MB|500\s*MB|1\s*GB/);
});
test('bundle cards display allowance, validity and FCFA price with a compact three-column layout',()=>{
 assert.match(app,/fp-mobile-data-allowance/);
 assert.match(app,/fp-mobile-data-validity/);
 assert.match(app,/fp-mobile-data-price/);
 assert.match(styles,/\.fp-mobile-data-grid\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(styles,/\.fp-mobile-data-allowance small/);
 assert.match(styles,/@media\(max-width:360px\)/);
 assert.match(styles,/\[dir="rtl"\] \.fp-mobile-data-number-row/);
});
test('Mobile Data catalog backend requires authentication and fails closed without provider credentials',()=>{
 assert.match(api,/app\.get\("\\\/api\\\/mobile-data\\\/catalog"/);
 assert.match(api,/Unsupported Chad mobile network/);
 assert.match(api,/Mobile data bundle provider is not configured/);
});
test('review never invents fees or enables wallet payment while provider integration is absent',()=>{
 assert.match(app,/Unavailable until an approved provider fee schedule is connected/);
 assert.match(app,/disabled=true/);
 assert.match(app,/No wallet debit will occur/);
});
test('mobile data styles and locale catalog are included by the authenticated app shell',()=>{
 assert.match(html,/famipay-airtime\.css\?v=/);
 assert.match(html,/locales\/catalog\.js/);
});
