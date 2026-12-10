'use strict';
const { ApiError } = require('./supabase');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^[A-Za-z0-9._:-]{8,255}$/;
const CARD_TRANSACTION_TYPES = new Set([
 'card_funding','card_withdrawal','card_payment','card_refund','card_reversal',
 'card_fee','card_fee_refund','card_issuing_fee','card_funding_reversal'
]);
function id(v){if(!UUID.test(v||''))throw new ApiError(400,'Invalid provider identifier.');return v;}
function amount(v,min=1){if(!Number.isSafeInteger(v)||v<min||v>10000000)throw new ApiError(400,'Invalid USD cent amount.');return v;}
function createMonerailsCardsAdapter({env=process.env,request=fetch}={}){
 const enabled=env.MONERAILS_MODE==='test' && /^mr_test_[A-Za-z0-9_-]{8,}$/.test(env.MONERAILS_API_KEY||'');
 async function call(path,method='GET',body,key){
  if(!enabled)throw new ApiError(503,'Card sandbox is not configured.');
  if(method==='POST'&&!KEY.test(key||''))throw new ApiError(400,'Idempotency key required.');
  const headers={Authorization:'Bearer '+env.MONERAILS_API_KEY,Accept:'application/json'};
  if(method==='POST'){headers['Content-Type']='application/json';headers['Idempotency-Key']=key;}
  let res;try{res=await request('https://api.monerails.com/v1'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});}catch{throw new ApiError(503,'Card provider unavailable; reconcile before retrying.');}
  let data;try{data=await res.json();}catch{throw new ApiError(502,'Invalid card provider response.');}
  if(!res.ok){
   const e=data?.error||data||{};
   const codes=['parameter_missing','parameter_invalid','document_invalid','phone_invalid','country_unsupported','cardholder_underage','id_document_unsupported','permission_denied','cardholder_exists','identity_already_registered','verification_declined','rate_limited','test_limit_reached','card_minimum_balance','card_operation_in_progress','card_terminated','card_not_ready'];
   const code=codes.includes(e.code)?e.code:'provider_rejected';
   const fields=['first_name','last_name','email','phone','country','birth_date','id_document','id_number','place_of_birth','address.line1','address.city','address.state','address.postal_code','documents.front','documents.back','documents'];
   const field=fields.includes(e.param)?e.param:null;
   const stage=path==='/cardholders'?'registration':path.endsWith('/verification')?'verification':'card request';
   const rawCode=typeof e.code==='string'&&/^[A-Za-z_][A-Za-z0-9_-]{0,63}$/.test(e.code)?e.code:null;
   const rawRequestId=res.headers?.get?.('x-request-id')||e.request_id||data?.request_id;
   const requestId=typeof rawRequestId==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(rawRequestId)?rawRequestId:null;
   const endpoint=path.split('?')[0].replace(/\/[0-9a-f-]{36}(?=\/|$)/gi,'/:id');
   console.warn('Monerails failure',{stage,status:res.status,code,providerCode:rawCode,field,method,endpoint,requestId});
   throw new ApiError(res.status>=500?503:res.status,code==='card_minimum_balance'?'At least $1 must remain on the card during a normal withdrawal.': 'Issuer '+stage+': '+code.replaceAll('_',' ')+(field?' ('+field+')':''),field,'issuer_'+code);
  }
  return {pending:res.status===202,data};
 }
 function card(r,expected){const d=r.data;if(d?.object!=='card'||d.livemode!==false||d.currency!=='USD'||d.type!=='customer'||!UUID.test(d.id||'')||!UUID.test(d.cardholder||'')||(expected&&d.id!==expected)||!['pending','active','frozen','failed','terminated'].includes(d.status)||!['visa','mastercard'].includes(d.network)||(d.balance===null?!['pending','failed','terminated'].includes(d.status):!Number.isSafeInteger(d.balance)||d.balance<0))throw new ApiError(502,'Unexpected card response.');return {pending:r.pending,id:d.id,cardholder:d.cardholder,status:d.status,network:d.network,balance:d.balance??0,currency:d.currency,last4:/^\d{4}$/.test(d.last4||'')?d.last4:null};}
 function details(r,expected){const d=r.data;if(d?.object!=='card_details'||d.livemode!==false||d.card!==expected||!/^\d{12,19}$/.test(d.number||'')||!/^\d{3,4}$/.test(d.cvc||'')||!Number.isInteger(d.exp_month)||d.exp_month<1||d.exp_month>12||!Number.isInteger(d.exp_year)||d.exp_year<new Date().getUTCFullYear()||typeof d.cardholder_name!=='string'||!d.cardholder_name.trim())throw new ApiError(502,'Unexpected card details response.');return {number:d.number,cvc:d.cvc,exp_month:d.exp_month,exp_year:d.exp_year,cardholder_name:d.cardholder_name};}
 function transaction(d,expectedCard){if(d?.object!=='transaction'||d.livemode!==false||d.card!==expectedCard||!UUID.test(d.id||'')||!CARD_TRANSACTION_TYPES.has(d.type)||!['pending','succeeded','failed','reversed'].includes(d.status)||!Number.isSafeInteger(d.amount)||d.currency!=='USD'||!Number.isFinite(Date.parse(d.created_at||'')))throw new ApiError(502,'Unexpected card transaction response.');return {id:d.id,type:d.type,status:d.status,amount:d.amount,currency:d.currency,merchant_name:typeof d.counterparty==='string'?d.counterparty.slice(0,120):typeof d.description==='string'?d.description.slice(0,120):null,occurred_at:new Date(d.created_at).toISOString()};}
 function holder(r,expected){const d=r.data;if(d?.object!=='cardholder'||d.livemode!==false||d.type!=='customer'||!UUID.test(d.id||'')||(expected&&expected!==d.id)||!['pending','in_review','verified','rejected'].includes(d.verification?.status))throw new ApiError(502,'Unexpected cardholder response.');return {id:d.id,status:d.verification.status,pending:r.pending};}
 return Object.freeze({enabled,
  async createCardholder(details,key){return holder(await call('/cardholders','POST',{...details,type:'customer'},key));},
  async verifyCardholder(holderId,details,key){return holder(await call('/cardholders/'+id(holderId)+'/verification','POST',details,key),holderId);},
  async getCardholder(holderId){return holder(await call('/cardholders/'+id(holderId)),holderId);},
  async issueCard({cardholder,network,initialDebitCents},key){if(!['visa','mastercard'].includes(network))throw new ApiError(400,'Invalid card network.');const h=await this.getCardholder(cardholder);if(h.status!=='verified')throw new ApiError(409,'Cardholder verification required.');const c=card(await call('/cards','POST',{cardholder:id(cardholder),type:'customer',network,amount:amount(initialDebitCents,100),label:'FAMIPAY Virtual Card',single_use:false},key));if(c.cardholder!==cardholder||c.network!==network)throw new ApiError(502,'Card ownership mismatch.');return c;},
  async listCustomerCards(holderId){
    id(holderId);
    const cards=[],seen=new Set();let cursor=null;
    for(let page=0;page<10;page++){
      const r=await call('/cards?cardholder='+encodeURIComponent(holderId)+'&limit=100'+(cursor?'&starting_after='+encodeURIComponent(cursor):''));
      const d=r.data;
      if(d?.object!=='list'||!Array.isArray(d.data)||typeof d.has_more!=='boolean'||d.data.length>100)throw new ApiError(502,'Invalid issuer card list.');
      for(const item of d.data){const c=card({data:item,pending:false});if(c.cardholder!==holderId||seen.has(c.id))throw new ApiError(502,'Invalid issuer card ownership or pagination.');seen.add(c.id);cards.push(c);}
      if(!d.has_more)return cards;
      if(!d.data.length)throw new ApiError(502,'Invalid issuer pagination.');
      cursor=cards[cards.length-1].id;
    }
    throw new ApiError(503,'Issuer card list exceeds reconciliation limit.');
  },
  async getCard(cardId){return card(await call('/cards/'+id(cardId)),cardId);},
  async getCardDetails(cardId){const cardIdValid=id(cardId);return details(await call('/cards/'+cardIdValid+'/details'),cardIdValid);},
  normalizeCardTransaction(data,cardId){return transaction(data,id(cardId));},
  async listCardTransactions(cardId){
    const cardIdValid=id(cardId),transactions=[],seen=new Set();let cursor=null;
    for(let page=0;page<10;page++){
      const r=await call('/transactions?limit=100'+(cursor?'&starting_after='+encodeURIComponent(cursor):''));
      const d=r.data;
      if(d?.object!=='list'||!Array.isArray(d.data)||typeof d.has_more!=='boolean'||d.data.length>100)throw new ApiError(502,'Invalid issuer transaction list.');
      for(const item of d.data){
        if(item?.card!==cardIdValid)continue;
        const tx=transaction(item,cardIdValid);
        if(!seen.has(tx.id)){seen.add(tx.id);transactions.push(tx);}
      }
      if(!d.has_more)return transactions;
      if(!d.data.length)throw new ApiError(502,'Invalid issuer transaction pagination.');
      cursor=d.data[d.data.length-1]?.id;
      if(!UUID.test(cursor||''))throw new ApiError(502,'Invalid issuer transaction cursor.');
    }
    throw new ApiError(503,'Issuer transaction history exceeds reconciliation limit.');
  },
  async fund(cardId,cents,key){return card(await call('/cards/'+id(cardId)+'/fund','POST',{amount:amount(cents)},key),cardId);},
  async withdraw(cardId,cents,key){return card(await call('/cards/'+id(cardId)+'/withdraw','POST',{amount:amount(cents)},key),cardId);},
  async freeze(cardId,key){return card(await call('/cards/'+id(cardId)+'/freeze','POST',{},key),cardId);},
  async terminate(cardId,key){return card(await call('/cards/'+id(cardId)+'/terminate','POST',{},key),cardId);},
  async unfreeze(cardId,key){return card(await call('/cards/'+id(cardId)+'/unfreeze','POST',{},key),cardId);}
 });
}
module.exports={createMonerailsCardsAdapter};
