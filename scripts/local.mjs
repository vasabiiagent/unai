import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {generationPath} from "../public/generation.js";

const host = "127.0.0.1";
const modelUrl = "http://127.0.0.1:8081/v1/chat/completions";
const contentTypes = {
  html:"text/html; charset=utf-8",
  js:"text/javascript; charset=utf-8",
  css:"text/css; charset=utf-8",
  svg:"image/svg+xml",
  json:"application/json"
};
const system = "Write or revise the requested draft. Include every requested detail and keep each deadline with its original action. Do not invent facts or commitments. Follow the requested length and use saved style guidance quietly. Explicit preferences take priority. Use bracketed placeholders for essential missing details. Output only the finished draft. Never print labels about writing style.";

function json(response, status, value) {
  response.writeHead(status, {"Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store"});
  response.end(JSON.stringify(value));
}

export function createLocalServer(infer = fetch) {
  let generating = false;
  return createServer(async (request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    const allowedHosts = [host, "localhost"].map(name => name + ":" + request.socket.localPort);
    if (!allowedHosts.includes(request.headers.host)) {
      return json(response, 403, {error:"Open UNAI from its loopback address."});
    }
    const pathname = request.url.split("?")[0];
    if (pathname === generationPath) {
      if (request.method !== "POST") return json(response, 405, {error:"Use POST for generation."});
      if (request.headers.origin !== "http://" + request.headers.host ||
          request.headers["content-type"] !== "application/json") {
        return json(response, 403, {error:"Generation is available from the local UNAI workspace."});
      }
      if (generating) return json(response, 429, {error:"The local model is busy. Try again shortly or use the brief below."});

      let size = 0;
      const chunks = [];
      try {
        for await (const chunk of request) {
          size += chunk.length;
          if (size <= 32_000) chunks.push(chunk);
        }
      } catch {
        return;
      }
      if (size > 32_000) return json(response, 413, {error:"The task is too large for local generation."});
      let prompt;
      try { ({prompt} = JSON.parse(Buffer.concat(chunks).toString("utf8"))); } catch {}
      if (typeof prompt !== "string" || !prompt.trim()) {
        return json(response, 400, {error:"A writing prompt is required."});
      }
      if (generating) return json(response, 429, {error:"The local model is busy. Try again shortly or use the brief below."});
      generating = true;
      const abort = new AbortController();
      response.once("close", () => abort.abort());
      try {
        const upstream = await infer(modelUrl, {
          method:"POST",
          headers:{"Content-Type":"application/json"},
          body:JSON.stringify({
            messages:[{role:"system", content:system}, {role:"user", content:prompt}],
            stream:false,
            max_tokens:512,
            temperature:0
          }),
          redirect:"error",
          signal:AbortSignal.any([abort.signal, AbortSignal.timeout(90_000)])
        });
        if (!upstream.ok) throw Error("Inference failed.");
        const {choices} = await upstream.json();
        const result = choices?.[0];
        if (result?.finish_reason === "length") {
          return json(response, 422, {error:"The draft hit the local output limit. Ask for a shorter piece or use the brief below."});
        }
        const text = result?.message?.content;
        if (typeof text !== "string" || !text.trim()) throw Error("Empty draft.");
        json(response, 200, {text:text.trim()});
      } catch {
        if (!response.destroyed) {
          json(response, 503, {error:"The local model could not finish. Check llama-server, shorten the task, or use the brief below."});
        }
      } finally {
        generating = false;
      }
      return;
    }

    const file = pathname === "/" ? "index.html" : pathname.slice(1);
    const type = contentTypes[file.split(".").at(-1)];
    if (!["GET", "HEAD"].includes(request.method) || !/^[\w-]+\.(html|js|css|svg|json)$/.test(file)) {
      return json(response, 404, {error:"Not found."});
    }
    try {
      const body = await readFile(new URL("../public/" + file, import.meta.url));
      response.writeHead(200, {"Content-Type":type, "Cache-Control":"no-store"});
      response.end(request.method === "HEAD" ? undefined : body);
    } catch {
      json(response, 404, {error:"Not found."});
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.UNAI_PORT ?? 8787);
  const server = createLocalServer();
  server.listen(port, host, () => console.log("UNAI at http://" + host + ":" + server.address().port + "/"));
}
