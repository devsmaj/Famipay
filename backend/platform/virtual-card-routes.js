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

function mountVirtualCardRoutes(app,{env=process.env,db,fetch:fetchImpl=globalThis.fetch}={}){
  if(!app||!db)throw new TypeError('Express app and database adapter are required.');
  const router=express.Router();
  const notifications=createNotificationService(db);
  async function notify(user,event,reference,params={},dedupe=reference){
    try{await notifications.create({customerId:user,category:'transaction',eventType:event,translationKey:'notifications.cards.'+event,params,relatedReference:reference,dedupeKey:'card:'+user+':'+event+':'+dedupe});}
    catch(e){console.warn('Card notification persistence failed',{event,status:Number(e?.status)||500});}
  }
  const provider=createMonerailsCardsAdapter({env,request:fetchImpl});
  const enabled=env.MONERAILS_MODE==='test'&&env.FAMIPAY_SANDBOX_CARDS==='true'&&provider.enabled&&env.SUPABASE_SERVICE_ROLE_KEY;
  const run=fn=>(req,res,next)=>Promise.resolve(fn(req,res)).catch(next);
  const requireEnabled=()=>{if(!enabled)throw new ApiError(503,'Virtual card sandbox is not enabled.');};
  const key=req=>{const value=req.get('Idempotency-Key');if(typeof value!=='string'||!IDEM.test(value))throw new ApiError(400,'A unique idempotency key is required.');return value;};
  router.use(async(req,res,next)=>{try{if(req.user?.id&&req.token){if(!['customer','admin'].includes(req.user.role))throw new ApiError(403,'Access denied.');return next();}const token=/^Bearer (\S+)$/.exec(req.headers.authorization||'')?.[1];if(!token)throw new ApiError(401,'Please sign in.');const firebaseConfigured=Boolean(env.FIREBASE_SERVICE_ACCOUNT_JSON||env.FIREBASE_USE_APPLICATION_DEFAULT==='true'||env.GOOGLE_APPLICATION_CREDENTIALS);if(firebaseConfigured&&token.split('.').length===3){const auth=await authenticateFirebase(token,{env,db});req.user=auth.profile;req.token=auth.supabaseToken;}else{req.user=await db.authenticate(token);req.token=token;}if(!['customer','admin'].includes(req.user.role))throw new ApiError(403,'Access denied.');next();}catch(e){next(e);}});
  async function ownCard(req){if(!UUID.test(req.params.id||''))throw new ApiError(400,'Invalid card identifier.');const rows=await db.rows('famipay_cards',`select=id,customer_id,cardholder_id,provider_card_id,network,status,masked_number,balance_minor,currency,created_at&id=eq.${req.params.id}&customer_id=eq.${encodeURIComponent(req.user.id)}&environment=eq.test&limit=1`,null,true);if(!rows?.[0])throw new ApiError(404,'Card was not found.');return rows[0];}
  async function ownHolder(user){const rows=await db.rows('famipay_cardholders',`select=id,customer_id,provider_cardholder_id,status,provider_status,identity_consent_at,identity_consent_reference&customer_id=eq.${encodeURIComponent(user)}&environment=eq.test&limit=1`,null,true);return rows?.[0]||null;}
  async function storeCard(user,holder,card){if(!CARD_STATUSES.has(card.status)||!Number.isSafeInteger(card.balance)||card.balance<0)throw new ApiError(502,'Provider returned invalid card state.');const saved=await db.rpc('famipay_card_store_card',{p_customer:user,p_cardholder:holder.id,p_provider_card:card.id,p_network:card.network,p_status:card.status,p_masked:card.last4?'•••• •••• •••• '+card.last4:null,p_balance:card.balance,p_payload:{pending:card.pending===true}},null,true);await notify(user,({active:'card_issued',pending:'card_pending',failed:'card_failed',terminated:'card_terminated',frozen:'card_frozen'})[card.status],card.id,{last4:card.last4||''});return saved;}
  function rateConfig(){const numerator=Number(env.FAMIPAY_CARD_RATE_XAF_NUMERATOR),denominator=Number(env.FAMIPAY_CARD_RATE_USD_DENOMINATOR),feeBps=Number(env.FAMIPAY_CARD_FX_FEE_BPS),providerFund=Number(env.FAMIPAY_CARD_PROVIDER_FUND_FEE_CENTS),providerWithdraw=Number(env.FAMIPAY_CARD_PROVIDER_WITHDRAW_FEE_CENTS),verifiedAt=env.FAMIPAY_CARD_RATE_VERIFIED_AT,source=env.FAMIPAY_CARD_RATE_SOURCE;const date=Date.parse(verifiedAt||'');if(!Number.isSafeInteger(numerator)||numerator<=0||!Number.isSafeInteger(denominator)||denominator<=0||!Number.isInteger(feeBps)||feeBps<0||feeBps>10000||!Number.isSafeInteger(providerFund)||providerFund<0||!Number.isSafeInteger(providerWithdraw)||providerWithdraw<0||!source||!Number.isFinite(date)||date>Date.now()||Date.now()-date>15*60*1000)throw new ApiError(503,'A recent verified exchange rate and fee schedule are not configured.');return{numerator,denominator,feeBps,providerFund,providerWithdraw,verifiedAt:new Date(date).toISOString(),source};}
  async function recoverCards(user,holder){
    if(!holder?.provider_cardholder_id)return [];
    let cards;try{cards=await provider.listCustomerCards(holder.provider_cardholder_id);}catch(e){console.warn('Card recovery failed',{stage:'issuer_list',status:Number(e.status)||500,code:e.code||'unknown'});throw e;}
    for(const card of cards){try{await storeCard(user,holder,card);}catch(e){console.warn('Card recovery failed',{stage:'database_store',status:Number(e.status)||500,code:e.code||'unknown'});throw e;}}
    return cards;
  }
  router.get('/',run(async(req,res)=>{if(enabled)await recoverCards(req.user.id,await ownHolder(req.user.id));const rows=await db.rows('famipay_cards',`select=id,customer_id,cardholder_id,provider_card_id,network,status,masked_number,balance_minor,currency,created_at&customer_id=eq.${encodeURIComponent(req.user.id)}&environment=eq.test&order=created_at.desc&limit=100`,null,true);res.set('Cache-Control','no-store').json({cards:Array.isArray(rows)?rows:[],sandbox:true});}));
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
    res.set('Cache-Control','no-store').json({cardholder:result,profile,sandbox:true});
  }));
  router.post('/cardholder',run(async(req,res)=>{
    requireEnabled();
    if(await db.rpc('famipay_identity_status',{p_user:req.user.id},null,true)!=='verified')throw new ApiError(403,'Identity verification is required.');
    if(req.body?.consent!==true)throw new ApiError(400,'Consent to share identity details with the card issuer is required.');
    const user=req.user.id,existing=await ownHolder(user);
    let current=existing?await provider.getCardholder(existing.provider_cardholder_id):null;
    if(current&&['verified','in_review'].includes(current.status))return res.set('Cache-Control','no-store').json({cardholder:current,sandbox:true});
    const stored=await db.rows('famipay_kyc_cardholder_profiles','customer_id=eq.'+encodeURIComponent(user)+'&select=encrypted_profile,nonce,auth_tag,identity_verification_id&limit=1',null,true);
    if(!stored?.[0])throw new ApiError(409,'Complete and save your verified personal information before cardholder registration.');
    const profile=decryptProfile(stored[0],env);
    const identityId=stored[0].identity_verification_id;
    const approved=await db.rows('identity_verifications','id=eq.'+encodeURIComponent(identityId)+'&user_id=eq.'+encodeURIComponent(user)+'&status=eq.approved&select=id,document_type,document_front_path,document_back_path&limit=1',null,true);
    const evidence=approved?.[0];if(!evidence||!['td_passport','td_national_id'].includes(evidence.document_type))throw new ApiError(409,'The saved KYC profile is not linked to approved identity documents.');
    const stable=crypto.createHash('sha256').update(user+':'+evidence.id).digest('hex');
    const consentAt=existing?.identity_consent_at||new Date().toISOString(),consentRef=existing?.identity_consent_reference||evidence.id;
    const save=h=>db.rpc('famipay_card_store_cardholder',{p_customer:user,p_provider:h.id,p_status:h.status,p_provider_status:h.status,p_consent_at:consentAt,p_consent_reference:consentRef,p_metadata:{}},null,true);
    const first_name=profile.given_names.trim().split(/\\s+/).slice(0,5).join(' ');
    const last_name=profile.surname;
    const email=profile.email,phone=profile.phone,country=profile.country_of_residence,birth_date=profile.date_of_birth;
    const id_number=profile.document_number,place_of_birth=profile.place_of_birth;
    const address={line1:profile.residential_address,city:profile.city,state:profile.region};
    if(profile.postal_code)address.postal_code=profile.postal_code;
    if(!current){
      const read=async(path,side)=>{
        if(path!==user+'/'+evidence.id+'/'+side+'.jpg')throw new ApiError(409,'Approved document path is invalid.');
        const response=await fetchImpl(db.url+'/storage/v1/object/authenticated/famipay-identity-documents/'+path.split('/').map(encodeURIComponent).join('/'),{headers:{apikey:env.SUPABASE_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY},signal:AbortSignal.timeout(15000)});
        if(!response.ok)throw new ApiError(503,'Approved document could not be retrieved.');
        const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>4*1024*1024||bytes.length<3||bytes[0]!==255||bytes[1]!==216)throw new ApiError(409,'Issuer requires a valid JPEG document under 4 MB.');
        return 'data:image/jpeg;base64,'+bytes.toString('base64');
      };
      const documents={front:await read(evidence.document_front_path,'front')};
      if(evidence.document_type==='td_national_id')documents.back=await read(evidence.document_back_path,'back');
      current=await provider.createCardholder({first_name,last_name,email,phone,country,birth_date,id_document:evidence.document_type==='td_passport'?'passport':'national_id',documents},'holder-'+stable);
      await save(current);
    }
    const verificationKey=crypto.createHash('sha256').update(stable+':'+key(req)).digest('hex');
    current=await provider.verifyCardholder(current.id,{id_number,birth_date,place_of_birth,address},'verify-'+verificationKey);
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
    const recovered=await recoverCards(req.user.id,holder);
    if(recovered.some(c=>['pending','active','frozen'].includes(c.status)))throw new ApiError(409,'An issuer card already exists. Refresh your cards.');
    const existing=await db.rows('famipay_cards',`select=id,status,network&customer_id=eq.${encodeURIComponent(req.user.id)}&environment=eq.test&status=in.(pending,active,frozen)&limit=1`,null,true);
    if(existing?.length)throw new ApiError(409,'A virtual card already exists. Refresh your cards before requesting another.');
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

  router.post('/quote',run(async(req,res)=>{requireEnabled();const config=rateConfig();const status=await db.rpc('famipay_identity_status',{p_user:req.user.id},null,true);if(status!=='verified')throw new ApiError(403,'Identity verification is required.');const cardId=req.body?.card_id;if(!UUID.test(cardId||''))throw new ApiError(400,'Choose an active card.');const direction=req.body?.direction;if(!['fund','withdraw'].includes(direction))throw new ApiError(400,'Choose card funding or withdrawal.');const xaf=Number(req.body?.xaf_amount);if(!Number.isSafeInteger(xaf)||xaf<100)throw new ApiError(400,'Enter at least 100 XAF.');const card=await ownCard({params:{id:cardId},user:req.user});if(card.status!=='active')throw new ApiError(409,'Card must be active.');const quote=await db.rpc('famipay_card_create_fx_quote',{p_customer:req.user.id,p_card:card.id,p_direction:direction,p_xaf_amount:xaf,p_rate_numerator:config.numerator,p_rate_denominator:config.denominator,p_fee_bps:config.feeBps,p_provider_fee_usd_cents:direction==='fund'?config.providerFund:config.providerWithdraw,p_rate_source:config.source,p_rate_verified_at:config.verifiedAt,p_idempotency_key:key(req)},null,true);res.set('Cache-Control','no-store').json({quote,sandbox:true});}));
  router.post('/operations/:quoteId/authorize',run(async(req,res)=>{requireEnabled();const quoteId=req.params.quoteId;if(!UUID.test(quoteId||''))throw new ApiError(400,'Invalid quote.');const idem=key(req);const pinHash=await verifyPaymentPin({db,env,userId:req.user.id,pin:req.body?.payment_pin});const started=await db.rpc('famipay_card_begin_operation',{p_customer:req.user.id,p_quote:quoteId,p_idempotency_key:idem,p_expected_pin_hash:pinHash},null,true);const op=started?.operation;if(!op?.id)throw new ApiError(503,'Card operation could not be reserved.');if(started.duplicate)return res.status(200).set('Cache-Control','no-store').json({operation:op,duplicate:true,sandbox:true});const amount=Number(op.amount_minor);try{const result=op.operation==='fund'?await provider.fund((await ownCard({params:{id:op.card_id},user:req.user})).provider_card_id,amount,idem):await provider.withdraw((await ownCard({params:{id:op.card_id},user:req.user})).provider_card_id,amount,idem);const current=await provider.getCard(result.id);const success=op.operation==='fund'?current.balance>=Number(result.balance):current.balance<=Number((await ownCard({params:{id:op.card_id},user:req.user})).balance_minor)-amount;const finalStatus=result.pending||!success?'reconciliation_required':'successful';const settled=await db.rpc('famipay_card_settle_operation',{p_operation:op.id,p_status:finalStatus,p_provider_operation:result.id,p_confirmed_balance:current.balance,p_failure_code:null},null,true);if(finalStatus==='successful'){const eventType=op.operation==='fund'?'card_funding_success':'card_withdrawal_success';await db.rpc('famipay_card_record_operation',{p_customer:req.user.id,p_card:op.card_id,p_operation:op.operation,p_idempotency:idem,p_provider:result.id,p_status:'successful',p_amount:amount,p_currency:'USD',p_payload:{}},null,true); await notify(req.user.id,eventType,op.id,{amount:(amount/100).toFixed(2),currency:'USD'}); }return res.status(finalStatus==='successful'?200:202).set('Cache-Control','no-store').json({operation:settled.operation,provider_status:current.status,sandbox:true});}catch(error){await db.rpc('famipay_card_settle_operation',{p_operation:op.id,p_status:'reconciliation_required',p_provider_operation:null,p_confirmed_balance:null,p_failure_code:'provider_outcome_uncertain'},null,true);throw new ApiError(503,'Provider result is uncertain; funds are held for reconciliation. Do not retry with a new key.');}}));
  router.get('/operations/:id',run(async(req,res)=>{if(!UUID.test(req.params.id||''))throw new ApiError(400,'Invalid operation identifier.');const result=await db.rpc('famipay_card_owned_operation',{p_customer:req.user.id,p_operation:req.params.id},null,true);if(!result?.operation)throw new ApiError(404,'Card operation was not found.');const op=result.operation;if(['pending','reconciliation_required'].includes(op.status)&&op.card_id){const card=await ownCard({params:{id:op.card_id},user:req.user});const current=await provider.getCard(card.provider_card_id);if(op.operation==='fund'&&current.balance>=Number(card.balance_minor)+Number(op.amount_minor)){const settled=await db.rpc('famipay_card_settle_operation',{p_operation:op.id,p_status:'successful',p_provider_operation:op.provider_operation_id,p_confirmed_balance:current.balance,p_failure_code:null},null,true);return res.set('Cache-Control','no-store').json({operation:settled.operation,sandbox:true});} }res.set('Cache-Control','no-store').json({operation:op,sandbox:true});}));
  router.post('/:id/fund',run(async(req,res)=>{requireEnabled();const card=await ownCard(req);const cents=Number(req.body?.usd_cents);if(!Number.isSafeInteger(cents)||cents<1)throw new ApiError(400,'Enter a positive USD cent amount.');const quote=await db.rpc('famipay_card_create_fx_quote',{p_customer:req.user.id,p_card:card.id,p_direction:'fund',p_xaf_amount:Number(req.body?.xaf_amount),...rateConfigArgs(rateConfig()),p_idempotency_key:key(req)},null,true);res.status(201).set('Cache-Control','no-store').json({quote,sandbox:true});}));
  router.post('/:id/withdraw',run(async(req,res)=>{requireEnabled();const card=await ownCard(req);const quote=await db.rpc('famipay_card_create_fx_quote',{p_customer:req.user.id,p_card:card.id,p_direction:'withdraw',p_xaf_amount:Number(req.body?.xaf_amount),...rateConfigArgs(rateConfig()),p_idempotency_key:key(req)},null,true);res.status(201).set('Cache-Control','no-store').json({quote,sandbox:true});}));
  for(const action of ['freeze','unfreeze'])router.post('/:id/'+action,run(async(req,res)=>{requireEnabled();const card=await ownCard(req);await verifyPaymentPin({db,env,userId:req.user.id,pin:req.body?.payment_pin});const current=await provider.getCard(card.provider_card_id);if(action==='freeze'&&current.status==='frozen'||action==='unfreeze'&&current.status==='active')return res.set('Cache-Control','no-store').json({card:current,unchanged:true,sandbox:true});const changed=action==='freeze'?await provider.freeze(card.provider_card_id,key(req)):await provider.unfreeze(card.provider_card_id,key(req));const holder=await ownHolder(req.user.id);const saved=await db.rpc('famipay_card_store_card',{p_customer:req.user.id,p_cardholder:holder.id,p_provider_card:changed.id,p_network:changed.network,p_status:changed.status,p_masked:changed.last4?'•••• •••• •••• '+changed.last4:null,p_balance:changed.balance,p_payload:{}},null,true);await notify(req.user.id,action==='freeze'?'card_frozen':'card_unfrozen',changed.id,{last4:changed.last4||''},action==='freeze'?changed.id:key(req));res.set('Cache-Control','no-store').json({card:saved,sandbox:true});}));
  router.get('/:id/transactions',run(async(req,res)=>{const card=await ownCard(req);const limit=Math.min(100,Math.max(1,Number.parseInt(req.query.limit,10)||30));const offset=Math.max(0,Number.parseInt(req.query.offset,10)||0);const rows=await db.rows('famipay_card_transactions',`select=id,provider_transaction_id,transaction_type,status,amount_minor,currency,merchant_name,reference,occurred_at&card_id=eq.${card.id}&customer_id=eq.${encodeURIComponent(req.user.id)}&order=occurred_at.desc&limit=${limit}&offset=${offset}`,null,true);res.set('Cache-Control','no-store').json({transactions:Array.isArray(rows)?rows:[],limit,offset,sandbox:true});}));

  // Keep raw webhook evidence verifiable: createApp captures original bytes for this path.
  router.post('/webhook',run(async(req,res)=>{if(env.MONERAILS_MODE!=='test'||!env.MONERAILS_WEBHOOK_SECRET)throw new ApiError(503,'Sandbox webhook is not configured.');const raw=req.rawBody;if(!Buffer.isBuffer(raw))throw new ApiError(400,'Raw webhook body is unavailable.');const eventId=req.get('Monerail-Event-Id');const signature=req.get('Monerail-Signature');const match=/t=(\d{10}),v1=([a-f0-9]{64})/i.exec(signature||'');if(!UUID.test(eventId||'')||!match||Math.abs(Date.now()/1000-Number(match[1]))>300)throw new ApiError(400,'Invalid webhook signature or timestamp.');const expected=crypto.createHmac('sha256',env.MONERAILS_WEBHOOK_SECRET).update(match[1]+'.').update(raw).digest();const supplied=Buffer.from(match[2],'hex');if(supplied.length!==expected.length||!crypto.timingSafeEqual(supplied,expected))throw new ApiError(400,'Invalid webhook signature.');let event;try{event=JSON.parse(raw.toString('utf8'));}catch{throw new ApiError(400,'Invalid webhook JSON.');}if(event?.id!==eventId||event?.object!=='event'||event?.livemode!==false||typeof event.type!=='string'||!event.type.startsWith('card.')&&!event.type.startsWith('cardholder.')&&!event.type.startsWith('transaction.'))throw new ApiError(400,'Unsupported sandbox card event.');const payload=JSON.parse(JSON.stringify(event));if(payload.data?.object){for(const k of ['number','pan','cvv','cvc','pin','card_number'])delete payload.data.object[k];}await db.rpc('famipay_card_record_webhook',{p_event_id:event.id,p_event_type:event.type,p_livemode:false,p_payload:payload},null,true);res.status(200).json({received:true,sandbox:true,reconciliation:'event persisted; financial settlement awaits provider operation verification'});}));

  const stack=app._router?.stack;if(!Array.isArray(stack))throw new Error('Express router stack unavailable.');const index=stack.findIndex(layer=>!layer.route&&layer.handle?.toString().includes('Endpoint not found.'));if(index<0)throw new Error('Cannot mount card routes before the API not-found handler.');app.use('/api/cards',router);const added=stack.pop();stack.splice(index,0,added);
}
function rateConfigArgs(c){return{p_rate_numerator:c.numerator,p_rate_denominator:c.denominator,p_fee_bps:c.feeBps,p_provider_fee_usd_cents:c.providerFund,p_rate_source:c.source,p_rate_verified_at:c.verifiedAt};}
module.exports={mountVirtualCardRoutes};
