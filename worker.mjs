import { readiness } from "./functions/api/_readiness.mjs";
import { handler } from "./functions/api/_payments.mjs";

const closedCheckout = { PAYMENTS_ENABLED: "false" };

// Workers Static Assets serves matching public files without invoking this module.
// The API goes through the same fail-closed handler as Cloudflare Pages Functions.
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === "/api/readiness") return readiness(request, env);
    if (path === "/api/invoice") return handler({ request, env: closedCheckout }, "create");
    if (path === "/api/verify") return handler({ request, env: closedCheckout }, "verify");
    if (path === "/api" || path.startsWith("/api/")) {
      return new Response(JSON.stringify({ error: "Not found." }), {
        status: 404,
        headers: { "content-type": "application/json", "cache-control": "no-store" }
      });
    }
    return env.ASSETS.fetch(request);
  }
};
