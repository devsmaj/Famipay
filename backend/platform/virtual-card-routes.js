'use strict';
const express = require('express');
const crypto = require('node:crypto');
const { ApiError } = require('./supabase');
const { authenticateFirebase } = require('./firebase-auth');
const { createMonerailsCardsAdapter } = require('./monerails-cards');

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mountVirtualCardRoutes(app,{env=process.env,db,fetch=globalThis.fetch}={}){
  const router=express.Router();
  const cards=createMonerailsCardsAdapter({env,request:fetch});
  const sandbox=env.MONERAILS_MODE==='test'&&env.FAMIPAY_SANDBOX_CARDS==='true'&&cards.enabled;

  async function authenticate(req,res,next){
    try{
      const match=/^Bearer (\S+)$/.exec(req.headers.authorization||'');
      if(!match) throw new ApiError(401,'Please sign in.');
      if(env.FIREBASE_SERVICE_ACCOUNT_JSON||env.FIREBASE_USE_APPLICATION_DEFAULT==='true'||env.GOOGLE_APPLICATION_CREDENTIALS){
        const auth=await authenticateFirebase(match[1],{env,db}); req.user=auth.profile; req.supabaseToken=auth.supabaseToken;
      } else {
        req.user=await db.authenticate(match[1]); req.supabaseToken=match[1];
      }
      next();
    }catch(e){next(e);}
  }
  const customer=(req,res,next)=>req.user?.role==='customer'?next():next(new ApiError(403,'Access denied.'));
  const run=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);

  router.use(authenticate,customer);
  router.get('/',run(async(req,res)=>{
    const rows=await db.rows('famipay_cards','select=id,customer_id,cardholder_id,provider_card_id,network,status,masked_number,balance_minor,currency,created_at&customer_id=eq.'+encodeURIComponent(req.user.id)+'&order=created_at.desc&limit=100',null,true);
    res.set('Cache-Control','no-store').json({cards:Array.isArray(rows)?rows:[],sandbox});
  }));

  router.get('/cardholder',run(async(req,res)=>{
    const rows=await db.rows('famipay_cardholders','select=id,customer_id,provider_cardholder_id,status,provider_status,identity_consent_at,created_at&customer_id=eq.'+encodeURIComponent(req.user.id)+'&limit=1',null,true);
    if(!rows?.[0]) return res.set('Cache-Control','no-store').json({cardholder:null,status:'not_created',sandbox});
    const row=rows[0];
    let synchronized=row;
    if(cards.enabled&&UUID.test(row.provider_cardholder_id)){
      try{const provider=await cards.getCardholder(row.provider_cardholder_id); synchronized={...row,status:provider.status,provider_status:provider.status}; await db.rpc('famipay_card_store_cardholder',{p_customer:req.user.id,p_provider:provider.id,p_status:provider.status,p_provider_status:provider.status,p_consent_at:row.identity_consent_at,p_consent_reference:null,p_metadata:{}},null,true);}catch(e){if(e.status!==503)throw e;}
    }
    res.set('Cache-Control','no-store').json({cardholder:synchronized,sandbox});
  }));

  router.post('/cardholder',run(async(req,res)=>{
    if(!sandbox) throw new ApiError(503,'Virtual card sandbox is not enabled.');
    if(req.user.identity_verified!==true) throw new ApiError(403,'Identity verification is required before a cardholder can be created.');
    const existing=await db.rows('famipay_cardholders','select=id,customer_id,provider_cardholder_id,status,provider_status,identity_consent_at&customer_id=eq.'+encodeURIComponent(req.user.id)+'&limit=1',null,true);
    if(existing?.[0]) return res.status(200).set('Cache-Control','no-store').json({cardholder:existing[0],sandbox,duplicate:false});
    const b=req.body||{};
    if(b.identity_consent!==true) throw new ApiError(400,'Consent is required to submit identity information.');
    const first=typeof b.first_name==='string'?b.first_name.trim():typeof req.user.first_name==='string'?req.user.first_name.trim:'';
    const last=typeof b.last_name==='string'?b.last_name.trim():typeof req.user.last_name==='string'?req.user.last_name.trim:'';
    const email=typeof b.email==='string'?b.email.trim():typeof req.user.email==='string'?req.user.email.trim:'';
    const phone=typeof b.phone==='string'?b.phone.trim():typeof req.user.phone==='string'?req.user.phone.trim:'';
    if(!first||!last||!email||!phone) throw new ApiError(400,'Missing required cardholder identity information.');
    const key=req.get('Idempotency-Key');
    if(typeof key!=='string'||!/^[A-Za-z0-9._:-]{8,255}$/.test(key)) throw new ApiError(400,'A unique cardholder request key is required.');
    const holder=await cards.createCardholder({first_name:first,last_name:last,email,phone,country:'TD',date_of_birth:b.date_of_birth,address:b.address||{}},key);
    const stored=await db.rpc('famipay_card_store_cardholder',{p_customer:req.user.id,p_provider:holder.id,p_status:holder.status,p_provider_status:holder.status,p_consent_at:new Date().toISOString(),p_consent_reference:key,p_metadata:{}},null,true);
    res.status(201).set('Cache-Control','no-store').json({cardholder:stored,sandbox,duplicate:false});
  }));

  router.post('/cardholder/verification',run(async(req,res)=>{
    if(!sandbox) throw new ApiError(503,'Virtual card sandbox is not enabled.');
    const rows=await db.rows('famipay_cardholders','select=id,customer_id,provider_cardholder_id,status&customer_id=eq.'+encodeURIComponent(req.user.id)+'&limit=1',null,true);
    if(!rows?.[0]) throw new ApiError(404,'Create a cardholder before submitting verification.');
    const key=req.get('Idempotency-Key'); if(typeof key!=='string'||!/^[A-Za-z0-9._:-]{8,255}$/.test(key)) throw new ApiError(400,'A unique verification request key is required.');
    const holder=await cards.verifyCardholder(rows[0].provider_cardholder_id,req.body||{},key);
    const stored=await db.rpc('famipay_card_store_cardholder',{p_customer:req.user.id,p_provider:holder.id,p_status:holder.status,p_provider_status:holder.status,p_consent_at:rows[0].identity_consent_at,p_consent_reference:key,p_metadata:{}},null,true);
    res.status(202).set('Cache-Control','no-store').json({cardholder:stored,sandbox});
  }));

  router.post('/',run(async(req,res)=>{
    if(!sandbox) throw new ApiError(503,'Virtual card sandbox is not enabled.');
    const b=req.body||{}; if(!['visa','mastercard'].includes(b.network)) throw new ApiError(400,'Choose Visa or Mastercard.');
    const hrows=await db.rows('famipay_cardholders','select=id,customer_id,provider_cardholder_id,status&customer_id=eq.'+encodeURIComponent(req.user.id)+'&limit=1',null,true);
    if(!hrows?.[0]) throw new ApiError(409,'Create a verified cardholder first.');
    if(hrows[0].status!=='verified') throw new ApiError(409,'Cardholder verification must be approved first.');
    const cents=Number.isSafeInteger(b.initial_deposit_cents)?b.initial_deposit_cents:0;
    if(cents<100) throw new ApiError(400,'Minimum initial card load is 100 cents (USD 1).');
    const key=req.get('Idempotency-Key'); if(typeof key!=='string'||!/^[A-Za-z0-9._:-]{8,255}$/.test(key)) throw new ApiError(400,'A unique card issuance key is required.');
    const card=await cards.issueCard({cardholder:hrows[0].provider_cardholder_id,network:b.network,initialDebitCents:cents},key);
    const stored=await db.rpc('famipay_card_store_card',{p_customer:req.user.id,p_cardholder:hrows[0].id,p_provider_card:card.id,p_network:card.network,p_status:card.status,p_masked:card.last4?'•••• •••• •••• '+card.last4:null,p_balance:card.balance,p_payload:{provider_pending:card.pending}},null,true);
    await db.rpc('famipay_card_record_operation',{p_customer:req.user.id,p_card:stored.id,p_operation:'create',p_idempotency:key,p_provider:card.id,p_status:card.pending?'pending':'successful',p_amount:cents,p_currency:'USD',p_payload:{}},null,true);
    res.status(card.pending?202:201).set('Cache-Control','no-store').json({card:stored,provider_status:card.status,balance:card.balance,currency:'USD',sandbox});
  }));

  async function ownedCard(req,res,action){
    const id=req.params.id;if(!UUID.test(id||''))throw new ApiError(400,'Invalid card identifier.');
    const rows=await db.rows('famipay_cards','select=id,customer_id,provider_card_id,status,balance_minor,currency,network&id=eq.'+id+'&customer_id=eq.'+encodeURIComponent(req.user.id)+'&limit=1',null,true);
    if(!rows?.[0])throw new ApiError(404,'Card was not found.');
    return rows[0];
  }

  router.get('/:id',run(async(req,res)=>{const card=await ownedCard(req,res);let provider=card;try{provider=await cards.getCard(card.provider_card_id);await db.rpc('famipay_card_store_card',{p_customer:req.user.id,p_cardholder:(await db.rows('famipay_cardholders','select=id&customer_id=eq.'+encodeURIComponent(req.user.id)+'&limit=1',null,true))[0].id,p_provider_card:provider.id,p_network:provider.network,p_status:provider.status,p_masked:provider.last4?'•••• •••• •••• '+provider.last4:null,p_balance:provider.balance,p_payload:{}},null,true);}catch(e){if(e.status!==503)throw e;}res.set('Cache-Control','no-store').json({card:{...card,status:provider.status,balance_minor:provider.balance,currency:'USD'},sandbox});}));

  for(const [name,method] of [['freeze','freeze'],['unfreeze','unfreeze'],['terminate','terminate']]){
    router.post('/:id/'+name,run(async(req,res)=>{
      const card=await ownedCard(req,res);const key=req.get('Idempotency-Key');if(typeof key!=='string'||!/^[A-Za-z0-9._:-]{8,255}$/.test(key))throw new ApiError(400,'A unique '+name+' request key is required.');
      const provider=method==='freeze'?await cards.freeze(card.provider_card_id,key):method==='unfreeze'?await cards.unfreeze(card.provider_card_id,key):await cards.freeze(card.provider_card_id,key);
      const status=method==='terminate'?'terminated':provider.status;
      await db.rpc('famipay_card_store_card',{p_customer:req.user.id,p_cardholder:(await db.rows('famipay_cardholders','select=id&customer_id=eq.'+encodeURIComponent(req.user.id)+'&limit=1',null,true))[0].id,p_provider_card:provider.id,p_network:provider.network,p_status:status,p_masked:provider.last4?'•••• •••• •••• '+provider.last4:null,p_balance:provider.balance,p_payload:{}},null,true);
      await db.rpc('famipay_card_record_operation',{p_customer:req.user.id,p_card:card.id,p_operation:method==='freeze'||method==='unfreeze'?method:'terminate',p_idempotency:key,p_provider:provider.id,p_status:provider.pending?'pending':'successful',p_amount:null,p_currency:'USD',p_payload:{}},null,true);
      res.set('Cache-Control','no-store').json({card:{...card,status},sandbox});
    }));
  }

  router.post('/:id/fund',run(async(req,res)=>{
    const card=await ownedCard(req,res);const cents=Number(req.body?.usd_cents);if(!Number.isSafeInteger(cents)||cents<1)throw new ApiError(400,'Enter a valid USD cent amount.');const key=req.get('Idempotency-Key');if(typeof key!=='string'||!/^[A-Za-z0-9._:-]{8,255}$/.test(key))throw new ApiError(400,'A unique funding key is required.');
    const provider=await cards.fund(card.provider_card_id,cents,key);await db.rpc('famipay_card_record_operation',{p_customer:req.user.id,p_card:card.id,p_operation:'fund',p_idempotency:key,p_provider:provider.id,p_status:provider.pending?'pending':'successful',p_amount:cents,p_currency:'USD',p_payload:{}},null,true);res.set('Cache-Control','no-store').json({card:{...card,balance_minor:provider.balance,status:provider.status},sandbox});
  }));

  router.post('/:id/withdraw',run(async(req,res)=>{
    const card=await ownedCard(req,res);const cents=Number(req.body?.usd_cents);if(!Number.isSafeInteger(cents)||cents<1)throw new ApiError(400,'Enter a valid USD cent amount.');if(cents>card.balance_minor)throw new ApiError(409,'Insufficient virtual card balance.');const key=req.get('Idempotency-Key');if(typeof key!=='string'||!/^[A-Za-z0-9._:-]{8,255}$/.test(key))throw new ApiError(400,'A unique withdrawal key is required.');
    const provider=await cards.withdraw(card.provider_card_id,cents,key);await db.rpc('famipay_card_record_operation',{p_customer:req.user.id,p_card:card.id,p_operation:'withdraw',p_idempotency:key,p_provider:provider.id,p_status:provider.pending?'pending':'successful',p_amount:cents,p_currency:'USD',p_payload:{}},null,true);res.set('Cache-Control','no-store').json({card:{...card,balance_minor:provider.balance,status:provider.status},sandbox});
  }));

  router.get('/:id/transactions',run(async(req,res)=>{const card=await ownedCard(req,res);const rows=await db.rows('famipay_card_transactions','select=id,provider_transaction_id,transaction_type,status,amount_minor,currency,merchant_name,reference,occurred_at&card_id=eq.'+card.id+'&customer_id=eq.'+encodeURIComponent(req.user.id)+'&order=occurred_at.desc&limit=100',null,true);res.set('Cache-Control','no-store').json({transactions:Array.isArray(rows)?rows:[],sandbox});}));

  app.use('/api/cards',router);

  const expressStack=app._router?.stack;if(Array.isArray(expressStack)&&expressStack.at(-1)?.handle===router){const inserted=expressStack.pop();const errorIndex=expressStack.findIndex(layer=>layer.handle&&layer.handle.length===4);const insertIndex=errorIndex>=0?errorIndex:expressStack.length;expressStack.splice(insertIndex,0,inserted);}  
}

module.exports={mountVirtualCardRoutes};
