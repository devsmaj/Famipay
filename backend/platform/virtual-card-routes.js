'use strict';
const express = require('express');
const crypto = require('node:crypto');
const { ApiError } = require('./supabase');
const { authenticateFirebase } = require('./firebase-auth');
const { createMonerailsCardsAdapter } = require('./monerails-cards');
const { createNotificationService } = require('./notifications');
const { verifyPaymentPin } = require('./payment-pin');
const { decryptProfile } = require('./kyc-cardholder-profile');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const IDEM = /^[A-Za-z0-9._:-]{8,255}$/;
const countryCode = value => { const v=String(value||'').trim(); const names={chad:'TD',tchad:'TD',nigeria:'NG','république du tchad':'TD','republic of chad':'TD'}; return names[v.toLowerCase()]||v.toUpperCase(); };
const CARD_STATUSES = new Set(['pending','active','frozen','failed','terminated']);
const CARD_MINIMUM_REMAINING_USD_CENTS = 100;

function withdrawalFitsMinimum(balanceCents, amountCents) {
  return Number.isSafeInteger(balanceCents) && Number.isSafeInteger(amountCents) &&
    amountCents > 0 && balanceCents - amountCents >= CARD_MINIMUM_REMAINING_USD_CENTS;
}

function cardOperationFailureCode(error) {
  const candidate = typeof error?.code === 'string' ? error.code.replace(/^issuer_/, '') : '';
  return ['card_minimum_balance', 'test_limit_reached'].includes(candidate)
    ? candidate
    : 'provider_rejected';
}

function mountVirtualCardRoutes(app,{env=process.env,db,fetch:fetchImpl=globalThis.fetch}={}){
  if(!app||!db)throw new TypeError('Express app and database adapter are required.');
  const router=express.Router();
  const notifications=createNotificationService(db,{env});
  async function notify(user,event,reference,params={},dedupe=reference,strict=false){
    try{await notifications.create({customerId:user,category:'transaction',eventType:event,translationKey:'notifications.cards.'+event,params,relatedReference:reference,dedupeKey:'card:'+user+':'+event+':'+dedupe});}
    catch(e){console.warn('Card notification persistence failed',{event,status:Number(e?.status)||500});if(strict)throw e;}
  }
  const provider=createMonerailsCardsAdapter({env,request:fetchImpl});
  const enabled=env.MONERAILS_MODE==='test'&&env.FAMIPAY_SANDBOX_CARDS==='true'&&provider.enabled&&env.SUPABASE_SERVICE_ROLE_KEY;
  const run=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
  const cardPolicy=()=>{const bounded=(v,d)=>{const n=Number(v);return Number.isInteger(n)&&n>=1&&n<=20?n:d;};return {concurrent:bounded(env.FAMIPAY_MAX_VIRTUAL_CARDS,5),monthly:bounded(env.FAMIPAY_MONTHLY_VIRTUAL_CARDS,5)};};
  const requireEnabled=()=>{if(!enabled)throw new ApiError(503,'Virtual card sandbox is not enabled.');};
  const key=req=>{const value=req.get('Idempotency-Key');if(typeof value!=='string'||!IDEM.test(value))throw new ApiError(400,'A unique idempotency key is required.');return value;};
  router.use(async(req,res,next)=>{try{if(req.method==='POST'&&req.path==='/webhook')return next();if(req.user?.id&&req.token){if(!['customer','admin'].includes(req.user.role))throw new ApiError(403,'Access denied.');return next();}const token=/^Bearer (\S+)$/.exec(req.headers.authorization||'')?.[1];if(!token)throw new ApiError(401,'Please sign in.');const firebaseConfigured=Boolean(env.FIREBASE_SERVICE_ACCOUNT_JSON||env.FIREBASE_USE_APPLICATION_DEFAULT==='true'||env.GOOGLE_APPLICATION_CREDENTIALS);if(firebaseConfigured&&token.split('.').length===3){const auth=await authenticateFirebase(token,{env,db});req.user=auth.profile;req.token=auth.supabaseToken;}else{req.user=await db.authenticate(token);req.token=token;}if(!['customer','admin'].includes(req.user.role))throw new ApiError(403,'Access denied.');next();}catch(e){next(e);}});
  async function ownCard(req){if(!UUID.test(req.params.id||''))throw new ApiError(400,'Invalid card identifier.');const rows=await db.rows('famipay_cards',`select=id,customer_id,cardholder_id,provider_card_id,network,status,masked_number,balance_minor,currency,created_at,appearance&id=eq.${req.params.id}&customer_id=eq.${encodeURIComponent(req.user.id)}&environment=eq.test&limit=1`,null,true);if(!rows?.[0])throw new ApiError(404,'Card was not found.');return rows[0];}
  async function ownHolder(user){const rows=await db.rows('famipay_cardholders',`select=id,customer_id,provider_cardholder_id,status,provider_status,identity_consent_at,identity_consent_reference&customer_id=eq.${encodeURIComponent(user)}&environment=eq.test&limit=1`,null,true);return rows?.[0]||null;}
  async function storeCard(user,holder,card){if(!CARD_STATUSES.has(card.status)||!Number.isSafeInteger(card.balance)||card.balance<0)throw new ApiError(502,'Provider returned invalid card state.');const saved=await db.rpc('famipay_card_store_card',{p_customer:user,p_cardholder:holder.id,p_provider_card:card.id,p_network:card.network,p_status:card.status,p_masked:card.last4?'•••• •••• •••• '+card.last4:null,p_balance:card.balance,p_payload:{pending:card.pending===true}},null,true);await notify(user,({active:'card_issued',pending:'card_pending',failed:'card_failed',terminated:'card_terminated',frozen:'card_frozen'})[card.status],card.id,{last4:card.last4||''},card.id,true);return saved;}
  const providerCardRow=async providerId=>(await db.rows('famipay_cards',`select=id,customer_id,cardholder_id,provider_card_id,status,balance_minor&provider_card_id=eq.${encodeURIComponent(providerId)}&environment=eq.test&limit=1`,null,true))?.[0]||null;
  const scrub=(value)=>Array.isArray(value)?value.map(scrub):value&&typeof value==='object'?Object.fromEntries(Object.entries(value).filter(([key])=>!['number','pan','card_number','cvc','cvv','pin','security_code'].includes(key.toLowerCase())).map(([key,item])=>[key,scrub(item)])):value;
  const transactionEvent=tx=>{
    const operation=tx.type==='card_funding'?'card_funding':tx.type==='card_withdrawal'?'card_withdrawal':null;
    if(operation&&tx.status==='succeeded')return operation+'_success';
    if(operation&&tx.status==='failed')return operation+'_failed';
    if(operation&&tx.status==='pending')return operation+'_pending';
    return tx.status==='failed'?'card_transaction_failed':tx.status==='pending'?'card_transaction_pending':'card_transaction';
  };
  async function persistTransactions(user,card,transactions,webhookType=null){
    if(!transactions.length)return;
    const records=transactions.map(tx=>({card_id:card.id,customer_id:user,provider_transaction_id:tx.id,transaction_type:tx.type,status:tx.status,amount_minor:tx.amount,currency:tx.currency,merchant_name:tx.merchant_name,reference:tx.id,provider_payload:{},occurred_at:tx.occurred_at}));
    const ids=records.map(tx=>tx.provider_transaction_id);
    const existing=await db.rows('famipay_card_transactions',`select=provider_transaction_id,status&card_id=eq.${card.id}&provider_transaction_id=in.(${ids.join(',')})`,null,true);
    await db.call('/rest/v1/famipay_card_transactions?on_conflict=card_id,provider_transaction_id',{method:'POST',service:true,body:records,extraHeaders:{Prefer:'resolution=merge-duplicates,return=minimal'}});
    if(webhookType){
      const old=new Map((existing||[]).map(tx=>[tx.provider_transaction_id,tx.status]));
      for(const tx of transactions)if(!old.has(tx.id)||old.get(tx.id)!==tx.status){
        const event=webhookType||transactionEvent(tx);
        await notify(user,event,tx.id,{amount:(Math.abs(tx.amount)/100).toFixed(2),currency:tx.currency},tx.id+':'+tx.status,true);
      }
    }
  }
  async function issuerTransactions(user,card,notificationType=null){
      const transactions=await provider.listCardTransactions(card.provider_card_id);
      await persistTransactions(user,card,transactions,notificationType);
      return transactions;
  }
  function operationTransactions(transactions,operation){
      const type=operation.operation==='fund'?'card_funding':'card_withdrawal';
      const amount=operation.operation==='fund'?Number(operation.amount_minor):-Number(operation.amount_minor);
      const started=Date.parse(operation.created_at||'');
    return transactions.filter(tx=>{
      const occurred=Date.parse(tx.occurred_at);
      return tx.type===type&&tx.amount===amount&&Number.isFinite(started)&&Number.isFinite(occurred)&&occurred>=started-120000&&occurred<=started+24*60*60*1000;
    }).sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at));
  }
  function operationTransaction(transactions,operation){const candidates=operationTransactions(transactions,operation);return candidates.length===1?candidates[0]:null;}
    async function settleConfirmedOperation(user,operation,card,tx){
      if(!tx||!['succeeded','failed'].includes(tx.status))return null;
      const current=await provider.getCard(card.provider_card_id);
      await storeCard(user,await ownHolder(user),current);
      const status=tx.status==='succeeded'?'successful':'failed';
      const result=await db.rpc('famipay_card_settle_operation',{p_operation:operation.id,p_status:status,p_provider_operation:tx.id,p_confirmed_balance:current.balance,p_failure_code:status==='failed'?'provider_operation_failed':null},null,true);
      await db.rpc('famipay_card_record_operation',{p_customer:user,p_card:card.id,p_operation:operation.operation,p_idempotency:operation.idempotency_key,p_provider:tx.id,p_status:status,p_amount:Math.abs(tx.amount),p_currency:tx.currency,p_payload:{}},null,true);
      await persistTransactions(user,card,[tx]);
      const event = (operation.operation==='fund'?'card_funding':'card_withdrawal')+(status==='successful'?'_success':'_failed');
      // A previous transaction-history read may already have stored this transaction.
      // Notify from the confirmed settlement, using the same operation dedupe key
      // as the immediate completion path.
      await notify(user,event,operation.id,{amount:(Math.abs(tx.amount)/100).toFixed(2),currency:tx.currency},operation.id,true);
      return result?.operation||null;
  }
    async function reconcileCardOperations(user,card,transactions){
      const pending=await db.rows('famipay_card_operations',`select=id,customer_id,card_id,operation,idempotency_key,status,amount_minor,created_at&customer_id=eq.${encodeURIComponent(user)}&card_id=eq.${card.id}&status=in.(pending,reconciliation_required)&operation=in.(fund,withdraw)&order=created_at.asc&limit=100`,null,true);
      const candidates=(pending||[]).map(operation=>({operation,transactions:operationTransactions(transactions,operation)}));
      const usage=new Map();
      for(const entry of candidates)for(const tx of entry.transactions)usage.set(tx.id,(usage.get(tx.id)||0)+1);
      for(const entry of candidates)if(entry.transactions.length===1&&usage.get(entry.transactions[0].id)===1)
        await settleConfirmedOperation(user,entry.operation,card,entry.transactions[0]);
  }
  let referenceRate=null, referencePending=null;
  async function refreshReferenceRate(){
    if(referenceRate && Date.now()-Date.parse(referenceRate.verifiedAt)<10*60*1000)return referenceRate;
    if(referencePending)return referencePending;
    referencePending=(async()=>{
      const url='https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
      const response=await fetchImpl(url,{signal:AbortSignal.timeout(8000),redirect:'error'});
      if(!response.ok)throw new Error('Reference rate HTTP failure');
      const xml=await response.text();
      const date=xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/);
      const usd=xml.match(/currency=['"]USD['"]\s+rate=['"](\d+(?:\.\d+)?)['"]/);
      const published=Date.parse(date?.[1]||'');
      const value=Number(usd?.[1]);
      if(!Number.isFinite(published)||published>Date.now()||Date.now()-published>5*86400000||!Number.isFinite(value)||value<0.5||value>2)throw new Error('Invalid or stale ECB reference rate');
      // XAF is pegged at 655.957 per EUR. ECB USD per EUR gives XAF per USD.
      referenceRate={numerator:655957000,denominator:Math.round(value*1000000),verifiedAt:new Date().toISOString(),source:url+'#'+date[1]};
      return referenceRate;
    })().finally(()=>{referencePending=null;});
    return referencePending;
  }
  async function rateConfig(){
    const integer=name=>{const raw=env[name];return typeof raw==='string'&&/^\d+$/.test(raw.trim())?Number(raw):NaN;};
    const feeBps=integer('FAMIPAY_CARD_FX_FEE_BPS'),providerFund=integer('FAMIPAY_CARD_PROVIDER_FUND_FEE_CENTS'),providerWithdraw=integer('FAMIPAY_CARD_PROVIDER_WITHDRAW_FEE_CENTS');
    if(!Number.isSafeInteger(feeBps)||feeBps>10000||!Number.isSafeInteger(providerFund)||!Number.isSafeInteger(providerWithdraw))throw new ApiError(503,'Card fee schedule is not configured.');
    const numerator=integer('FAMIPAY_CARD_RATE_XAF_NUMERATOR'),denominator=integer('FAMIPAY_CARD_RATE_USD_DENOMINATOR'),source=env.FAMIPAY_CARD_RATE_SOURCE, date=Date.parse(env.FAMIPAY_CARD_RATE_VERIFIED_AT||'');
    if(Number.isSafeInteger(numerator)&&numerator>0&&Number.isSafeInteger(denominator)&&denominator>0&&source&&Number.isFinite(date)&&date<=Date.now()&&Date.now()-date<=15*60*1000)return{numerator,denominator,source,verifiedAt:new Date(date).toISOString(),feeBps,providerFund,providerWithdraw};
    try{return{...await refreshReferenceRate(),feeBps,providerFund,providerWithdraw};}
    catch(e){console.warn('Card reference rate unavailable',{reason:e.name});throw new ApiError(503,'Verified exchange rate is temporarily unavailable.');}
  }
  async function recoverCards(user,holder){
    if(!holder?.provider_cardholder_id)return [];
    let cards;try{cards=await provider.listCustomerCards(holder.provider_cardholder_id);}catch(e){console.warn('Card recovery failed',{stage:'issuer_list',status:Number(e.status)||500,code:e.code||'unknown'});throw e;}
    for(const card of cards){try{await storeCard(user,holder,card);}catch(e){console.warn('Card recovery failed',{stage:'database_store',status:Number(e.status)||500,code:e.code||'unknown'});throw e;}}
    return cards;
  }
  const cardRecoveryState=new Map();
  function scheduleCardRecovery(user){
    if(!enabled)return;
    const now=Date.now(),existing=cardRecoveryState.get(user);
    if(existing?.running||existing?.lastStarted&&now-existing.lastStarted<15000)return;
    const state={lastStarted:now,running:true};cardRecoveryState.set(user,state);
    setImmediate(async()=>{
      try{const holder=await ownHolder(user);await recoverCards(user,holder);}
      catch(error){console.warn('Background card refresh failed',{stage:'issuer_refresh',status:Number(error?.status)||503,code:error?.code||'unknown'});}
      finally{state.running=false;}
    });
  }
  router.get('/',run(async(req,res)=>{
    const rows=await db.rows('famipay_cards',`select=id,customer_id,cardholder_id,provider_card_id,network,status,masked_number,balance_minor,currency,created_at,appearance&customer_id=eq.${encodeURIComponent(req.user.id)}&environment=eq.test&order=created_at.desc&limit=100`,null,true);
    res.set('Cache-Control','no-store').json({cards:Array.isArray(rows)?rows:[],limits:cardPolicy(),sandbox:true});
    scheduleCardRecovery(req.user.id);
  }));
  router.patch('/:id/appearance',run(async(req,res)=>{
    const card=await ownCard(req);
    const p=req.body?.appearance;
    const allowed=new Set('emerald black mint midnight gold silver purple rose carbon ocean ruby aurora copper sapphire forest cosmic titanium sunset onyx holo custom ennedi ounianga golden-waters tibesti zakouma ndjamena'.split(' '));
    if(p?.version!==1||!allowed.has(p.design)||typeof p.color!=='string'||!/^#[0-9a-f]{6}$/i.test(p.color))throw new ApiError(400,'Invalid card appearance.');
    const appearance={version:1,design:p.design,color:p.color.toLowerCase()};
    const rows=await db.call('/rest/v1/famipay_cards?id=eq.'+card.id+'&customer_id=eq.'+encodeURIComponent(req.user.id)+'&environment=eq.test&select=id,appearance',{method:'PATCH',service:true,body:{appearance},extraHeaders:{Prefer:'return=representation'}});
    if(!rows?.[0])throw new ApiError(404,'Card was not found.');
    res.set('Cache-Control','no-store').json({card:rows[0]});
  }));
  router.get('/cardholder',run(async(req,res)=>{
    const saved=await ownHolder(req.user.id);
    const status=await db.rpc('famipay_identity_status',{p_user:req.user.id},null,true);
    let profile=null;
    if(status==='verified'){
      const records=await db.rows('famipay_kyc_cardholder_profiles','customer_id=eq.'+encodeURIComponent(req.user.id)+'&select=encrypted_profile,nonce,auth_tag,identity_verification_id&limit=1',null,true);
      if(records?.[0])profile=decryptProfile(records[0],env);
    }
    if(!saved)return res.set('Cache-Control','no-store').json({cardholder:null,status:'not_created',profile,sandbox:true});
    let result=saved;if(enabled){try{const current=await provider.getCardholder(saved.provider_cardholder_id);result=await db.rpc('famipay_card_store_cardholder',{p_customer:req.user.id,p_provider:current.id,p_status:current.status,p_provider_status:current.status,p_consent_at:saved.identity_consent_at,p_consent_reference:saved.identity_consent_reference,p_metadata:{}},null,true);}catch(e){if(e.status!==503)throw e;}}
    const approved=await db.rows('identity_verifications','user_id=eq.'+encodeURIComponent(req.user.id)+'&status=eq.approved&select=id&order=reviewed_at.desc&limit=1',null,true);
    const needsIdentityUpdate=Boolean(approved?.[0]?.id&&saved.identity_consent_reference!==approved[0].id);
    if(needsIdentityUpdate)result={...result,status:'identity_update_required',provider_status:'identity_update_required',needs_identity_update:true};
    res.set('Cache-Control','no-store').json({cardholder:result,profile,sandbox:true});
  }));
  router.post('/cardholder',run(async(req,res)=>{
    requireEnabled();
    if(await db.rpc('famipay_identity_status',{p_user:req.user.id},null,true)!=='verified')throw new ApiError(403,'Identity verification is required.');
    if(req.body?.consent!==true)throw new ApiError(400,'Consent to share identity details with the card issuer is required.');
    const user=req.user.id,existing=await ownHolder(user);
    let current=existing?await provider.getCardholder(existing.provider_cardholder_id):null;
    const stored=await db.rows('famipay_kyc_cardholder_profiles','customer_id=eq.'+encodeURIComponent(user)+'&select=encrypted_profile,nonce,auth_tag,identity_verification_id&limit=1',null,true);
    if(!stored?.[0])throw new ApiError(409,'Complete and save your verified personal information before cardholder registration.');
    const profile=decryptProfile(stored[0],env);
    const identityId=stored[0].identity_verification_id;
    const approved=await db.rows('identity_verifications','id=eq.'+encodeURIComponent(identityId)+'&user_id=eq.'+encodeURIComponent(user)+'&status=eq.approved&select=id,document_type,document_front_path,document_back_path&limit=1',null,true);
    const evidence=approved?.[0];if(!evidence||!['td_passport','td_national_id'].includes(evidence.document_type))throw new ApiError(409,'The saved KYC profile is not linked to approved identity documents.');
    if(current&&['verified','in_review'].includes(current.status)){
      if(existing.identity_consent_reference!==evidence.id)throw new ApiError(409,'Your updated FAMIPAY identity is approved, but Monerails does not currently provide an endpoint to update an existing verified cardholder. New card issuance is blocked until the issuer updates this record.');
      return res.set('Cache-Control','no-store').json({cardholder:current,sandbox:true});
    }
    const stable=crypto.createHash('sha256').update(user+':'+evidence.id).digest('hex');
    const consentAt=existing?.identity_consent_reference===evidence.id?existing.identity_consent_at:new Date().toISOString(),consentRef=evidence.id;
    const save=h=>db.rpc('famipay_card_store_cardholder',{p_customer:user,p_provider:h.id,p_status:h.status,p_provider_status:h.status,p_consent_at:consentAt,p_consent_reference:consentRef,p_metadata:{}},null,true);
    const first_name=profile.given_names.trim().split(/\\s+/).slice(0,5).join(' ');
    const last_name=profile.surname;
    const email=profile.email,phone=profile.phone,country=profile.country_of_residence,birth_date=profile.date_of_birth;
    const id_number=profile.document_number,place_of_birth=profile.place_of_birth;
    const address={line1:profile.residential_address,city:profile.city,state:profile.region};
    if(profile.postal_code)address.postal_code=profile.postal_code;
    const read=async(path,side)=>{
      if(path!==user+'/'+evidence.id+'/'+side+'.jpg')throw new ApiError(409,'Approved document path is invalid.');
      const response=await fetchImpl(db.url+'/storage/v1/object/authenticated/famipay-identity-documents/'+path.split('/').map(encodeURIComponent).join('/'),{headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw new ApiError(503,'Approved document could not be retrieved.');
      const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>4*1024*1024||bytes.length<3||bytes[0]!==255||bytes[1]!==216)throw new ApiError(409,'Issuer requires a valid JPEG document under 4 MB.');
      let dimensions=null;
      for(let i=2;i+4<bytes.length;){
        if(bytes[i++]!==255)break;
        while(bytes[i]===255)i++;
        const marker=bytes[i++];
        if(marker===0xda||marker===0xd9)break;
        if(marker===0x01||(marker>=0xd0&&marker<=0xd7))continue;
        if(i+2>bytes.length)break;
        const length=bytes.readUInt16BE(i);
        if(length<2||i+length>bytes.length)break;
        if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&length>=8){dimensions={height:bytes.readUInt16BE(i+3),width:bytes.readUInt16BE(i+5)};break;}
        i+=length;
      }
      console.info('Issuer document preflight',{side,bytes:bytes.length,width:dimensions?.width||0,height:dimensions?.height||0});
      if(!dimensions||Math.max(dimensions.width,dimensions.height)<600||Math.min(dimensions.width,dimensions.height)<400)throw new ApiError(409,'Approved '+side+' document photo is unreadable or below 600 × 400 pixels. A higher-resolution original is required.','documents.'+side);
      return 'data:image/jpeg;base64,'+bytes.toString('base64');
    };
    // Always send the latest approved evidence. Monerails explicitly allows a
    // rejected cardholder's verification submission to replace documents on file.
    const documents={front:await read(evidence.document_front_path,'front')};
    if(evidence.document_type==='td_national_id')documents.back=await read(evidence.document_back_path,'back');
    if(!current){
      current=await provider.createCardholder({first_name,last_name,email,phone,country,birth_date,id_document:evidence.document_type==='td_passport'?'passport':'national_id',documents},'holder-'+stable);
      await save(current);
    }
    const verificationKey=crypto.createHash('sha256').update(stable+':'+key(req)).digest('hex');
    current=await provider.verifyCardholder(current.id,{id_number,birth_date,place_of_birth,address,documents},'verify-'+verificationKey);
    await save(current);
    res.status(current.status==='verified'?200:202).set('Cache-Control','no-store').json({cardholder:current,sandbox:true});
  }));
  // Issuance requires an existing issuer-verified cardholder; FAMIPAY KYC alone is not issuer approval.
  router.post('/',run(async(req,res)=>{
    let stage='configuration';
    try {
    requireEnabled();
    stage='identity';
    const identity=await db.rpc('famipay_identity_status',{p_user:req.user.id},null,true);
    if(identity!=='verified')throw new ApiError(403,'Identity verification is required.');
    stage='cardholder_lookup';
    const holder=await ownHolder(req.user.id);
    if(!holder?.provider_cardholder_id)throw new ApiError(409,'Cardholder registration is required.');
    stage='issuer_verification';
    const current=await provider.getCardholder(holder.provider_cardholder_id);
    if(current.status!=='verified')throw new ApiError(409,'Card issuer verification is not complete.');
    const latestApproved=await db.rows('identity_verifications','user_id=eq.'+encodeURIComponent(req.user.id)+'&status=eq.approved&select=id&order=reviewed_at.desc&limit=1',null,true);
    if(!latestApproved?.[0]||holder.identity_consent_reference!==latestApproved[0].id)throw new ApiError(409,'Your identity information changed after card-issuer verification. The issuer must update and reverify your cardholder record before a new card can be issued.');
    stage='request_validation';
    const network=req.body?.network;
    if(!['visa','mastercard'].includes(network))throw new ApiError(400,'Choose a supported card network.');
    const cents=Number(req.body?.initial_deposit_cents);
    if(!Number.isSafeInteger(cents)||cents<100)throw new ApiError(400,'Minimum sandbox initial load is 100 USD cents.');
    stage='payment_pin';
    await verifyPaymentPin({db,env,userId:req.user.id,pin:req.body?.payment_pin});
    const idem=key(req);
    // Reject repeated requests when a card already exists, including pending cards.
    stage='duplicate_check';
    await recoverCards(req.user.id,holder);
    const policy=cardPolicy();
    const existing=await db.rows('famipay_cards',`select=id&customer_id=eq.${encodeURIComponent(req.user.id)}&environment=eq.test&status=in.(pending,active,frozen)&limit=${policy.concurrent}`,null,true);
    if(existing.length>=policy.concurrent)throw new ApiError(409,'Virtual card limit reached.');
    const month=new Date();month.setUTCDate(1);month.setUTCHours(0,0,0,0);
    const monthly=await db.rows('famipay_cards',`select=id&customer_id=eq.${encodeURIComponent(req.user.id)}&environment=eq.test&created_at=gte.${encodeURIComponent(month.toISOString())}&limit=${policy.monthly}`,null,true);
    if(monthly.length>=policy.monthly)throw new ApiError(409,'Monthly virtual card limit reached.');
    stage='issuer_creation';
    const issued=await provider.issueCard({cardholder:holder.provider_cardholder_id,network,initialDebitCents:cents},idem);
    stage='card_persistence';
    const saved=await storeCard(req.user.id,holder,issued);
    res.status(issued.pending||issued.status==='pending'?202:201).set('Cache-Control','no-store').json({card:saved,sandbox:true});
    } catch(error) {
      const status=Number(error?.status)||500;
      console.warn('Virtual card issuance failed',{stage,status});
      if(['issuer_creation','card_persistence'].includes(stage)){
        const attempt=req.get('Idempotency-Key');
        if(typeof attempt==='string'&&/^[a-zA-Z0-9_-]{8,80}$/.test(attempt))
          await notify(req.user.id,'card_request_unconfirmed',attempt,{},attempt);
      }
      if(status===409)throw new ApiError(409,'Card issuance conflict at '+stage+'.',null,'card_conflict_'+stage);
      throw error;
    }
  }));

  router.post('/quote',run(async(req,res)=>{
    requireEnabled();
    const config=await rateConfig();
    const status=await db.rpc('famipay_identity_status',{p_user:req.user.id},null,true);
    if(status!=='verified')throw new ApiError(403,'Identity verification is required.');
    const cardId=req.body?.card_id;
    if(!UUID.test(cardId||''))throw new ApiError(400,'Choose an active card.');
    const direction=req.body?.direction;
    if(!['fund','withdraw'].includes(direction))throw new ApiError(400,'Choose card funding or withdrawal.');
    const xaf=Number(req.body?.xaf_amount);
    if(!Number.isSafeInteger(xaf)||xaf<100)throw new ApiError(400,'Enter at least 100 XAF.');
    const card=await ownCard({params:{id:cardId},user:req.user});
    if(card.status!=='active')throw new ApiError(409,'Card must be active.');
    let liveBalance=null;
    if(direction==='withdraw'){
      const liveCard=await provider.getCard(card.provider_card_id);
      if(liveCard.status!=='active')throw new ApiError(409,'Card must be active.');
      liveBalance=liveCard.balance;
    }
    const quote=await db.rpc('famipay_card_create_fx_quote',{p_customer:req.user.id,p_card:card.id,p_direction:direction,p_xaf_amount:xaf,p_rate_numerator:config.numerator,p_rate_denominator:config.denominator,p_fee_bps:config.feeBps,p_provider_fee_usd_cents:direction==='fund'?config.providerFund:config.providerWithdraw,p_rate_source:config.source,p_rate_verified_at:config.verifiedAt,p_idempotency_key:key(req)},null,true);
    if(direction==='withdraw'&&!withdrawalFitsMinimum(liveBalance,Number(quote?.usd_cents)))
      throw new ApiError(400,'At least $1 must remain on the card. Enter a smaller withdrawal amount.',null,'card_minimum_balance');
    res.set('Cache-Control','no-store').json({quote,sandbox:true});
  }));
  router.post('/:id/details',run(async(req,res)=>{
    requireEnabled();
    const card=await ownCard(req);
    await verifyPaymentPin({db,env,userId:req.user.id,pin:req.body?.payment_pin});
    const current=await provider.getCard(card.provider_card_id);
    if(!['active','frozen'].includes(current.status))throw new ApiError(409,'Card details are available only after issuance.');
    await storeCard(req.user.id,await ownHolder(req.user.id),current);
    const details=await provider.getCardDetails(card.provider_card_id);
    res.set('Cache-Control','no-store, private').json({details,sandbox:true});
  }));
  router.get('/:id/transactions',run(async(req,res)=>{
    requireEnabled();
    const card=await ownCard(req);
    const current=await provider.getCard(card.provider_card_id);
    await storeCard(req.user.id,await ownHolder(req.user.id),current);
    const transactions=await issuerTransactions(req.user.id,card);
    await reconcileCardOperations(req.user.id,card,transactions);
    const limit=Math.min(100,Math.max(1,Number.parseInt(req.query.limit,10)||30));
    const offset=Math.max(0,Math.min(100000,Number.parseInt(req.query.offset,10)||0));
    // The issuer may report zero-value funding placeholders. Keep those raw
    // records intact; show our own authorized operations separately and never
    // infer a settlement from an unlinked zero-value issuer record.
    const scope=`card_id=eq.${card.id}&customer_id=eq.${encodeURIComponent(req.user.id)}`;
    const operations=await db.rows('famipay_card_operations',`select=id,operation,status,amount_minor,currency,provider_operation_id,created_at,wallet_xaf&${scope}&operation=in.(fund,withdraw)&quote_id=not.is.null&order=created_at.desc&limit=${limit+offset}`,null,true);
    const linked=new Set((operations||[]).map(o=>o.provider_operation_id).filter(Boolean));
    const issuerRows=await db.rows('famipay_card_transactions',`select=id,provider_transaction_id,transaction_type,status,amount_minor,currency,merchant_name,reference,occurred_at&${scope}&order=occurred_at.desc&limit=${limit+offset}`,null,true);
    const history=(issuerRows||[]).filter(tx=>!linked.has(tx.provider_transaction_id)).map(tx=>({...tx,source:'issuer',amount_unverified:Number(tx.amount_minor)===0&&['card_funding','card_withdrawal','card_funding_reversal'].includes(tx.transaction_type)}));
    for(const o of operations||[])history.push({id:o.id,reference:o.id,transaction_type:o.operation==='fund'?'card_funding':'card_withdrawal',status:o.status,amount_minor:(o.operation==='fund'?1:-1)*Number(o.amount_minor),currency:o.currency,occurred_at:o.created_at,source:'famipay_operation',wallet_xaf:o.wallet_xaf});
    history.sort((a,b)=>Date.parse(b.occurred_at)-Date.parse(a.occurred_at)||String(a.id).localeCompare(String(b.id)));
    res.set('Cache-Control','no-store').json({transactions:history.slice(offset,offset+limit),status:current.status,balance_minor:current.balance,limit,offset,sandbox:true});
  }));
  router.post('/operations/:quoteId/authorize',run(async(req,res)=>{
    requireEnabled();
    const quoteId=req.params.quoteId;
    if(!UUID.test(quoteId||''))throw new ApiError(400,'Invalid quote.');
    const idem=key(req);
    const pinHash=await verifyPaymentPin({db,env,userId:req.user.id,pin:req.body?.payment_pin});
    const started=await db.rpc('famipay_card_begin_operation',{p_customer:req.user.id,p_quote:quoteId,p_idempotency_key:idem,p_expected_pin_hash:pinHash},null,true);
    const operation=started?.operation;
    if(!operation?.id)throw new ApiError(503,'Card operation could not be reserved.');
    if(started.duplicate)return res.status(200).set('Cache-Control','no-store').json({operation,duplicate:true,sandbox:true});
    const card=await ownCard({params:{id:operation.card_id},user:req.user});
    const amount=Number(operation.amount_minor);
    let providerResponseComplete=false;
    try{
      const before=await provider.getCard(card.provider_card_id);
      if(before.status!=='active')throw new ApiError(409,'Card is not active.');
      await storeCard(req.user.id,await ownHolder(req.user.id),before);
      if(operation.operation==='withdraw'&&!withdrawalFitsMinimum(before.balance,amount))
        throw new ApiError(400,'At least $1 must remain on the card. Enter a smaller withdrawal amount.',null,'card_minimum_balance');
      const result=operation.operation==='fund'
        ?await provider.fund(card.provider_card_id,amount,idem)
        :await provider.withdraw(card.provider_card_id,amount,idem);
      providerResponseComplete=true;
      if(result.pending){
        const pending=await db.rpc('famipay_card_settle_operation',{p_operation:operation.id,p_status:'reconciliation_required',p_provider_operation:null,p_confirmed_balance:null,p_failure_code:'awaiting_issuer_confirmation'},null,true);
        return res.status(202).set('Cache-Control','no-store').json({operation:pending.operation,sandbox:true});
      }
      const current=await provider.getCard(card.provider_card_id);
      const expected=operation.operation==='fund'?before.balance+amount:before.balance-amount;
      if(current.balance!==expected){
        const uncertain=await db.rpc('famipay_card_settle_operation',{p_operation:operation.id,p_status:'reconciliation_required',p_provider_operation:null,p_confirmed_balance:current.balance,p_failure_code:'issuer_balance_mismatch'},null,true);
        await storeCard(req.user.id,await ownHolder(req.user.id),current);
        return res.status(202).set('Cache-Control','no-store').json({operation:uncertain.operation,sandbox:true});
      }
      const settled=await db.rpc('famipay_card_settle_operation',{p_operation:operation.id,p_status:'successful',p_provider_operation:null,p_confirmed_balance:current.balance,p_failure_code:null},null,true);
      await db.rpc('famipay_card_record_operation',{p_customer:req.user.id,p_card:card.id,p_operation:operation.operation,p_idempotency:idem,p_provider:null,p_status:'successful',p_amount:amount,p_currency:'USD',p_payload:{}},null,true);
      await storeCard(req.user.id,await ownHolder(req.user.id),current);
      const transactions=await provider.listCardTransactions(card.provider_card_id);
      await persistTransactions(req.user.id,card,transactions);
      const tx=operationTransaction(transactions,operation);
      const event=operation.operation==='fund'?'card_funding_success':'card_withdrawal_success';
      await notify(req.user.id,event,operation.id,{amount:(amount/100).toFixed(2),currency:'USD'},operation.id,true);
      if(tx)await notify(req.user.id,'card_transaction',tx.id,{amount:(Math.abs(tx.amount)/100).toFixed(2),currency:tx.currency},tx.id+':'+tx.status,true);
      res.status(200).set('Cache-Control','no-store').json({operation:settled.operation,sandbox:true});
    }catch(error){
      if(!providerResponseComplete&&[400,402,409].includes(Number(error?.status))){
        const failed=await db.rpc('famipay_card_settle_operation',{p_operation:operation.id,p_status:'failed',p_provider_operation:null,p_confirmed_balance:null,p_failure_code:cardOperationFailureCode(error)},null,true);
        await db.rpc('famipay_card_record_operation',{p_customer:req.user.id,p_card:card.id,p_operation:operation.operation,p_idempotency:idem,p_provider:null,p_status:'failed',p_amount:amount,p_currency:'USD',p_payload:{}},null,true);
        await notify(req.user.id,operation.operation==='fund'?'card_funding_failed':'card_withdrawal_failed',operation.id,{},operation.id,true);
        // The authorization request completed: the provider explicitly rejected
        // the card operation and the reservation was released. Return the final
        // operation state as a successful API response so the app renders its
        // proper failed-result screen instead of treating it as an unknown request.
        return res.status(200).set('Cache-Control','no-store').json({operation:failed.operation,sandbox:true});
      }
      let reconciliation=operation;
      try{
        const held=await db.rpc('famipay_card_settle_operation',{p_operation:operation.id,p_status:'reconciliation_required',p_provider_operation:null,p_confirmed_balance:null,p_failure_code:'provider_outcome_uncertain'},null,true);
        reconciliation=held?.operation||{...operation,status:'reconciliation_required'};
      }catch(error){console.error('Card operation reservation could not be reconciled',{operation:operation.id,status:Number(error?.status)||503});reconciliation={...operation,status:'reconciliation_required'};}
      await notify(req.user.id,operation.operation==='fund'?'card_funding_pending':'card_withdrawal_pending',operation.id,{},operation.id,true).catch(()=>{});
      return res.status(202).set('Cache-Control','no-store').json({operation:reconciliation,message:'Provider outcome is being reconciled. Reserved sandbox funds remain held.',sandbox:true});
    }
  }));
  router.get('/operations/:id',run(async(req,res)=>{
    if(!UUID.test(req.params.id||''))throw new ApiError(400,'Invalid operation identifier.');
    const result=await db.rpc('famipay_card_owned_operation',{p_customer:req.user.id,p_operation:req.params.id},null,true);
    if(!result?.operation)throw new ApiError(404,'Card operation was not found.');
    const operation=result.operation;
    if(['pending','reconciliation_required'].includes(operation.status)&&operation.card_id){
      requireEnabled();
      const card=await ownCard({params:{id:operation.card_id},user:req.user});
      if(['fund','withdraw'].includes(operation.operation)){
        const transactions=await issuerTransactions(req.user.id,card);
        await reconcileCardOperations(req.user.id,card,transactions);
      }else if(['freeze','unfreeze','terminate'].includes(operation.operation)){
        const current=await provider.getCard(card.provider_card_id);
        const target=operation.operation==='terminate'?'terminated':operation.operation==='freeze'?'frozen':'active';
        await storeCard(req.user.id,await ownHolder(req.user.id),current);
        if(current.status===target){
          await db.rpc('famipay_card_record_operation',{p_customer:req.user.id,p_card:card.id,p_operation:operation.operation,p_idempotency:operation.idempotency_key,p_provider:null,p_status:'successful',p_amount:0,p_currency:'USD',p_payload:{}},null,true);
        }
      }
      const refreshed=await db.rpc('famipay_card_owned_operation',{p_customer:req.user.id,p_operation:operation.id},null,true);
      return res.set('Cache-Control','no-store').json({operation:refreshed.operation,sandbox:true});
    }
    res.set('Cache-Control','no-store').json({operation,sandbox:true});
  }));
  router.post('/:id/fund',run(async(req,res)=>{requireEnabled();const card=await ownCard(req);const cents=Number(req.body?.usd_cents);if(!Number.isSafeInteger(cents)||cents<1)throw new ApiError(400,'Enter a positive USD cent amount.');const quote=await db.rpc('famipay_card_create_fx_quote',{p_customer:req.user.id,p_card:card.id,p_direction:'fund',p_xaf_amount:Number(req.body?.xaf_amount),...rateConfigArgs(await rateConfig()),p_idempotency_key:key(req)},null,true);res.status(201).set('Cache-Control','no-store').json({quote,sandbox:true});}));
  router.post('/:id/withdraw',run(async(req,res)=>{requireEnabled();const card=await ownCard(req);const quote=await db.rpc('famipay_card_create_fx_quote',{p_customer:req.user.id,p_card:card.id,p_direction:'withdraw',p_xaf_amount:Number(req.body?.xaf_amount),...rateConfigArgs(await rateConfig(),'withdraw'),p_idempotency_key:key(req)},null,true);res.status(201).set('Cache-Control','no-store').json({quote,sandbox:true});}));
  for(const action of ['freeze','unfreeze','terminate'])router.post('/:id/'+action,run(async(req,res)=>{
    requireEnabled();
    const card=await ownCard(req);
    await verifyPaymentPin({db,env,userId:req.user.id,pin:req.body?.payment_pin});
    const idem=key(req),target=action==='terminate'?'terminated':action==='freeze'?'frozen':'active';
    if(action==='terminate'){
      const pending=await db.rows('famipay_card_operations',`select=id,operation,status,card_id,idempotency_key,created_at&customer_id=eq.${encodeURIComponent(req.user.id)}&card_id=eq.${card.id}&operation=in.(freeze,unfreeze,terminate)&status=in.(pending,reconciliation_required)&order=created_at.desc&limit=1`,null,true);
      const existing=pending?.[0];
      if(existing)return res.status(202).set('Cache-Control','no-store').json({operation:existing,sandbox:true});
    }
    const current=await provider.getCard(card.provider_card_id);
    if(current.status===target)return res.set('Cache-Control','no-store').json({card:current,unchanged:true,sandbox:true});
    // The issuer response is authoritative for the live balance. The local
    // card row can lag after a funding/withdrawal operation, so do not block
    // closure because its cached balance is stale.
    if(action==='terminate'&&current.balance!==0)throw new ApiError(409,'Card closure requires a zero balance. Contact support to reconcile remaining funds.');
    if(action==='terminate'?!['active','frozen'].includes(current.status):current.status!==(action==='freeze'?'active':'frozen'))throw new ApiError(409,'Card is not in a state that can be changed.');
    const operation=await db.rpc('famipay_card_record_operation',{p_customer:req.user.id,p_card:card.id,p_operation:action,p_idempotency:idem,p_provider:null,p_status:'pending',p_amount:0,p_currency:'USD',p_payload:{}},null,true);
    if(!operation?.id)throw new ApiError(503,'Card status change could not be recorded.');
    let providerResponseComplete=false;
    try{
      const changed=action==='terminate'?await provider.terminate(card.provider_card_id,idem):action==='freeze'?await provider.freeze(card.provider_card_id,idem):await provider.unfreeze(card.provider_card_id,idem);
      providerResponseComplete=true;
      if(changed.pending||changed.status!==target){
        res.status(202).set('Cache-Control','no-store').json({operation:{...operation,status:'pending'},card,sandbox:true});
        return;
      }
      const holder=await ownHolder(req.user.id);
      const saved=await storeCard(req.user.id,holder,changed);
      const recorded=await db.rpc('famipay_card_record_operation',{p_customer:req.user.id,p_card:card.id,p_operation:action,p_idempotency:idem,p_provider:null,p_status:'successful',p_amount:0,p_currency:'USD',p_payload:{}},null,true);
      res.set('Cache-Control','no-store').json({operation:recorded,card:saved,sandbox:true});
    }catch(error){
      if(!providerResponseComplete&&[400,402,409].includes(Number(error?.status))){
        await db.rpc('famipay_card_record_operation',{p_customer:req.user.id,p_card:card.id,p_operation:action,p_idempotency:idem,p_provider:null,p_status:'failed',p_amount:0,p_currency:'USD',p_payload:{}},null,true);
        throw error;
      }
      await db.rpc('famipay_card_record_operation',{p_customer:req.user.id,p_card:card.id,p_operation:action,p_idempotency:idem,p_provider:null,p_status:'reconciliation_required',p_amount:0,p_currency:'USD',p_payload:{}},null,true);
      if(action!=='terminate')await notify(req.user.id,action==='freeze'?'card_freeze_pending':'card_unfreeze_pending',card.provider_card_id,{},idem,true);
      res.status(202).set('Cache-Control','no-store').json({operation:{...operation,status:'reconciliation_required'},message:'Provider outcome is being reconciled.',sandbox:true});
    }
  }));
  router.post('/webhook',run(async(req,res)=>{
    if(env.MONERAILS_MODE!=='test'||!/^whsec_[A-Za-z0-9_-]{26,}$/.test(env.MONERAILS_WEBHOOK_SECRET||''))throw new ApiError(503,'Sandbox webhook is not configured.');
    const raw=req.rawBody;
    if(!Buffer.isBuffer(raw))throw new ApiError(400,'Raw webhook body is unavailable.');
    const eventId=req.get('Monerail-Event-Id'),signature=req.get('Monerail-Signature');
    const timestamp=/\bt=(\d{10})\b/.exec(signature||'')?.[1];
    const signatures=[...(signature||'').matchAll(/\bv1=([a-f0-9]{64})\b/gi)].map(match=>match[1]);
    if(!UUID.test(eventId||'')||!timestamp||!signatures.length||Math.abs(Date.now()/1000-Number(timestamp))>300)throw new ApiError(400,'Invalid webhook signature or timestamp.');
    const expected=crypto.createHmac('sha256',env.MONERAILS_WEBHOOK_SECRET).update(timestamp+'.').update(raw).digest();
    const valid=signatures.some(value=>{const supplied=Buffer.from(value,'hex');return supplied.length===expected.length&&crypto.timingSafeEqual(supplied,expected);});
    if(!valid)throw new ApiError(400,'Invalid webhook signature.');
    let event;
    try{event=JSON.parse(raw.toString('utf8'));}catch{throw new ApiError(400,'Invalid webhook JSON.');}
    const allowed=new Set(['cardholder.created','cardholder.kyc_updated','card.created','card.issued','card.issue_failed','card.frozen','card.unfrozen','card.terminated','card.funded','card.withdrawn','card.transaction','card.refunded','card.reversed','card.authorization_declined']);
    if(event?.id!==eventId||event?.object!=='event'||event?.livemode!==false||!allowed.has(event.type)||req.get('Monerail-Event-Type')!==event.type||!event.data?.object)throw new ApiError(400,'Unsupported or inconsistent sandbox card event.');
    const payload=scrub(event);
    const saved=await db.rpc('famipay_card_record_webhook',{p_event_id:event.id,p_event_type:event.type,p_livemode:false,p_payload:payload},null,true);
    if(['processed','duplicate'].includes(saved?.processing_status))return res.status(200).json({received:true,duplicate:true,sandbox:true});
    try{
      const object=event.data.object;
      if(event.type.startsWith('cardholder.')){
        const holderId=object?.id;
        if(!UUID.test(holderId||''))throw new ApiError(400,'Invalid cardholder event.');
        const rows=await db.rows('famipay_cardholders',`select=id,customer_id,provider_cardholder_id,identity_consent_at,identity_consent_reference&provider_cardholder_id=eq.${holderId}&environment=eq.test&limit=1`,null,true);
        const holder=rows?.[0];
        if(holder){
          const current=await provider.getCardholder(holderId);
          await db.rpc('famipay_card_store_cardholder',{p_customer:holder.customer_id,p_provider:holderId,p_status:current.status,p_provider_status:current.status,p_consent_at:holder.identity_consent_at,p_consent_reference:holder.identity_consent_reference,p_metadata:{}},null,true);
          await notify(holder.customer_id,current.status==='verified'?'cardholder_verified':current.status==='rejected'?'cardholder_rejected':'cardholder_pending',holderId,{},holderId+':'+current.status,true);
        }
      }else{
        const providerCardId=event.type==='card.authorization_declined'?object?.card?.id:object?.object==='transaction'?object.card:object?.id;
        if(!UUID.test(providerCardId||''))throw new ApiError(400,'Invalid card event reference.');
        const card=await providerCardRow(providerCardId);
        if(card){
          const holder=await ownHolder(card.customer_id);
          if(event.type==='card.created'||event.type==='card.issued'||event.type==='card.issue_failed'||event.type==='card.frozen'||event.type==='card.unfrozen'||event.type==='card.terminated'){
            const current=await provider.getCard(providerCardId);
            await storeCard(card.customer_id,holder,current);
          }
          if(event.type==='card.funded'||event.type==='card.withdrawn'||event.type==='card.transaction'||event.type==='card.refunded'||event.type==='card.reversed'){
            const tx=provider.normalizeCardTransaction(object,providerCardId);
            await persistTransactions(card.customer_id,card,[tx]);
            await reconcileCardOperations(card.customer_id,card,[tx]);
            const eventName=transactionEvent(tx);
            await notify(card.customer_id,eventName,tx.id,{amount:(Math.abs(tx.amount)/100).toFixed(2),currency:tx.currency},tx.id+':'+tx.status,true);
          }
          if(event.type==='card.authorization_declined')await notify(card.customer_id,'card_authorization_declined',event.id,{merchant_name:String(object.merchant||'').slice(0,80),reason:String(object.reason||'').slice(0,80)},event.id,true);
        }
      }
      await db.call('/rest/v1/famipay_card_webhook_events?event_id=eq.'+encodeURIComponent(event.id),{method:'PATCH',service:true,body:{processing_status:'processed',processed_at:new Date().toISOString(),error_code:null},extraHeaders:{Prefer:'return=minimal'}});
      res.status(200).json({received:true,sandbox:true});
    }catch(error){
      await db.call('/rest/v1/famipay_card_webhook_events?event_id=eq.'+encodeURIComponent(event.id),{method:'PATCH',service:true,body:{processing_status:'retry',attempt_count:(saved?.attempt_count||0)+1,error_code:String(error?.code||'processing_failed').slice(0,80)},extraHeaders:{Prefer:'return=minimal'}}).catch(()=>{});
      throw error;
    }
  }));

  const stack=app._router?.stack;if(!Array.isArray(stack))throw new Error('Express router stack unavailable.');const index=stack.findIndex(layer=>!layer.route&&layer.handle?.toString().includes('Endpoint not found.'));if(index<0)throw new Error('Cannot mount card routes before the API not-found handler.');app.use('/api/cards',router);const added=stack.pop();stack.splice(index,0,added);
}
function rateConfigArgs(c,direction='fund'){return{p_rate_numerator:c.numerator,p_rate_denominator:c.denominator,p_fee_bps:c.feeBps,p_provider_fee_usd_cents:direction==='withdraw'?c.providerWithdraw:c.providerFund,p_rate_source:c.source,p_rate_verified_at:c.verifiedAt};}
module.exports={mountVirtualCardRoutes,withdrawalFitsMinimum,cardOperationFailureCode};
