import {memoryBrief} from "./revision.js";
import {parsePreferences, taskContext, workflows} from "./workflows.js";

export const generationPath = "/api/local/generate";
export const modelPath = "/api/local/model";
export const maxDraftLength = 4000;
export const draftingInstruction = "Write or revise the requested draft for its recipient. Include every requested detail and keep each deadline with its original action. Preserve unspecified subjects as written. Keep who does what, each action verb, and every number, date and name exactly; never turn a statement into a request or change I to we. Do not invent facts or commitments. Follow the requested length and use saved style guidance quietly. Explicit preferences take priority. Use bracketed placeholders for essential missing details. Output only text the sender would send. Apply restrictions silently, and omit instructions and style labels.";

export function localGenerationPrompt(profile, {context, goal, audience, draft}) {
  if (!profile || profile.demo) throw Error("Save a personal voice profile to generate a draft.");
  if (draft.length > maxDraftLength) {
    throw Error("Local generation accepts a draft of up to 4,000 characters. Shorten it or use the brief below.");
  }
  const format = taskContext(context, goal);
  const settings = parsePreferences(profile.settings);
  const {metrics, patterns} = profile;
  const style = [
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
    memoryBrief(profile, format),
    "Measured style guidance: " + style + ".",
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

export function missingFacts(source, text) {
  const found = new Set(text.match(factPattern)?.map(fact => fact.replace(/[.,:]+$/, "")));
  return [...new Set(source.match(factPattern)?.map(fact => fact.replace(/[.,:]+$/, "")))]
    .filter(fact => !found.has(fact));
}
