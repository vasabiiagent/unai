import {draftingInstruction} from "./generation.js";

export const browserModel = {
  id:"Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
  source:"https://huggingface.co/mlc-ai/Qwen2.5-1.5B-Instruct-q4f16_1-MLC",
  lib:"vendor/Qwen2-1.5B-Instruct-q4f16_1_cs1k-webgpu.wasm",
  size:"about 1.1 GB"
};
const appConfig = () => ({model_list:[{
  model:browserModel.source, model_id:browserModel.id,
  model_lib:new URL(browserModel.lib, location.href).href,
  overrides:{context_window_size:4096}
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

export async function loadBrowserModel(onProgress) {
  if (engine) return engine;
  const {CreateMLCEngine} = await library();
  navigator.storage?.persist?.().catch(() => {});
  return engine = await CreateMLCEngine(browserModel.id, {
    appConfig:appConfig(),
    initProgressCallback:report => onProgress?.(report)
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
    const text = choice.message.content?.trim();
    if (!text) throw Error("Empty draft.");
    return text;
  } finally {
    signal?.removeEventListener("abort", abort);
    await model.resetChat().catch(() => {});
  }
}
