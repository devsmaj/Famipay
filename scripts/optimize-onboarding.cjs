// Usage: node scripts/optimize-onboarding.cjs wallet.png money.png card.png phone.png
// Preserve generated alpha while encoding production WebP assets. Originals stay untouched.
const fs=require('node:fs'),path=require('node:path');
const sharp=require('../mobile/node_modules/sharp');
const names=['wallet','money','card','phone'];
const inputs=process.argv.slice(2);
if(inputs.length!==4)throw new Error('Provide the four generated PNG paths in wallet/money/card/phone order.');
const out=path.resolve(__dirname,'../assets/illustrations/onboarding');fs.mkdirSync(out,{recursive:true});
(async()=>{for(let i=0;i<names.length;i++){
 const metadata=await sharp(inputs[i]).metadata();if(!metadata.hasAlpha)throw new Error('Transparent alpha required: '+names[i]);
 const file=path.join(out,names[i]+'.webp');
 await sharp(inputs[i]).resize(720,720,{fit:'inside',withoutEnlargement:true}).webp({quality:84,alphaQuality:95,effort:6}).toFile(file);
 console.log(names[i]+': '+fs.statSync(file).size+' bytes');
}})().catch(error=>{console.error(error);process.exitCode=1;});
