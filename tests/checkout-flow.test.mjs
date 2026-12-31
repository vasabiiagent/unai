import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import { handler } from "../functions/api/_payments.mjs";
import { verifyLicense } from "../public/license.js";

let DatabaseSync;
try { ({ DatabaseSync } = await import("node:sqlite")); } catch {}
const origin = "https://unai.test";
const wallet = "TNmgixZRb2Gv4rYkSDYF5uG4KdgNhtqfRs";
const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const tronHex = address => {
  let n = 0n;
  for (const c of address) n = n * 58n + BigInt(alphabet.indexOf(c));
  return n.toString(16).slice(2, 42);
};

test("full checkout with SQLite and simulated confirmed transfer (no money)", { skip: !DatabaseSync }, async t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  const keys = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const publicKey = JSON.stringify(keys.publicKey.export({ format: "jwk" }));
  const env = {
    PAYMENTS_ENABLED: "true",
    UNAI_PUBLIC_ORIGIN: origin,
    TRON_ADDRESS: wallet,
    TRONGRID_API_KEY: "test-only",
    RATE_SECRET: "test-only-not-production",
    UNAI_SIGNING_KEY: keys.privateKey.export({ format: "pem", type: "pkcs8" }),
    DB: { prepare(sql) { return { bind(...args) { return { async first() { return db.prepare(sql).get(...args) ?? null; } }; } }; } }
  };
  const call = async (action, data, ip = "192.0.2.1") => {
    const res = await handler({
      request: new Request(origin + "/api/" + (action === "create" ? "invoice" : "verify"), {
        method: "POST",
        headers: { origin, "content-type": "application/json", "CF-Connecting-IP": ip },
        body: JSON.stringify(data)
      }), env
    }, action);
    return { status: res.status, data: await res.json() };
  };
  const personal = await call("create", { plan: "personal" });
  const professional = await call("create", { plan: "professional" });
  assert.equal(personal.status, 200);
  assert.equal(professional.status, 200);
  assert.equal(personal.data.amount, "8.999999");
  assert.equal(professional.data.amount, "28.999998");
  assert.equal(personal.data.wallet, wallet);
  const restored = await call("create", { claim: personal.data.claim });
  assert.equal(restored.data.amount, personal.data.amount);
  assert.equal(restored.data.paid, false);
  const txid = "a".repeat(64);
  let receipt = {};
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(url, "https://api.trongrid.io/walletsolidity/gettransactioninfobyid");
    assert.equal(JSON.parse(opts.body).value, txid);
    return Response.json(receipt);
  });
  const claim = personal.data.claim;
  assert.equal((await call("verify", { claim, txid })).status, 422);
  receipt = {
    id: txid, blockTimeStamp: Date.now(), receipt: { result: "SUCCESS" },
    log: [{
      address: tronHex("TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t"),
      topics: ["ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef", "0".repeat(64), "0".repeat(24) + tronHex(wallet)],
      data: (8999999n).toString(16).padStart(64, "0")
    }]
  };
  const paid = await call("verify", { claim, txid });
  assert.equal(paid.status, 200);
  const license = await verifyLicense(paid.data.token, publicKey);
  assert.equal(license.plan, "personal");
  assert.equal(license.exp - license.iat, 30 * 86400000);
  assert.equal(await verifyLicense(paid.data.token, publicKey, license.exp + 1), null);
  const retry = await call("verify", { claim, txid });
  assert.equal(retry.status, 200);
  assert.equal((await verifyLicense(retry.data.token, publicKey)).exp, license.exp);
  assert.equal((await call("verify", { claim: professional.data.claim, txid })).status, 422);
  assert.equal((await call("create", { claim })).data.paid, true);
  assert.equal((await call("verify", { claim, txid: "b".repeat(64) })).status, 409);
  for (let i=0; i<3; i++) assert.equal((await call("create", { plan: "personal" })).status, 200);
  assert.equal((await call("create", { plan: "personal" })).status, 429);
  assert.equal((await call("create", { plan: "personal" }, "192.0.2.2")).status, 200);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM invoices WHERE txid IS NOT NULL").get().n, 1);
});
