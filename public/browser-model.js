import {draftingInstruction, stripPreface} from "./generation.js";

export const browserModel = {
  id:"Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
  source:"https://huggingface.co/mlc-ai/Qwen2.5-1.5B-Instruct-q4f16_1-MLC/resolve/9bd564b064631febf14deadcac492efb761d60c3/",
  lib:"vendor/Qwen2-1.5B-Instruct-q4f16_1_cs1k-webgpu.wasm",
  size:"about 1.1 GB"
};
const appConfig = () => ({model_list:[{
  model:browserModel.source, model_id:browserModel.id,
  model_lib:new URL(browserModel.lib, location.href).href,
  overrides:{context_window_size:4096},
  integrity:{
    config:"sha256-faSVQhLT8hqRzD5pPRefYyE/1XNWeWhH9l1/lUeKH54=",
    model_lib:"sha256-FV73NZyFn31kb0xa3FSNd5R12j4xlnAcep1LgoJ1Wag=",
    tokenizer:{"tokenizer.json":"sha256-wDghF+oynN8JcEETL21zWSS2l5JNb2/DlFcT6WzodTk="},
    onFailure:"error"
  }
}]});
let runtime;
let engine;

export async function browserSupport() {
  try {
    const adapter = await navigator.gpu?.requestAdapter();
    if (!adapter || !window.caches || !adapter.features.has("shader-f16")) return false;
    return adapter.limits.maxBufferSize >= 1_400_000_000;
  } catch {
    return false;
  }
}

const library = () => runtime ??= import("./vendor/web-llm.js");

export async function browserModelCached() {
  try {
    return await (await library()).hasModelInCache(browserModel.id, appConfig());
  } catch {
    return false;
  }
}

const stallMs = 60_000;
const maxAttempts = 3;
export const loadLog = [];
const hex = buffer => [...new Uint8Array(buffer)].map(byte => byte.toString(16).padStart(2, "0")).join("");

// Fetches each weight shard with byte-level progress and a stall timer that only fires when no bytes arrive.
// Every shard is checked against its pinned SHA-256 before entering the cache WebLLM reads from.
async function prefetchShards(onProgress) {
  const shards = Object.entries(await (await fetch("model-shards.json")).json());
  const total = shards.reduce((sum, [, [, size]]) => sum + size, 0);
  const cache = await caches.open("webllm/model");
  let finished = 0;
  for (const [file, [digest, size]] of shards) {
    const url = new URL(file, browserModel.source).href;
    if (await cache.match(url)) {
      finished += size;
      continue;
    }
    for (let attempt = 1; ; attempt++) {
      const abort = new AbortController();
      let timer;
      const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(() => abort.abort(), stallMs);
      };
      try {
        arm();
        const response = await fetch(url, {signal:abort.signal});
        if (!response.ok) throw Error("Model download failed (" + response.status + ").");
        const chunks = [];
        let received = 0;
        const reader = response.body.getReader();
        for (let part = await reader.read(); !part.done; part = await reader.read()) {
          arm();
          chunks.push(part.value);
          received += part.value.length;
          onProgress({progress:(finished + received) / total, text:file + " " + received + "/" + size + " bytes"});
        }
        const blob = new Blob(chunks);
        if (blob.size !== size || hex(await crypto.subtle.digest("SHA-256", await blob.arrayBuffer())) !== digest) {
          throw Object.assign(Error("A downloaded model file failed verification."), {name:"IntegrityError"});
        }
        await cache.put(url, new Response(blob));
        finished += size;
        loadLog.push({file, attempt, bytes:size, at:Math.round(performance.now())});
        break;
      } catch (error) {
        loadLog.push({file, attempt, error:abort.signal.aborted ? "Stalled" : error.name, at:Math.round(performance.now())});
        if (attempt === maxAttempts || error.name === "IntegrityError") throw error;
      } finally {
        clearTimeout(timer);
      }
    }
  }
}

export async function loadBrowserModel(onProgress) {
  if (engine) return engine;
  const {CreateMLCEngine} = await library();
  navigator.storage?.persist?.().catch(() => {});
  await prefetchShards(report => onProgress?.({...report, progress:report.progress * 0.9}));
  return engine = await CreateMLCEngine(browserModel.id, {
    appConfig:appConfig(),
    initProgressCallback:report => onProgress?.({...report, progress:Math.min(0.9 + report.progress * 0.1, 1)})
  }).catch(error => {
    engine = undefined;
    throw error;
  });
}

export async function generateInBrowser(prompt, signal) {
  const model = await loadBrowserModel();
  const abort = () => model.interruptGenerate();
  signal?.addEventListener("abort", abort, {once:true});
  try {
    const reply = await model.chat.completions.create({
      messages:[{role:"system", content:draftingInstruction}, {role:"user", content:prompt}],
      temperature:0, max_tokens:512
    });
    signal?.throwIfAborted();
    const choice = reply.choices[0];
    if (choice.finish_reason === "length") {
      throw Error("The draft hit the local output limit. Ask for a shorter piece or use the brief below.");
    }
    const text = stripPreface(choice.message.content ?? "");
    if (!text) throw Error("Empty draft.");
    return text;
  } finally {
    signal?.removeEventListener("abort", abort);
    await model.resetChat().catch(() => {});
  }
}
