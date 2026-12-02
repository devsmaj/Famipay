'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createApp}=require('./platform/app');
const {mountVirtualCardRoutes}=require('./platform/virtual-card-routes');
const {ApiError}=require('./platform/supabase');
const USER='00000000-0000-4000-8000-000000000001';

test('virtual-card routes are mounted before not-found and stay disabled unless explicit sandbox flag is on',async()=>{
 const calls=[];
 const db={configured:true,authenticate:async token=>{if(token!=='ok')throw new ApiError(401,'Please sign in.');return{id:USER,role:'customer',onboarding_complete:true};},rows:async()=>[],rpc:async(name,args)=>{calls.push(name);return null;}};
 const app=createApp({env:{},db});mountVirtualCardRoutes(app,{env:{},db});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{
  const base=`http://127.0.0.1:${server.address().port}`;
  const unauth=await fetch(base+'/api/cards');assert.equal(unauth.status,401);
  const response=await fetch(base+'/api/cards',{headers:{Authorization:'Bearer ok'}});assert.equal(response.status,200);assert.deepEqual((await response.json()).cards,[]);
  const quote=await fetch(base+'/api/cards/quote',{method:'POST',headers:{Authorization:'Bearer ok','Content-Type':'application/json'},body:JSON.stringify({})});assert.equal(quote.status,503);
  assert.deepEqual(calls,[]);
 }finally{await new Promise(r=>server.close(r));}
});

test('financial routes reject absent provider FX configuration and never use real wallet balances',async()=>{
 const db={configured:true,authenticate:async()=>({id:USER,role:'customer',onboarding_complete:true}),rows:async()=>[],rpc:async()=>null};
 const env={MONERAILS_MODE:'test',FAMIPAY_SANDBOX_CARDS:'true',MONERAILS_API_KEY:'mr_test_12345678',SUPABASE_SERVICE_ROLE_KEY:'server-only'};
 const app=createApp({env,db});mountVirtualCardRoutes(app,{env,db,fetch:async()=>{throw new Error('should not call provider');}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{const response=await fetch(`http://127.0.0.1:${server.address().port}/api/cards/quote`,{method:'POST',headers:{Authorization:'Bearer ok','Content-Type':'application/json','Idempotency-Key':'quote-test-0001'},body:JSON.stringify({card_id:USER,direction:'fund',xaf_amount:1000})});assert.equal(response.status,503);assert.match((await response.json()).message,/verified exchange rate/);}finally{await new Promise(r=>server.close(r));}
});
