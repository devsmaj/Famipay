const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const root=path.resolve(__dirname,'..');
const native=fs.readFileSync(path.join(root,'src/native.js'),'utf8');
const activity=fs.readFileSync(path.join(root,'android/app/src/main/java/com/famipay/app/MainActivity.java'),'utf8');
const session=fs.readFileSync(path.join(root,'../assets/js/session.js'),'utf8');
const build=fs.readFileSync(path.join(root,'scripts/build.cjs'),'utf8');
const appShell=fs.readFileSync(path.join(root,'../famipay-app.html'),'utf8');
const appLock=fs.readFileSync(path.join(root,'../assets/js/famipay-app-lock.js'),'utf8');
const deviceLock=fs.readFileSync(path.join(root,'android/app/src/main/java/com/famipay/app/DeviceLockController.java'),'utf8');

test('native bridge bounds readiness and callback exchange waits for the existing session',()=>{
 assert.match(native,/READY_TIMEOUT_MS\s*=\s*12000/);
 assert.match(native,/withTimeout\(\s*window\.Famina\.ready/);
 assert.match(native,/exchangeCodeForSession\(code\)/);
});

test('cold start and warm app-link delivery use both Capacitor entry points',()=>{
 assert.match(native,/App\.addListener\('appUrlOpen'/);
 assert.match(native,/App\.getLaunchUrl\(\)/);
 assert.match(activity,/protected void onNewIntent\(Intent intent\)/);
 assert.match(activity,/super\.onNewIntent\(intent\)/);
 assert.match(activity,/setIntent\(intent\)/);
});

test('returning to the foreground retries and routes an authenticated welcome session',()=>{
 assert.match(native,/App\.addListener\('appStateChange'/);
 assert.match(native,/routeAuthenticatedWelcome\(\{force: true\}\)/);
 assert.match(native,/user\.onboarding_complete \? 'famipay-app\.html' : 'famipay-onboarding\.html'/);
 assert.match(native,/welcomeRouteRun/);
});

test('cached Firebase profile is bound to its Firebase UID and sign-out clears route hints',()=>{
 const values=new Map();
 const localStorage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
 const window={dispatchEvent(){},addEventListener(){}};
 const document={cookie:'',addEventListener(){}};
 const context={window,document,localStorage,location:{href:'https://app.invalid/Famipay/famipay-app.html',pathname:'/Famipay/famipay-app.html',protocol:'https:'},
  URL,Event:class{constructor(type){this.type=type;}},setTimeout};
 vm.runInNewContext(session,context);
 window.FaminaSession.save(null,{id:'customer',email:'user@example.test'},'firebase','firebase-uid');
 assert.equal(window.FaminaSession.user().firebase_uid,'firebase-uid');
 assert.equal(window.FaminaSession.provider(),'firebase');
 values.set('famipay-resume-route','famipay-app.html#orders');
 window.FaminaSession.clear();
 assert.equal(values.has('famipay-resume-route'),false);
});

test('fresh installs keep the welcome route while cached resume is restricted to the same-origin dashboard',()=>{
 assert.match(build,/var target="android-welcome\.html"/);
 assert.ok(build.includes('localStorage.getItem("faminaAuthProvider")==="firebase"&&user&&user.onboarding_complete===true'));
 assert.match(build,/candidate\.origin===location\.origin&&candidate\.pathname===dashboard\.pathname/);
 assert.match(native,/cachedUid && cachedUid === current\.uid/);
 assert.match(native,/location\.replace\(dashboardResumeTarget\(\)\)/);
 assert.doesNotMatch(native,/Connection unavailable — Retry/);
});

test('native dashboard waits for UID validation before rendering cached customer identity',()=>{
 assert.match(appShell,/await window\.Famina\.nativeIdentityReady/);
 assert.match(appShell,/window\.Famina\.user\?\.id !== cachedUser\.id/);
 assert.match(appShell,/const renderUser = nativeFirebase \? window\.Famina\.user : cachedUser/);
 assert.match(appShell,/startNativeRecovery\(\)/);
 assert.match(appShell,/retry\.hidden = true/);
});

test('fingerprint and PIN unlock remain protected by native authentication and server-side PIN verification',()=>{
 assert.match(deviceLock,/new BiometricPrompt\(/);
 assert.match(deviceLock,/completeAuthentication\(call, enable, delay\)/);
 assert.match(appLock,/window\.Famina\.api\('\/security\/app-unlock'/);
 assert.ok(appLock.indexOf('if (verified?.ok !== true)') < appLock.indexOf('completePinUnlock()'));
});

test('Android authentication pages use local Supabase assets and do not block on Firebase web CDNs',()=>{
 assert.match(build,/firebase-app-compat\\\.js/);
 assert.match(build,/firebase-auth-compat\\\.js/);
 assert.match(build,/assets\/vendor\/supabase\.js/);
});
