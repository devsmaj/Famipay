'use strict';
const { ApiError } = require('./supabase');
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^[A-Za-z0-9._:-]{8,255}$/;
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
   const codes=['parameter_missing','parameter_invalid','document_invalid','phone_invalid','country_unsupported','cardholder_underage','id_document_unsupported','permission_denied','cardholder_exists','identity_already_registered','verification_declined','rate_limited','test_limit_reached'];
   const code=codes.includes(e.code)?e.code:'provider_rejected';
   const fields=['first_name','last_name','email','phone','country','birth_date','id_document','id_number','place_of_birth','address.line1','address.city','address.state','address.postal_code','documents.front','documents.back','documents'];
   const field=fields.includes(e.param)?e.param:null;
   const stage=path==='/cardholders'?'registration':path.endsWith('/verification')?'verification':'card request';
   console.warn('Monerails failure',{stage,status:res.status,code,field});
   throw new ApiError(res.status>=500?503:res.status,'Issuer '+stage+': '+code.replaceAll('_',' ')+(field?' ('+field+')':''),field,'issuer_'+code);
  }
  return {pending:res.status===202,data};
 }
 function card(r,expected){const d=r.data;if(d?.object!=='card'||d.livemode!==false||d.currency!=='USD'||d.type!=='customer'||!UUID.test(d.id||'')||!UUID.test(d.cardholder||'')||(expected&&d.id!==expected)||!['pending','active','frozen','failed','terminated'].includes(d.status)||!['visa','mastercard'].includes(d.network)||(d.balance===null?!['pending','failed','terminated'].includes(d.status):!Number.isSafeInteger(d.balance)||d.balance<0))throw new ApiError(502,'Unexpected card response.');return {pending:r.pending,id:d.id,cardholder:d.cardholder,status:d.status,network:d.network,balance:d.balance??0,currency:d.currency,last4:/^\d{4}$/.test(d.last4||'')?d.last4:null};}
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
  async fund(cardId,cents,key){return card(await call('/cards/'+id(cardId)+'/fund','POST',{amount:amount(cents)},key),cardId);},
  async withdraw(cardId,cents,key){return card(await call('/cards/'+id(cardId)+'/withdraw','POST',{amount:amount(cents)},key),cardId);},
  async freeze(cardId,key){return card(await call('/cards/'+id(cardId)+'/freeze','POST',{},key),cardId);},
  async unfreeze(cardId,key){return card(await call('/cards/'+id(cardId)+'/unfreeze','POST',{},key),cardId);}
 });
}
module.exports={createMonerailsCardsAdapter};
