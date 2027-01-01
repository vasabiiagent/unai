import {instructions} from "./core.js";
import {memoryBrief} from "./revision.js";
import {parsePreferences, taskContext, workflows} from "./workflows.js";

export const generationPath = "/api/local/generate";
export const maxDraftLength = 4000;

export function localGenerationPrompt(profile, {context, goal, audience, draft}) {
  if (!profile || profile.demo) throw Error("Save a personal voice profile to generate a draft.");
  if (draft.length > maxDraftLength) {
    throw Error("Local generation accepts a draft of up to 4,000 characters. Shorten it or use the brief below.");
  }
  const format = taskContext(context, goal);
  const settings = parsePreferences(profile.settings);
  return [
    goal && "Task: " + goal,
    "Format: " + workflows[format].label,
    audience && "Reader: " + audience,
    draft && "Draft to revise:\n" + draft,
    settings.tone && "Preferred tone: " + settings.tone,
    settings.structure && "Preferred structure: " + settings.structure,
    profile.preferences?.trim() && "Writing preferences: " + profile.preferences.trim(),
    memoryBrief(profile, format),
    instructions(profile)
  ].filter(Boolean).join("\n\n");
}

export async function generateLocally(prompt, signal) {
  const response = await fetch(generationPath, {
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({prompt}),
    redirect:"error",
    signal:AbortSignal.any([signal, AbortSignal.timeout(95_000)])
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || typeof result?.text !== "string" || !result.text.trim()) {
    throw Error(result?.error || "Local generation is unavailable. Use the brief below.");
  }
  return result.text.trim();
}
