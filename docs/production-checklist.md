# Genesis production release checklist

## Where AI generation runs

Public site: **in the visitor's browser, on their GPU, with no server and no paid service.** After explicit consent, the page downloads Qwen2.5-1.5B-Instruct (q4f16_1, Apache-2.0, about 1.1 GB) from Hugging Face into the browser's persistent cache. The WebLLM runtime (Apache-2.0) and its compiled model library are vendored under `public/vendor/`. Writing never leaves the device.

Requirements: a WebGPU browser with `shader-f16` and a large buffer limit (recent desktop Chrome or Edge on a machine with about 2 GB free memory). Other browsers and devices see an explanatory message and keep the copyable brief. Safari, Firefox and phones are untested.

Mac localhost (`npm run dev`) keeps the native llama.cpp path (Apple silicon, about 1.15 GB download) and is unchanged.

Limits: the 1.5B model can change meaning (for example, turning a statement into a request). UNAI flags dropped numbers, dates and emails, and says to review every draft. Browser weights come from an immutable Hugging Face revision with per-shard SHA-256 and size checks; config, tokenizer and model library use SRI.

## Checklist

- [ ] Cloudflare "Builds for Preview branches" disabled, or the preview URL is access-protected
- [ ] `npm test` passes on Node 24 and `node --check public/app.js`
- [ ] `wrangler deploy --dry-run` bundles only `public/` and `worker.mjs`
- [ ] Record the active production Worker version and the `main` SHA
- [ ] Payment flags closed: `/api/invoice` and `/api/verify` return 503
- [ ] `/api/local/model` and `/api/local/generate` return 404 on the hosted origin
- [ ] Hosted browser requests only `huggingface.co` and `*.hf.co`, and only after consent
- [ ] Generation tested on a second desktop GPU and in Edge; unsupported browsers show the fallback
- [ ] Clean model download tested on a second Mac
- [ ] README and site copy say: drafts run on-device in WebGPU browsers and need review
- [ ] Merge only after approval. Recheck the public URL and version, and roll back on any checkout exposure
- [ ] No D1 schema or binding changes in this release
