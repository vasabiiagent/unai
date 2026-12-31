import {analyze,normalize,makeProfile,compare,editingBrief,replaceObservation,parseProfile} from "./core.js";
import {revisionSummary,memoryFromRevision,memoryBrief,parseDraftRecord} from "./revision.js";
import {voiceCard,shareText,drawCard} from "./card.js";
import {verifyLicense} from "./license.js";
import {config} from "./config.js";
const $=id=>document.getElementById(id);
const storeKey="unai.v1";
let saved={profiles:[],token:""},license=null,selected=0,lastDraft=null,loading=false,demoSample="",noticeTimer,baseline="",drafts=[],openedDraft=null;
const libraryKey="unai.library.v1";
try{const list=JSON.parse(localStorage.getItem(libraryKey)||"[]");if(Array.isArray(list))drafts=list.slice(0,20).map(parseDraftRecord);}catch{}
try {const s=JSON.parse(localStorage.getItem(storeKey)||"{}"); saved.token=typeof s.token==="string"?s.token:""; saved.profiles=Array.isArray(s.profiles)?s.profiles.slice(0,10).map(parseProfile):[];} catch {}
const price={personal:9,professional:29};
const nowPlan=()=>license&&license.exp>Date.now()?license.plan:"free";
const PUBLIC_BETA=true; // Payment is deliberately deferred until verified.
const canProfile=()=>true;
const profileLimit=()=>nowPlan()==="professional"?10:nowPlan()==="personal"?3:1;
const canPro=()=>nowPlan()==="professional";
const write=()=>{try{localStorage.setItem(storeKey,JSON.stringify(saved));}catch{say("Local storage is unavailable. Changes last only for this session.");}};
const say=msg=>{$("message").textContent=msg;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{$("message").textContent="";},5000);};
function node(tag,text,className){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;}
function profile(){return canProfile()?saved.profiles[selected]||null:null;}
function route(){
  const allowed=["discover","voice","studio","library","pricing"], requested=location.hash.slice(1);
  const target=allowed.includes(requested)?requested:profile()?"voice":"discover";
  document.querySelectorAll("[data-view]").forEach(el=>{el.hidden=el.id!==target;});
  document.querySelectorAll("[data-route]").forEach(el=>{if(el.dataset.route===target)el.setAttribute("aria-current","page");else el.removeAttribute("aria-current");});
  requestAnimationFrame(()=>window.scrollTo(0,0));
}
function sampleStatus(){
  const n=analyze($("sample").value).words;$("sampleCount").textContent=n+" / 100 words";
  $("buildProfile").disabled=n<100;
}
function renderCard(){
  const p=profile();$("voiceEmpty").hidden=!!p;$("voiceResult").hidden=!p;
  $("saveNotes").disabled=!p;
  if(!p)return;
  const card=voiceCard(p,$("includeName").checked);
  $("cardName").textContent=card.name;$("cardHeadline").textContent=card.headline;
  $("cardSample").textContent="Based on "+card.sampleSize.toLocaleString("en-US")+" sample words.";
  $("cardFacts").replaceChildren(...card.facts.map(([label,value])=>{const el=node("div",undefined,"card-fact");el.append(node("span",label),node("strong",value));return el;}));
}
function loadPreferences(){ $("voiceNotes").value=profile()?.preferences||"";$("notesStatus").textContent="";renderMemory(); }
function renderMemory(){
  const target=$("memoryList");target.replaceChildren();const p=profile(),mem=p?.memory||[];
  if(!mem.length){target.append(node("p","No approved revision notes yet.","muted small"));return;}
  mem.forEach((m,index)=>{
    const row=node("div",undefined,"memory-entry"),body=node("div");
    body.append(node("strong",m.context+" · "+m.words+" words"),node("p",m.note,"small muted"));
    const remove=node("button","Remove","text-btn");remove.onclick=()=>{p.memory.splice(index,1);write();renderMemory();say("Revision note removed.");};row.append(body,remove);target.append(row);
  });
}
function renderRevision(){
  const target=$("revisionStats"),current=$("draft").value,ready=!!baseline.trim()&&!!current.trim();
  $("revisionResult").hidden=!ready;$("clearBaseline").disabled=!baseline;
  $("baselineState").textContent=baseline?"Starting draft captured in this session.":"No starting draft captured.";
  $("baselineText").textContent=baseline;
  $("rememberRevision").disabled=!profile()||!ready||baseline===current;
  target.replaceChildren();
  if(!ready)return;
  try{
    const summary=revisionSummary(baseline,current,profile());
    const row=(values,kind="")=>{const el=node("div",undefined,"revision-row "+kind);el.append(...values.map(v=>node("span",v)));target.append(el);};
    row(["Metric","Original","Current","My voice"],"head");
    row(["Words",String(summary.beforeWords),String(summary.afterWords),"—"]);
    row(["Observations",String(summary.beforeObservations),String(summary.afterObservations),"—"]);
    summary.metrics.forEach(m=>row([m.label,m.before.toFixed(1),m.after.toFixed(1),m.baseline===null?"—":m.baseline.toFixed(1)]));
  }catch(e){target.append(node("p",e.message,"small muted"));}
}
function persistLibrary(next){
  try{localStorage.setItem(libraryKey,JSON.stringify(next));drafts=next;renderLibrary();return true;}catch{say("Local storage is unavailable or full. Download your draft instead.");return false;}
}
function renderLibrary(){
  const target=$("libraryList");target.replaceChildren();
  if(!drafts.length){target.append(node("p","No drafts saved yet.","empty"));return;}
  drafts.forEach(d=>{
    const row=node("div",undefined,"library-entry"),body=node("div");
    body.append(node("strong",d.title),node("p",new Date(d.updated).toLocaleString(),"small muted"),node("p",d.text.slice(0,90)+(d.text.length>90?"…":""),"small"));
    const actions=node("div",undefined,"actions"),open=node("button","Open","outline"),del=node("button","Delete","text-btn");
    open.onclick=()=>{if($("draft").value&&$("draft").value!==d.text&&!confirm("Replace the current unsaved draft?"))return;openedDraft=d.id;$("draft").value=d.text;baseline="";lastDraft=null;$("undo").disabled=true;$("feedbackNote").value="";renderDraft();location.hash="studio";};
    del.onclick=()=>{if(confirm("Delete this saved draft from your device?")&&persistLibrary(drafts.filter(x=>x.id!==d.id))){if(openedDraft===d.id)openedDraft=null;say("Draft deleted.");}};
    actions.append(open,del);row.append(body,actions);target.append(row);
  });
}
function download(blob,name){const url=URL.createObjectURL(blob),a=node("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}

function status(){
  $("planStatus").textContent=nowPlan()==="free"?"Free beta":nowPlan()+" · active until "+new Date(license.exp).toLocaleDateString();
  sampleStatus(); $("export").disabled=!profile(); $("importButton").disabled=!canProfile(); $("agent").disabled=false; $("deleteProfile").disabled=!profile();
}
function renderProfiles(){
  $("includeName").checked=false;
  const select=$("profileSelect");select.replaceChildren();
  if(!canProfile()||!saved.profiles.length){const opt=node("option","No profile selected");opt.value="";select.append(opt);select.disabled=true;}
  else {const limit=profileLimit();selected=Math.max(0,Math.min(selected,Math.min(saved.profiles.length,limit)-1));saved.profiles.slice(0,limit).forEach((p,i)=>{const opt=node("option",p.name);opt.value=String(i);select.append(opt);});select.value=String(selected);select.disabled=false;}
  loadPreferences();renderCard();renderDraft();status();
}
function renderDraft(){
  const d=analyze($("draft").value);
  $("counts").textContent=d.words+" words · "+d.sentences+" sentences";
  $("issueCount").textContent=d.items.length;
  const container=$("issues");container.replaceChildren();
  if(!d.words) container.append(node("p","Paste a draft to begin reviewing its style.","empty"));
  else if(!d.items.length)container.append(node("p","No preset observations. Style is personal, not a pass/fail test.","empty"));
  else {
    const groups=new Map();
    for(const i of d.items){if(!groups.has(i.id))groups.set(i.id,[]);groups.get(i.id).push(i);}
    for(const arr of groups.values()){
      const box=node("div",undefined,"issue");box.append(node("b",arr[0].name+" · "+arr.length),node("p",arr[0].note));
      for(const i of arr.slice(0,5)){
        const line=node("div",undefined,"observation");line.append(node("small",i.match.trim().slice(0,100)||"Extra spaces"));
        const locate=node("button","Locate","text-btn");locate.type="button";locate.onclick=()=>{$("draft").focus();$("draft").setSelectionRange(i.start,i.end);};line.append(locate);
        if(["spaces","repeated"].includes(i.id)){const fix=node("button","Fix","outline mini");fix.type="button";fix.onclick=()=>{try{const before=$("draft").value;const after=replaceObservation(before,i);lastDraft=before;$("draft").value=after;$("undo").disabled=false;renderDraft();say("One observation resolved. Undo is available.");}catch(e){say(e.message);}};line.append(fix);}
        box.append(line);
      }
      if(arr.length>5)box.append(node("small","+"+(arr.length-5)+" more observations"));
      container.append(box);
    }
  }
  const p=profile(), target=$("comparison");
  target.replaceChildren(); $("profileBadge").textContent=p?p.name:"No profile";
  if(!p)target.append(node("p","Add your own writing sample to start comparing."));
  else if(!d.words)target.append(node("p","Type a draft to compare against your profile."));
  else {
    const head=node("div",undefined,"metric head"); head.append(node("span","Metric"),node("span","Your voice"),node("span","Draft"));target.append(head);
    compare(p,d.profile).forEach(m=>{const row=node("div",undefined,"metric");row.append(node("span",m.label),node("span",m.reference.toFixed(1)),node("span",m.actual.toFixed(1)));target.append(row);});
  }
  renderRevision();status();
}
async function copyText(s){try{await navigator.clipboard.writeText(s);say("Copied to clipboard.");}catch{say("Clipboard unavailable. Select the text and copy manually.");}}
function addProfile(p){if(!canProfile())throw Error("An active membership is required.");if(saved.profiles.length>=profileLimit())throw Error("Profile limit reached. Export a profile before replacing it.");saved.profiles.push(p);selected=saved.profiles.length-1;write();renderProfiles();}
$("draft").addEventListener("input",()=>{lastDraft=null;$("undo").disabled=true;renderDraft();});
$("example").onclick=()=>{openedDraft=null;baseline="";$("feedbackNote").value="";$("draft").value="In today's fast-paced world, everyone wants to write better — and it's worth noting that your voice matters. I really like writing that sounds like a real conversation. For me, a sentence should do one job. Sometimes an em dash helps — but only if it feels right.  Let's keep it simple.";lastDraft=null;$("undo").disabled=true;renderDraft();say("Example loaded. Try a draft of your own.");};
$("clean").onclick=()=>{const draft=$("draft").value;let cleaned=normalize(draft,{dashes:$("dashOption").checked});if(draft===cleaned){say("No selected cleanup changes.");return;}lastDraft=draft;$("draft").value=cleaned;$("undo").disabled=false;renderDraft();say("Cleanup applied. Review punctuation and meaning before publishing.");};
$("undo").onclick=()=>{if(lastDraft!==null){$("draft").value=lastDraft;lastDraft=null;$("undo").disabled=true;renderDraft();say("Last cleanup undone.");}};
$("copy").onclick=()=>copyText($("draft").value);
$("sample").addEventListener("input",sampleStatus);
$("buildProfile").onclick=()=>{try{
  const p=makeProfile($("profileName").value,$("sample").value);
  if(demoSample&&$("sample").value===demoSample)p.demo=true;
  if(saved.profiles.length>=profileLimit()){
    if(saved.profiles.length>profileLimit())throw Error("Multiple profiles are saved; reactivate your membership or export before replacing.");
    if(!confirm("Replace your current profile? Export it first from My voice if you want to keep it."))return;
    saved.profiles[selected]=p;write();renderProfiles();
  }else addProfile(p);
  $("sample").value="";demoSample="";sampleStatus();location.hash="voice";say("Your Voice Card is ready.");
}catch(e){say(e.message);}};
$("includeName").onchange=renderCard;
$("downloadCard").onclick=()=>{try{if(!profile())return;const canvas=node("canvas");drawCard(canvas,voiceCard(profile(),$("includeName").checked));canvas.toBlob(blob=>{if(blob){download(blob,"unai-voice-card.png");say("Voice Card downloaded.");}else say("Image export unavailable.");},"image/png");}catch(e){say(e.message);}};
$("shareCard").onclick=()=>{if(profile())copyText(shareText(voiceCard(profile())));};
$("saveNotes").onclick=()=>{const p=profile();if(!p)return;p.preferences=$("voiceNotes").value.trim().slice(0,1000);write();$("notesStatus").textContent="Saved on this device";say("Writing preferences saved.");};

$("clearSample").onclick=()=>{$("sample").value="";demoSample="";sampleStatus();say("Writing sample cleared.");};
$("profileSelect").onchange=()=>{selected=Number($("profileSelect").value)||0;$("includeName").checked=false;loadPreferences();renderCard();renderDraft();};
$("deleteProfile").onclick=()=>{if(profile()&&confirm("Delete this local profile?")){saved.profiles.splice(selected,1);selected=0;write();renderProfiles();say("Profile deleted.");}};
$("export").onclick=()=>{const p=profile();if(!p)return;const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:"application/json"}));const a=node("a");a.href=url;a.download="unai-voice-profile.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say("Profile export created.");};
$("importButton").onclick=()=>{if(canProfile())$("importFile").click();};
$("importFile").onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>100000)throw Error("Profile file is too large.");addProfile(parseProfile(JSON.parse(await f.text())));say("Profile imported.");}catch(err){say(err.message);}finally{e.target.value="";}};
$("agent").onclick=()=>{const context=$("writingContext").value;const base=[editingBrief(profile(),context,profile()?.preferences||""),memoryBrief(profile(),context)].filter(Boolean).join("\n\n");const draft=$("includeDraft").checked?$("draft").value:"";copyText(draft?base+"\n\nMy draft:\n"+draft:base);};
$("sampleExample").onclick=()=>{$("profileName").value="Demo voice";$("sample").value="I keep a notebook beside my desk. Most days, I write one idea before I open my inbox. It helps me make a little room for thinking before the day gets crowded. I do not always have a finished answer, and that is fine. I prefer a useful question to a polished claim. When I share what I learned, I try to give a concrete example. Last week I changed the way I organize my notes. Instead of making more folders, I started writing a short summary at the end of each day. The difference was small, but I could find things faster. I want my writing to have that same quality. Simple, specific, and easy to return to.";demoSample=$("sample").value;sampleStatus();say("Demo sample loaded. Replace it with your own writing to build your personal voice.");};
$("downloadDraft").onclick=()=>{const a=node("a");const url=URL.createObjectURL(new Blob([$("draft").value],{type:"text/plain;charset=utf-8"}));a.href=url;a.download="unai-draft.txt";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);say("Draft exported.");};
$("setBaseline").onclick=()=>{if(!analyze($("draft").value).words){say("Paste your starting draft first.");return;}baseline=$("draft").value;$("feedbackNote").value="";renderRevision();say("Starting draft captured. Edit or paste a revised version.");};
$("clearBaseline").onclick=()=>{baseline="";$("feedbackNote").value="";renderRevision();say("Starting draft cleared.");};
$("rememberRevision").onclick=()=>{try{const p=profile();if(!p)throw Error("Create your voice profile first.");const m=memoryFromRevision(baseline,$("draft").value,$("writingContext").value,$("feedbackNote").value);p.memory=[...(p.memory||[]),m].slice(-8);write();renderMemory();$("feedbackNote").value="";say("Approved revision note saved in your voice profile.");}catch(e){say(e.message);}};
$("saveDraft").onclick=()=>{if(!$("draft").value.trim()){say("Write a draft first.");return;}const existing=drafts.find(d=>d.id===openedDraft);$("draftTitle").value=existing?.title||"";$("saveDialog").showModal();};
$("closeSave").onclick=()=>$("saveDialog").close();
$("confirmSave").onclick=()=>{try{const existing=drafts.find(d=>d.id===openedDraft);if(!existing&&drafts.length>=20){say("Local library is full. Delete or download an existing draft.");return;}const entry=parseDraftRecord({id:existing?.id||crypto.randomUUID(),title:$("draftTitle").value,text:$("draft").value,updated:new Date().toISOString()});if(persistLibrary([entry,...drafts.filter(d=>d.id!==entry.id)])){openedDraft=entry.id;$("saveDialog").close();say("Draft saved on this browser.");}}catch(e){say(e.message);}};
$("activateForm").onsubmit=async e=>{e.preventDefault();if(loading)return;loading=true;try{const token=$("licenseToken").value.trim();const verified=await verifyLicense(token,config.publicKey);if(!verified){say("Activation code is invalid, expired or not configured. No access was granted.");return;}license=verified;saved.token=token;$("licenseToken").value="";write();renderProfiles();say("Membership activated.");}finally{loading=false;}};
$("forgetLicense").onclick=()=>{saved.token="";license=null;write();renderProfiles();say("Local activation removed. Reuse your valid code to reactivate.");};
$("reset").onclick=()=>{if(confirm("Clear this device's saved profiles, activation, and current drafts?")){saved={profiles:[],token:""};license=null;selected=0;lastDraft=null;baseline="";openedDraft=null;drafts=[];$("feedbackNote").value="";$("draft").value="";$("sample").value="";$("voiceNotes").value="";$("licenseToken").value="";$("undo").disabled=true;try{localStorage.removeItem(storeKey);localStorage.removeItem(libraryKey);localStorage.removeItem("unai.invoice.personal");localStorage.removeItem("unai.invoice.professional");}catch{}renderProfiles();renderLibrary();location.hash="discover";say("Local app data cleared.");}};
async function paymentApi(endpoint,data){
 const r=await fetch("/api/"+endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(data)});
 const result=await r.json();if(!r.ok)throw Error(result.error||"Checkout unavailable.");return result;
}
async function automaticCheckout(plan,body){
 const key="unai.invoice."+plan;
 let invoice=null;
 try{invoice=JSON.parse(localStorage.getItem(key)||"null");}catch{}
 const clear=()=>{try{localStorage.removeItem(key);}catch{}};
 const show=()=>{
  body.replaceChildren();
  const amount=invoice.amount,until=new Date(invoice.expires).toLocaleString();
  const closed=invoice.paid||invoice.expires<=Date.now();
  if(closed)body.append(node("p",invoice.paid?"Invoice already paid. Verify using the original transaction ID to recover your activation. Do not pay again.":"Invoice expired. Do not send funds. If you already paid before the deadline, use the transaction ID below to recover your activation.","warning"));
  else{
   body.append(node("p","30 days of access. Your exact invoice amount is "+amount+" USDT (a small invoice-specific discount from the advertised monthly price). Send only genuine TRC20 USDT before "+until+"."));
   const image=node("img",undefined,"qr");image.src=config.qr;image.alt="TRON receiving address";body.append(image,node("code",config.wallet,"address"));
   const c=node("button","Copy address","outline full");c.onclick=async()=>{try{await navigator.clipboard.writeText(config.wallet);c.textContent="Copied";}catch{c.textContent="Copy address manually";}};
   body.append(c,node("p","QR contains address only. Enter the exact six-decimal invoice amount in your wallet; network fees are separate. Do not round or reuse an old invoice. Keep your recovery details private.","warning"));
  }
  const recovery=node("button","Copy private invoice recovery details","outline full");recovery.onclick=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(invoice));recovery.textContent="Recovery details copied";}catch{recovery.textContent="Clipboard unavailable";}};body.append(recovery);
  const tx=node("input",undefined,"checkout-field");tx.placeholder="Confirmed transaction ID (64 hex characters)";tx.setAttribute("aria-label","Transaction ID");tx.maxLength=64;
  const verify=node("button","Verify payment & activate","primary full"), feedback=node("p","","small");
  verify.onclick=async()=>{if(!/^[0-9a-f]{64}$/i.test(tx.value.trim())){feedback.textContent="Enter a valid TRON transaction ID.";return;}verify.disabled=true;feedback.textContent="Checking confirmed transaction…";try{const result=await paymentApi("verify",{claim:invoice.claim,txid:tx.value.trim()});const verified=await verifyLicense(result.token,config.publicKey);if(!verified)throw Error("Payment verification returned an invalid or expired activation. Contact support, do not pay twice.");license=verified;saved.token=result.token;write();renderProfiles();clear();$("checkout").close();say("Payment verified. Membership activated.");}catch(e){feedback.textContent=e.message;}finally{verify.disabled=false;}};
  body.append(tx,verify,feedback,node("p","Need help? Contact "+config.contact+". Applicable consumer rights remain unaffected.","tiny"));
  const fresh=node("button","Discard invoice and create another","text-btn");fresh.onclick=()=>{if(confirm("Only discard an invoice if you have NOT sent payment. Continue?")){clear();automaticCheckout(plan,body);}};body.append(fresh);
 };
 const validate=x=>x.plan===plan&&x.wallet===config.wallet&&/^\d+\.\d{6}$/.test(x.amount)&&Number.isFinite(x.expires)&&/^[-_A-Za-z0-9]{43}$/.test(x.claim);
 const remember=x=>{try{localStorage.setItem(key,JSON.stringify(x));}catch{}};
 if(invoice&&validate(invoice)){
  try{const x=await paymentApi("invoice",{claim:invoice.claim});if(!validate(x))throw Error("Invoice does not match this checkout.");invoice=x;remember(x);show();return;}catch(e){body.append(node("p","Existing invoice could not be verified. Do not pay until it can be restored. "+e.message,"warning"));}
 }
 body.append(node("p","Generate a private invoice before sending funds. A confirmed transfer activates your membership without email."));
 const generate=node("button","Create payment invoice","primary full"),feedback=node("p","","small");generate.onclick=async()=>{generate.disabled=true;try{invoice=await paymentApi("invoice",{plan});if(invoice.wallet!==config.wallet||!/^\d+\.\d{6}$/.test(invoice.amount)||!Number.isFinite(invoice.expires)||typeof invoice.claim!=="string")throw Error("Payment configuration mismatch. Do not send funds.");try{localStorage.setItem(key,JSON.stringify(invoice));}catch{feedback.textContent="Local storage unavailable. Copy recovery details before paying.";}show();}catch(e){feedback.textContent=e.message;generate.disabled=false;}};
 const restore=node("textarea",undefined,"checkout-field");restore.placeholder="Paste private invoice recovery details";restore.setAttribute("aria-label","Restore invoice");
 const recover=node("button","Restore invoice","outline full");recover.onclick=async()=>{recover.disabled=true;try{const x=JSON.parse(restore.value);if(!validate(x))throw Error("Invalid invoice recovery details.");const actual=await paymentApi("invoice",{claim:x.claim});if(!validate(actual))throw Error("Invoice does not match this checkout.");invoice=actual;remember(actual);show();}catch(e){feedback.textContent=e.message;}finally{recover.disabled=false;}};
 body.append(generate,feedback,restore,recover);
}
function checkout(plan){
  const dialog=$("checkout");const body=$("checkoutBody");body.replaceChildren();$("checkoutTitle").textContent=(plan==="personal"?"Personal":"Professional")+" · "+price[plan]+" USDT";
  if(PUBLIC_BETA){
    body.append(node("p","Paid memberships are not open yet. Try the free beta, including your own voice profile and portable editing brief."),node("p","No payment is requested or accepted during this beta.","warning"));
  }else if(!config.wallet||!config.qr||!config.contact||!config.publicKey){
    body.append(node("p","Checkout is not open yet. The free studio is ready to use."),node("p","No funds will be accepted until the payment address, contact and activation system are configured.","warning"));
  }else if(config.mode==="automatic"){
    automaticCheckout(plan,body);
  }else{
    body.append(node("p","30 days of access · manual renewal. Send exactly "+price[plan]+" USDT on TRON (TRC20). Network fees are separate."));
    const image=node("img",undefined,"qr");image.src=config.qr;image.alt="QR code for the published TRON receiving address";body.append(image,node("code",config.wallet,"address"));
    const copy=node("button","Copy address","outline full");copy.onclick=async()=>{try{await navigator.clipboard.writeText(config.wallet);copy.textContent="Address copied";}catch{copy.textContent="Copy address manually";}};body.append(copy,node("p","Only send genuine USDT using TRC20. Wrong-network transfers may be unrecoverable. Independently compare the wallet address before sending.","warning"),node("p","After payment, submit your confirmed transaction ID. Access is activated manually after verification; forwarding a TXID alone does not establish ownership. Do not send sensitive keys or seed phrases.","small"));
    const tx=node("input",undefined,"checkout-field");tx.placeholder="64-character transaction ID";tx.maxLength=64;tx.setAttribute("aria-label","Transaction ID");body.append(tx);
    const claim=node("button","Email payment claim","primary full");claim.onclick=()=>{const id=tx.value.trim();if(!/^[a-f0-9]{64}$/i.test(id)){tx.setCustomValidity("Enter a valid TRON transaction ID.");tx.reportValidity();return;}tx.setCustomValidity("");const subject="UNAI "+plan+" membership"; const msg="Plan: "+plan+"\nAmount: "+price[plan]+" USDT TRC20\nTXID: "+id+"\n\nPlease confirm ownership and activate my membership.";window.location.href="mailto:"+config.contact+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(msg);};tx.oninput=()=>tx.setCustomValidity("");body.append(claim,node("p","If you need help or want to request a refund before activation, contact "+config.contact+". Applicable consumer rights remain unaffected.","tiny"));
  }
  if(!dialog.open)dialog.showModal();
}
document.querySelectorAll("[data-plan]").forEach(b=>b.onclick=()=>checkout(b.dataset.plan));
$("close").onclick=()=>$("checkout").close();
license=await verifyLicense(saved.token,config.publicKey);renderProfiles();renderLibrary();route();window.addEventListener("hashchange",route);
setInterval(()=>{if(license&&license.exp<=Date.now()){license=null;renderProfiles();say("Membership expired. Your free profile remains available; additional paid profiles are paused.");}},30000);
