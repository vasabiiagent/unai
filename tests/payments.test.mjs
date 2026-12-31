import test from "node:test";
import assert from "node:assert/strict";
import {confirmedPayment,invoiceAmount,formatAmount,handler} from "../functions/api/_payments.mjs";
import {createHash} from "node:crypto";
function testAddress(){const b=Buffer.concat([Buffer.from([65]),Buffer.alloc(20,9)]);const digest=createHash("sha256").update(createHash("sha256").update(b).digest()).digest();let n=BigInt("0x"+Buffer.concat([b,digest.subarray(0,4)]).toString("hex")),s="";const a="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";while(n){s=a[Number(n%58n)]+s;n/=58n;}return s;}
const wallet=testAddress(),txid="a".repeat(64),now=Date.now();
const row={id:123,plan:"personal",created_at:now-1000,expires_at:now+1000};
const B58="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const tronHex=s=>{let n=0n;for(let c of s)n=n*58n+BigInt(B58.indexOf(c));return n.toString(16).slice(2,42);};
const log={address:tronHex("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"),topics:["ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef","0".repeat(64),"0".repeat(24)+tronHex(wallet)],data:BigInt(invoiceAmount(row)).toString(16).padStart(64,"0")};
const receipt={id:txid,blockTimeStamp:now,receipt:{result:"SUCCESS"},log:[log]};
test("deterministic unique invoice amounts and correct genuine receipt",async()=>{assert.equal(invoiceAmount(row),8999877);assert.equal(formatAmount(invoiceAmount(row)),"8.999877");assert.equal(await confirmedPayment(receipt,row,wallet,txid),true);});
test("reject failed, old, missing, duplicate, wrong amount, token and recipient",async()=>{for(const r of [{...receipt,result:"FAILED"},{...receipt,receipt:{result:"REVERT"}},{...receipt,blockTimeStamp:now-2000},{...receipt,blockTimeStamp:now+2000},{...receipt,id:"b".repeat(64)},{...receipt,log:[]},{...receipt,log:[log,log]},{...receipt,log:[{...log,address:"0".repeat(40)}]},{...receipt,log:[{...log,data:"0".repeat(64)}]},{...receipt,log:[{...log,topics:[log.topics[0],log.topics[1],"0".repeat(64)]}]}])assert.equal(await confirmedPayment(r,row,wallet,txid),false);});
test("disabled by default",async()=>{const r=await handler({request:new Request("https://example.invalid/api/invoice",{method:"POST"}),env:{}},"create");assert.equal(r.status,503);});
