'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const path=require('node:path');
const {PGlite}=require('@electric-sql/pglite');
const {createApp}=require('./platform/app');
const {mountVirtualCardRoutes,withdrawalFitsMinimum,cardOperationFailureCode}=require('./platform/virtual-card-routes');
const {ApiError}=require('./platform/supabase');
const crypto=require('node:crypto');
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
 const env={MONERAILS_MODE:'test',FAMIPAY_SANDBOX_CARDS:'true',MONERAILS_API_KEY:'mr_test_12345678',SUPABASE_SERVICE_ROLE_KEY:'server-only',FAMIPAY_CARD_FX_FEE_BPS:'100',FAMIPAY_CARD_PROVIDER_FUND_FEE_CENTS:'50',FAMIPAY_CARD_PROVIDER_WITHDRAW_FEE_CENTS:'50'};
 const app=createApp({env,db});mountVirtualCardRoutes(app,{env,db,fetch:async()=>{throw new Error('should not call provider');}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{const response=await fetch(`http://127.0.0.1:${server.address().port}/api/cards/quote`,{method:'POST',headers:{Authorization:'Bearer ok','Content-Type':'application/json','Idempotency-Key':'quote-test-0001'},body:JSON.stringify({card_id:USER,direction:'fund',xaf_amount:1000})});assert.equal(response.status,503);assert.match((await response.json()).message,/Verified exchange rate/);}finally{await new Promise(r=>server.close(r));}
});

test('signed Monerails card webhooks bypass customer auth and invalid signatures are rejected',async()=>{
 const secret='whsec_'+('a'.repeat(32)),calls=[];
 const env={MONERAILS_MODE:'test',FAMIPAY_SANDBOX_CARDS:'true',MONERAILS_API_KEY:'mr_test_12345678',MONERAILS_WEBHOOK_SECRET:secret,SUPABASE_SERVICE_ROLE_KEY:'server-only'};
 const db={configured:true,authenticate:async()=>{throw new Error('customer auth must not run for webhooks');},rows:async()=>[],rpc:async(name,args)=>{calls.push(name);if(name==='famipay_card_record_webhook')return{processing_status:'received',attempt_count:0};return null;},call:async()=>[]};
 const app=createApp({env,db});mountVirtualCardRoutes(app,{env,db,fetch:async()=>{throw new Error('unmatched card must not call Monerails');}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{
  const url=`http://127.0.0.1:${server.address().port}/api/cards/webhook`;
  const event={id:'00000000-0000-4000-8000-000000000010',object:'event',livemode:false,type:'card.frozen',data:{object:{object:'card',id:'00000000-0000-4000-8000-000000000011'}}};
  const body=JSON.stringify(event),timestamp=String(Math.floor(Date.now()/1000));
  const digest=crypto.createHmac('sha256',secret).update(timestamp+'.').update(body).digest('hex');
  const headers={'Content-Type':'application/json','Monerail-Event-Id':event.id,'Monerail-Event-Type':event.type,'Monerail-Signature':`t=${timestamp},v1=${digest}`};
  const valid=await fetch(url,{method:'POST',headers,body});assert.equal(valid.status,200);assert.deepEqual(await valid.json(),{received:true,sandbox:true});assert.ok(calls.includes('famipay_card_record_webhook'));
  const invalid=await fetch(url,{method:'POST',headers:{...headers,'Monerail-Signature':`t=${timestamp},v1=${'0'.repeat(64)}`},body});assert.equal(invalid.status,400);
 }finally{await new Promise(r=>server.close(r));}
});

test('secure card details require the authenticated owner and a valid payment PIN',async()=>{
 const CARD='00000000-0000-4000-8000-000000000021',HOLDER='00000000-0000-4000-8000-000000000022';
 const pepper='test-only-pepper-value-that-is-at-least-thirty-two-bytes';
 const salt=Buffer.alloc(16,7),derived=crypto.scryptSync(crypto.createHmac('sha256',pepper).update('123456').digest(),salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024});
 let detailsRequests=0;
 const env={MONERAILS_MODE:'test',FAMIPAY_SANDBOX_CARDS:'true',MONERAILS_API_KEY:'mr_test_12345678',SUPABASE_SERVICE_ROLE_KEY:'server-only',FAMINA_PIN_PEPPER:pepper};
 const db={configured:true,authenticate:async()=>({id:USER,role:'customer'}),rows:async(table)=>table==='famipay_cards'?[{id:CARD,customer_id:USER,cardholder_id:HOLDER,provider_card_id:'00000000-0000-4000-8000-000000000023',network:'visa',status:'active',masked_number:'•••• •••• •••• 1234',balance_minor:2500,currency:'USD'}]:[{id:HOLDER,customer_id:USER,provider_cardholder_id:'00000000-0000-4000-8000-000000000024'}],rpc:async(name)=>name==='famipay_pin_attempt'?{allowed:true,pin_hash:derived.toString('hex'),pin_salt:salt.toString('hex')}:{id:CARD},call:async()=>[]};
 const fetcher=async(url)=>{
  if(url.endsWith('/details')){detailsRequests++;return{ok:true,status:200,json:async()=>({object:'card_details',livemode:false,card:'00000000-0000-4000-8000-000000000023',number:'4242424242424242',cvc:'123',exp_month:12,exp_year:new Date().getUTCFullYear()+1,cardholder_name:'Test Customer'})};}
  return{ok:true,status:200,json:async()=>({object:'card',livemode:false,id:'00000000-0000-4000-8000-000000000023',cardholder:'00000000-0000-4000-8000-000000000024',type:'customer',currency:'USD',status:'active',network:'visa',balance:2500,last4:'1234'})};
 };
 const app=createApp({env,db});mountVirtualCardRoutes(app,{env,db,fetch:fetcher});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{
  const url=`http://127.0.0.1:${server.address().port}/api/cards/${CARD}/details`;
  const request=pin=>fetch(url,{method:'POST',headers:{Authorization:'Bearer customer','Content-Type':'application/json'},body:JSON.stringify({payment_pin:pin})});
  const denied=await request('000000');assert.equal(denied.status,403);assert.equal(detailsRequests,0);
  const allowed=await request('123456');assert.equal(allowed.status,200);assert.equal(allowed.headers.get('cache-control'),'no-store, private');const body=await allowed.json();assert.equal(body.sandbox,true);assert.equal(body.details.number,'4242424242424242');assert.equal(detailsRequests,1);
 }finally{await new Promise(r=>server.close(r));}
});

test('permanent card closure resumes an existing pending lifecycle operation instead of creating a conflicting request',async()=>{
 const CARD='00000000-0000-4000-8000-000000000031',HOLDER='00000000-0000-4000-8000-000000000032',OP='00000000-0000-4000-8000-000000000033';
 const pepper='test-only-pepper-value-that-is-at-least-thirty-two-bytes';
 const salt=Buffer.alloc(16,9),derived=crypto.scryptSync(crypto.createHmac('sha256',pepper).update('123456').digest(),salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024});
 let providerCalls=0,operationWrites=0;
 const env={MONERAILS_MODE:'test',FAMIPAY_SANDBOX_CARDS:'true',MONERAILS_API_KEY:'mr_test_12345678',SUPABASE_SERVICE_ROLE_KEY:'server-only',FAMINA_PIN_PEPPER:pepper};
 const pending={id:OP,operation:'terminate',status:'pending',card_id:CARD,idempotency_key:'close-old-0001',created_at:new Date().toISOString()};
 const db={configured:true,authenticate:async()=>({id:USER,role:'customer'}),rows:async(table)=>{
  if(table==='famipay_cards')return[{id:CARD,customer_id:USER,cardholder_id:HOLDER,provider_card_id:'00000000-0000-4000-8000-000000000034',network:'visa',status:'active',masked_number:'•••• •••• •••• 1234',balance_minor:0,currency:'USD'}];
  if(table==='famipay_cardholders')return[{id:HOLDER,customer_id:USER,provider_cardholder_id:'00000000-0000-4000-8000-000000000035'}];
  if(table==='famipay_card_operations')return[pending];
  return[];
 },rpc:async(name)=>{if(name==='famipay_pin_attempt')return{allowed:true,pin_hash:derived.toString('hex'),pin_salt:salt.toString('hex')};if(name==='famipay_card_record_operation')operationWrites++;return null;},call:async()=>[]};
 const app=createApp({env,db});mountVirtualCardRoutes(app,{env,db,fetch:async()=>{providerCalls++;throw new Error('a pending operation must be reconciled before another provider request');}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{
  const response=await fetch(`http://127.0.0.1:${server.address().port}/api/cards/${CARD}/terminate`,{method:'POST',headers:{Authorization:'Bearer customer','Content-Type':'application/json','Idempotency-Key':'close-new-0001'},body:JSON.stringify({payment_pin:'123456'})});
  assert.equal(response.status,202);assert.equal(response.headers.get('cache-control'),'no-store');const body=await response.json();assert.equal(body.sandbox,true);assert.equal(body.operation.id,OP);assert.equal(body.operation.operation,'terminate');assert.equal(body.operation.status,'pending');assert.equal(providerCalls,0);assert.equal(operationWrites,0);
 }finally{await new Promise(r=>server.close(r));}
});

test('permanent card closure trusts the issuer zero balance when the local card balance is stale',async()=>{
 const CARD='00000000-0000-4000-8000-000000000041',HOLDER='00000000-0000-4000-8000-000000000042',PROVIDER='00000000-0000-4000-8000-000000000043',OP='00000000-0000-4000-8000-000000000044';
 const pepper='test-only-pepper-value-that-is-at-least-thirty-two-bytes';
 const salt=Buffer.alloc(16,10),derived=crypto.scryptSync(crypto.createHmac('sha256',pepper).update('123456').digest(),salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024});
 let operationWrites=0,storedBalance=null;
 const env={MONERAILS_MODE:'test',FAMIPAY_SANDBOX_CARDS:'true',MONERAILS_API_KEY:'mr_test_12345678',SUPABASE_SERVICE_ROLE_KEY:'server-only',FAMINA_PIN_PEPPER:pepper};
 const db={configured:true,authenticate:async()=>({id:USER,role:'customer'}),rows:async(table)=>{
  if(table==='famipay_cards')return[{id:CARD,customer_id:USER,cardholder_id:HOLDER,provider_card_id:PROVIDER,network:'visa',status:'active',masked_number:'•••• •••• •••• 1234',balance_minor:2500,currency:'USD'}];
  if(table==='famipay_cardholders')return[{id:HOLDER,customer_id:USER,provider_cardholder_id:'00000000-0000-4000-8000-000000000045'}];
  return[];
 },rpc:async(name,args)=>{
  if(name==='famipay_pin_attempt')return{allowed:true,pin_hash:derived.toString('hex'),pin_salt:salt.toString('hex')};
  if(name==='famipay_card_record_operation'){operationWrites++;return{id:OP,operation:'terminate',status:operationWrites===1?'pending':'successful',card_id:CARD,idempotency_key:'close-stale-0001'};}
  if(name==='famipay_card_store_card'){storedBalance=args.p_balance;return{id:CARD,status:'terminated',balance_minor:0};}
  return null;
 },call:async()=>[]};
 const providerCard={object:'card',livemode:false,id:PROVIDER,cardholder:'00000000-0000-4000-8000-000000000045',type:'customer',currency:'USD',status:'active',network:'visa',balance:0,last4:'1234'};
 const terminated={...providerCard,status:'terminated'};
 const app=createApp({env,db});mountVirtualCardRoutes(app,{env,db,fetch:async(url)=>({ok:true,status:200,json:async()=>url.endsWith('/terminate')?terminated:providerCard})});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{
  const response=await fetch(`http://127.0.0.1:${server.address().port}/api/cards/${CARD}/terminate`,{method:'POST',headers:{Authorization:'Bearer customer','Content-Type':'application/json','Idempotency-Key':'close-stale-0001'},body:JSON.stringify({payment_pin:'123456'})});
  assert.equal(response.status,200);const body=await response.json();assert.equal(body.card.status,'terminated');assert.equal(storedBalance,0);assert.equal(operationWrites,2);
 }finally{await new Promise(r=>server.close(r));}
});

test('virtual-card mask migration accepts the issuer mask while rejecting unmasked card numbers',async()=>{
 const database=new PGlite();
 try{
  await database.exec('create table public.famipay_cards(masked_number text);');
  const migration=await readFile(path.join(__dirname,'../supabase/migrations/202612040001_virtual_card_mask_format.sql'),'utf8');
  await database.exec(migration);
  await database.query('insert into public.famipay_cards(masked_number) values ($1)', ['•••• •••• •••• 1234']);
  await database.query('insert into public.famipay_cards(masked_number) values ($1)', ['**** **** **** 1234']);
  await assert.rejects(database.query('insert into public.famipay_cards(masked_number) values ($1)', ['4242424242424242']));
 }finally{await database.close();}
});

test('withdrawal minimum guard enforces a $1 remaining card balance and preserves known provider failure codes',()=>{
 assert.equal(withdrawalFitsMinimum(1100,1000),true);
 assert.equal(withdrawalFitsMinimum(1099,1000),false);
 assert.equal(withdrawalFitsMinimum(99,1),false);
 assert.equal(withdrawalFitsMinimum(1000,0),false);
 assert.equal(cardOperationFailureCode({code:'issuer_card_minimum_balance'}),'card_minimum_balance');
 assert.equal(cardOperationFailureCode({code:'issuer_test_limit_reached'}),'test_limit_reached');
 assert.equal(cardOperationFailureCode({code:'issuer_unrecognized_code'}),'provider_rejected');
});

test('withdrawal quote is rejected against live issuer balance before any withdrawal request',async()=>{
 const CARD='00000000-0000-4000-8000-000000000051';
 const PROVIDER='00000000-0000-4000-8000-000000000052';
 const PROVIDER_HOLDER='00000000-0000-4000-8000-000000000053';
 const QUOTE='00000000-0000-4000-8000-000000000054';
 const env={MONERAILS_MODE:'test',FAMIPAY_SANDBOX_CARDS:'true',MONERAILS_API_KEY:'mr_test_12345678',SUPABASE_SERVICE_ROLE_KEY:'server-only',FAMIPAY_CARD_FX_FEE_BPS:'100',FAMIPAY_CARD_PROVIDER_FUND_FEE_CENTS:'50',FAMIPAY_CARD_PROVIDER_WITHDRAW_FEE_CENTS:'50',FAMIPAY_CARD_RATE_XAF_NUMERATOR:'655957000',FAMIPAY_CARD_RATE_USD_DENOMINATOR:'1000000',FAMIPAY_CARD_RATE_SOURCE:'test-verified-rate',FAMIPAY_CARD_RATE_VERIFIED_AT:new Date(Date.now()-60000).toISOString()};
 const calls=[],providerPaths=[];
 const card={id:CARD,customer_id:USER,cardholder_id:PROVIDER_HOLDER,provider_card_id:PROVIDER,status:'active',network:'visa',masked_number:'•••• •••• •••• 1234',balance_minor:10000,currency:'USD'};
 const db={configured:true,authenticate:async()=>({id:USER,role:'customer'}),rows:async table=>table==='famipay_cards'?[card]:[],rpc:async name=>{calls.push(name);if(name==='famipay_identity_status')return'verified';if(name==='famipay_card_create_fx_quote')return{id:QUOTE,usd_cents:9901,wallet_credit_xaf:64000,xaf_amount:65000};return null;}};
 const providerCard={object:'card',livemode:false,id:PROVIDER,cardholder:PROVIDER_HOLDER,type:'customer',currency:'USD',status:'active',network:'visa',balance:10000,last4:'1234'};
 const app=createApp({env,db});
 mountVirtualCardRoutes(app,{env,db,fetch:async url=>{providerPaths.push(new URL(url).pathname);return{ok:true,status:200,json:async()=>providerCard};}});
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 try{
  const response=await fetch(`http://127.0.0.1:${server.address().port}/api/cards/quote`,{method:'POST',headers:{Authorization:'Bearer customer','Content-Type':'application/json','Idempotency-Key':'withdraw-quote-0001'},body:JSON.stringify({card_id:CARD,direction:'withdraw',xaf_amount:65000})});
  assert.equal(response.status,400);const error=await response.json();assert.equal(error.code,'card_minimum_balance');assert.match(error.message,/At least \$1 must remain/);
  assert.deepEqual(providerPaths,[`/v1/cards/${PROVIDER}`]);
  assert.equal(calls.includes('famipay_card_create_fx_quote'),true);
 }finally{await new Promise(r=>server.close(r));}
});
