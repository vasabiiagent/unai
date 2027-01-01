import {editingBrief} from "./core.js";
import {memoryBrief} from "./revision.js";

export const workflows = {
  general: {label:"General", audience:"Who will read this?", goal:"What should the reader take away?", hint:"Name the main idea and the people it’s for.", example:"I changed how I take notes this week. I write one useful sentence at the end of each day instead of making another folder. I can still find the original notes when I need them.  The short summary helps me know where to look."},
  social: {label:"Social post", audience:"e.g. Independent designers", goal:"e.g. Share a lesson from a recent project", hint:"Open with one concrete idea. Give readers a reason to keep going.", example:"I used to start projects by collecting references. Now I write a single sentence about what the work needs to do. It gives me something specific to compare against when the first ideas start to feel too familiar."},
  email: {label:"Email", audience:"e.g. A client expecting an update", goal:"e.g. Agree on a new delivery date", hint:"Put the reason for writing near the top. Make the ask easy to answer.", example:"Hi Ari,\n\nI’ve finished reviewing the first draft. Could you send me the updated figures by Thursday? I’d like to include them before I share the draft on Friday.\n\nThanks!"},
  article: {label:"Article", audience:"e.g. People starting a newsletter", goal:"e.g. Explain a repeatable editing routine", hint:"Lead with the argument. Build it with examples and evidence.", example:"A useful editing routine starts before the first rewrite. Read the draft once for its main claim. Then look at each example and ask whether it supports that claim. A paragraph can be beautifully written and still belong in a different piece."},
  professional: {label:"Professional", audience:"e.g. A project team", goal:"e.g. Summarize a decision and assign next steps", hint:"State the decision, what led to it, and who owns the next step.", example:"We’re keeping the current release date and moving the optional export work to the next sprint. The preview covers the main writing workflow. I’ll update the checklist today and share it with the project group for review."}
};

export const preferenceFields = {
  tone: ["Keep my usual tone", "Direct and concise", "Warm and conversational", "Formal and precise"],
  structure: ["Keep my usual structure", "Short paragraphs", "Headings and bullets when helpful", "Continuous prose"]
};

export function parsePreferences(value) {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(preferenceFields).flatMap(([key, options]) =>
    options.slice(1).includes(value[key]) ? [[key, value[key]]] : []));
}

export function taskContext(context, goal) {
  if (context !== "general" && Object.hasOwn(workflows,context)) return context;
  const request = String(goal).trim();
  const start = /^(?:(?:please\s+)?(?:write|draft|prepare|create|compose|revise|edit|rewrite|help me write)\s+(?:(?:a|an|the|my|short|brief|concise|professional|friendly|clear|quick)\s+)*)/iu;
  if (!start.test(request)) return "general";
  const subject = request.replace(start,"");
  if (/^(?:e-?mail|reply|follow-up email)\b/iu.test(subject)) return "email";
  if (/^(?:(?:linkedin|instagram|social media|social)\s+post|post for (?:linkedin|instagram))\b/iu.test(subject)) return "social";
  if (/^(?:article|blog post|essay|newsletter)\b/iu.test(subject)) return "article";
  if (/^(?:status update|project update|handoff|decision memo|internal memo)\b/iu.test(subject)) return "professional";
  return "general";
}

export function voiceKit(profile, {context = "general", audience = "", goal = "", draft = ""} = {}) {
  const active = taskContext(context,goal);
  const settings = parsePreferences(profile?.settings);
  return [
    "UNAI Voice Brief · " + workflows[active].label,
    goal.trim() && "Writing task: " + goal.trim().slice(0, 1000),
    audience.trim() && "Intended reader: " + audience.trim().slice(0, 160),
    profile?.demo ? "These statistics come from an example. Use them only to explore the workflow." : "",
    settings.tone && "My preferred tone: " + settings.tone,
    settings.structure && "My preferred structure: " + settings.structure,
    memoryBrief(profile, active),
    editingBrief(profile, active, profile?.preferences, {hasDraft: Boolean(draft.trim())}),
    draft.trim() && "Draft to review:\n" + draft
  ].filter(Boolean).join("\n\n");
}
