const bytes = s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
export async function verifyLicense(token, publicKey, now=Date.now()) {
  try {
    if(!publicKey||!token||token.length>4096)return null;
    const [payload,signature,...extra]=token.trim().split(".");
    if(!payload||!signature||extra.length)return null;
    const key=await crypto.subtle.importKey("jwk",JSON.parse(publicKey),{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
    if(!await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,bytes(signature),new TextEncoder().encode(payload)))return null;
    const data=JSON.parse(new TextDecoder().decode(bytes(payload)));
    if(data.iss!=="unai"||data.v!==1||!["personal","professional"].includes(data.plan)||!Number.isFinite(data.exp)||!Number.isFinite(data.iat)||data.iat>now+5*60e3||data.exp<=now||data.exp-data.iat>31*24*60*60e3)return null;
    return data;
  }catch{return null;}
}
