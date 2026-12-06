const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.resolve(__dirname,'../..');
const app=fs.readFileSync(path.join(root,'assets/js/famipay-app.js'),'utf8');
const css=fs.readFileSync(path.join(root,'assets/css/famipay-app.css'),'utf8');
const appLock=fs.readFileSync(path.join(root,'assets/js/famipay-app-lock.js'),'utf8');
const en=JSON.parse(fs.readFileSync(path.join(root,'assets/locales/en.json'),'utf8'));
const fr=JSON.parse(fs.readFileSync(path.join(root,'assets/locales/fr-TD.json'),'utf8'));
const ar=JSON.parse(fs.readFileSync(path.join(root,'assets/locales/ar-TD.json'),'utf8'));

test('dashboard refresh failures leave the customer on the dashboard and expose an accessible retry banner',()=>{
 assert.match(app,/Unable to load account data\. Please try again\./);
 assert.match(app,/refreshBanner\.setAttribute\('role', 'status'\)/);
 assert.match(app,/refreshBanner\.setAttribute\('aria-live', 'polite'\)/);
 assert.match(app,/refreshBanner\.classList\.add\('is-visible'\)/);
 assert.match(app,/retryRefresh\.onclick = \(\) => refreshDashboardData\(\{showSpinner:true\}\)/);
 assert.match(app,/refreshDashboardData\(\{showSpinner:true\}\)/);
 assert.match(css,/\.fp-dashboard-refresh-error\.is-visible/);
 assert.match(css,/color:#1673dd/);
});

test('pull-to-refresh only runs on the top of the native dashboard and coalesces concurrent reads',()=>{
 assert.match(app,/window\.Capacitor\?\.isNativePlatform\?\.\(\)/);
 assert.match(app,/window\.scrollY > 0/);
 assert.match(app,/distance >= 64 && window\.scrollY <= 2/);
 assert.match(app,/if \(refreshInFlight\) return refreshInFlight/);
 assert.match(app,/window\.Famina\.api\('\/wallet', \{method:'GET', background:true\}\)/);
 assert.match(app,/window\.Famina\.api\('\/transactions', \{method:'GET', background:true\}\)/);
 assert.match(app,/refreshSpinner\.classList\.add\('is-visible'\)/);
 assert.match(css,/\.fp-dashboard-refresh-spinner-ring\{[^}]*#1976e8/s);
});

test('refresh status text is translated for English, French, and Arabic',()=>{
 const key='Unable to load account data. Please try again.';
 assert.equal(en.text[key],key);
 assert.equal(fr.text[key],'Impossible de charger les données du compte. Veuillez réessayer.');
 assert.equal(ar.text[key],'تعذر تحميل بيانات الحساب. يُرجى المحاولة مرة أخرى.');
 for(const locale of [en,fr,ar]) assert.ok(locale.text['Refreshing account data']);
});

test('offline dashboard refresh never accepts a payment PIN locally',()=>{
 assert.match(appLock,/Famina\.api\('\/security\/app-unlock'/);
 assert.ok(appLock.indexOf("if (verified?.ok !== true)") < appLock.indexOf('completePinUnlock()'));
 assert.doesNotMatch(appLock,/navigator\.onLine|offlinePin|cachedPin|localPinVerifier/);
});
