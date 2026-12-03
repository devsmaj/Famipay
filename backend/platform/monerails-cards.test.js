'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createMonerailsCardsAdapter}=require('./monerails-cards');

const CARD='00000000-0000-4000-8000-000000000011';
const env={MONERAILS_MODE:'test',MONERAILS_API_KEY:'mr_test_12345678'};

test('card details are accepted only from the non-live issuer endpoint and validated before returning',async()=>{
 let requested='';
 const adapter=createMonerailsCardsAdapter({env,request:async(url)=>{requested=url;return{ok:true,status:200,json:async()=>({object:'card_details',livemode:false,card:CARD,number:'4242424242424242',cvc:'123',exp_month:12,exp_year:new Date().getUTCFullYear()+1,cardholder_name:'Test Customer'})};}});
 const details=await adapter.getCardDetails(CARD);
 assert.match(requested,new RegExp(`/cards/${CARD}/details$`));
 assert.equal(details.number,'4242424242424242');assert.equal(details.cvc,'123');
 const live=createMonerailsCardsAdapter({env,request:async()=>({ok:true,status:200,json:async()=>({object:'card_details',livemode:true,card:CARD,number:'4242424242424242',cvc:'123',exp_month:12,exp_year:new Date().getUTCFullYear()+1,cardholder_name:'Test Customer'})})});
 await assert.rejects(live.getCardDetails(CARD),/Unexpected card details response/);
});

test('issuer transaction history filters by card and validates normalized transaction states',async()=>{
 const other='00000000-0000-4000-8000-000000000012';
 const item=(id,card,status='succeeded')=>({object:'transaction',livemode:false,id,card,type:'card_funding',status,amount:2500,currency:'USD',created_at:'2026-01-02T03:04:05.000Z'});
 const adapter=createMonerailsCardsAdapter({env,request:async()=>({ok:true,status:200,json:async()=>({object:'list',has_more:false,data:[item('00000000-0000-4000-8000-000000000013',other),item('00000000-0000-4000-8000-000000000014',CARD)]})})});
 const rows=await adapter.listCardTransactions(CARD);
 assert.equal(rows.length,1);assert.equal(rows[0].id,'00000000-0000-4000-8000-000000000014');assert.equal(rows[0].amount,2500);
 const invalid=createMonerailsCardsAdapter({env,request:async()=>({ok:true,status:200,json:async()=>({object:'list',has_more:false,data:[item('00000000-0000-4000-8000-000000000015',CARD,'submitted') ]})})});
 await assert.rejects(invalid.listCardTransactions(CARD),/Unexpected card transaction response/);
});
