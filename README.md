<div align="center">
  <img src="public/icon.svg" width="104" alt="UNAI logo" />

  <h1>UNAI</h1>
  <p><strong>Your identity. Every AI.</strong></p>
  <p>An open-source, local-first writing identity engine.</p>
  <p>
    <a href="https://unai.mehrad-connect.workers.dev/">Try the public beta</a> ·
    <a href="#quickstart">Quickstart</a> ·
    <a href="#how-it-works">Architecture</a> ·
    <a href="#roadmap">Roadmap</a> ·
    <a href="LICENSE">MIT License</a>
  </p>
  <p>Genesis local release candidate · No inference API key</p>
</div>

---

UNAI turns writing samples and explicitly approved preferences into a portable voice profile. Genesis uses that saved profile to generate an editable draft with a model running on the same Mac.

## Quickstart

Run the Mac preview from a local checkout:

```sh
npm run dev
```

Open [127.0.0.1:8787](http://127.0.0.1:8787/) in Chrome. If you already have a saved profile, open the exact browser origin that holds it or import the exported profile from **My voice**.

1. Paste at least 100 words of your writing and select **Find my voice**. Returning visits start in the task composer.
2. Enter a task and select **Apply my voice**. On a configured Mac, the result opens in the editor for review, editing, and optional saving.

### Local model setup

The Mac preview requires Apple silicon, macOS 14+, native arm64 Node.js 20.3+, 8 GB of memory, and about 2 GB of free disk space. Genesis bundles no weights. Select **Download model and runtime** to consent to a 1.15 GB download of [llama.cpp b8157](https://github.com/ggml-org/llama.cpp/releases/tag/b8157) and [Qwen2.5-1.5B-Instruct Q4_K_M weights](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/blob/dd26da440ef0330c47919d1ecae0966d24022222/qwen2.5-1.5b-instruct-q4_k_m.gguf) (Apache-2.0 weights). UNAI shows byte progress, verifies both SHA-256 digests, and reuses the files in `~/Library/Application Support/UNAI/Genesis`. After an interruption, reopen the preview and select **Resume or retry download**. Generation starts the cached runner automatically on the first task.

If you already downloaded these exact files, import them with `npm run model:import -- /path/to/llama-b8157.tar.gz /path/to/model.gguf`. Copyable voice briefs work during setup and on unsupported devices. The [public beta](https://unai.mehrad-connect.workers.dev/) provides manual handoff.

To revise, add a draft and select **Include my draft in this task**. Local generation accepts up to 4,000 draft characters and produces up to 512 tokens per request. Review generated text before sharing.

### Release candidate measurements

On an Apple M2 Mac mini with 8 GB of memory and macOS 26.0.1, five short synthetic writing tasks produced editable drafts through the real loopback service. The first request took **9.05 s** from a cached, stopped model and included verification and startup. Four warm requests took **0.48–0.88 s**. These measurements exclude the first download and represent one run on one Mac.

Both project updates and the handoff revision preserved all supplied schedule, owner, and host details. The email kept both deadlines and added an unsupported description of the draft. The supplier recap kept the quantities and date but changed an availability question into a deadline and repeated a restriction. The same project update averaged **7.3 words per sentence** with the concise profile and **9.7** with the analytical profile, against source averages of 7.1 and 23.8. Voice settings influenced the result, with limited separation on this short task.

The browser resumed a partially downloaded real model, verified it, and reused it after restart. A separate Chrome check using an existing saved voice produced a client update and retained the review time and feedback deadline. Chrome desktop at 1280 px and mobile emulation at 393 and 320 px had no horizontal overflow in the checked flows. A simulated unsupported device completed the copyable-brief flow. Clean downloads on other Macs, physical mobile devices, and broader writing quality remain to be tested.

## How it works

```mermaid
flowchart TD
    A["Writing samples"] --> B["Browser style analysis"]
    B --> C["Saved voice profile"]
    D["Approved preferences and revision feedback"] --> C
    C --> E["Task and writing guidance"]
    E --> F["llama.cpp on loopback"]
    F --> G["Editable draft"]
    E --> H["Portable brief"]
    G --> D
    C --> I["Optional Voice Card"]
```

| Component | Purpose | Public source |
| --- | --- | --- |
| Voice engine | Descriptive writing-pattern analysis and profiles | [core.js](public/core.js) |
| Writing workspace | Draft review, local profiles, portable briefs | [app.js](public/app.js) |
| Local inference | Saved-voice prompt and loopback model bridge | [generation.js](public/generation.js), [local.mjs](scripts/local.mjs) |
| Revision memory | Comparison and approved feedback | [revision.js](public/revision.js) |
| Voice Card | Optional PNG and shareable link | [card.js](public/card.js) |

Analysis describes observable writing patterns. The heuristics are English-oriented. Review generated drafts for factual accuracy and voice fit.

## Workspace features

- **Find your voice.** Paste at least 100 words total. Use **Sample options** to add up to eight samples or name your profile. UNAI measures sentence rhythm, short-sentence share, paragraph structure, first-person openings, questions and contractions. The Voice Brief translates these counts into actionable guidance when the sample contains enough sentences. Phrase, contraction and first-person rules are English-oriented. Older profiles keep working from their original measurements. Reanalyze samples to add the newer patterns.
- **Use or share your result.** Your measured writing patterns appear above the task composer. **Voice Card** opens PNG export, a copyable link, and device sharing where supported. Recipients can open the card and start their own analysis. Links use the origin where you copied them.
- **Portable briefs and review.** Describe what you want to write. The hosted beta and the local fallback prepare a brief using your measured patterns and approved preferences. **Task options** adds an optional format, reader, or draft to revise. Review and copy the finished brief. Under **Copy and open an AI tool**, you can explicitly copy it and open ChatGPT, Claude or Gemini in a separate tab. You paste it into the provider yourself. If clipboard access fails, UNAI selects the text for manual copy and offers a normal site link. **Compare returned text** compares pasted text directly with your voice, even without an original. A short text shows counts with a caution. Approve a suggested or written correction to save it as a local preference for the current format or every format. Draft tools also include style review and reversible cleanup.
- **Manage local work.** The **My voice** drawer holds profile selection, tone and structure preferences, approved revision notes, and JSON import and export. The **Drafts** drawer holds searchable drafts and up to five prior versions per draft. You can explicitly save up to 20 drafts, subject to browser storage limits. Existing profiles and saved drafts open from their original browser storage keys.
- **Plans.** Find plan details under **More options**. The free core is available now and the paid memberships are planned.

## Privacy

Samples are discarded after successful analysis. UNAI stores measured patterns and preferences locally. Full draft text, audience and goal are stored only when you save a draft. A captured original stays in memory unless it is already a saved draft version. Approved notes contain the wording you approve and summary statistics, with up to 24 notes per profile. A brief includes up to three relevant notes, with format-specific preferences first. Returned text stays in memory unless you use it as a draft and save. Profile exports contain saved preferences and notes, so review them before sharing.

Voice Cards contain a theme, descriptive statistics and sample size. The profile name is off by default, and cards never include writing samples, drafts, preferences or approved notes. Copy-link puts card data in the URL fragment, which the browser uses to render the card locally. Anyone with the link can read the data it contains. Draft analysis and exports make no external requests. Local generation sends the task and selected writing guidance over loopback to llama.cpp. The setup downloads assets from the model publishers. Prompts stay on loopback and UNAI adds no prompt logs or analytics. The model receives draft text only when you choose to include it.

## Free core and planned memberships

| Plan | Price | Status and scope |
|---|---:|---|
| Free | $0 | Available. One voice profile, Voice Cards, Voice Kits, full Studio and local version history. |
| Personal | $9/month | Planned. Three voices, reusable audience and goal presets, and personal project filters. |
| Professional | $29/month | Planned. Ten voices, local client workspaces and exportable editorial handoffs. |

Checkout and new membership activation are closed. Previously saved, valid codes still receive their original profile allowance. All saved profiles remain accessible if the allowance expires.

## Development and hosting

```sh
npm test
```

Tests cover profile analysis, card privacy, local generation request handling, contextual briefs, revision history, and simulated payment safeguards. Node.js 24 runs the simulated SQLite checkout test as well.

Cloudflare Workers still serves `public/` with the existing `wrangler.jsonc` and `worker.mjs`. The product runs without invoking its payment endpoints. The [Cloudflare release plan](docs/cloudflare-release.md) covers branch triggers, release checks, and rollback. Checkout is closed in the Genesis Worker.

## Roadmap

| Stage | Status |
| --- | --- |
| Voice profile and approved revision memory | Available |
| Two-action writing flow and direct local generation | Genesis local release candidate |
| Portable identity SDK and authorized integrations | Planned |
| Paid memberships | Closed |

The [v0.4.0 operator reference](docs/payment-and-operations-v0.4.md) retains the historical payment and hosting instructions. Checkout remains closed.

## Using UNAI

Open the page and use the one composer. Choose **Write something new** (describe the task) or **Improve my text** (paste it). Nothing is required first: no signup, no profile, no download.

Three execution paths, from instant to optional:

1. **Instant, no download.** Your text and its style notes (filler phrases, repeated words, spacing, dashes) appear in the draft tools in milliseconds, and a copyable brief is prepared. This is deterministic checking, not generated text.
2. **Private on-device generation (optional).** **Download model** stores Qwen2.5-1.5B-Instruct (Apache-2.0, about 870 MB) in your browser after consent. Then **Write** and **Improve** draft on your device and your text is never uploaded.
3. **Your own AI tool.** Copy the brief and open ChatGPT, Claude or Gemini yourself. UNAI has no API keys, accounts or server-side AI connections.

**Personalization is optional and approved by you.** In **Improve my text**, paste 100+ words of your own writing and choose **Save my style**. UNAI stores measurements such as sentence length, not your text. Corrections you approve later become saved preferences.

Model details: Hugging Face revision pinned to commit `9bd564b`; every shard is checked against its pinned SHA-256 and size, and the config, tokenizer and model library against SRI hashes. Downloads report bytes, fail after 60 seconds without data, and retry each shard three times. Requires a desktop Chromium browser with WebGPU and `shader-f16`; other devices keep paths 1 and 3.

Measured (Chrome, M2, 10 realistic tasks): 1.1–3.8 s per draft, 0 download retries. Names, dates and numbers survived in 9 of 10. Meaning still drifted in about 4 of 10: statements turned into questions, dropped commitments, invented claims. UNAI flags dropped or added numbers, names, negations and new questions, and every draft needs your review. On the Mac localhost server the native llama.cpp path is used instead.

## License

[MIT](LICENSE) for UNAI source. Vendored components and model weights retain their own licenses.
