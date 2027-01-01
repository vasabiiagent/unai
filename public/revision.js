import {analyze,metrics,contexts} from "./core.js";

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
  if(!Object.hasOwn(contexts,context))throw Error("Invalid writing context.");
  if(summary.afterWords<30)throw Error("Use at least 30 words in the revised draft before saving feedback.");
  return approvedPreference(revised,context,note);
}
export function memoryBrief(profile,context){
  const notes = profile?.memory ?? [];
  const contextual = context === "general" ? [] : notes.filter(item => item.context === context).slice(-3).reverse();
  const general = notes.filter(item => item.context === "general").reverse();
  const items = [...new Set([...contextual,...general].map(item => item.note))].slice(0,3);
  if (!items.length) return "";
  return "My approved preferences, in priority order. Follow these before the measured patterns:\n" +
    items.map(note => "- " + note).join("\n");
}
export const maxDrafts = 20;
export const maxVersions = 5;

function validVersion(value) {
  return value && typeof value.text === "string" && value.text.length <= 100000 &&
    value.text.trim() && typeof value.updated === "string" && Number.isFinite(Date.parse(value.updated));
}

export function parseDraftRecord(value) {
  if (!validVersion(value) || typeof value.id !== "string" ||
      !/^[-a-f0-9]{36}$/.test(value.id) || typeof value.title !== "string") {
    throw Error("Invalid draft record.");
  }
  const result = {
    id: value.id, title: value.title.trim().slice(0, 80) || "Untitled draft",
    text: value.text, updated: value.updated
  };
  if (Object.hasOwn(contexts, value.context)) result.context = value.context;
  if (typeof value.audience === "string") result.audience = value.audience.slice(0, 160);
  if (typeof value.goal === "string") result.goal = value.goal.slice(0, 1000);
  if (Array.isArray(value.versions)) {
    result.versions = value.versions.filter(validVersion).slice(0, maxVersions)
      .map(({text, updated}) => ({text, updated}));
  }
  return result;
}

export function saveDraftVersion(previous, input) {
  const versions = previous?.versions ?? [];
  if (previous && previous.text !== input.text) {
    return parseDraftRecord({...input, versions: [{text: previous.text, updated: previous.updated}, ...versions]});
  }
  return parseDraftRecord({...input, versions});
}

const percent = (value, total) => 100 * value / Math.max(total, 1);
const traits = [
  {label:"Words per sentence", unit:"words", threshold:3, get: value => value.metrics.sentenceLength,
    smaller:"Keep sentences focused on one main idea.", larger:"Connect related ideas in fuller sentences where that improves the flow."},
  {label:"Sentences of 10 words or fewer", unit:"%", threshold:20, get: value => value.patterns && percent(value.patterns.short,value.patterns.sentences)},
  {label:"Words per paragraph", unit:"words", threshold:10, get: value => value.metrics.paragraphLength,
    smaller:"Break paragraphs when the subject changes.", larger:"Keep related ideas together in the same paragraph."},
  {label:"Single-sentence paragraphs", unit:"%", threshold:25, get: value => value.patterns && percent(value.patterns.singleParagraphs,value.patterns.paragraphs)},
  {label:"Sentences opening with I or we", unit:"%", threshold:20, get: value => value.patterns && percent(value.patterns.firstPerson,value.patterns.sentences)},
  {label:"Questions", unit:"%", threshold:20, get: value => value.patterns && percent(value.patterns.questions,value.patterns.sentences)},
  {label:"Contractions per 100 words", unit:"/100", threshold:1.5, get: value => value.metrics.contractions,
    smaller:"Use fewer contractions when the recipient calls for a more formal register.", larger:"Use familiar contractions when they suit the reader."}
];

export function compareReturned(text, profile) {
  const after = analyze(text);
  const actual = {metrics:after.profile, patterns:after.patterns};
  const rows = traits.map(trait => {
    const value = trait.get(actual);
    const reference = profile ? trait.get(profile) ?? null : null;
    return {...trait, value, reference, difference:reference === null ? null : value - reference};
  });
  const enoughText = after.words >= 30 && after.sentences >= 3;
  const highlight = enoughText ? rows.filter(row => row.difference !== null && Math.abs(row.difference) >= row.threshold)
    .sort((a,b) => Math.abs(b.difference) / b.threshold - Math.abs(a.difference) / a.threshold).slice(0,2) : [];
  const suggestions = [rows[0], rows[2], rows[6]].flatMap(row =>
    enoughText && row.difference !== null && Math.abs(row.difference) >= row.threshold ?
      [row.difference > 0 ? row.smaller : row.larger] : []).slice(0,2);
  return {words:after.words, enoughText, rows, highlight, suggestions};
}

export function approvedPreference(text, context, note) {
  if (!Object.hasOwn(contexts,context)) throw Error("Choose a writing context.");
  const clean = String(note ?? "").trim().slice(0,500);
  if (!clean) throw Error("Write or choose the preference you want to remember.");
  const summary = analyze(text);
  if (!summary.words) throw Error("Paste the writing you are reviewing first.");
  return {context,note:clean,words:summary.words,sentenceLength:summary.profile.sentenceLength,
    paragraphLength:summary.profile.paragraphLength,created:new Date().toISOString()};
}
