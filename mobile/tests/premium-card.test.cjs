const test=require('node:test'),assert=require('node:assert/strict');
const card=require('../../assets/js/famipay-card.js');
function client(id='alice',fail=false){
 const users={alice:{id:'alice',user_metadata:{nickname:'Alice'}},bob:{id:'bob',user_metadata:{nickname:'Bob'}}};
 let active=id,calls=0;
 return {users,get calls(){return calls;},switchTo(value){active=value;},auth:{
  getUser:async()=>({data:{user:users[active]},error:null}),
  updateUser:async({data})=>{calls++;if(fail)return{error:new Error('offline')};users[active].user_metadata={...users[active].user_metadata,...data};return{data:{user:users[active]},error:null};}
 }};
}
<<<<<<< HEAD
test('all 26 designs normalize; invalid or executable colors are rejected',()=>{
=======
test('all twenty-six designs normalize; invalid or executable colors are rejected',()=>{
>>>>>>> d96443a (Keep premium card defaults stable with expanded gallery)
 assert.equal(card.designs.length,26);assert.equal(new Set(card.designs.map(d=>d.id)).size,26);
 for(const design of card.designs)assert.equal(card.normalize({design:design.id}).color,design.color);
 assert.equal(card.normalize({design:'custom',color:'#AbC123'}).color,'#abc123');
 assert.equal(card.normalize({design:'custom',color:'url(javascript:alert(1))'}).design,'emerald');
 assert.equal(card.normalize({design:'unknown'}).design,'emerald');
});
test('automatic text contrast meets WCAG AA for all palette and sampled custom colors',()=>{
 for(let n=0;n<0xffffff;n+=19139){
  const color='#'+n.toString(16).padStart(6,'0');
  const rgb=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  const l=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  assert((card.foreground(color)==='#ffffff'?1.05/(l+.05):(l+.05)/.05)>=4.5,color);
 }
});
test('preference save is account-specific, confirmed by server readback, and preserves unrelated metadata',async()=>{
 const c=client();await card.savePreference(c,'alice',{design:'rose'});
 assert.equal(c.users.alice.user_metadata.famipay_card_appearance.design,'rose');
 assert.equal(c.users.alice.user_metadata.nickname,'Alice');assert.equal(c.users.bob.user_metadata.famipay_card_appearance,undefined);
 c.switchTo('bob');await assert.rejects(card.savePreference(c,'alice',{design:'gold'}),/session changed/);assert.equal(c.calls,1);
 await card.savePreference(c,'bob',{design:'midnight'});assert.equal(c.users.bob.user_metadata.famipay_card_appearance.design,'midnight');
});
test('signed-out, failed and unconfirmed saves never report success',async()=>{
 await assert.rejects(card.savePreference(null,'alice',{}),/Sign in/);
 await assert.rejects(card.savePreference(client('alice',true),'alice',{}),/offline/);
 const c=client();c.auth.updateUser=async()=>({data:{user:c.users.alice},error:null});
 await assert.rejects(card.savePreference(c,'alice',{design:'gold'}),/could not be confirmed/);
});
test('Android bundle contains the shared premium component, official logo and transparent optimized artwork',async()=>{
 const fs=require('node:fs'),path=require('node:path'),sharp=require('../node_modules/sharp');
 const root=path.resolve(__dirname,'../www');
 for(const asset of ['assets/js/famipay-card.js','assets/css/famipay-card.css','assets/branding/famipay-logo-white.svg'])
  assert.deepEqual(fs.readFileSync(path.join(root,asset)),fs.readFileSync(path.resolve(__dirname,'../..',asset)));
 for(const name of ['wallet','money','card','phone']){
  const asset='assets/illustrations/onboarding/'+name+'.webp',file=path.join(root,asset);
  const metadata=await sharp(file).metadata();assert(metadata.hasAlpha);assert(metadata.width<=720);assert(fs.statSync(file).size<250000);
  assert.deepEqual(fs.readFileSync(file),fs.readFileSync(path.resolve(__dirname,'../..',asset)));
 }
});
