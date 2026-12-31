import { createHmac, randomBytes, createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve, join } from "node:path";
import { config } from "../public/config.js";
import { validAddress } from "./admin.mjs";

const origin="https://unai.mehrad-connect.workers.dev";
try {
  const localFile=readFileSync(new URL("../public/config.js",import.meta.url),"utf8");
  const remote=await fetch(origin+"/config.js",{cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!remote.ok||await remote.text()!==localFile)throw Error("Live public config differs from this checkout. Pull and wait for deployment.");
  const secret=readFileSync(join(resolve(process.env.UNAI_ADMIN_HOME||join(homedir(),".unai-admin")),"rate.secret"),"utf8");
  const stamp=String(Date.now()),nonce=randomBytes(16).toString("hex"),msg="UNAI readiness v1:"+stamp+":"+nonce;
  const proof=createHmac("sha256",secret).update(msg).digest("hex");
  const res=await fetch(origin+"/api/readiness",{method:"POST",headers:{"x-unai-time":stamp,"x-unai-nonce":nonce,"x-unai-proof":proof},signal:AbortSignal.timeout(25000)});
  if(!res.ok)throw Error("Live preflight unavailable. Wait for deployment, check clock and keep checkout disabled.");
  const data=await res.json(),key=createPublicKey({key:JSON.parse(config.publicKey),format:"jwk"});
  const results={
    "Public config matches deployment":true,
    "D1 invoice schema":data.checks?.database===true,
    "TRON read-only confirmed block":data.checks?.tronGrid===true,
    "Worker signing key matches public key":data.checks?.signingKey===true&&typeof data.proof==="string"&&verify("sha256",Buffer.from(msg),{key,dsaEncoding:"ieee-p1363"},Buffer.from(data.proof,"base64")),
    "Receiving address matches":validAddress(config.wallet)&&data.wallet===config.wallet,
    "Public checkout remains disabled":data.checkoutDisabled===true
  };
  for(const [name,ok] of Object.entries(results))console.log((ok?"PASS ":"FAIL ")+name);
  if(!Object.values(results).every(Boolean))process.exitCode=1;
  else console.log("Read-only preflight passed. No funds sent, no invoices created. A real payment is not yet validated.");
} catch(e){console.error("Preflight failed: "+e.message);process.exitCode=1;}
