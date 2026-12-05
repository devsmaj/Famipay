const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const root=path.resolve(__dirname,'..');
const native=fs.readFileSync(path.join(root,'src/native.js'),'utf8');
const activity=fs.readFileSync(path.join(root,'android/app/src/main/java/com/famipay/app/MainActivity.java'),'utf8');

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
