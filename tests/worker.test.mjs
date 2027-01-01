import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.mjs";

test("Genesis Worker serves assets and keeps checkout closed with inherited payment settings", async () => {
  const env = {
    ASSETS: { fetch: async request => new Response(new URL(request.url).pathname) },
    PAYMENTS_ENABLED: "true",
    DB: {},
    TRON_ADDRESS: "configured",
    TRONGRID_API_KEY: "configured",
    UNAI_SIGNING_KEY: "configured",
    RATE_SECRET: "configured",
    UNAI_PUBLIC_ORIGIN: "https://example.invalid"
  };
  const page = await worker.fetch(new Request("https://example.invalid/"), env);
  assert.equal(await page.text(), "/");
  for (const endpoint of ["invoice", "verify"]) {
    const response = await worker.fetch(new Request("https://example.invalid/api/" + endpoint, { method: "POST" }), env);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, "Checkout is not enabled.");
  }
  for (const endpoint of ["model","generate"]) {
    assert.equal((await worker.fetch(new Request("https://example.invalid/api/local/" + endpoint), env)).status, 404);
  }
});
