const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const app=fs.readFileSync(path.join(root,'../assets/js/famipay-app.js'),'utf8');
const styles=fs.readFileSync(path.join(root,'../assets/css/famipay-airtime.css'),'utf8');
const native=fs.readFileSync(path.join(root,'src/native.js'),'utf8');
const activity=fs.readFileSync(path.join(root,'android/app/src/main/java/com/famipay/app/MainActivity.java'),'utf8');
const plugin=fs.readFileSync(path.join(root,'android/app/src/main/java/com/famipay/app/FamipayContactsPlugin.java'),'utf8');
test('Airtime phone number controls stay in one fixed +235 row',()=>{
 assert.match(app,/fp-airtime-number-row/);
 assert.match(app,/element\('span','\+235','fp-airtime-country-code'\)/);
 assert.match(app,/fp-airtime-network-trigger/);
 assert.match(app,/fp-airtime-saved-trigger/);
 assert.match(app,/fp-airtime-contact-avatar/);
 assert.match(styles,/\.fp-airtime-number-row\s*\{[^}]*display:flex/s);
});
test('network picker offers Airtel Chad and Moov Africa with selected state',()=>{
 assert.match(app,/Airtel Chad/);
 assert.match(app,/Moov Africa/);
 assert.match(app,/fp-airtime-menu-option/);
 assert.match(app,/is-selected/);
});
test('registered and recent Chad numbers are selectable without persisting contact data',()=>{
 assert.match(app,/label:translateText\('Me'\)/);
 assert.match(app,/famipay-airtime-recent-numbers/);
 assert.match(app,/sessionStorage\.setItem\('famipay-airtime-recent-numbers'/);
 assert.match(app,/translateText\('Recent'\)/);
});
test('phone normalization accepts only 8-digit Chad numbers with optional +235 prefix',()=>{
 assert.match(app,/digits\.startsWith\('00235'\)/);
 assert.match(app,/digits\.startsWith\('235'\)/);
 assert.match(app,/return \/\^\\d\{8\}\$\//);
});
test('Android native contact picker is registered and returns a selected phone',()=>{
 assert.match(activity,/registerPlugin\(FamipayContactsPlugin\.class\)/);
 assert.match(native,/registerPlugin\('FamipayContacts'\)/);
 assert.match(native,/FaminaNativeContacts/);
 assert.match(plugin,/Intent\.ACTION_PICK/);
 assert.match(plugin,/ContactsContract\.CommonDataKinds\.Phone\.NUMBER/);
 assert.match(plugin,/phoneNumber/);
});
test('contact picker has compatible browser path and manual entry fallback',()=>{
 assert.match(app,/navigator\.contacts\?\.select/);
 assert.match(app,/Enter the number manually in the field/);
 assert.match(app,/phone\.focus\(\)/);
});
test('recipient selector styling supports Arabic RTL and small screens',()=>{
 assert.match(styles,/\[dir="rtl"\] \.fp-airtime-number-row/);
 assert.match(styles,/@media\(max-width:390px\)/);
 assert.match(styles,/#008a2e/);
});
