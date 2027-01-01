# Operator reference — v0.4.0 beta

Historical operational instructions preserved from the previous README. Reconcile them with the current deployment and source before operating a payment system. Payments remain disabled until an authorized end-to-end test and launch approval.

# UNAI.

**Sound like yourself.** A local-first, open-source writing identity studio.

[Try the free beta](https://unai.mehrad-connect.workers.dev/) · MIT · No account or API key.

UNAI offers a account-free experience: Discover → My voice → Write → Library. Build a profile from at least 100 words, download a PNG Voice Card, save explicit preferences locally, then compare and review drafts. Card exports exclude raw samples and preferences; profile names are opt-in.

UNAI describes observable writing patterns and lets writers compare drafts with statistics extracted from their own samples. It deliberately does not claim to detect AI-generated writing, bypass detectors, or perform a generative rewrite.

## Start in 30 seconds

Requires Python 3 for the included development server (no dependencies, API keys, or model downloads).

```sh
npm run dev
# Open http://localhost:8787
```

Open the free studio, paste a draft, locate style observations and apply individual optional fixes (with Undo). Build one voice profile from at least 100 words of your writing, compare a new draft with six descriptive metrics, then copy a context-aware editing brief to your preferred AI tool. Import/export the profile or download the draft as text. No raw writing sample is included in the brief. No drafts or samples are sent to a server. Draft text is saved locally only when you use Save locally; the original draft captured for before/after comparison stays in session memory only. Approved revision feedback saves a short user-written note and summary statistics in the profile, never raw draft text. Explicitly saved editing preferences are stored with the profile, can be removed, and are included in profile JSON and the editing brief, never in the public card. Profiles and a membership activation code are stored in the browser's local storage; draft and sample text only live in memory. Clear local app data when sharing a computer.

## Free beta and planned memberships

| Free | Personal — $9/month | Professional — $29/month |
|---|---|---|
| Style review, optional fixes, one saved profile, comparison, portable brief, import/export | Up to 3 profiles | Up to 10 profiles |

Payment is **USDT on TRON (TRC20)**, manually renewed every 30 days. No automatic charge. Checkout is closed during the free beta in both the official UI and server configuration. No real payment has yet been validated.

The entire code is MIT. License checks protect the maintained official UI from accidental unauthorized activation; they are not DRM and can be altered by anyone running a fork. The payment supports maintained releases and operator-provided support. Do not promise features beyond this release.

## Operator: configure before launch

Node.js 20+ (24 recommended); no npm packages needed.

Run this on an operator-controlled machine, not a public CI runner:

```sh
npm run setup -- YOUR_PUBLIC_TRC20_ADDRESS YOUR_PAYMENT_SUPPORT_EMAIL
```

This validates the TRON Base58Check address, creates a static address QR and public config, and creates a P-256 signing key in a private directory outside the repository (~/.unai-admin). Keep that key and claims ledger private, securely backed up and under the operator's control. Never commit or share the private key. Scan the generated QR with an independent wallet/reader and compare all characters against the intended receiving address; QR encodes only the address, not the amount or token. Verify payment support email and test the official app through activation before soliciting payments.

1. User sends exactly 9 or 29 genuine USDT using TRC20; network fees are separate.
2. User submits the TXID by email. A public TXID alone is **not proof** of their ownership. Confirm claimant control/ownership with an appropriate independent method; never request wallet seeds or private keys. Review disputed claims manually.
3. Independently inspect the confirmed transaction on the chain explorer: recipient, official USDT token contract (verify with the issuer), correct network, correct amount, successful transaction, finality and no prior claim. Do not trust screenshot or pasted text. Never issue for a pending transaction.
4. Only after these checks, issue a signed code:
   ```sh
   npm run issue -- personal ACTUAL_64_CHARACTER_TXID --verified
   ```
   Use `professional` for the $29 plan. The admin CLI prevents repeated issuance for the same TXID in its local ledger. One operator process only; protect and back up the ledger. If already issued, retrieve the original code privately. Do not use the CLI as proof of blockchain payment: the operator must verify it.
5. Email the code to the verified purchaser; they paste it into the official app. The code expires 30 days after issuance. Activation is offline and transferable, so treat codes as confidential. No auto-renewal, account system, online revocation or cross-device synchronization exists. Renewals should be issued when the current paid period ends, or handled with written customer agreement to avoid losing days.

Before accepting money, publish accurate seller/contact information, payment service terms, delivery expectations, legally compliant cancellation/refund policy and privacy notice for the applicable jurisdiction. If configured operator launch checks have not passed, leave checkout disabled.

## Deploy

Public source belongs on GitHub. Do not use GitHub Pages as a commercial payment/SaaS host. Publish the contents of `public/` to a separate static host that permits commercial use (for example Cloudflare Pages, subject to its current terms/free limits). No build commands, server endpoints, external JS, analytics or AI inference are needed. HTTPS required for clipboard and cryptographic activation in a hosted deployment.

## Tests

```sh
npm test
```

The test suite checks English heuristics, profile validation, reversible explicit cleanup, signature verification, expiry, tamper resistance, TRON address checks and replay prevention within the operator's ledger. Heuristics are biased toward English; other languages get limited observations. No actual on-chain payment has been tested by these offline tests.

## License

MIT for UNAI source. The offline QR encoder in scripts/vendor retains its upstream notices and license.

## Optional automatic checkout (Cloudflare Pages Functions + D1)

An alternative to the manual email process is included as a **staging implementation**. It is disabled during the beta. A read-only live preflight successfully checked the D1 schema, a solidified TRON block, wallet address and signing key. An actual payment and activation on mainnet remain untested.

- Run `npm run setup -- YOUR_PUBLIC_TRC20_ADDRESS YOUR_PAYMENT_SUPPORT_EMAIL --automatic` on your own secure machine.
- Create a separate Cloudflare Pages project from the GitHub repository, with the build output set to `public`. Create a D1 database and run `schema.sql` once. Bind it as `DB`. Copy the example Wrangler config if you use Wrangler, and replace its D1 database ID and address; keep payments off.
- In the same HTTPS Pages environment, configure vars `TRON_ADDRESS` (the same address as the frontend), `PAYMENTS_ENABLED=false`, and secrets `TRONGRID_API_KEY`, `RATE_SECRET` (random unrelated secret), and `UNAI_SIGNING_KEY` (contents of the generated PKCS#8 private PEM, never commit it). Verify that the server key corresponds to the published public key.
- Test and audit on a separate environment. Confirm official USDT contract, genuine network, recipient, exact invoice amount, solidified successful receipt, block timestamp, invoice claim token, duplicate transaction rejection, recovery, rate limiting, secret handling, and realistic abuse cases. Enable `PAYMENTS_ENABLED=true` and remove the public-beta checkout guard in `public/app.js` only after a controlled end-to-end payment test, explicit operator approval, published terms and refund/late-payment process.
- Each invoice has a unique six-decimal discount of less than 0.1 USDT from its list price. This permits matching an invoice to a fixed receiving wallet without trusting a public TXID alone. It requires the purchaser's explicit approval: the wallet must send the exact shown six-decimal amount. The operator should not silently change the plan price or require extra payment for a rounded transfer. Invoice token is a bearer secret; retain it privately for recovery. No wallet keys are ever requested.
- The verifier queries a **solidified** receipt and checks the genuine TRC20 Transfer log for the exact amount, recipient and timestamp. The D1 uniqueness constraint prevents a transaction from granting more than one subscription. An invoice is valid for one hour; a delayed verification is allowed if the transfer happened within its window. Renewals create new invoices. A new paid code starts a new 30-day period (wait until your prior period ends).
- Current safeguards are intentionally conservative: maximum 99,999 invoices over the database lifetime, five invoice creations per IP per hour, without automatic refund/revocation. Add platform-level rate limiting, verification-request throttling, operational monitoring and support tooling before high-volume use. Cloudflare and TronGrid free quotas are limited; payment network fees remain payable by the sender.

Official technical references: https://developers.tron.network/reference/gettransactioninfobyid-1 ; https://developers.tron.network/docs/event ; https://tether.to/en/supported-protocols/ ; https://developers.cloudflare.com/d1/platform/pricing/ .

## Cloudflare Workers alternative

The repository also supports Cloudflare Workers with Static Assets using the included `wrangler.jsonc` and `worker.mjs` adapter. Select this repository in Workers Builds, leave the build command empty, and use `npx wrangler deploy`. Static files are served directly and the payment API uses the same fail-closed handler. For automatic checkout, provision D1 and configure its binding and the payment variables/secrets in the Worker deployment; the same staging verification and approval requirements apply. The included config does not enable payments.

### One-command owner-side payment preparation (Workers)

On your own computer, authenticate Wrangler to the correct Cloudflare account with `npx --yes wrangler@4.177.0 login`. Obtain a free TronGrid key from your own account. Then run:

```sh
npm run prepare-payment -- YOUR_PUBLIC_TRC20_ADDRESS YOUR_PAYMENT_SUPPORT_EMAIL https://YOUR_PRODUCTION_ORIGIN --upload
```

The command prompts for your API key without echo, generates the QR and matching signing keys, stores the private key and rate secret outside the repository, and uploads a secret bundle to the authenticated `unai` Worker via Wrangler stdin. The bundle sets PAYMENTS_ENABLED=false. API calls are restricted to UNAI_PUBLIC_ORIGIN, not preview hosts. The command does not commit or push anything, and does not send funds or open checkout. Independently scan and verify the QR and review the public files before pushing only `public/config.js` and `public/payment-qr.svg`. Do not publish private keys, API keys, or the admin directory. Keep a secure backup and never enable checkout until production readiness, compliance, and end-to-end testing are complete.
