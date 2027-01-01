import {analyze, compare, makeProfile, maxSamples, metrics, minimumSampleWords, normalize, parseProfile, replaceObservation, wordCount} from "./core.js";
import {approvedPreference, compareReturned, maxDrafts, parseDraftRecord, saveDraftVersion} from "./revision.js";
import {cardLink, drawCard, readCardLink, voiceCard} from "./card.js";
import {parsePreferences, preferenceFields, taskContext, voiceKit, workflows} from "./workflows.js";
import {browserModel, browserModelCached, browserSupport, generateInBrowser, loadBrowserModel} from "./browser-model.js";
import {generateLocally, localGenerationPrompt, addedFacts, meaningFlags, missingFacts, modelPath} from "./generation.js";
import {verifyLicense} from "./license.js";
import {config} from "./config.js";

const $ = id => document.getElementById(id);
const storeKey = "unai.v1";
const libraryKey = "unai.library.v1";
const number = new Intl.NumberFormat();
const date = new Intl.DateTimeFormat(undefined, {dateStyle:"medium", timeStyle:"short"});
const demoSamples = [
  "I keep a notebook beside my desk. Most days, I write one idea before I open my inbox. It helps me make a little room for thinking before the day gets crowded. I do not always have a finished answer, and that is fine. I prefer a useful question to a polished claim.",
  "Last week I changed the way I organize my notes. Instead of making more folders, I started writing a short summary at the end of each day. The difference was small, but I could find things faster. When I share what I learned, I try to give a concrete example. I want my writing to have that same quality. Simple, specific, and easy to return to."
];
const plainProfile = {plain:true};
const exampleProfile = {...makeProfile("Demo voice", demoSamples), demo:true};

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, className, action) {
  const node = element("button", text, className);
  node.type = "button";
  node.onclick = action;
  return node;
}

function option(value, text) {
  const node = element("option", text);
  node.value = value;
  return node;
}

const snapshots = new Map();

function read(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    snapshots.set(key, value);
    return JSON.parse(value) ?? fallback;
  } catch { return fallback; }
}

function write(key, value) {
  if (snapshots.has(key) && localStorage.getItem(key) !== snapshots.get(key)) {
    throw Error("Saved data changed in another tab. Download any unsaved writing, then reload before saving.");
  }
  const json = JSON.stringify(value);
  localStorage.setItem(key, json);
  snapshots.set(key, json);
}

function validItems(values, parse) {
  if (!Array.isArray(values)) return [];
  return values.flatMap(value => {
    try { return [parse(value)]; } catch { return []; }
  });
}

function importProfile(value) {
  const settings = parsePreferences(value?.settings);
  return {...parseProfile(value), ...(Object.keys(settings).length ? {settings} : {})};
}

const stored = read(storeKey, {});
let profiles = validItems(stored.profiles, importProfile);
let drafts = validItems(read(libraryKey, []), parseDraftRecord);
let selected = Number.isInteger(stored.selected) && profiles[stored.selected] ? stored.selected : 0;
let token = typeof stored.token === "string" ? stored.token : "";
let membership = await verifyLicense(token, config.publicKey);
let demo = false;
let baseline = "";
let returnContext = null;
let stage = "samples";
let lastDraft = null;
let openedDraft = null;
let sharedCard = null;
let cardFile = null;
let noticeTimer;
let lastNotice;
let sampleId = 0;
let draftFrame;
let revisionFrame;
let generation;
let modelState;
let modelPoll;
const localWorkspace = ["127.0.0.1","localhost"].includes(location.hostname) && location.protocol === "http:";
const profile = () => demo ? exampleProfile : profiles[selected];
const planLimit = () => {
  if (!membership || membership.exp <= Date.now()) return 1;
  return membership.plan === "professional" ? 10 : 3;
};

function say(message) {
  const dialog = [...document.querySelectorAll("dialog[open]")].at(-1);
  let target = $("message");
  if (dialog) {
    target = dialog.querySelector(".dialog-notice");
    if (!target) {
      target = element("p",undefined,"dialog-notice small");
      target.setAttribute("role","status");
      (dialog.querySelector(".drawer-body") ?? dialog).append(target);
    }
  }
  clearTimeout(noticeTimer);
  if (lastNotice) lastNotice.textContent = "";
  target.textContent = message;
  lastNotice = target;
  noticeTimer = setTimeout(() => { target.textContent = ""; },5500);
}

function saveProfiles(next, index = selected) {
  write(storeKey, {profiles:next, token, selected:index});
  profiles = next;
  selected = index;
}

function replaceProfile(value) {
  if (demo) throw Error("Create a personal profile to keep preferences and revision notes.");
  const next = [...profiles];
  next[selected] = value;
  saveProfiles(next);
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = element("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadText(text, name) {
  download(new Blob([text], {type:"text/plain;charset=utf-8"}), name);
}

async function copy(text, success = "Copied to clipboard.", statusId) {
  try {
    await navigator.clipboard.writeText(text);
    if (statusId) $(statusId).textContent = success;
    else say(success);
  } catch {
    $("copyText").value = text;
    $("copyDialog").showModal();
    $("copyText").select();
  }
}

const stages = ["samples","studio","shared"];

function showStage(next, focus = true) {
  if (next !== "studio" && generation) clearBrief();
  stage = next;
  for (const id of stages) $(id).hidden = id !== next;
  $("openProfile").hidden = !profile();
  $("openLibrary").hidden = next === "samples" && !drafts.length;
  $("backToStudio").hidden = !profile() && !$("goal").value && !$("draft").value;
  if (focus) {
    window.scrollTo({top:0, behavior:"instant"});
    $(next).querySelector("h1").focus({preventScroll:true});
  }
}

function leaveSharedLink() {
  if (location.hash) history.replaceState(null,"",location.pathname + location.search);
}

function launchWorkspace() {
  sharedCard = readCardLink(location.hash);
  if (sharedCard) {
    renderCard($("sharedCard"),sharedCard);
    showStage("shared",false);
    return;
  }
  const previous = location.hash.slice(1);
  leaveSharedLink();
  showStage(previous === "samples" ? "samples" : previous === "studio" || !previous || profile() ? "studio" : "studio",false);
  if (previous === "voice" && profile()) openShare();
  if (previous === "library") $("libraryDialog").showModal();
  if (previous === "pricing") $("plansDialog").showModal();
}

function startSamples() {
  leaveSharedLink();
  showStage("samples");
}

function goToStudio() {
  leaveSharedLink();
  showStage("studio");
}

function goToTask() {
  clearBrief();
  goToStudio();
  $("goal").focus({preventScroll:true});
}

function clearBrief() {
  if (generation) {
    generation.abort();
    generation = null;
  }
  $("previewKit").disabled = false;
  $("generationStatus").textContent = "";
  $("kitText").value = "";
  $("kitResult").hidden = true;
  $("kitStatus").textContent = "";
  $("handoffLink").hidden = true;
}

function openDialog(id) {
  const dialog = $(id);
  if (!dialog.open) dialog.showModal();
}

function openFromMenu(id) {
  $("menuDialog").close();
  openDialog(id);
}

function renderCard(container, card) {
  container.dataset.theme = card.theme;
  const texture = element("div", undefined, "card-texture");
  texture.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 12; i++) texture.append(element("i"));
  const header = element("div", undefined, "card-top");
  header.append(element("span","unai.","card-brand"), element("span","VOICE CARD","card-label"));
  const list = element("dl", undefined, "card-facts");
  for (const [label, value] of card.facts) {
    const row = element("div");
    row.append(element("dt",label), element("dd",value));
    list.append(row);
  }
  container.replaceChildren(texture, header, element("h2",card.headline), element("p",card.name,"card-name"), list,
    element("p","Based on " + number.format(card.sampleSize) + " sample words","card-foot"));
}

function canvasBlob(card) {
  return new Promise((resolve, reject) => {
    const canvas = element("canvas");
    drawCard(canvas, card);
    canvas.toBlob(blob => blob ? resolve(blob) : reject(Error("Image export unavailable.")), "image/png");
  });
}

const currentCard = () => voiceCard(profile(), $("includeName").checked, $("cardTheme").value);

function updateCard() {
  if (!profile()) return;
  const card = currentCard();
  if ($("shareDialog").open) {
    renderCard($("sharePreview"), card);
    $("shareStatus").textContent = "";
  }
  cardFile = null;
  if (!$("shareDialog").open || typeof navigator.share !== "function") return;
  const preview = $("sharePreview").firstChild;
  canvasBlob(card).then(blob => {
    if ($("sharePreview").firstChild === preview) cardFile = new File([blob], "unai-voice-card.png", {type:"image/png"});
  }).catch(() => {});
}

async function downloadCard(card) {
  try { download(await canvasBlob(card), "unai-voice-card.png"); }
  catch (error) { say(error.message); }
}

function updateSampleStatus() {
  const count = sampleValues().reduce((sum, value) => sum + wordCount(value), 0);
  $("sampleCount").textContent = count < minimumSampleWords ? count + " / " + minimumSampleWords + " words" : number.format(count) + " words";
  $("sampleProgress").value = count;
  $("sampleError").hidden = true;
  const rows = [...$("sampleList").children];
  $("addSample").disabled = rows.length >= maxSamples;
  rows.forEach((row,index) => {
    row.querySelector("label").textContent = rows.length === 1 ? "Writing sample" : "Sample " + (index + 1);
    const remove = row.querySelector("button");
    remove.hidden = rows.length === 1;
    remove.setAttribute("aria-label","Remove sample " + (index + 1));
  });
}

const sampleValues = () => [...$("sampleList").querySelectorAll("textarea")].map(input => input.value);

function addSample(focus = false) {
  const id = "sample-" + ++sampleId;
  const row = element("div", undefined, "sample-row");
  const head = element("div", undefined, "heading-row");
  const label = element("label");
  label.htmlFor = id;
  const input = element("textarea");
  input.id = id;
  input.rows = 4;
  input.spellcheck = false;
  input.autocomplete = "off";
  input.maxLength = 100000;
  input.className = "main-input";
  input.setAttribute("aria-describedby","sampleHelp");
  input.placeholder = "Paste something you’ve written…";
  input.addEventListener("input", updateSampleStatus);
  head.append(label, button("Remove", "text-btn", () => {
    row.remove();
    updateSampleStatus();
    $("addSample").focus();
  }));
  row.append(head, input);
  $("sampleList").append(row);
  updateSampleStatus();
  if (focus) input.focus();
}

function resetSamples() {
  $("sampleList").replaceChildren();
  $("profileName").value = "";
  $("sampleOptions").open = false;
  addSample();
}

function renderProfilePicker() {
  const picker = $("profileSelect");
  const options = profiles.map((value,index) => option(String(index),value.name));
  if (demo) options.push(option("demo","Demo voice · session only"));
  if (!options.length) options.push(option("","No profile saved"));
  picker.replaceChildren(...options);
  picker.value = demo ? "demo" : profiles.length ? String(selected) : "";
  picker.disabled = !profile();
  $("export").disabled = !profile() || demo;
  $("deleteProfile").disabled = !profile() || demo;

  const mode = $("profileMode");
  mode.replaceChildren();
  if (profiles.length) mode.append(option("update", "Refresh patterns for " + profiles[selected].name));
  if (profiles.length < planLimit()) mode.append(option("new","Create a new profile"));
  $("profileModeRow").hidden = !profiles.length;
}

function renderMemory() {
  const list = $("memoryList");
  const notes = profile()?.memory ?? [];
  list.replaceChildren();
  if (!notes.length) list.append(element("p","No approved revision notes yet.","muted small"));
  notes.forEach((note,index) => {
    const row = element("div", undefined, "list-row");
    const body = element("div");
    body.append(element("strong",workflows[note.context].label),element("p",note.note,"small muted"));
    row.append(body, button("Remove","text-btn", () => {
      try {
        replaceProfile({...profile(), memory:notes.filter((_, i) => i !== index)});
        clearBrief();
        renderMemory();
        say("Revision note removed.");
      } catch (error) { say(error.message); }
    }));
    list.append(row);
  });
}

function renderVoice() {
  const value = profile();
  renderProfilePicker();
  $("openProfile").hidden = !value;
  $("profileOverview").hidden = !value;
  $("profileFiles").open = !value;
  $("includeName").checked = false;
  $("nameOption").hidden = !value || value.demo === true;
  $("preferences").hidden = !value || demo;
  $("legacyPlan").hidden = !membership || membership.exp <= Date.now();
  if (!$("legacyPlan").hidden) {
    $("legacyPlan").textContent = "Existing " + membership.plan + " access through " + date.format(membership.exp) + ".";
  }
  if (value) {
    const count = value.sampleCount;
    $("voiceSource").textContent = number.format(value.words) + " words" +
      (count ? " across " + count + (count === 1 ? " sample" : " samples") : "");
    const card = voiceCard(value);
    $("voiceSignalTitle").textContent = card.headline;
    $("voiceSignalFact").textContent = card.facts[0][1] + " words per sentence · " +
      number.format(value.words) + (value.demo ? " example words" : " sample words");
    const entries = metrics.map(([key,label,unit]) => [label,value.metrics[key].toFixed(1) + " " + unit]);
    const measured = value.patterns;
    if (measured) entries.unshift(
      ["Middle half of sentences", measured.lower + "–" + measured.upper + " words"],
      ["Sentences of 10 words or fewer", measured.short + " of " + measured.sentences],
      ["Single-sentence paragraphs", measured.singleParagraphs + " of " + measured.paragraphs],
      ["Sentences opening with I or we", measured.firstPerson + " of " + measured.sentences],
      ["Questions", measured.questions + " of " + measured.sentences]
    );
    $("patternList").replaceChildren(...entries.map(([label,amount]) => {
      const row = element("div");
      row.append(element("dt",label),element("dd",amount));
      return row;
    }));
    $("voiceTone").value = value.settings?.tone ?? "";
    $("voiceStructure").value = value.settings?.structure ?? "";
    $("voiceNotes").value = value.preferences ?? "";
    updateCard();
    renderMemory();
  }
  $("voiceSignal").hidden = !value;
  $("goal").setAttribute("aria-describedby",value ? "kitProfile voiceSignalFact" : "kitProfile");
  syncAction();
  const status = $("kitProfile");
  status.replaceChildren();
  if (!value) {
    status.append("Describe what to write, or paste text to improve. ",button("Make it sound like me","text-btn inline-button",startSamples));
  } else {
    status.append(value.demo ? "Using an example voice." :
      value.name === "My voice" ? "Your voice is ready to use." : "Using “" + value.name + "”");
  }
  renderDraft();
  refreshModel();
}

const improving = () => $("modeImprove").checked;

function syncAction() {
  const value = profile();
  const ready = modelState === "cached";
  const verb = improving() ? "Improve" : "Write";
  $("previewKit").firstChild.textContent = ready ? verb + " " : improving() ? "Check my text " : "Prepare brief ";
  $("goalLabel").textContent = improving() ? "Paste the text to improve" : "What do you want to write?";
  $("goal").placeholder = improving() ? "Paste an email, post or draft. UNAI checks it and, with the optional model, rewrites it." :
    "Describe what to write. e.g. Email a client asking for feedback on a first draft.";
  updateLearn();
}

function updateLearn() {
  const count = wordCount($("goal").value);
  $("learnPanel").hidden = Boolean(profile()) || demo || !improving();
  $("learnFromText").disabled = count < minimumSampleWords;
  $("learnHint").textContent = "Optional: to sound like you, paste your own writing here (" + Math.min(count, minimumSampleWords) +
    " / " + minimumSampleWords + " words), then save your style. UNAI stores measurements such as sentence length, not your text.";
}

async function refreshBrowserModel(download) {
  const button = $("downloadModel");
  if (demo || modelState === "downloading") return;
  const supported = await browserSupport();
  let cached = supported && await browserModelCached();
  if (supported && download && !cached) {
    modelState = "downloading";
    button.hidden = true;
    $("modelConsent").hidden = true;
    const progress = $("modelProgress");
    progress.hidden = false;
    progress.max = 1;
    progress.value = 0;
    try {
      await loadBrowserModel(report => {
        progress.value = report.progress;
        $("modelStatus").textContent = report.progress >= 1 ? "Preparing the model on this device…" :
          "Downloading… " + Math.floor(report.progress * 100) + "%";
      });
      cached = true;
    } catch {
      $("modelStatus").textContent = "Download stopped. Select Resume or retry download to continue.";
    }
    progress.hidden = true;
    button.hidden = false;
  }
  modelState = !supported ? "unsupported" : cached ? "cached" : "missing";
  $("modelSetup").hidden = modelState !== "missing";
  syncAction();
  $("modelConsent").hidden = false;
  $("modelConsent").textContent = "Download " + browserModel.size + " from Hugging Face once to store the model in this browser. Writing then runs on this device and your text is never uploaded. Allow about 2 GB of free space. You can use voice briefs without downloading.";
  button.textContent = "Download model";
  if (modelState === "unsupported") {
    $("generationStatus").textContent = "Browser generation needs WebGPU and about 2 GB of free memory, such as recent desktop Chrome or Edge. Use the brief below.";
  } else if (cached && download) {
    $("modelStatus").textContent = "";
    $("generationStatus").textContent = "Model ready on this device. Apply my voice to write.";
  }
}

async function refreshModel(download = false) {
  clearTimeout(modelPoll);
  if (!localWorkspace) return refreshBrowserModel(download);
  if (!localWorkspace || demo) {
    $("modelSetup").hidden = true;
    return;
  }
  const button = $("downloadModel");
  if (download) button.disabled = true;
  try {
    const request = download ? {method:"POST", headers:{"Content-Type":"application/json"}, body:"{}"} : {};
    const response = await fetch(modelPath, {...request, redirect:"error", signal:AbortSignal.timeout(5_000)});
    const info = await response.json();
    if (modelState === "downloading" && info.state === "cached" && !generation) {
      $("generationStatus").textContent = "Download verified. Apply my voice to write locally.";
    }
    modelState = info.state;
    syncAction();
    const downloading = info.state === "downloading";
    const setup = ["missing","downloading","error"].includes(info.state);
    $("modelSetup").hidden = !setup || demo;
    $("modelConsent").hidden = downloading;
    const progress = $("modelProgress");
    progress.hidden = !downloading;
    if (downloading) {
      progress.max = info.total;
      progress.value = info.received;
    }
    const percent = info.total ? Math.floor(info.received / info.total * 100) : 0;
    const status = downloading ? percent === 100 ? "Verifying files…" : "Downloading… " + percent + "%" :
      info.error || (percent > 0 && percent < 100 ? percent + "% already downloaded." : "");
    if ($("modelStatus").textContent !== status) $("modelStatus").textContent = status;
    button.hidden = downloading;
    button.textContent = info.state === "error" || percent > 0 ?
      "Resume or retry download" : "Download model and runtime";
    if (downloading) modelPoll = setTimeout(refreshModel,700);
  } catch {
    if (download) $("modelStatus").textContent = "Could not start setup. Please try again.";
  } finally {
    button.disabled = false;
  }
}

$("downloadModel").onclick = () => refreshModel(true);
$("goal").addEventListener("input", updateLearn);
for (const id of ["modeWrite","modeImprove"]) $(id).addEventListener("change", syncAction);
$("learnFromText").onclick = () => {
  try {
    const text = $("goal").value.trim();
    saveProfiles([makeProfile("My voice", [text])], 0);
    demo = false;
    renderVoice();
    $("generationStatus").textContent = "Style saved on this device (measurements only). Open My voice to review or delete it.";
  } catch (error) {
    $("generationStatus").textContent = error.message;
  }
};

$("sampleForm").onsubmit = event => {
  event.preventDefault();
  try {
    const updating = $("profileMode").value === "update";
    const old = updating ? profiles[selected] : null;
    const measured = makeProfile($("profileName").value.trim() || old?.name, sampleValues());
    if (old) {
      const next = [...profiles];
      next[selected] = {...old, ...measured, demo:false};
      saveProfiles(next);
    } else {
      if (profiles.length >= planLimit()) throw Error("This device has reached its profile limit.");
      saveProfiles([...profiles, measured], profiles.length);
    }
    demo = false;
    resetSamples();
    renderVoice();
    goToTask();
  } catch (error) {
    $("sampleError").textContent = error.name === "QuotaExceededError" ? "Browser storage is full. Export a profile or delete a saved draft to make room." : error.message;
    $("sampleError").hidden = false;
    $("sampleList").querySelector("textarea").focus({preventScroll:true});
  }
};

$("addSample").onclick = () => addSample(true);
$("clearSample").onclick = () => { resetSamples(); $("sampleList").querySelector("textarea").focus(); };
$("heroDemo").onclick = () => {
  demo = true;
  renderVoice();
  goToTask();
};
$("profileSelect").onchange = () => {
  const value = $("profileSelect").value;
  demo = value === "demo";
  if (!demo) {
    selected = Number(value);
    try { saveProfiles(profiles); } catch { say("Profile selected for this session."); }
  }
  clearBrief();
  renderVoice();
};
$("deleteProfile").onclick = () => {
  if (!profile() || demo || !confirm("Delete this voice profile and its saved notes?")) return;
  try {
    saveProfiles(profiles.filter((_,index) => index !== selected), 0);
    renderVoice();
    clearBrief();
    say("Profile deleted.");
  } catch (error) { say(error.message); }
};
$("export").onclick = () => {
  if (!profile() || demo) return;
  download(new Blob([JSON.stringify(profile(),null,2)],{type:"application/json"}),"unai-voice-profile.json");
};
$("importButton").onclick = () => $("importFile").click();
$("importFile").onchange = async () => {
  const input = $("importFile"), file = input.files[0];
  if (!file) return;
  try {
    if (file.size > 100000) throw Error("Profile file is too large.");
    const incoming = importProfile(JSON.parse(await file.text()));
    if (profiles.length < planLimit()) {
      saveProfiles([...profiles,incoming], profiles.length);
    } else {
      if (!confirm("Replace “" + profiles[selected].name + "” with the imported profile? This also replaces its saved preferences and notes.")) return;
      const next = [...profiles];
      next[selected] = incoming;
      saveProfiles(next);
    }
    demo = false;
    renderVoice();
    $("profileDialog").close();
    clearBrief();
    if (stage === "samples") goToTask();
    say("Profile imported.");
  } catch (error) { say(error.message); }
  finally { input.value = ""; }
};
$("preferencesForm").onsubmit = event => {
  event.preventDefault();
  try {
    const settings = parsePreferences({tone:$("voiceTone").value, structure:$("voiceStructure").value});
    replaceProfile({...profile(), settings, preferences:$("voiceNotes").value.trim()});
    const status = $("profileStatus");
    status.textContent = "Writing preferences saved.";
    clearBrief();
  } catch (error) { say(error.message); }
};

$("includeName").onchange = updateCard;
$("cardTheme").onchange = updateCard;
$("downloadCard").onclick = () => downloadCard(currentCard());
$("downloadShared").onclick = () => { if (sharedCard) downloadCard(sharedCard); };
$("copyLink").onclick = () => copy(cardLink(currentCard(), location.href), "Voice Card link copied.", "shareStatus");
$("shareCard").hidden = typeof navigator.share !== "function";
$("shareCard").onclick = async () => {
  const card = currentCard(), url = cardLink(card, location.href);
  const data = {title:"UNAI Voice Card", text:card.headline + " · Make your own Voice Card with UNAI.", url};
  try {
    if (cardFile && navigator.canShare?.({...data, files:[cardFile]})) data.files = [cardFile];
    await navigator.share(data);
  } catch (error) {
    if (error.name !== "AbortError") await copy(url, "Voice Card link copied.");
  }
};

function table(headers, rows) {
  const result = element("table");
  const head = result.createTHead().insertRow();
  headers.forEach(label => {
    const cell = element("th",label);
    cell.scope = "col";
    head.append(cell);
  });
  const body = result.createTBody();
  for (const [label, ...values] of rows) {
    const row = body.insertRow();
    const cell = element("th",label);
    cell.scope = "row";
    row.append(cell, ...values.map(value => element("td",value)));
  }
  return result;
}

function revisionText() {
  return $("returnedDraft").value.trim() ? $("returnedDraft").value :
    baseline && $("draft").value !== $("originalInput").value ? $("draft").value : "";
}

function measureLabel(value, unit) {
  if (value === null) return "—";
  const amount = Number(value.toFixed(1));
  return unit === "%" ? amount + "%" : String(amount);
}

function renderRevision() {
  if ($("revisionPanel").hidden) return;
  const original = $("originalInput").value;
  const revised = revisionText();
  const hasOriginal = Boolean(wordCount(original));
  $("clearBaseline").disabled = !original;
  $("baselineState").textContent = baseline ? "Your captured draft is ready to compare." :
    "Optional. Add an original to see how both versions differ.";
  const ready = Boolean(wordCount(revised));
  $("revisionResult").hidden = !ready;
  $("useRevision").hidden = !ready || revised === $("draft").value;
  if (!ready) return;

  const current = profile();
  const result = compareReturned(revised,current);
  const summary = $("voiceComparisonSummary");
  const lead = !result.enoughText ?
    "Short text. Use the counts below as a rough comparison." :
    !current ? "Add a writing sample to use your voice as a reference." :
    result.highlight.length ? "Where this text differs from your samples" :
    "No large differences across the patterns measured here.";
  summary.replaceChildren(element("p",lead,"comparison-lead"));
  if (result.highlight.length && current) {
    const list = element("ul",undefined,"voice-differences");
    for (const row of result.highlight) {
      const returned = measureLabel(row.value,row.unit), voice = measureLabel(row.reference,row.unit);
      list.append(element("li",row.label + " · " + returned + " here, " + voice + " in your samples"));
    }
    summary.append(list);
  }
  const prior = hasOriginal ? compareReturned(original,null) : null;
  const rows = result.rows.map((row,index) => [
    row.label, ...(prior ? [measureLabel(prior.rows[index].value,row.unit)] : []),
    measureLabel(row.value,row.unit), measureLabel(row.reference,row.unit)
  ]);
  $("revisionStats").replaceChildren(table(["Pattern", ...(prior ? ["Original"] : []),"Returned","Your voice"],rows));
  $("revisionPair").hidden = !prior;
  $("baselineText").textContent = original;
  $("revisedText").textContent = revised;

  const canApprove = Boolean(current && !demo && !current.demo);
  $("rememberRevision").disabled = !canApprove;
  const suggestions = $("preferenceSuggestions");
  const options = canApprove ? result.suggestions : [];
  $("suggestionHelp").hidden = !options.length;
  suggestions.replaceChildren(...options.map(
    note => button(note,"quiet",() => {
      $("feedbackNote").value = note;
      $("feedbackNote").focus();
    })
  ));
  const scope = returnContext ?? getContext().context;
  $("revisionHelp").textContent = !canApprove ? "Create a personal voice profile to save a preference." :
    scope === "general" ? "This preference will apply to all formats." :
    "Applies to " + workflows[scope].label.toLowerCase() + " briefs unless you choose every format.";
}

function revealRevision() {
  if (!$("originalInput").value && wordCount($("draft").value)) {
    baseline = $("draft").value;
    $("originalInput").value = baseline;
  }
  if ($("revisionPanel").hidden) returnContext = getContext().context;
  $("revisionPanel").hidden = false;
  $("showRevision").setAttribute("aria-expanded","true");
  renderRevision();
  $("revisionTitle").scrollIntoView({block:"start"});
  $("returnedDraft").focus({preventScroll:true});
}

function revealDraft(visible = true) {
  $("draftEditor").hidden = !visible;
  $("toggleDraft").setAttribute("aria-expanded",String(visible));
  $("toggleDraft").textContent = visible ? "Hide draft" : wordCount($("draft").value) ? "Show draft" : "+ Add a draft";
}

function editDraft(text, previous, message) {
  lastDraft = previous;
  $("draft").value = text;
  if (generation || $("includeDraft").checked) clearBrief();
  $("undo").disabled = previous === null;
  renderDraft();
  if (message) say(message);
}

function renderIssues(draft) {
  const target = $("issues");
  target.replaceChildren();
  $("issueCount").textContent = draft.items.length + (draft.items.length === 1 ? " note" : " notes");
  if (!draft.items.length) {
    target.append(element("p",draft.words ? "No observations from the current style checks." : "Write or paste a draft to see style observations.","small muted"));
    return;
  }
  const groups = new Map();
  for (const item of draft.items) {
    if (!groups.has(item.id)) groups.set(item.id, []);
    groups.get(item.id).push(item);
  }
  for (const items of groups.values()) {
    const [first] = items;
    const box = element("details", undefined, "issue");
    box.append(element("summary",first.name + " · " + items.length),element("p",first.note,"small muted"));
    for (const item of items.slice(0,5)) {
      const line = element("div", undefined, "observation");
      line.append(element("small",item.match.trim().slice(0,100) || "Extra spaces"),button("Locate","text-btn",() => {
        $("draft").focus();
        $("draft").setSelectionRange(item.start,item.end);
      }));
      if (item.id === "spaces" || item.id === "repeated") line.append(button("Fix","quiet",() => {
        const before = $("draft").value;
        try { editDraft(replaceObservation(before,item),before,"Observation fixed. Undo is available."); }
        catch (error) { say(error.message); }
      }));
      box.append(line);
    }
    if (items.length > 5) box.append(element("small",number.format(items.length - 5) + " more occurrences"));
    target.append(box);
  }
}

function renderDraft() {
  const text = $("draft").value, value = analyze(text), reference = profile();
  $("counts").textContent = number.format(value.words) + (value.words === 1 ? " word" : " words") +
    " · " + number.format(value.sentences) + (value.sentences === 1 ? " sentence" : " sentences");
  renderIssues(value);
  $("copy").disabled = !$("draft").value.trim();
  $("downloadDraft").disabled = $("copy").disabled;
  $("saveDraft").disabled = $("copy").disabled;
  $("setBaseline").disabled = !value.words;
  $("clean").disabled = !text;
  if (reference && value.words) {
    $("comparison").replaceChildren(table(["Metric","My voice","Draft"],
      compare(reference,value.profile).map(item => [item.label,item.reference.toFixed(1),item.actual.toFixed(1)])));
  } else {
    $("comparison").replaceChildren(element("p",reference ? "Add a draft to compare writing patterns." : "Build a voice profile to compare your draft with your samples.","muted small"));
  }
  renderRevision();
}

function renderContext() {
  const workflow = workflows[$("writingContext").value];
  $("audience").placeholder = workflow.audience;
  $("goal").placeholder = workflow.goal;
  $("contextHint").textContent = workflow.hint;
}

function clearOriginal() {
  baseline = "";
  returnContext = null;
  $("originalInput").value = "";
  $("returnedDraft").value = "";
  $("feedbackNote").value = "";
  $("compareError").textContent = "";
  $("originalOptions").open = false;
  $("preferenceOptions").open = false;
  $("preferenceAll").checked = false;
}

function getContext() {
  const goal = $("goal").value.trim();
  return {context:taskContext($("writingContext").value,goal), audience:$("audience").value.trim(), goal};
}

function openDraft(record) {
  openedDraft = record?.id ?? null;
  $("draftHeading").textContent = record?.title ?? "Your draft";
  $("writingContext").value = record?.context ?? "general";
  $("audience").value = record?.audience ?? "";
  $("goal").value = record?.goal ?? "";
  $("includeDraft").checked = false;
  clearOriginal();
  renderContext();
  editDraft(record?.text ?? "",null);
  $("revisionPanel").hidden = true;
  $("showRevision").setAttribute("aria-expanded","false");
  revealDraft(Boolean(record));
  $("taskDetails").open = Boolean(record?.audience);
  $("taskError").hidden = true;
  clearBrief();
  if ($("libraryDialog").open) $("libraryDialog").close();
  goToStudio();
}

function canReplaceDraft() {
  const storedDraft = drafts.find(draft => draft.id === openedDraft);
  const context = getContext();
  const hasChanges = $("draft").value !== (storedDraft?.text ?? "") ||
    context.context !== (storedDraft?.context ?? "general") ||
    context.audience !== (storedDraft?.audience ?? "") || context.goal !== (storedDraft?.goal ?? "");
  return !hasChanges || confirm("Replace the current unsaved workspace?");
}

$("draft").oninput = () => {
  lastDraft = null;
  if (generation || $("includeDraft").checked) clearBrief();
  $("undo").disabled = true;
  cancelAnimationFrame(draftFrame);
  draftFrame = requestAnimationFrame(renderDraft);
};
$("writingContext").onchange = () => { renderContext(); clearBrief(); };
$("example").onclick = () => {
  if (!canReplaceDraft()) return;
  openedDraft = null;
  $("draftHeading").textContent = "Your draft";
  clearOriginal();
  editDraft(workflows[$("writingContext").value].example,null,"Example loaded.");
};
$("dashOption").onchange = () => {
  $("clean").textContent = $("dashOption").checked ? "Clean spaces and em dashes" : "Clean extra spaces";
};
$("clean").onclick = () => {
  const before = $("draft").value;
  const after = normalize(before,{dashes:$("dashOption").checked});
  if (before === after) say("No cleanup changes to apply.");
  else editDraft(after,before,"Cleanup applied. Undo is available.");
};
$("undo").onclick = () => { if (lastDraft !== null) editDraft(lastDraft,null,"Last edit undone."); };
$("copy").onclick = () => copy($("draft").value);
$("downloadDraft").onclick = () => downloadText($("draft").value,"unai-draft.txt");
$("setBaseline").onclick = () => {
  baseline = $("draft").value;
  $("originalInput").value = baseline;
  $("feedbackNote").value = "";
  revealRevision();
};
$("clearBaseline").onclick = () => {
  baseline = "";
  $("originalInput").value = "";
  $("feedbackNote").value = "";
  $("compareError").textContent = "";
  renderRevision();
  $("originalInput").focus();
};
for (const id of ["originalInput","returnedDraft"]) {
  $(id).oninput = () => {
    $("compareError").textContent = "";
    cancelAnimationFrame(revisionFrame);
    revisionFrame = requestAnimationFrame(renderRevision);
  };
}
$("pasteReturned").onclick = async () => {
  const input = $("returnedDraft");
  try {
    const text = await navigator.clipboard.readText();
    if (!text.trim()) {
      $("compareError").textContent = "Your clipboard has no text.";
    } else {
      input.value = text.slice(0,input.maxLength);
      renderRevision();
      $("compareError").textContent = text.length > input.maxLength ?
        "Compared the first 100,000 characters from your clipboard." : "";
    }
  } catch {
    $("compareError").textContent = "Use your device’s paste command in the text field.";
  }
  input.focus();
};
$("useRevision").onclick = () => {
  editDraft(revisionText(),$("draft").value,"Revised text added to your draft.");
  revealDraft();
  $("draft").focus();
};
$("revisionForm").onsubmit = event => {
  event.preventDefault();
  try {
    const current = profile();
    if (!current || demo) throw Error("Create a personal voice profile first.");
    const scope = $("preferenceAll").checked ? "general" : returnContext ?? getContext().context;
    const note = approvedPreference(revisionText(),scope,$("feedbackNote").value);
    const saved = (current.memory ?? []).filter(item => item.context !== note.context || item.note !== note.note);
    if (saved.length >= 24) throw Error("Remove a saved preference before adding another.");
    replaceProfile({...current,memory:[...saved,note]});
    clearBrief();
    $("feedbackNote").value = "";
    renderMemory();
    say("Preference saved for future writing.");
  } catch (error) { say(error.message); }
};

$("taskForm").onsubmit = async event => {
  event.preventDefault();
  if (generation) return;
  const context = getContext();
  let draft = $("includeDraft").checked ? $("draft").value : "";
  if (!context.goal && !draft.trim()) {
    $("taskError").textContent = "Describe your writing task, or add a draft and choose to include it.";
    $("taskError").hidden = false;
    $("goal").focus();
    return;
  }
  $("taskError").hidden = true;
  clearBrief();
  const identity = demo ? undefined : profile() ?? plainProfile;
  if (improving()) {
    draft = context.goal;
    context.goal = "";
  }
  if (localWorkspace && modelState === "unsupported" && identity && !identity.demo) {
    $("generationStatus").textContent = "Local generation requires an Apple silicon Mac with macOS 14+ and 8 GB of memory. Use the brief below.";
  } else if (!localWorkspace && identity && !identity.demo && modelState !== "cached") {
    $("generationStatus").textContent = modelState === "unsupported" ?
      "Browser generation needs WebGPU and about 2 GB of free memory. Use the brief below." :
      modelState === "downloading" ? "The model is still downloading. Your brief is ready below; draft with the model when the download finishes." :
      improving() ? "Your text and its style notes are in the draft tools below, and the brief is ready. Download the optional model to rewrite on this device." :
      "Your brief is ready below. Download the optional on-device model to draft here.";
  } else if (identity && !identity.demo) {
    const request = new AbortController();
    generation = request;
    $("previewKit").disabled = true;
    $("generationStatus").textContent = "Writing on this device…";
    try {
      const prompt = localGenerationPrompt(identity, {...context,draft});
      const text = await (localWorkspace ? generateLocally(prompt, request.signal) : generateInBrowser(prompt, request.signal));
      if (generation !== request) return;
      generation = null;
      if (draft.trim() && !$("originalInput").value) {
        baseline = draft;
        $("originalInput").value = draft;
      }
      returnContext = context.context;
      editDraft(text, $("draft").value);
      revealDraft();
      $("draft").focus({preventScroll:true});
      $("draftEditor").scrollIntoView({block:"start"});
      const source = draft + " " + context.goal + " " + context.audience;
      const lost = missingFacts(source, text);
      const added = addedFacts(source, text);
      const notes = [meaningFlags(source, text).length && "meaning may have changed: " + meaningFlags(source, text).join(", "),
        lost.length && "missing from the draft: " + lost.slice(0,5).join(", "),
        added.length && "not in your source: " + added.slice(0,5).join(", ")].filter(Boolean);
      $("generationStatus").textContent = "Draft generated on this device. " + (notes.length ?
        "Check before sharing — " + notes.join("; ") + "." : "Review it before sharing.");
      return;
    } catch (error) {
      if (generation !== request) return;
      $("generationStatus").textContent = error.name === "AbortError" ? "" :
        error instanceof TypeError || error.name === "TimeoutError" || !error.message ?
        "Local generation is unavailable. Use the brief below." : error.message;
      refreshModel();
    } finally {
      if (!generation || generation === request) {
        generation = null;
        $("previewKit").disabled = false;
      }
    }
  }
  if (!$("originalInput").value && wordCount($("draft").value)) {
    baseline = $("draft").value;
    $("originalInput").value = baseline;
  }
  if (improving() && draft.trim() && !$("draft").value.trim()) {
    editDraft(draft, null);
    revealDraft();
  }
  $("kitText").value = voiceKit(profile(), {...context,draft});
  returnContext = context.context;
  $("kitStatus").textContent = "";
  $("handoffLink").hidden = true;
  $("kitResult").hidden = false;
  $("kitTitle").focus({preventScroll:true});
  $("kitResult").scrollIntoView({block:"start"});
};
async function copyBrief() {
  try {
    await navigator.clipboard.writeText($("kitText").value);
    $("kitStatus").textContent = "Brief copied.";
    return true;
  } catch {
    $("kitText").focus();
    $("kitText").select();
    $("kitStatus").textContent = "Brief selected. Use your device’s copy command.";
    return false;
  }
}

const aiSites = {
  chatgpt:["ChatGPT","https://chatgpt.com/"],
  claude:["Claude","https://claude.ai/"],
  gemini:["Gemini","https://gemini.google.com/"]
};
$("copyKit").onclick = copyBrief;
$("aiTool").onchange = () => { $("handoffLink").hidden = true; };
$("copyAndOpen").onclick = async () => {
  const [name,url] = aiSites[$("aiTool").value];
  const copying = copyBrief();
  const external = window.open("about:blank","_blank");
  if (external) external.opener = null;
  const copied = await copying;
  if (copied && external && !external.closed) {
    external.location.replace(url);
    $("kitStatus").textContent = "Brief copied. Paste it into " + name + " when you’re ready.";
    return;
  }
  if (external && !external.closed) external.close();
  if (!copied) {
    $("kitText").focus();
    $("kitText").select();
  }
  const fallback = $("handoffLink");
  fallback.href = url;
  fallback.textContent = "Open " + name;
  fallback.hidden = false;
};
$("downloadKit").onclick = () => downloadText($("kitText").value,"unai-voice-kit.txt");

function saveLibrary(next) {
  write(libraryKey, next);
  drafts = next;
  renderLibrary();
}

function renderLibrary() {
  const list = $("libraryList");
  const query = $("librarySearch").value.trim().toLocaleLowerCase();
  const matches = drafts.filter(draft => (draft.title + "\n" + draft.text).toLocaleLowerCase().includes(query));
  list.replaceChildren();
  if (!matches.length) {
    list.append(element("p", query ? "No saved drafts match your search." : "No local drafts yet.","muted empty"));
    return;
  }
  for (const draft of matches) {
    const row = element("article",undefined,"library-item");
    const header = element("div",undefined,"heading-row");
    const body = element("div");
    body.append(element("h3",draft.title),element("p",workflows[draft.context ?? "general"].label + " · " + date.format(new Date(draft.updated)),"small muted"));
    const actions = element("div",undefined,"actions");
    actions.append(button("Open","quiet",() => { if (canReplaceDraft()) openDraft(draft); }),
      button("Download","text-btn",() => downloadText(draft.text,"unai-draft.txt")),
      button("Delete","text-btn",() => {
        if (!confirm("Delete “" + draft.title + "” and its saved versions?")) return;
        try {
          saveLibrary(drafts.filter(item => item.id !== draft.id));
          if (openedDraft === draft.id) {
            openedDraft = null;
            $("draftHeading").textContent = "Your draft";
          }
          say("Draft deleted.");
        } catch (error) { say(error.message); }
      }));
    header.append(body,actions);
    row.append(header,element("p",draft.text.slice(0,140) + (draft.text.length > 140 ? "…" : ""),"small excerpt"));
    if (draft.versions?.length) {
      const history = element("details");
      history.append(element("summary","Saved versions (" + draft.versions.length + ")"));
      for (const version of draft.versions) {
        const item = element("div",undefined,"list-row");
        item.append(element("span",date.format(new Date(version.updated)),"small muted"),
          button("Compare with saved draft","quiet",() => {
            if (!canReplaceDraft()) return;
            openDraft(draft);
            baseline = version.text;
            $("originalInput").value = baseline;
            $("returnedDraft").value = draft.text;
            revealRevision();
          }),
          button("Download version","text-btn",() => downloadText(version.text,"unai-draft-version.txt")));
        history.append(item);
      }
      row.append(history);
    }
    list.append(row);
  }
}

function saveDraft(asNew) {
  try {
    const existing = asNew ? null : drafts.find(draft => draft.id === openedDraft);
    if (!existing && drafts.length >= maxDrafts) throw Error("The local library holds 20 drafts. Delete one to save a new draft.");
    const entry = saveDraftVersion(existing,{
      ...getContext(), id:existing?.id ?? crypto.randomUUID(), title:$("draftTitle").value,
      text:$("draft").value, updated:new Date().toISOString()
    });
    saveLibrary([entry,...drafts.filter(draft => draft.id !== entry.id)]);
    openedDraft = entry.id;
    $("draftHeading").textContent = entry.title;
    $("saveDialog").close();
    say("Draft saved on this browser.");
  } catch (error) {
    $("saveError").textContent = error.name === "QuotaExceededError" ?
      "Browser storage is full. Download the draft or make room in the library." : error.message;
    $("saveError").hidden = false;
  }
}

$("saveDraft").onclick = () => {
  const entry = drafts.find(draft => draft.id === openedDraft);
  $("draftTitle").value = entry?.title ?? "";
  $("saveCopy").hidden = !entry;
  $("saveError").hidden = true;
  $("saveDialog").showModal();
};
$("saveForm").onsubmit = event => { event.preventDefault(); saveDraft(false); };
$("saveCopy").onclick = () => saveDraft(true);
$("newDraft").onclick = () => { if (canReplaceDraft()) openDraft(null); };
$("librarySearch").oninput = renderLibrary;
for (const [close,dialog] of [
  ["closeSave","saveDialog"],["closeCopy","copyDialog"],
  ["closeProfile","profileDialog"],["closeShare","shareDialog"],["closeLibrary","libraryDialog"],
  ["closeMenu","menuDialog"],["closePlans","plansDialog"]
]) $(close).onclick = () => $(dialog).close();

$("home").onclick = event => {
  event.preventDefault();
  if (profile() || $("goal").value || $("draft").value) goToStudio();
  else startSamples();
};
$("openMenu").onclick = () => openDialog("menuDialog");
$("openProfile").onclick = () => { $("profileStatus").textContent = ""; openDialog("profileDialog"); };
$("openLibrary").onclick = () => openDialog("libraryDialog");
$("menuProfile").onclick = () => openFromMenu("profileDialog");
$("menuDrafts").onclick = () => openFromMenu("libraryDialog");
$("openPlans").onclick = () => openFromMenu("plansDialog");
$("menuWorkspace").onclick = () => { $("menuDialog").close(); goToStudio(); };
$("backToStudio").onclick = goToStudio;
$("createFromShare").onclick = startSamples;
$("viewCard").onclick = () => { $("profileDialog").close(); openShare(); };
$("rebuildVoice").onclick = () => { $("profileDialog").close(); startSamples(); };
function openShare() {
  $("shareStatus").textContent = "";
  $("includeName").checked = false;
  openDialog("shareDialog");
  updateCard();
}
$("openShare").onclick = openShare;
$("toggleDraft").onclick = () => {
  revealDraft($("draftEditor").hidden);
  if (!$("draftEditor").hidden) $("draft").focus();
};
$("includeDraft").onchange = () => {
  if ($("includeDraft").checked) revealDraft();
  $("taskError").hidden = true;
  clearBrief();
};
$("goal").oninput = () => { $("taskError").hidden = true; clearBrief(); };
$("audience").oninput = clearBrief;
$("showRevision").onclick = () => revealRevision();
$("fromBriefToRevision").onclick = () => revealRevision();

$("reset").onclick = () => {
  if (!confirm("Clear this browser’s voice profiles, saved drafts, current work, and saved membership?")) return;
  let saveFailed = false;
  try {
    localStorage.removeItem(storeKey);
    snapshots.set(storeKey,null);
    localStorage.removeItem(libraryKey);
    snapshots.set(libraryKey,null);
    saveFailed = false;
  } catch { saveFailed = true; }
  profiles = [];
  drafts = [];
  selected = 0;
  token = "";
  membership = null;
  demo = false;
  cardFile = null;
  for (const id of ["kitText","copyText","draftTitle","librarySearch","voiceNotes"]) $(id).value = "";
  for (const id of ["sharePreview","patternList","memoryList","voiceSource","baselineText","revisedText","revisionStats","profileStatus"]) $(id).replaceChildren();
  $("cardTheme").value = "orchid";
  $("dashOption").checked = false;
  $("dashOption").onchange();
  resetSamples();
  openDraft(null);
  renderVoice();
  renderLibrary();
  $("menuDialog").close();
  startSamples();
  say(saveFailed ? "Current work cleared. Browser storage could not be accessed." : "Local studio data cleared.");
};

document.querySelector(".skip").onclick = event => { event.preventDefault(); $("main").focus(); };
$("writingContext").replaceChildren(...Object.entries(workflows).map(([id, workflow]) => option(id,workflow.label)));
for (const [id, field] of [["voiceTone","tone"],["voiceStructure","structure"]]) {
  $(id).replaceChildren(...preferenceFields[field].map((label,index) => option(index ? label : "",label)));
}
resetSamples();
renderContext();
renderVoice();
renderLibrary();
launchWorkspace();
window.addEventListener("hashchange",launchWorkspace);
