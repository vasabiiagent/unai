import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.mjs";

test("Workers adapter serves assets and keeps payments closed by default", async () => {
  const env = { ASSETS: { fetch: async request => new Response(new URL(request.url).pathname) } };
  const page = await worker.fetch(new Request("https://example.invalid/"), env);
  assert.equal(await page.text(), "/");
  for (const endpoint of ["invoice", "verify"]) {
    const response = await worker.fetch(new Request("https://example.invalid/api/" + endpoint, { method: "POST" }), env);
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, "Checkout is not enabled.");
  }
  assert.equal((await worker.fetch(new Request("https://example.invalid/api/unknown"), env)).status, 404);
});
