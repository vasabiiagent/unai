const B58="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const TRANSFER="ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const USDT="TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t";
const DAY=86400000;
export const price={personal:9000000,professional:29000000};
const b64url=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
const hash=async s=>hex(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
async function tronHex(addr){
 if(!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(addr))throw Error("Invalid configured TRON address");
 let n=0n;for(const c of addr)n=n*58n+BigInt(B58.indexOf(c));
 let s=n.toString(16);if(s.length!==50||!s.startsWith("41"))throw Error("Invalid configured TRON address");
 const bytes=Uint8Array.from(s.match(/../g),p=>parseInt(p,16));
 const checksum=hex(await crypto.subtle.digest("SHA-256",await crypto.subtle.digest("SHA-256",bytes.slice(0,21)))).slice(0,8);
 if(checksum!==s.slice(42))throw Error("TRON checksum mismatch");
 return s.slice(2,42);
}
export function invoiceAmount(row){return price[row.plan]-row.id;}
export function formatAmount(integer){return (integer/1e6).toFixed(6);}
export async function confirmedPayment(receipt,row,wallet,txid){
 if(!receipt||receipt.id?.toLowerCase()!==txid||receipt.result==="FAILED"||receipt.receipt?.result!=="SUCCESS")return false;
 if(!Number.isSafeInteger(receipt.blockTimeStamp)||receipt.blockTimeStamp<row.created_at||receipt.blockTimeStamp>row.expires_at)return false;
 const walletHex=await tronHex(wallet),contract=await tronHex(USDT);
 const expected=BigInt(invoiceAmount(row));let matches=0;
 for(const log of receipt.log||[]){
  if(typeof log.address!=="string"||log.address.toLowerCase().replace(/^41(?=[0-9a-f]{40}$)/,"")!==contract)continue;
  const ts=log.topics;if(!Array.isArray(ts)||ts.length!==3||ts[0]?.toLowerCase()!==TRANSFER||ts[2]?.toLowerCase()!=="0".repeat(24)+walletHex)continue;
  if(typeof log.data!=="string"||!/^[a-f0-9]{64}$/i.test(log.data))continue;
  if(BigInt("0x"+log.data)===expected)matches++;
 }
 return matches===1;
}
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json","cache-control":"no-store","x-content-type-options":"nosniff"}});
async function readKey(env){
 if(!env.UNAI_SIGNING_KEY)return null;
 const der=atob(env.UNAI_SIGNING_KEY.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,""));
 return crypto.subtle.importKey("pkcs8",Uint8Array.from(der,c=>c.charCodeAt(0)),{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
}
async function tokenFor(row,key){
 const d={iss:"unai",v:1,plan:row.plan,iat:row.paid_at,exp:row.paid_at+30*DAY,claim:(await hash(row.txid)).slice(0,24)};
 const p=b64url(new TextEncoder().encode(JSON.stringify(d)));
 return p+"."+b64url(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,new TextEncoder().encode(p)));
}
export async function handler({request,env},action){
 // Explicit opt-in; no live payment by default. Deploy secrets only after testing.
 if(env.PAYMENTS_ENABLED!=="true"||!env.DB||!env.TRON_ADDRESS||!env.TRONGRID_API_KEY||!env.UNAI_SIGNING_KEY||!env.RATE_SECRET||!env.UNAI_PUBLIC_ORIGIN)return json({error:"Checkout is not enabled."},503);
 if(request.method!=="POST")return json({error:"Method not allowed."},405);
 const origin=request.headers.get("origin");if(origin!==env.UNAI_PUBLIC_ORIGIN||new URL(request.url).origin!==env.UNAI_PUBLIC_ORIGIN)return json({error:"Invalid origin."},403);
 if(!request.headers.get("content-type")?.startsWith("application/json"))return json({error:"JSON required."},415);
 try{
  const raw=await request.text();if(raw.length>2048)return json({error:"Request too large."},413);
  const input=JSON.parse(raw);const key=await readKey(env);await tronHex(env.TRON_ADDRESS);
  if(action==="create"){
   if(typeof input.claim==="string"){
    if(!/^[A-Za-z0-9_-]{43}$/.test(input.claim))return json({error:"Invalid invoice recovery details."},400);
    const row=await env.DB.prepare("SELECT id,plan,expires_at,txid FROM invoices WHERE claim_hash=?").bind(await hash(input.claim)).first();
    if(!row)return json({error:"Invoice not found."},404);
    return json({claim:input.claim,plan:row.plan,amount:formatAmount(invoiceAmount(row)),wallet:env.TRON_ADDRESS,expires:row.expires_at,paid:!!row.txid});
   }
   if(!Object.hasOwn(price,input.plan))return json({error:"Invalid plan."},400);
   const ip=request.headers.get("CF-Connecting-IP")||"unknown",time=Date.now();
   const ipHash=await hash(env.RATE_SECRET+"|"+ip);
   const claim=b64url(crypto.getRandomValues(new Uint8Array(32)));const claimHash=await hash(claim);
   const row=await env.DB.prepare("INSERT INTO invoices(claim_hash,plan,created_at,expires_at,ip_hash) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM invoices WHERE ip_hash=? AND created_at>=?)<5 RETURNING id,plan,created_at,expires_at").bind(claimHash,input.plan,time,time+60*60e3,ipHash,ipHash,time-60*60e3).first();
   if(!row)return json({error:"Too many invoices. Reuse an existing invoice or try later."},429);
   return json({claim,plan:row.plan,amount:formatAmount(invoiceAmount(row)),wallet:env.TRON_ADDRESS,expires:row.expires_at});
  }
  if(action==="verify"){
   if(typeof input.claim!=="string"||!/^[A-Za-z0-9_-]{43}$/.test(input.claim)||typeof input.txid!=="string"||!/^[a-f0-9]{64}$/i.test(input.txid))return json({error:"Invalid claim or transaction ID."},400);
   const claimHash=await hash(input.claim),txid=input.txid.toLowerCase();
   let row=await env.DB.prepare("SELECT * FROM invoices WHERE claim_hash=?").bind(claimHash).first();
   if(!row)return json({error:"Invoice not found."},404);
   if(row.txid){if(row.txid!==txid)return json({error:"This invoice is already paid."},409);return json({token:await tokenFor(row,key)});}
   const current=Date.now(),windowStart=current-10*60e3;
   const permitted=await env.DB.prepare("UPDATE invoices SET verify_count=CASE WHEN verify_window IS NULL OR verify_window<? THEN 1 ELSE verify_count+1 END, verify_window=CASE WHEN verify_window IS NULL OR verify_window<? THEN ? ELSE verify_window END WHERE claim_hash=? AND (verify_window IS NULL OR verify_window<? OR verify_count<10) RETURNING id").bind(windowStart,windowStart,current,claimHash,windowStart).first();
   if(!permitted)return json({error:"Too many verification attempts. Wait 10 minutes and try again."},429);
   // Permit retries after invoice expiration if the actual block timestamp is inside its original window.
   const response=await fetch("https://api.trongrid.io/walletsolidity/gettransactioninfobyid",{method:"POST",headers:{"content-type":"application/json","TRON-PRO-API-KEY":env.TRONGRID_API_KEY},body:JSON.stringify({value:txid}),signal:AbortSignal.timeout(10000)});
   if(!response.ok)return json({error:"Payment network temporarily unavailable. Try again later."},503);
   const receipt=await response.json();
   if(!await confirmedPayment(receipt,row,env.TRON_ADDRESS,txid))return json({error:"No matching confirmed USDT transfer yet. Verify the exact amount, network, recipient, time and TXID."},422);
   try{row=await env.DB.prepare("UPDATE invoices SET txid=?,paid_at=? WHERE claim_hash=? AND txid IS NULL RETURNING *").bind(txid,Date.now(),claimHash).first();}catch{return json({error:"Transaction already claimed or temporary verification error. Contact support if needed."},409);}
   if(!row){row=await env.DB.prepare("SELECT * FROM invoices WHERE claim_hash=?").bind(claimHash).first();if(row?.txid!==txid)return json({error:"Invoice already paid."},409);}
   return json({token:await tokenFor(row,key)});
  }
  return json({error:"Not found."},404);
 }catch{return json({error:"Temporary checkout error. Do not send funds unless you have an active invoice."},503);}
}
