const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
function callbackFixture(error=null){
 const calls=[],redirects=[];
 const context={URL,Capacitor:{isNativePlatform:()=>false},Browser:{close:async()=>calls.push('close')},location:{replace:value=>redirects.push(value)},window:{setTimeout,clearTimeout,Famina:{ready:Promise.resolve(),client:{auth:{exchangeCodeForSession:async code=>{calls.push(code);return{error};}}}},FaminaNotifications:{show:()=>{}}}};
 const source=fs.readFileSync(path.resolve(__dirname,'../src/native.js'),'utf8').replace(/^import .*;\r?\n/gm,'').split('async function boot()')[0];
 vm.runInNewContext(source+'\nglobalThis.callback=handleAuthCallback;',context);
 return{callback:context.callback,calls,redirects};
}
test('native email verification exchanges the Supabase code in the existing app session',async()=>{
 const f=callbackFixture();assert.equal(await f.callback('famipay://auth/login?code=confirmation-code'),true);assert.deepEqual(f.calls,['confirmation-code','close']);assert.deepEqual(f.redirects,['verify-email.html']);
});
test('native recovery preserves the website password recovery flow',async()=>{
 const f=callbackFixture();await f.callback('famipay://auth/login?code=recovery-code&recovery=1');assert.deepEqual(f.redirects,['login.html?recovery=1']);
});
test('foreign and incomplete callbacks cannot open the private dashboard',async()=>{
 const f=callbackFixture();assert.equal(await f.callback('https://example.invalid/auth/login?code=bad'),false);assert.equal(await f.callback('famipay://other/login?code=bad'),false);await assert.rejects(f.callback('famipay://auth/login'));assert.deepEqual(f.calls,[]);assert.deepEqual(f.redirects,[]);
});
test('failed code exchange never redirects into the dashboard',async()=>{
 const f=callbackFixture(Error('expired'));await assert.rejects(f.callback('famipay://auth/login?code=expired'));assert.deepEqual(f.redirects,[]);
});
test('duplicate callback delivery shares one exchange and one redirect',async()=>{
 const f=callbackFixture();
 const [first,second]=await Promise.all([
  f.callback('famipay://auth/login?code=one-time-code'),
  f.callback('famipay://auth/login?code=one-time-code'),
 ]);
	 assert.equal(first,true);assert.equal(second,true);
	 assert.deepEqual(f.calls,['one-time-code','close']);
	 assert.deepEqual(f.redirects,['verify-email.html']);
});

function resumeFixture(user, page='android-welcome.html'){
 const calls=[],redirects=[];
 const F={ready:Promise.resolve(),user,retryAuth:async()=>calls.push('retry')};
 const context={URL,Capacitor:{isNativePlatform:()=>true},App:{addListener:async()=>({remove(){}})},registerPlugin:()=>({}),Camera:{},FirebaseAuthentication:{},FirebaseMessaging:{},SplashScreen:{},createSecureAuthStorage:()=>({}),window:{Famina:F},location:{href:`https://localhost/${page}`,pathname:`/${page}`,replace:value=>redirects.push(value)},console};
 const source=fs.readFileSync(path.resolve(__dirname,'../src/native.js'),'utf8').replace(/^import .*;\r?\n/gm,'').split('async function boot()')[0];
 vm.runInNewContext(source+'\nglobalThis.resume=handleNativeResume;',context);
 return{resume:context.resume,calls,redirects};
}

test('Android resume restores a verified session and redirects away from the welcome screen',async()=>{
 const f=resumeFixture({email_verified:true,onboarding_complete:true});await f.resume();
 assert.deepEqual(f.calls,['retry']);assert.deepEqual(f.redirects,['famipay-app.html']);
});

test('Android resume sends a verified but incomplete account to onboarding',async()=>{
 const f=resumeFixture({phone_verified:true,onboarding_complete:false});await f.resume();
 assert.deepEqual(f.redirects,['famipay-onboarding.html']);
});

test('Android resume does not redirect an unverified account',async()=>{
 const f=resumeFixture({email_verified:false,phone_verified:false,onboarding_complete:true});await f.resume();
 assert.deepEqual(f.redirects,[]);
});
