import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,cpSync,readFileSync,rmSync,existsSync,realpathSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {verifyLicense} from "../public/license.js";
function testAddress(){const b=Buffer.concat([Buffer.from([65]),Buffer.alloc(20,7)]);const digest=createHash("sha256").update(createHash("sha256").update(b).digest()).digest();let n=BigInt("0x"+Buffer.concat([b,digest.subarray(0,4)]).toString("hex")),s="";const a="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";while(n){s=a[Number(n%58n)]+s;n/=58n;}return s;}
test("operator configuration and paid activation, no live payments",async()=>{const t=mkdtempSync(join(realpathSync(tmpdir()),"unai-test-"));try{const project=join(t,"project"),home=join(t,"private");for(const path of ["scripts","public","package.json"])cpSync(resolve(path),join(project,path),{recursive:true});const run=(...args)=>spawnSync(process.execPath,[join(project,"scripts/admin.mjs"),...args],{cwd:project,env:{...process.env,UNAI_ADMIN_HOME:home},encoding:"utf8"});const addr=testAddress();assert.equal(run("setup","invalid","test@example.invalid").status,1);const result=run("setup",addr,"test@example.invalid");assert.equal(result.status,0,result.stderr);const {config}=await import(pathToFileURL(join(project,"public/config.js")));assert.equal(config.wallet,addr);assert.match(readFileSync(join(project,"public/payment-qr.svg"),"utf8"),/<svg/);assert.equal(existsSync(join(home,"signing.private.pem")),true);const tx="a".repeat(64);assert.equal(run("issue","personal",tx).status,1);const issued=run("issue","personal",tx,"--verified");assert.equal(issued.status,0,issued.stderr);const decoded=await verifyLicense(issued.stdout.trim(),config.publicKey);assert.equal(decoded.plan,"personal");assert.equal(run("issue","professional",tx,"--verified").status,1);assert.equal(await verifyLicense(issued.stdout.trim(),config.publicKey,decoded.exp+1),null);}finally{rmSync(t,{recursive:true,force:true});}});
