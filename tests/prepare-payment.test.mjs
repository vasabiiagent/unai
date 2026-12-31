import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, createPublicKey, createPrivateKey, createHash } from "node:crypto";
import { buildSecretBundle } from "../scripts/prepare-payment.mjs";
const body=Buffer.concat([Buffer.from([65]),Buffer.alloc(20,3)]);
const checksum=createHash("sha256").update(createHash("sha256").update(body).digest()).digest().subarray(0,4);
const alphabet="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
let n=BigInt("0x"+Buffer.concat([body,checksum]).toString("hex")),wallet="";
while(n){wallet=alphabet[Number(n%58n)]+wallet;n/=58n;}
const {privateKey}=generateKeyPairSync("ec",{namedCurve:"prime256v1",privateKeyEncoding:{format:"pem",type:"pkcs8"},publicKeyEncoding:{format:"pem",type:"spki"}});
const input={wallet,origin:"https://test.example",privateKey,publishedKey:JSON.stringify(createPublicKey(createPrivateKey(privateKey)).export({format:"jwk"})),rateSecret:"a".repeat(64),apiKey:"test-only"};
test("one-step setup stays fail-closed and validates matching keys",()=>{
 const bundle=buildSecretBundle(input);
 assert.equal(bundle.PAYMENTS_ENABLED,"false");
 assert.equal(bundle.UNAI_PUBLIC_ORIGIN,input.origin);
 assert.throws(()=>buildSecretBundle({...input,origin:"http://test.example"}));
 assert.throws(()=>buildSecretBundle({...input,publishedKey:JSON.stringify({kty:"EC",crv:"P-256",x:"wrong",y:"wrong"})}));
});
