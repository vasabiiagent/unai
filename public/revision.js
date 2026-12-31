import {analyze,metrics} from "./core.js";

export function revisionSummary(original,revised,profile=null){
  const before=analyze(original),after=analyze(revised);
  if(!before.words||!after.words)throw Error("Add both a starting draft and a revised draft.");
  return {
    beforeWords:before.words,afterWords:after.words,
    beforeObservations:before.items.length,afterObservations:after.items.length,
    changed:original!==revised,
    metrics:metrics.map(([key,label,unit])=>({
      key,label,unit,before:before.profile[key],after:after.profile[key],
      baseline:profile?.metrics?.[key]??null
    }))
  };
}
export function memoryFromRevision(original,revised,context,note){
  const summary=revisionSummary(original,revised);
  if(!summary.changed)throw Error("Make a revision before saving feedback.");
  if(!["general","social","email","article"].includes(context))throw Error("Invalid writing context.");
  if(summary.afterWords<30)throw Error("Use at least 30 words in the revised draft before saving feedback.");
  const clean=String(note||"").trim().slice(0,500);
  if(!clean)throw Error("Write what you liked about this revision before saving.");
  return {context,note:clean,words:summary.afterWords,
    sentenceLength:summary.metrics.find(m=>m.key==="sentenceLength").after,
    paragraphLength:summary.metrics.find(m=>m.key==="paragraphLength").after,
    created:new Date().toISOString()};
}
export function memoryBrief(profile,context){
  const items=(profile?.memory||[]).filter(m=>m.context===context||m.context==="general").slice(-3);
  if(!items.length)return "";
  return "My explicitly approved revision notes (examples, not rules):\n"+items.map(m=>"- "+m.note+" (approved draft: "+m.words+" words, "+m.sentenceLength.toFixed(1)+" words/sentence)").join("\n");
}
export function parseDraftRecord(value){
  if(!value||typeof value.id!=="string"||!/^[-a-f0-9]{36}$/.test(value.id)||typeof value.title!=="string"||typeof value.text!=="string"||value.text.length>100000||!value.text.trim()||typeof value.updated!=="string"||Number.isNaN(Date.parse(value.updated)))throw Error("Invalid draft record.");
  return {id:value.id,title:value.title.trim().slice(0,80)||"Untitled draft",text:value.text,updated:value.updated};
}
