export const rules = [
  {id:"dash", name:"Em dash", pattern:/—/gu, note:"Use this only when it matches your personal voice."},
  {id:"generic",name:"Generic phrases",pattern:/\b(?:in today['’]s (?:fast-paced|digital|ever-changing) world|it is important to note|it['’]s worth noting|in conclusion|delve into|game[- ]changer|unlock the potential|at the end of the day|in the realm of|transformative journey|seamlessly|leverage synergies)\b/giu,note:"Consider replacing generic language with a specific observation."},
  {id:"intensifiers",name:"Intensifiers",pattern:/\b(?:very|really|incredibly|truly|extremely|absolutely)\b/giu,note:"Check whether this emphasis adds meaning."},
  {id:"repeated",name:"Repeated words",pattern:/\b([\p{L}]+)\s+\1\b/giu,note:"Check for an accidental repeated word."},
  {id:"spaces",name:"Extra spacing",pattern:/[^\S\r\n]{2,}/gu,note:"Multiple spaces may be unintentional."}
];
const words = s => s.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu)||[];
const sentences = s => (s.match(/[^.!?\n]+(?:[.!?]+|$)/gu)||[]).filter(s=>words(s).length);
const count = (s,p) => (s.match(p)||[]).length;
export function analyze(text) {
  text=String(text ?? "");
  const w=words(text), ss=sentences(text), n=w.length, den=Math.max(n,1);
  const items = rules.flatMap(r=>Array.from(text.matchAll(r.pattern),m=>({id:r.id,name:r.name,start:m.index,end:m.index+m[0].length,match:m[0],note:r.note})));
  ss.forEach(s=>{if(words(s).length>32){const i=text.indexOf(s);items.push({id:"long",name:"Long sentence",start:i,end:i+s.length,match:s.trim(),note:"Consider splitting if it improves clarity."});}});
  const profile={ sentenceLength:ss.length?n/ss.length:0,dashes:100*count(text,/—/gu)/den,commas:100*count(text,/,/gu)/den,contractions:100*count(text,/\b\p{L}+['’](?:m|re|ve|ll|d|s|t)\b/giu)/den,paragraphLength:n/Math.max(1,text.split(/\n\s*\n/).filter(s=>s.trim()).length),generic:100*items.filter(x=>x.id==="generic").length/den };
  return {words:n,sentences:ss.length,profile,items:items.sort((a,b)=>a.start-b.start)};
}
export function normalize(text,{dashes=false,spacing=true}={}) {
  let out=String(text ?? "");
  if(dashes) out=out.replace(/\s*—\s*/gu,", ");
  if(spacing) out=out.replace(/[^\S\r\n]{2,}/gu," ").replace(/[^\S\r\n]+$/gmu,"");
  return out;
}
export function makeProfile(name,sample) {
  const d=analyze(sample);
  if(d.words<100) throw Error("Add at least 100 words of your own writing to create a useful profile.");
  return {name:String(name).trim().slice(0,60)||"My voice",words:d.words,metrics:d.profile,created:new Date().toISOString()};
}
export const metrics=[["sentenceLength","Words / sentence","words"],["dashes","Em dashes","/100 words"],["commas","Commas","/100 words"],["contractions","Contractions","/100 words"],["paragraphLength","Words / paragraph","words"],["generic","Generic phrases","/100 words"]];
export function compare(profile,actual) {
  return metrics.map(([key,label,unit])=>({key,label,unit,reference:profile.metrics[key],actual:actual[key],difference:actual[key]-profile.metrics[key]}));
}
export function instructions(profile) {
  const p=profile.metrics;
  return `Writing guidance based on my own sample (not a rigid rulebook):
- Match my conversational level and vocabulary; preserve my facts and meaning.
- Typical sentence length: ${p.sentenceLength.toFixed(1)} words. Vary sentence length naturally.
- Typical em dashes: ${p.dashes.toFixed(1)} per 100 words.
- Typical commas: ${p.commas.toFixed(1)} per 100 words.
- Typical contractions: ${p.contractions.toFixed(1)} per 100 words.
- Typical paragraph length: ${p.paragraphLength.toFixed(1)} words.
- Avoid filler, unverified claims and generic phrases. Keep edits optional.
- Do not imitate other people, invent experiences, or claim a text is human-authored based on style.`;
}
export function parseProfile(value) {
  if(!value||typeof value.name!=="string"||value.name.length>60||!Number.isInteger(value.words)||value.words<100||!value.metrics||metrics.some(([k])=>typeof value.metrics[k]!=="number"||!Number.isFinite(value.metrics[k])||value.metrics[k]<0))throw Error("Invalid profile.");
  return {name:value.name,words:value.words,created:typeof value.created==="string"?value.created:"",metrics:Object.fromEntries(metrics.map(([k])=>[k,value.metrics[k]]))};
}
