// Owner-only, read-only preflight. Never creates invoices or signs memberships.
const enc = new TextEncoder();
const json = (data, status=200) => new Response(JSON.stringify(data), {status, headers:{"content-type":"application/json","cache-control":"no-store"}});
const hexBytes = hex => Uint8Array.from(hex.match(/../g), v=>parseInt(v,16));
const message = (stamp, nonce) => "UNAI readiness v1:"+stamp+":"+nonce;
export async function readiness(request,env) {
  if (env.PAYMENTS_ENABLED !== "false" || !env.RATE_SECRET || request.method !== "POST" ||
      new URL(request.url).origin !== env.UNAI_PUBLIC_ORIGIN) return json({error:"Not found."},404);
  const stamp=request.headers.get("x-unai-time")||"", nonce=request.headers.get("x-unai-nonce")||"", mac=request.headers.get("x-unai-proof")||"";
  if(!/^\d{13}$/.test(stamp)||Math.abs(Date.now()-Number(stamp))>30000||!/^[a-f0-9]{32}$/.test(nonce)||!/^[a-f0-9]{64}$/.test(mac)) return json({error:"Not found."},404);
  try {
    const key=await crypto.subtle.importKey("raw",enc.encode(env.RATE_SECRET),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
    if(!await crypto.subtle.verify("HMAC",key,hexBytes(mac),enc.encode(message(stamp,nonce))))return json({error:"Not found."},404);
  } catch { return json({error:"Not found."},404); }
  const checks={database:false,tronGrid:false,signingKey:false};
  let proof=null;
  try {
    await env.DB.prepare("SELECT id, claim_hash, plan, created_at, expires_at, ip_hash, txid, paid_at, verify_window, verify_count FROM invoices LIMIT 0").first();
    checks.database=true;
  } catch {}
  try {
    if(env.TRONGRID_API_KEY){
      const response=await fetch("https://api.trongrid.io/walletsolidity/getnowblock",{headers:{"TRON-PRO-API-KEY":env.TRONGRID_API_KEY},signal:AbortSignal.timeout(10000)});
      if(response.ok){
        const block=await response.json(), raw=block.block_header?.raw_data;
        checks.tronGrid=Number.isSafeInteger(raw?.number)&&raw.number>0&&Number.isSafeInteger(raw.timestamp)&&Math.abs(Date.now()-raw.timestamp)<600000;
      }
    }
  } catch {}
  try {
    const der=atob(env.UNAI_SIGNING_KEY.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,""));
    const key=await crypto.subtle.importKey("pkcs8",Uint8Array.from(der,c=>c.charCodeAt(0)),{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
    proof=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key,enc.encode(message(stamp,nonce))))));
    checks.signingKey=true;
  } catch {}
  return json({checks,proof,wallet:env.TRON_ADDRESS||null,checkoutDisabled:true});
}
