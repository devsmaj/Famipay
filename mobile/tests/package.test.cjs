const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(root,'www');
test('Android Firebase config covers both production and preview application IDs',()=>{
 const firebase=JSON.parse(fs.readFileSync(path.join(root,'android/app/google-services.json'),'utf8'));
 assert.equal(firebase.project_info.project_id,'project-7ad92958-9f96-47a3-8f5');
 const packages=firebase.client.map(client=>client.client_info.android_client_info.package_name);
 assert.deepEqual(packages.sort(),['com.famipay.app','com.famipay.app.preview']);
 const gradle=fs.readFileSync(path.join(root,'android/app/build.gradle'),'utf8');
 assert(gradle.includes("apply plugin: 'com.google.gms.google-services'"));
 assert(gradle.includes('Android Firebase configuration is required'));
});
test('native package retains the original FAMIPAY identity and local Capacitor app',()=>{
 const config=JSON.parse(fs.readFileSync(path.join(root,'capacitor.config.json')));
 assert.equal(config.appName,'FAMIPAY');assert.equal(config.appId,'com.famipay.app');assert.equal(config.webDir,'www');assert.equal(config.server.url,undefined);
 assert.equal(config.plugins.CapacitorHttp.enabled,true,'shared fetch calls must use the native HTTPS transport');
 assert.equal(config.plugins.FirebaseAuthentication.skipNativeAuth,false);
 assert.deepEqual(config.plugins.FirebaseAuthentication.providers,['phone']);
 assert.deepEqual(config.plugins.FirebaseMessaging.presentationOptions,['badge','sound','alert']);
});
test('native bundle exposes Firebase Authentication, secure session storage, and FCM',()=>{
 const native=fs.readFileSync(path.join(root,'src/native.js'),'utf8');
 assert(native.includes("@capacitor-firebase/authentication"));
 assert(native.includes("@capacitor-firebase/messaging"));
 assert(native.includes('FaminaNativeFirebaseAuth'));
 assert(native.includes('FaminaNativeMessaging'));
 assert(native.includes("loadScript('assets/js/config.js')"));
 assert(native.includes("loadScript('assets/vendor/supabase.js')"));
 const sdk=fs.readFileSync(path.resolve(root,'../assets/vendor/supabase.js'));
 assert(sdk.length>0,'the bundled authentication SDK must not be empty');
 assert.deepEqual(fs.readFileSync(path.join(out,'assets/vendor/supabase.js')),sdk,'Android must package the exact local SDK used during session restoration');
 const gradle=fs.readFileSync(path.join(root,'android/app/capacitor.build.gradle'),'utf8');
 assert(gradle.includes('capacitor-firebase-authentication'));
 assert(gradle.includes('capacitor-firebase-messaging'));
 const manifest=fs.readFileSync(path.join(root,'android/app/src/main/AndroidManifest.xml'),'utf8');
 assert(manifest.includes('com.google.firebase.messaging.default_notification_channel_id'));
});
test('package contains the website login, signup, verification and unchanged onboarding pages',()=>{
 for(const file of ['famipay-app.html','login.html','register.html','verify-email.html','famipay-onboarding.html'])
  assert(fs.existsSync(path.join(out,file)),file);
 const original=fs.readFileSync(path.resolve(root,'../famipay-onboarding.html'),'utf8').replace(/\r\n/g,'\n');
 const expected=original
  .replace(/    <script src="https:\/\/www\.gstatic\.com\/firebasejs\/[^"]+\/firebase-app-compat\.js"><\/script>\n/g,'')
  .replace(/    <script src="https:\/\/www\.gstatic\.com\/firebasejs\/[^"]+\/firebase-auth-compat\.js"><\/script>\n/g,'')
  .replace('    <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>\n','    <script src="assets/vendor/supabase.js"></script>\n');
 const packaged=fs.readFileSync(path.join(out,'famipay-onboarding.html'),'utf8').replace(/\r\n/g,'\n')
  .replace('    <link rel="stylesheet" href="native.css">\n','')
  .replace('    <script src="native-config.js"></script>\n','')
  .replace('    <script src="native.js"></script>\n','');
 assert.equal(packaged,expected,'onboarding page design and markup must remain unchanged');
});
test('all packaged private-page assets exist and the original role-aware controller is used',()=>{
 const app=fs.readFileSync(path.join(out,'assets/js/famipay-app.js'),'utf8');
 const shell=fs.readFileSync(path.join(out,'famipay-app.html'),'utf8');
 for(const role of ['restaurant_owner','seller','rider','admin'])assert(shell.includes(`${role}:`),role);
 for(const route of ['merchant-dashboard','catalog-management','rider-dashboard','admin-dashboard','transaction-history','wallet'])
  assert(app.includes(route),route);
 assert(shell.includes('assets/js/famipay-app.js'));
 assert(shell.includes('assets/js/platform.js'));
 assert(shell.includes('assets/js/famipay-navigation.js'));
 assert(shell.includes('assets/js/firebase-config.js'));
});
test('all packaged private and auth pages reference present assets',()=>{
 for(const file of fs.readdirSync(out).filter(f=>f.endsWith('.html'))){
  const html=fs.readFileSync(path.join(out,file),'utf8');
  for(const [,asset] of html.matchAll(/(?:src|href)="([^"#]+\.(?:js|css|svg))(?:\?[^\"]*)?"/g)){
   if(/^[a-z]+:\/\//i.test(asset)) continue;
   assert(fs.existsSync(path.join(out,asset)),file+': '+asset);
  }
 }
});
test('identity verification UI and Capacitor camera permission bridge are packaged',()=>{
 const shell=fs.readFileSync(path.join(out,'famipay-app.html'),'utf8');
 assert(shell.includes('assets/js/famipay-identity.js'));
 assert(shell.includes('assets/css/famipay-identity.css'));
 assert(fs.existsSync(path.join(out,'assets/js/famipay-identity.js')));
 assert(fs.existsSync(path.join(out,'assets/css/famipay-identity.css')));
 const controller=fs.readFileSync(path.join(out,'assets/js/famipay-app.js'),'utf8');
 assert(controller.includes('window.FaminaIdentityUI.render(root)'));
 assert(controller.includes('window.FaminaIdentityUI?.renderReview(container)'));
 const native=fs.readFileSync(path.join(out,'native.js'),'utf8');
 assert(native.includes('FaminaNativeCamera'));
 const manifest=fs.readFileSync(path.join(root,'android/app/src/main/AndroidManifest.xml'),'utf8');
 assert(manifest.includes('android.permission.CAMERA'));
});
test('Android email confirmation uses the existing FAMIPAY app-link callback',()=>{
 const auth=fs.readFileSync(path.join(out,'assets/js/firebase-auth.js'),'utf8');
 const verify=fs.readFileSync(path.join(out,'assets/js/verify-email.js'),'utf8');
 assert(auth.includes('signInWithPhoneNumber'));
 assert(verify.includes('verify-email.html'));
 const native=fs.readFileSync(path.join(out,'native.js'),'utf8');
 assert(native.includes('FaminaNativeFirebaseAuth'));
 assert(native.includes('exchangeCodeForSession(code)'));
 assert(native.includes('callback.protocol'));
 assert(native.includes('famipay:'));
 assert(native.includes('verify-email.html'));
 const navigation=fs.readFileSync(path.join(out,'assets/js/famipay-navigation.js'),'utf8');
 assert(navigation.includes('window.FaminaNativeApp'));
});
