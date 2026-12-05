'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeAccount, verifyAccount } = require('./platform/account-recognition');
test('Chad mobile formats preserve all eight local digits', () => {
 for (const code of ['AIRTEL','MOOV']) {
  for (const value of ['00000001','23500000001','+235 00 00 00 01','0023500000001']) assert.equal(normalizeAccount(code,value),'23500000001');
  for (const value of ['+23500000','235000000012','+23600000001']) assert.throws(()=>normalizeAccount(code,value));
 }
});
test('unknown banks and unavailable verification fail closed', async () => {
 assert.throws(()=>normalizeAccount('UNKNOWN','123456789'));
 await assert.rejects(()=>verifyAccount('MOOV','00000001'));
});
test('configured bank lengths and matching provider identity required', async () => {
 const rules = new Map([['TEST',{kind:'bank',lengths:[10],pattern:/^\d+$/}]]);
 const providers = new Map([['TEST',async account=>({verified:true,account,institution:'TEST',name:'Test Recipient'})]]);
 assert.equal((await verifyAccount('TEST','0001234567',{rules,providers})).name,'Test Recipient');
 await assert.rejects(()=>verifyAccount('TEST','12345678',{rules,providers}));
 providers.set('TEST',async()=>({verified:true,account:'wrong',institution:'TEST',name:'Test Recipient'}));
 await assert.rejects(()=>verifyAccount('TEST','0001234567',{rules,providers}));
});
