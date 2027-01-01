<div align="center">
  <img src="public/icon.svg" width="104" alt="UNAI logo" />

  <h1>UNAI</h1>
  <p><strong>Your identity. Every AI.</strong></p>
  <p>An open-source, local-first writing identity engine.</p>
  <p>
    <a href="https://unai.mehrad-connect.workers.dev/">Try the free beta</a> ·
    <a href="#quickstart">Quickstart</a> ·
    <a href="#how-it-works">Architecture</a> ·
    <a href="#roadmap">Roadmap</a> ·
    <a href="LICENSE">MIT License</a>
  </p>
  <p>v0.4.0 source baseline · No AI API key required for the existing tools</p>
</div>

---

AI should adapt to your writing, not the other way around. UNAI turns your writing samples and explicitly approved preferences into a portable voice profile. Use that profile with your preferred AI tool, compare drafts, and carry useful feedback forward.

**Status:** This README describes the public v0.4.0 source baseline. In-browser generative AI and a more streamlined experience are development goals, not verified capabilities of this public version. Checkout remains closed.

## Quickstart

Try the [public beta](https://unai.mehrad-connect.workers.dev/) or run the public source locally.

Requires Python 3 for the included static development server and Node.js 20+ for tests.

```bash
git clone https://github.com/vasabiiagent/unai.git
cd unai
npm run dev
```

Open [localhost:8787](http://127.0.0.1:8787/).

1. Build a voice profile using at least 100 words of your own writing.
2. Enter a draft or writing task to create a context-aware brief.
3. Copy the brief to your preferred AI tool; bring back the result for comparison.
4. Save useful preferences and optionally export or share a Voice Card.

No API key or account is required for the existing local analysis.

## How it works

```mermaid
flowchart TD
    A["Your writing samples"] --> B["Local style analysis"]
    B --> C["Voice profile"]
    D["Explicitly approved preferences / feedback"] --> C
    C --> E["Context-aware writing brief"]
    F["Writing task"] --> E
    E --> G["Your chosen AI tool — manual handoff"]
    G --> H["Paste revised draft for local comparison"]
    H --> D
    C --> I["Optional privacy-safe Voice Card"]
```

| Component | Purpose | Public source |
| --- | --- | --- |
| Voice engine | Descriptive writing-pattern analysis and profiles | [core.js](public/core.js) |
| Writing workspace | Draft review, local profiles, portable briefs | [app.js](public/app.js) |
| Revision memory | Comparison and explicitly approved feedback | [revision.js](public/revision.js) |
| Voice Card | Exportable PNG and sharing text | [card.js](public/card.js) |
| Payment staging | Invoice and transaction verification infrastructure; disabled | [functions/api](functions/api) |

The engine reports observable patterns rather than claiming to identify authorship, personality, or AI-generated writing. Baseline heuristics are English-oriented. Output quality depends on the external model and the inputs.

## Privacy and control

- Style analysis runs in the browser. No model API calls are required for the existing local tools.
- Profiles and explicitly saved preferences are stored locally; saved drafts stay on the device.
- Voice Cards exclude raw samples and preferences. Profile names are opt-in.
- Exported profile JSON and briefs can contain private preferences. Review them before sharing with an external AI service.
- No direct access to private ChatGPT, Claude or Gemini histories or accounts is implemented.
- Local browser storage is not encrypted by UNAI; use appropriate device protections and clear local data on shared devices.

## Roadmap

The longer-term goal is a portable identity layer for AI, with a two-action writing experience.

```mermaid
flowchart LR
    A["User-approved identity"] --> B["UNAI"]
    B --> C["Local model — planned"]
    B --> D["Authorized external integrations — planned"]
    C --> E["Personalized draft — planned"]
    D --> E
```

| Stage | Goal | Status |
| --- | --- | --- |
| Voice profile + memory | Observable style and explicit feedback | Implemented in this source baseline |
| Use-first workspace | Streamlined two-action interface | In development |
| Local intelligence | Direct, on-device generation with compatible models | Planned / under validation |
| Portable identity | SDK and authorized integrations | Planned |
| Maintained paid experience | Tested paid benefits and subscription activation | Not open |

Local inference is intended to avoid hosted inference API bills for UNAI, but model downloads, GPU compatibility, device memory, performance and commercial-use licenses must be validated. No guarantee of universal browser support or free infrastructure at scale.

## Memberships and deployment

The public source is MIT licensed. The existing beta is free. The official application currently describes planned Personal ($9/month) and Professional ($29/month) memberships; these are not available for purchase today.

Payment preparation uses USDT on TRON with manual renewal. No automatic charge or verified real payment is claimed. Keep checkout disabled until a controlled end-to-end payment test, customer terms, support and operator approval are complete.

The public application uses Cloudflare Workers with static assets; the existing optional payment backend uses D1. See the [v0.4.0 operator reference](docs/payment-and-operations-v0.4.md) for the retained technical instructions. Reconcile with the actual deployment before making any operational change.

## Test and contribute

```bash
npm test
```

The test suite covers style analysis, profile handling, revision memory, exported cards and payment safeguards. Run it against your checkout for actual results; no live payment or AI-generation benchmark is asserted here.

Open an issue for reproducible bugs, compatibility reports or feature ideas. Please include browser/device details and a minimal example with no private writing or secrets.

## License

[MIT](LICENSE) for UNAI source. Vendored components retain their own notices. Any future model weights and inference dependencies must be reviewed under their individual licenses.
