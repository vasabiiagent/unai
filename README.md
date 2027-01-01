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

Requires Node.js 20.3+ and a local [llama.cpp](https://github.com/ggml-org/llama.cpp/releases/tag/b8157) build with `llama-server`. Download the [Qwen2.5-1.5B-Instruct Q4_K_M weights](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/blob/dd26da440ef0330c47919d1ecae0966d24022222/qwen2.5-1.5b-instruct-q4_k_m.gguf) once (about 1.1 GB, Apache-2.0). Keep the executable and weights outside the repository.

Start the model in one terminal and UNAI in another:

```sh
llama-server -m /path/to/qwen2.5-1.5b-instruct-q4_k_m.gguf --host 127.0.0.1 --port 8081 --ctx-size 8192 --parallel 1 --no-webui --log-disable
```

```sh
npm run dev
```

Open [127.0.0.1:8787](http://127.0.0.1:8787/) in the browser that holds your saved profile. Profiles are scoped to the exact browser origin. Open the same hostname and port used before, or import an exported profile from **My voice**.

1. Paste at least 100 words of your writing and select **Find my voice**. Returning visits start in the task composer.
2. Enter a task and select **Apply my voice**. The generated text opens in the editor for review, editing, and optional saving.

For revisions, add a draft and select **Include my draft in this task**. Local generation accepts up to 4,000 draft characters and produces up to 512 tokens per request. Request a shorter piece if the response hits that limit. The workspace offers a portable brief when local inference is unavailable. The [public beta](https://unai.mehrad-connect.workers.dev/) uses manual handoff.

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

Voice Cards contain a theme, descriptive statistics and sample size. The profile name is off by default, and cards never include writing samples, drafts, preferences or approved notes. Copy-link puts card data in the URL fragment, which the browser uses to render the card locally. Anyone with the link can read the data it contains. Draft analysis and exports make no external requests. Local generation sends the task and selected writing guidance over loopback to llama.cpp. UNAI adds no model prompt logs, analytics, or automatic upload. The model receives draft text only when you choose to include it.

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

Cloudflare Workers still serves `public/` with the existing `wrangler.jsonc` and `worker.mjs`. The product runs without invoking its payment endpoints. This release is for local review and requires explicit approval before deployment.

## Roadmap

| Stage | Status |
| --- | --- |
| Voice profile and approved revision memory | Available |
| Two-action writing flow and direct local generation | Genesis local release candidate |
| Portable identity SDK and authorized integrations | Planned |
| Paid memberships | Closed |

The [v0.4.0 operator reference](docs/payment-and-operations-v0.4.md) retains the historical payment and hosting instructions. Checkout remains closed.

## License

[MIT](LICENSE) for UNAI source. Vendored components and model weights retain their own licenses.
