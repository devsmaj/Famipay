const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = file => fs.readFileSync(path.resolve(__dirname, '../../assets/js', file), 'utf8');
const settle = async () => {for(let i=0;i<8;i++) await new Promise(resolve=>setImmediate(resolve));};
function element() {
    return {value:'', dataset:{}, hidden:false, checked:false, listeners:{},
        addEventListener(type, callback){this.listeners[type]=callback;},setAttribute(){},removeAttribute(){},focus(){}};
}
function fixture(page = 'login', verified = true) {
    const nodes = new Map(), calls = [], redirects = [];
    const get = id => {if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
    let user = null;
    const identity = {uid:'firebase-user',email:'member@example.invalid',emailVerified:verified};
    const nativeAuth = {
        getCurrentUser:async()=>({user}),
        createUserWithEmailAndPassword:async options=>{calls.push(['register',options]);user={...identity,emailVerified:false};return {user};},
        signInWithEmailAndPassword:async options=>{calls.push(['login',options]);user=identity;return {user};},
        setLanguageCode:async({languageCode})=>calls.push(['language',languageCode]),
        sendEmailVerification:async()=>calls.push(['verify']),
        getIdToken:async()=>({token:'firebase-id-token'}),
        reload:async()=>{calls.push(['reload']);user={...identity,emailVerified:true};},
        applyActionCode:async options=>calls.push(['applyActionCode',options]),
    };
    const F = {ready:Promise.resolve(),user:null,authState:'unauthenticated',
        notify:(...args)=>calls.push(['notify',...args]),t:text=>text,
        refreshUser:async session=>{calls.push(['session',session]);F.user={id:'mapped-customer',onboarding_complete:true};F.authState='authenticated';}};
    const window = {Famina:F,FaminaNativeFirebaseAuth:nativeAuth,Capacitor:{isNativePlatform:()=>true},i18n:{t:(_key,fallback)=>fallback},addEventListener(){}};
    const context = {window,location:{href:'https://localhost/'+page+'.html',pathname:'/'+page+'.html',search:'',replace:value=>redirects.push(value)},
        document:{body:{dataset:{authPage:page}},documentElement:{lang:'en'},getElementById:get,querySelectorAll:()=>[],querySelector:()=>element(),addEventListener(){}},
        sessionStorage:{setItem(){},getItem(){return null;},removeItem(){}},URL,URLSearchParams,console,
        setInterval:()=>1,clearInterval(){},setTimeout:callback=>{calls.push(['timer',callback]);},MutationObserver:class{constructor(callback){this.callback=callback;}observe(){}disconnect(){}},history:{replaceState(){}}};
    return {get,calls,redirects,nativeAuth,F,context,setUser:value=>{user=value;},identity};
}
async function submit(app) {
    app.get('auth-email').value='member@example.invalid';
    app.get('auth-password').value='secure-password';
    app.get('auth-confirm-password').value='secure-password';
    app.get('auth-terms').checked=true;
    await app.get('phone-form').listeners.submit({preventDefault(){},submitter:element()});
    await settle();
}
test('Android registration uses native Firebase and sends verification before granting dashboard access', async()=>{
    const app=fixture('register');vm.runInNewContext(source('firebase-auth.js'),app.context);await settle();await submit(app);
    assert(app.calls.some(call=>call[0]==='register'));
    assert(app.calls.some(call=>call[0]==='verify'));
    assert.deepEqual(app.redirects,['verify-email.html']);
    assert.equal(app.F.user,null);
});
test('verified Android login authorizes the real backend account before entering the dashboard',async()=>{
    const app=fixture();vm.runInNewContext(source('firebase-auth.js'),app.context);await settle();await submit(app);
    assert(app.calls.some(call=>call[0]==='session'&&call[1].access_token==='firebase-id-token'));
    assert.deepEqual(app.redirects,['famipay-app.html?login=success']);
});
test('unverified Android login remains on email verification',async()=>{
    const app=fixture('login',false);vm.runInNewContext(source('firebase-auth.js'),app.context);await settle();await submit(app);
    assert.deepEqual(app.redirects,['verify-email.html']);assert.equal(app.F.user,null);
});
test('failed Android credentials never open a private page',async()=>{
    const app=fixture();app.nativeAuth.signInWithEmailAndPassword=async()=>{throw Object.assign(Error('Invalid credential'),{code:'auth/invalid-credential'});};
    vm.runInNewContext(source('firebase-auth.js'),app.context);await settle();await submit(app);
    assert.deepEqual(app.redirects,[]);assert.equal(app.F.user,null);
});
test('Android email confirmation reloads the native session rather than requiring a separate browser session',async()=>{
    const app=fixture('verify-email',false);app.setUser(app.identity);
    vm.runInNewContext(source('verify-email.js'),app.context);await settle();
    assert(app.calls.some(call=>call[0]==='reload'));
    assert(app.calls.some(call=>call[0]==='session'));
    assert.equal(app.get('verification-continue').href,'famipay-app.html');
    assert.equal(app.get('verification-status').dataset.state,'success');
    assert.deepEqual(app.redirects,[]);
});
