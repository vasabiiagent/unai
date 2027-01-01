export const rules = [
  {id:"dash", name:"Em dash", pattern:/—/gu, note:"Use this only when it matches your personal voice."},
  {id:"generic",name:"Generic phrases",pattern:/\b(?:in today['’]s (?:fast-paced|digital|ever-changing) world|it is important to note|it['’]s worth noting|in conclusion|delve into|game[- ]changer|unlock the potential|at the end of the day|in the realm of|transformative journey|seamlessly|leverage synergies)\b/giu,note:"Consider replacing generic language with a specific observation."},
  {id:"intensifiers",name:"Intensifiers",pattern:/\b(?:very|really|incredibly|truly|extremely|absolutely)\b/giu,note:"Check whether this emphasis adds meaning."},
  {id:"repeated",name:"Repeated words",pattern:/\b([\p{L}]+)\s+\1\b/giu,note:"Check for an accidental repeated word."},
  {id:"spaces",name:"Extra spacing",pattern:/[^\S\r\n]{2,}/gu,note:"Multiple spaces may be unintentional."}
];
const words = s => s.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu)||[];
const sentences = s => Array.from(s.matchAll(/[^.!?。！？\r\n]+(?:[.!?。！？]+|(?=[\r\n]|$))/gu)).filter(m=>words(m[0]).length);
const count = (s,p) => (s.match(p)||[]).length;
export const wordCount = text => words(String(text ?? "")).length;
export const minimumSampleWords = 100;
export const maxSamples = 8;

function measure(text) {
  const sentenceMatches = sentences(text);
  const blocks = text.split(/\r?\n[^\S\r\n]*\r?\n/u).filter(part => wordCount(part));
  return {
    sentenceMatches,
    lengths: sentenceMatches.map(match => wordCount(match[0])),
    words: wordCount(text),
    sentences: sentenceMatches.length,
    paragraphs: blocks.length,
    singleParagraphs: blocks.filter(part => sentences(part).length === 1).length,
    firstPerson: sentenceMatches.filter(([sentence]) => /^\s*(?:[“"‘'([{]\s*)?(?:I|we)(?![\p{L}\p{N}])/iu.test(sentence)).length,
    questions: sentenceMatches.filter(([sentence]) => /[?？]/u.test(sentence)).length,
    dashes: count(text, /—/gu),
    commas: count(text, /[,，]/gu),
    contractions: count(text, /(?<![\p{L}\p{N}])(?:[a-z]+n['’]t|[a-z]+['’](?:m|re|ve|ll|d)|(?:it|that|there|here|who|what|how|where|when|why|he|she|let)['’]s)(?![\p{L}\p{N}])/giu),
    generic: count(text, rules.find(rule => rule.id === "generic").pattern)
  };
}

function rates(totals) {
  const {words, sentences, paragraphs, dashes, commas, contractions, generic} = totals;
  const per100 = value => 100 * value / Math.max(words, 1);
  return {
    sentenceLength: words / Math.max(sentences, 1),
    dashes: per100(dashes), commas: per100(commas), contractions: per100(contractions),
    paragraphLength: words / Math.max(paragraphs, 1), generic: per100(generic)
  };
}
const patternCounts = ["sentences","paragraphs","singleParagraphs","firstPerson","questions"];
const rhythmKeys = ["lower","middle","upper"];

function writingPatterns(totals) {
  const lengths = [...totals.lengths].sort((a,b) => a-b);
  const quartile = share => lengths[Math.max(0,Math.ceil(share * lengths.length) - 1)] ?? 0;
  return {
    ...Object.fromEntries(patternCounts.map(key => [key,totals[key]])),
    short: lengths.filter(length => length <= 10).length,
    lower: quartile(.25), middle: quartile(.5), upper: quartile(.75)
  };
}

function readPatterns(value, words) {
  if (!value || ![...patternCounts,"short",...rhythmKeys].every(key =>
    Number.isSafeInteger(value[key]) && value[key] >= 0 && value[key] <= words)) return null;
  if (!value.sentences || !value.paragraphs || !value.lower ||
      value.lower > value.middle || value.middle > value.upper ||
      value.short > value.sentences || value.firstPerson > value.sentences ||
      value.questions > value.sentences || value.singleParagraphs > value.paragraphs) return null;
  return Object.fromEntries([...patternCounts,"short",...rhythmKeys].map(key => [key,value[key]]));
}

export function analyze(text) {
  text=String(text ?? "");
  const totals = measure(text);
  const items = rules.flatMap(r=>Array.from(text.matchAll(r.pattern),m=>({id:r.id,name:r.name,start:m.index,end:m.index+m[0].length,match:m[0],note:r.note})));
  totals.sentenceMatches.forEach(m=>{const s=m[0];if(words(s).length>32){items.push({id:"long",name:"Long sentence",start:m.index,end:m.index+s.length,match:s,note:"Consider splitting if it improves clarity."});}});
  return {words:totals.words,sentences:totals.sentences,profile:rates(totals),patterns:writingPatterns(totals),items:items.sort((a,b)=>a.start-b.start)};
}
export function normalize(text,{dashes=false,spacing=true}={}) {
  let out=String(text ?? "");
  if(dashes) out=out.replace(/\s*—\s*/gu,", ");
  if(spacing) out=out.replace(/[^\S\r\n]{2,}/gu," ").replace(/[^\S\r\n]+$/gmu,"");
  return out;
}
export function makeProfile(name,sample) {
  const samples = Array.isArray(sample) ? sample : [sample];
  if (samples.length > maxSamples) throw Error("Use up to eight writing samples.");
  const totals = {words:0, sentences:0, paragraphs:0, singleParagraphs:0, firstPerson:0, questions:0, dashes:0, commas:0, contractions:0, generic:0};
  const lengths = [];
  let sampleCount = 0;
  for (const value of samples) {
    const text = String(value ?? "");
    if (text.length > 100000) throw Error("Each sample can contain up to 100,000 characters.");
    const measured = measure(text);
    if (!measured.words) continue;
    sampleCount++;
    for (const key of Object.keys(totals)) totals[key] += measured[key];
    for (const length of measured.lengths) lengths.push(length);
  }
  if (totals.words < minimumSampleWords) throw Error("Add at least 100 words across your writing samples.");
  return {name:String(name ?? "").trim().slice(0,60)||"My voice",words:totals.words,sampleCount,metrics:rates(totals),patterns:writingPatterns({...totals,lengths}),created:new Date().toISOString()};
}
export const metrics=[["sentenceLength","Words / sentence","words"],["dashes","Em dashes","/100 words"],["commas","Commas","/100 words"],["contractions","Contractions","/100 words"],["paragraphLength","Words / paragraph","words"],["generic","Generic phrases","/100 words"]];
export function compare(profile,actual) {
  return metrics.map(([key,label,unit])=>({key,label,unit,reference:profile.metrics[key],actual:actual[key],difference:actual[key]-profile.metrics[key]}));
}
export function instructions(profile) {
  const p=profile.metrics;
  const x=profile.patterns;
  if (x?.sentences >= 5) {
    const shortShare = x.short / x.sentences;
    const rhythm = x.lower <= 10 && x.upper - x.lower >= 7 ?
      "Mix short emphasis with longer sentences that carry the explanation." :
      x.middle <= 12 ? "Keep most sentences focused on one thought. Split a sentence when it carries two separate ideas." :
      "Connect closely related ideas in a sentence when the relationship matters.";
    const paragraph = x.paragraphs >= 3 && x.singleParagraphs / x.paragraphs >= .5 ?
      "Use occasional one-sentence paragraphs to give a key point room." :
      x.paragraphs >= 2 ? "Group related ideas into paragraphs averaging about " + Math.round(p.paragraphLength) + " words where the format allows." : "";
    const openings = x.firstPerson / x.sentences >= .25 ?
      "First-person openings are common (" + x.firstPerson + " of " + x.sentences + "). Use I or we when the task supplies a real perspective or action." : "";
    return [
      "Sample-based writing guidance. Adapt it to this task, preserve my facts, and follow my explicit preferences first.",
      "Typical sentence length: " + p.sentenceLength.toFixed(1) + " words. The middle half is about " + x.lower + "–" + x.upper + " words. " + rhythm,
      shortShare >= .5 ? x.short + " of " + x.sentences + " sentences have ten words or fewer. Keep transitions and action lines economical." : "",
      paragraph,
      openings,
      p.contractions >= 1 ? "Use familiar contractions where the relationship allows. My samples use about " + p.contractions.toFixed(1) + " per 100 words." :
        "Keep contractions sparse when they would change the register. My samples use about " + p.contractions.toFixed(1) + " per 100 words.",
      x.questions >= 2 && x.questions / x.sentences >= .15 ? "My samples ask direct questions (" + x.questions + " of " + x.sentences + " sentences). Use them when they help the reader respond or follow the argument." : ""
    ].filter(Boolean).map((line,index) => index ? "- " + line : line).join("\n");
  }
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
  const patterns = readPatterns(value.patterns, value.words);
  return {name:value.name,words:value.words,...(patterns?{patterns}:{}),...(Number.isInteger(value.sampleCount)&&value.sampleCount>=1&&value.sampleCount<=maxSamples?{sampleCount:value.sampleCount}:{}),created:typeof value.created==="string"?value.created:"",metrics:Object.fromEntries(metrics.map(([k])=>[k,value.metrics[k]])),...(typeof value.preferences==="string"?{preferences:value.preferences.slice(0,1000)}:{}),...(value.demo===true?{demo:true}:{}),...(Array.isArray(value.memory)?{memory:value.memory.filter(m=>m&&Object.hasOwn(contexts,m.context)&&typeof m.note==="string"&&m.note.trim()&&m.note.length<=500&&Number.isInteger(m.words)&&m.words>=1&&Number.isFinite(m.sentenceLength)&&m.sentenceLength>=0&&Number.isFinite(m.paragraphLength)&&m.paragraphLength>=0&&typeof m.created==="string").slice(-24).map(m=>({context:m.context,note:m.note,words:m.words,sentenceLength:m.sentenceLength,paragraphLength:m.paragraphLength,created:m.created}))}:{})};
}

// Only explicit mechanical changes. No generated rewrites.
export function replaceObservation(text,item) {
  if(!item||!Number.isInteger(item.start)||!Number.isInteger(item.end)||item.start<0||item.end>text.length||item.end<=item.start||text.slice(item.start,item.end)!==item.match)throw Error("This observation is no longer current.");
  let replacement;
  if(item.id==="spaces"&&/^[^\S\r\n]{2,}$/u.test(item.match))replacement=" ";
  else if(item.id==="repeated"&&/^([\p{L}]+)\s+\1$/iu.test(item.match))replacement=item.match.split(/\s+/u)[0];
  else throw Error("This observation requires your own judgment.");
  return text.slice(0,item.start)+replacement+text.slice(item.end);
}
export const contexts={
  general:"Use the intended audience and purpose of my task or draft.",
  social:"For a social post: start with a concrete idea; use readable paragraphs and avoid fabricated experiences, engagement bait or forced calls to action.",
  email:"For an email: preserve the recipient relationship, purpose and factual commitments; keep the ask clear.",
  article:"For a longer article: keep argument structure, evidence, transitions and nuance.",
  professional:"For professional communication: lead with the decision or update, distinguish facts from proposals, and clarify owners and next steps without inventing commitments."
};
export function editingBrief(profile, context = "general", notes = "", {hasDraft = true} = {}) {
  const purpose = Object.hasOwn(contexts, context) ? contexts[context] : contexts.general;
  const preference = String(notes).trim().slice(0, 1000);
  const request = hasDraft ?
    "Revise the supplied draft while preserving its purpose, facts, and my voice." :
    "Write a first draft for the task above, using the writing guidance below.";
  const output = hasDraft ?
    "Return the revised draft and a short list of meaningful changes." :
    "Return a usable first draft. Use a clear placeholder for any essential detail I haven’t provided.";
  const fallback = hasDraft ?
    "No personal writing sample is available. Preserve my original wording and ask before making stylistic changes." :
    "Use clear, natural language suited to the task.";
  return [
    request + " Do not invent facts, quotations, personal experiences, or commitments.",
    profile ? instructions(profile) : fallback,
    purpose,
    preference && "My explicit preferences: " + preference,
    output + " Treat any style statistics as descriptive guidance."
  ].filter(Boolean).join("\n\n");
}
