'use strict';
const {createHash,randomUUID}=require('node:crypto');
const sha512=value=>createHash('sha512').update(value,'utf8').digest('hex');
function signAccountValidation({clientId,affiliateCode,sourceCode,ipAddress,secretKey,requestType,accountNo,bankCode,requestId=randomUUID()}){
 const values=[clientId,affiliateCode,sourceCode,requestId,requestType,ipAddress,accountNo,bankCode,secretKey];
 if(values.some(v=>typeof v!=='string'||!v.trim()))throw new Error('Missing Ecobank validation configuration');
 if(!/^\d{6,34}$/.test(accountNo))throw new Error('Invalid account number');
 const header={clientId,affiliateCode,sourceCode,requestId,requestType,ipAddress};
 const prefix=clientId+affiliateCode+sourceCode+requestId+requestType+ipAddress;
 const requestToken=sha512(prefix+secretKey);
 const secureHash=sha512(prefix+accountNo+bankCode+requestToken+secretKey);
 return { ...header,accountNo,bankCode,requestToken,secureHash };
}
module.exports={signAccountValidation};
