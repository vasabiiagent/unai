# Genesis Cloudflare release plan

## Current release boundary

The connected Cloudflare Worker is `unai`. Its production branch is `main` and its production command is `npx wrangler deploy`. The dashboard also showed **Builds for Preview branches** enabled with `npx wrangler preview`. Confirm branch automation again before pushing or merging. A GitHub push to `release/genesis` can publish a preview while these settings are enabled. [Workers build branches](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)

The public Worker serves the browser workspace and portable voice briefs. The downloadable model, the native runner, and the local model endpoints belong to the Mac preview. The release Worker forces invoice creation and verification closed even if payment settings are inherited from a previous deployment.

## Before any Cloudflare release

1. Record the approved Git SHA and current active Worker version from **Deployments**. Record the non-secret checkout flag and confirm invoice and verification return HTTP 503 with checkout disabled. Protect payment secrets and keep the existing D1 binding and schema untouched.
2. Run `npm test` with Node.js 24 and run `wrangler deploy --dry-run` from the exact candidate checkout with the installed Wrangler version. Verify the bundle serves `public/` and excludes the model, runtime, local bridge, cache, and private data.
3. Check GitHub and Workers Builds triggers before pushing or merging. Keep automatic production promotion paused for the release window if the operator chooses a manual promotion. Avoid a concurrent production build.
4. After release approval, upload the approved commit as a Worker version with `wrangler versions upload`. Keep active traffic on the current version while testing the version URL. Protect the preview URL if it is enabled. Confirm desktop and narrow mobile use, voice-profile create/import, voice brief and draft library, style comparison, and Voice Card opening. Confirm `/api/local/model` and `/api/local/generate` return 404, checkout endpoints return 503 with synthetic inputs, and the browser makes no model download or inference request on the hosted origin. [Worker versions and deployments](https://developers.cloudflare.com/workers/versions-and-deployments/)
5. Promote only the reviewed version after approval. Recheck the public URL and deployed version immediately. Roll back on hosted workflow breakage or any checkout exposure. Use the recorded version only after confirming that its payment flags are closed and its bindings are compatible. Avoid D1 changes during the release so rollback remains possible. [Workers rollbacks](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/)

## Local release gates

The Mac preview requires Apple silicon, macOS 14+, native arm64 Node.js, at least 8 GB of memory, and about 2 GB of free disk space. Test a clean download on another eligible Mac and check factual fidelity and style on more writing tasks before making broader compatibility or output-quality claims. Keep copyable briefs available for unsupported devices and hosted visitors.
