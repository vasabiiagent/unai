import {memoryBrief} from "./revision.js";
import {parsePreferences, taskContext, workflows} from "./workflows.js";

export const generationPath = "/api/local/generate";
export const modelPath = "/api/local/model";
export const maxDraftLength = 4000;
export const draftingInstruction = "Write or revise the requested draft for its recipient. Include every requested detail and keep each deadline with its original action. Preserve unspecified subjects as written. Keep who does what, each action verb, and every number, date and name exactly; never turn a statement into a request, a request into a question, or I into we. Keep every refusal, condition and commitment (will not, can't, no refunds, by Friday). Do not add events, actions or status claims the source does not state. Do not invent facts or commitments. Follow the requested length and use saved style guidance quietly. Explicit preferences take priority. Use bracketed placeholders for essential missing details. Output only text the sender would send, starting with the text itself and no preface. Apply restrictions silently, and omit instructions and style labels.";

export function localGenerationPrompt(profile, {context, goal, audience, draft}) {
  if (!profile || profile.demo) throw Error("Save a personal voice profile to generate a draft.");
  const plain = profile.plain === true;
  if (draft.length > maxDraftLength) {
    throw Error("Local generation accepts a draft of up to 4,000 characters. Shorten it or use the brief below.");
  }
  const format = taskContext(context, goal);
  const settings = plain ? {} : parsePreferences(profile.settings);
  const {metrics, patterns} = plain ? {} : profile;
  const style = plain ? "" : [
    "Typical sentence length: " + metrics.sentenceLength.toFixed(1) + " words",
    patterns?.sentences >= 5 && "middle half: " + patterns.lower + "–" + patterns.upper + " words",
    "typical paragraph length: " + Math.round(metrics.paragraphLength) + " words",
    "contractions per 100 words: " + metrics.contractions.toFixed(1),
    patterns?.sentences >= 5 && "first-person openings: " + patterns.firstPerson + " of " + patterns.sentences
  ].filter(Boolean).join("; ");
  return [
    settings.tone && "Preferred tone: " + settings.tone,
    settings.structure && "Preferred structure: " + settings.structure,
    profile.preferences?.trim() && "Writing preferences: " + profile.preferences.trim(),
    !plain && memoryBrief(profile, format),
    !plain && "Measured style guidance: " + style + ".",
    "Format: " + workflows[format].label,
    audience && "Reader: " + audience,
    draft && "Source draft:\n" + draft,
    "Task: " + (goal || "Revise the source draft in my voice.")
  ].filter(Boolean).join("\n\n");
}

export async function generateLocally(prompt, signal) {
  const response = await fetch(generationPath, {
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({prompt}),
    redirect:"error",
    signal:AbortSignal.any([signal, AbortSignal.timeout(130_000)])
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.text !== "string" || !result.text.trim()) {
    throw Error(result?.error || "Local generation is unavailable. Use the brief below.");
  }
  return result.text.trim();
}

const factPattern = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+|[$€£]?\d[\d,.:]*\w*/g;
const numberWords = {one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12};
const commonCapitals = new Set(["I","Hi","Hello","Dear","Thanks","Thank","Best","Regards","Sincerely","Subject","Cheers","Please","Also","Let","Could","Would","Just","Here","We","Our","Your"]);

const clean = text => text.replace(/(\d)(?:st|nd|rd|th)\b/g, "$1").replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b/gi, word => numberWords[word.toLowerCase()]);
const facts = text => [...new Set(clean(text).replace(/\[[^\]]*\]/g, " ").match(factPattern)?.map(fact => fact.replace(/[.,:]+$/, "")))];
const names = text => new Set(text.replace(/\[[^\]]*\]/g, " ").replace(/^Subject:.*$/gim, " ").match(/(?<![.!?:\n]\s|^)\b[A-Z][a-z]{2,}\b/g));

export function missingFacts(source, text) {
  const found = new Set(facts(text));
  return facts(source).filter(fact => !found.has(fact));
}

export function addedFacts(source, text) {
  const known = new Set(facts(source));
  const sourceNames = names(source);
  const sourceWords = new Set(source.match(/[A-Za-z]+/g)?.map(word => word.toLowerCase()));
  return [
    ...facts(text).filter(fact => !known.has(fact)),
    ...[...names(text)].filter(name => !commonCapitals.has(name) && !sourceNames.has(name) && !sourceWords.has(name.toLowerCase()))
  ];
}

export const stripPreface = text => text.replace(/^(?:here(?:'s| is)|sure|certainly|below is)[^\n]*:\s*\n+/i, "").trim();

const negations = [["will not","won't"],["cannot","can't","can not"],["do not","don't"],["did not","didn't"],["never"],["no"]];
const countNegation = (text, forms) => forms.reduce((sum, form) =>
  sum + (text.toLowerCase().replace(/[’]/g, "'").match(new RegExp("(?<![\\w'])" + form.replace("'", "'") + "(?![\\w'])", "g"))?.length ?? 0), 0);

export function meaningFlags(source, text) {
  const flags = negations.filter(forms => countNegation(text, forms) < countNegation(source, forms))
    .map(forms => "dropped \"" + forms[0] + "\"");
  if (/\?/.test(text) && !/\?/.test(source)) flags.push("added a question");
  return flags;
}
