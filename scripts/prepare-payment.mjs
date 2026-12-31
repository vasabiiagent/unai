import { spawnSync } from "node:child_process";
import { createPrivateKey, createPublicKey, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs";
import { homedir } from "node:os";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { validAddress } from "./admin.mjs";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const home=resolve(process.env.UNAI_ADMIN_HOME||join(homedir(),".unai-admin"));

export function buildSecretBundle({wallet, origin, privateKey, publishedKey, rateSecret, apiKey}) {
  if(!validAddress(wallet))throw Error("Invalid TRON receiving address.");
  const url=new URL(origin);
  if(url.protocol!=="https:"||url.origin!==origin)throw Error("Use the exact HTTPS production origin, without a trailing slash.");
  if(!apiKey||!rateSecret||rateSecret.length<32)throw Error("Missing API key or rate-limit secret.");
  const publicJwk=createPublicKey(createPrivateKey(privateKey)).export({format:"jwk"});
  const configured=JSON.parse(publishedKey);
  for(const key of ["kty","crv","x","y"])if(publicJwk[key]!==configured[key])throw Error("Signing key does not match public config.");
  return {PAYMENTS_ENABLED:"false",TRON_ADDRESS:wallet,UNAI_PUBLIC_ORIGIN:origin,UNAI_SIGNING_KEY:privateKey,RATE_SECRET:rateSecret,TRONGRID_API_KEY:apiKey};
}

async function hiddenInput(prompt){
  if(!process.stdin.isTTY)throw Error("Run in an interactive terminal on your own computer.");
  process.stdout.write(prompt);
  process.stdin.setRawMode(true);process.stdin.resume();process.stdin.setEncoding("utf8");
  try{
    return await new Promise((resolve,reject)=>{
      let value="";
      const onData=chunk=>{
        for(const c of chunk){
          if(c==="\u0003"){process.stdin.off("data",onData);reject(Error("Cancelled."));return;}
          if(c==="\r"||c==="\n"){process.stdin.off("data",onData);resolve(value.trim());return;}
          if(c==="\u007f"||c==="\b")value=value.slice(0,-1);
          else if(c>=" ")value+=c;
        }
      };
      process.stdin.on("data",onData);
    });
  }finally{process.stdin.setRawMode(false);process.stdin.pause();process.stdout.write("\n");}
}

async function main(){
  const [wallet,contact,origin,flag]=process.argv.slice(2);
  if(!wallet||!contact||!origin||flag!=="--upload")throw Error("Usage: npm run prepare-payment -- TRON_ADDRESS SUPPORT_EMAIL HTTPS_ORIGIN --upload");
  const config=JSON.parse(readFileSync(join(root,"wrangler.jsonc"),"utf8"));
  if(config.name!=="unai"||!config.d1_databases?.some(d=>d.binding==="DB"))throw Error("Expected UNAI Worker with DB binding. Pull the latest repository first.");
  // Generate public config & QR and owner-controlled signing key; never put the private key in Git.
  const setup=spawnSync(process.execPath,[join(root,"scripts/admin.mjs"),"setup",wallet,contact,"--automatic"],{cwd:root,stdio:"inherit"});
  if(setup.status!==0)throw Error("Local payment setup failed.");
  const {config:published}=await import(new URL("../public/config.js",import.meta.url));
  const rateFile=join(home,"rate.secret");
  if(!existsSync(rateFile))writeFileSync(rateFile,randomBytes(32).toString("hex"),{mode:0o600,flag:"wx"});
  chmodSync(rateFile,0o600);
  const apiKey=await hiddenInput("Paste the free TronGrid API key (hidden): ");
  const bundle=buildSecretBundle({wallet,origin,privateKey:readFileSync(join(home,"signing.private.pem"),"utf8"),publishedKey:published.publicKey,rateSecret:readFileSync(rateFile,"utf8"),apiKey});
  console.log("Uploading configuration to the authenticated UNAI Worker. Checkout remains disabled.");
  const out=spawnSync("npx",["--yes","wrangler@4.177.0","secret","bulk","--name","unai"],{cwd:root,input:JSON.stringify(bundle),encoding:"utf8",stdio:["pipe","inherit","inherit"]});
  if(out.status!==0)throw Error("Secret upload failed. Verify Wrangler login and Worker before proceeding.");
  console.log("Preparation complete. Verify QR address independently. Publish ONLY public/config.js and public/payment-qr.svg after review. Do not enable payments yet.");
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error(e.message);process.exitCode=1;});
