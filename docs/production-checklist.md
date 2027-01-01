# Genesis production release checklist

## Where AI generation runs

Public Cloudflare site: **no AI generation.** The Worker serves static files and closed checkout endpoints only. `/api/local/*` is not routed, and the browser enables generation only on `http://127.0.0.1` or `http://localhost` (`localWorkspace` in `public/app.js`). The hosted site prepares portable briefs that users copy into their own AI tool.

Real generation needs the local helper on an Apple silicon Mac (macOS 14+, Node 20.3+, 8 GB memory, about 2 GB free disk):

    git clone https://github.com/vasabiiagent/unai.git && cd unai
    npm run dev          # open http://127.0.0.1:8787, choose "Download model and runtime" once

`scripts/local.mjs` downloads and runs llama.cpp and Qwen2.5-1.5B (Apache-2.0 weights, MIT runtime) on demand. Nothing is sent off the device after the download. Browsers cannot reach a user's localhost from the hosted origin, so a public-site "Generate" button would need a hosted model, which is out of scope (no paid infrastructure).

## Checklist

- [ ] Cloudflare "Builds for Preview branches" disabled, or the preview URL is access-protected
- [ ] `npm test` passes on Node 24 and `node --check public/app.js`
- [ ] `wrangler deploy --dry-run` bundles only `public/` and `worker.mjs`
- [ ] Record the active production Worker version and the `main` SHA
- [ ] Payment flags closed: `/api/invoice` and `/api/verify` return 503
- [ ] `/api/local/model` and `/api/local/generate` return 404 on the hosted origin
- [ ] Hosted browser makes no model download or inference request
- [ ] Clean model download tested on a second Mac
- [ ] README and site copy say: hosted = briefs, local Mac = drafts, and drafts need review
- [ ] Merge only after approval. Recheck the public URL and version, and roll back on any checkout exposure
- [ ] No D1 schema or binding changes in this release
