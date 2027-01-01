# Genesis production release checklist

## Where AI generation runs

Public site: **in the visitor's browser, on their GPU, with no server and no paid service.** After explicit consent, the page downloads Qwen2.5-1.5B-Instruct (q4f16_1, Apache-2.0, about 1.1 GB) from Hugging Face into the browser's persistent cache. The WebLLM runtime (Apache-2.0) and its compiled model library are vendored under `public/vendor/`. Writing never leaves the device.

Requirements: a WebGPU browser with `shader-f16` and a large buffer limit (recent desktop Chrome or Edge on a machine with about 2 GB free memory). Other browsers and devices see an explanatory message and keep the copyable brief. Safari, Firefox and phones are untested.

Mac localhost (`npm run dev`) keeps the native llama.cpp path (Apple silicon, about 1.15 GB download) and is unchanged.

Limits: the 1.5B model can change meaning (for example, turning a statement into a request). UNAI flags dropped numbers, dates and emails, and says to review every draft. Browser weights come from an immutable Hugging Face revision with per-shard SHA-256 and size checks; config, tokenizer and model library use SRI.

## Checklist (status for limited beta)

Done:
- [x] Preview branch builds disabled in Cloudflare (founder-verified); no preview build ran for this branch
- [x] The `main` Workers Build failure was a preview-only D1 configuration issue; production builds succeed (founder-verified). Production auto-deploys from `main`, so merging deploys
- [x] D1 binding intact; no schema or binding changes in this release
- [x] `npm test` 42/42 and `node --check public/app.js` pass in CI on the release branch
- [x] `wrangler deploy --dry-run` bundles `public/` (18 files, 13 MB, largest 6.8 MB, under the 25 MiB and 20,000-file free limits) and a 12 KiB Worker
- [x] Worker with payments forced on in the environment still returns 503 for `/api/invoice` and `/api/verify`, and 404 for `/api/local/*`
- [x] Model shards re-verified against pinned SHA-256 (30/30); hosted page requests only the model hosts and only after consent
- [x] Unsupported-browser fallback (no WebGPU, no `shader-f16`) shows the brief with no network requests

Open before or at merge (founder):
- [ ] Record the active production Worker version and `main` SHA before merging
- [ ] Merge approval (merging deploys to production)
- [ ] After deploy: confirm the public URL serves the new build, `/api/invoice` and `/api/verify` return 503, and `/api/local/*` returns 404 on the live origin
- [ ] Roll back to the recorded version on any checkout exposure or hosted breakage

Not verified (beta limitations):
- [ ] A second device. Only desktop Chrome on an Apple M2 was tested. Edge, Safari, Firefox, Windows and Linux GPUs, Android, iOS, integrated GPUs and machines under 8 GB are untested
- [ ] Clean model download on a second Mac
- [ ] Draft quality: the 1.5B model changes meaning in about 4 of 10 tasks; some drift is flagged, some is not. Every draft needs review

Beta wording: "Private on-device drafts in desktop Chrome. Voice briefs work everywhere. Review every draft before sharing."
