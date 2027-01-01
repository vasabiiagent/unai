import assert from "node:assert/strict";
import {once} from "node:events";
import test from "node:test";
import {makeProfile, parseProfile} from "../public/core.js";
import {generationPath, localGenerationPrompt, modelPath} from "../public/generation.js";
import {approvedPreference} from "../public/revision.js";
import {createLocalServer} from "../scripts/local.mjs";
import {createModelManager} from "../scripts/model.mjs";

test("local generation uses restored voice patterns and scoped approved preferences", () => {
  const sample = "I marked the first door. Can you check the hinge? We can meet on Friday. ".repeat(9);
  const identity = {
    ...parseProfile({
      ...makeProfile("Private profile name", sample),
      preferences:"Use plain language.",
      memory:[
        approvedPreference("Check the first door.", "email", "Put the date in the first sentence."),
        approvedPreference("Check the first door.", "article", "Start with an example.")
      ]
    }),
    settings:{tone:"Direct and concise", structure:"Short paragraphs"}
  };
  const task = {context:"general", goal:"Write an email about a site visit", audience:"Installer", draft:"Check the north door."};
  const prompt = localGenerationPrompt(identity, task);
  for (const phrase of ["Format: Email", "Reader: Installer", "Direct and concise", "Short paragraphs",
    "Put the date in the first sentence.", "Typical sentence length", "Check the north door.", "Use plain language."]) {
    assert.ok(prompt.includes(phrase), phrase);
  }
  assert.doesNotMatch(prompt, /Private profile name|I marked the first door|Start with an example/);
  assert.throws(() => localGenerationPrompt({...identity,demo:true}, task), /personal voice/);
  assert.throws(() => localGenerationPrompt(identity, {...task,draft:"x".repeat(4001)}), /4,000/);
});

test("loopback bridge checks browser origin and returns only valid model output", async t => {
  const requests = [];
  let result = {choices:[{message:{content:" A local draft. "},finish_reason:"stop"}]};
  let installs = 0;
  const model = {
    status:() => ({state:installs ? "downloading" : "missing"}),
    begin:() => ++installs === 1,
    connection:() => ({url:"http://127.0.0.1:8081/v1/chat/completions", key:"test-key"}),
    close:() => {}
  };
  const server = createLocalServer({
    model,
    infer:async (url, options) => {
      requests.push({url, options});
      return Response.json(result);
    }
  });
  t.after(() => server.close());
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const submit = (body, from = origin) => fetch(origin + generationPath, {
    method:"POST", headers:{Origin:from, "Content-Type":"application/json"}, body:JSON.stringify(body)
  });
  const setup = from => fetch(origin + modelPath, {
    method:"POST", headers:{Origin:from, "Content-Type":"application/json"}, body:"{}"
  });
  assert.deepEqual(await (await fetch(origin + modelPath)).json(),{state:"missing"});
  assert.equal((await setup("https://example.test")).status,403);
  assert.equal(installs,0);
  assert.equal((await setup(origin)).status,202);
  assert.deepEqual(await (await fetch(origin + modelPath)).json(),{state:"downloading"});
  assert.equal((await submit({prompt:"private"}, "https://example.test")).status,403);
  assert.equal((await submit({prompt:"x".repeat(32_001)})).status,413);
  assert.equal((await submit({prompt:""})).status,400);
  assert.equal(requests.length,0);
  assert.deepEqual(await (await submit({prompt:"Write a short note."})).json(), {text:"A local draft."});
  assert.equal(requests[0].url,"http://127.0.0.1:8081/v1/chat/completions");
  assert.equal(requests[0].options.redirect,"error");
  assert.equal(requests[0].options.headers.Authorization,"Bearer test-key");
  assert.match(JSON.parse(requests[0].options.body).messages[1].content,/short note/);
  result = {choices:[{message:{content:"Partial"},finish_reason:"length"}]};
  assert.equal((await submit({prompt:"Write a short note."})).status,422);
  result = {choices:[]};
  assert.equal((await submit({prompt:"Write a short note."})).status,503);
  assert.equal((await fetch(origin + "/api/invoice")).status,404);
});

test("unsupported hardware cannot download or start a model", async () => {
  const model = createModelManager({supported:false});
  assert.deepEqual(await model.status(),{state:"unsupported"});
  assert.equal(model.begin(),false);
  await assert.rejects(model.connection(),/Apple silicon/);
});

test("missingFacts reports dropped numbers, dates and emails", async () => {
  const {missingFacts} = await import("../public/generation.js");
  assert.deepEqual(missingFacts("Pay $2,350 by 10:30 and email a@b.com.", "Pay $2,350 soon, email a@b.com."), ["10:30"]);
  assert.deepEqual(missingFacts("Order 88213 ships Jan 4.", "Order 88213 ships Jan 4."), []);
});

test("browser model library and wasm are vendored and CSP allows only model hosts", async () => {
  const {readFile} = await import("node:fs/promises");
  const html = await readFile(new URL("../public/index.html", import.meta.url), "utf8");
  const {browserModel} = await import("../public/browser-model.js").catch(() => ({}));
  assert.match(html, /connect-src 'self' https:\/\/huggingface\.co https:\/\/\*\.huggingface\.co https:\/\/\*\.hf\.co;/);
  assert.doesNotMatch(html, /unsafe-eval'[^"]*'unsafe|script-src[^;]*https:/);
  await readFile(new URL("../public/vendor/web-llm.js", import.meta.url));
  if (browserModel) await readFile(new URL("../public/" + browserModel.lib, import.meta.url));
});

test("addedFacts flags unsupported numbers and names but not placeholders or number words", async () => {
  const {addedFacts, missingFacts} = await import("../public/generation.js");
  const source = "We will refund $89.50 in 5 business days. Order 88213 shipped Jan 4. Priya owns the fix.";
  assert.deepEqual(addedFacts(source, "We will refund $89.50 in five business days.\n\nHi [Name],\nPriya owns the fix. Thanks!"), []);
  const added = addedFacts(source, "We processed it on March 3, 2023, said Jordan.");
  assert.ok(added.includes("2023") && added.includes("Jordan"));
  assert.ok(addedFacts(source, "Refund of $120 sent.").includes("$120"));
  assert.deepEqual(missingFacts("Meet 3 people", "Meet three people"), []);
});

test("fact checks ignore ordinals and subject lines", async () => {
  const {addedFacts, missingFacts} = await import("../public/generation.js");
  assert.deepEqual(missingFacts("Ends May 2.", "Ends May 2nd."), []);
  assert.deepEqual(addedFacts("Refund $5.", "Subject: Immediate Refund Information\n\nRefund $5."), []);
});

test("meaningFlags catches dropped commitments and new questions", async () => {
  const {meaningFlags} = await import("../public/generation.js");
  assert.deepEqual(meaningFlags("I need them by June 5 and will not extend the deadline.", "Could you please confirm the contracts? I need them by June 5."), ["dropped \"will not\"", "added a question"]);
  assert.deepEqual(meaningFlags("We can't promise a replacement.", "We cannot promise a replacement."), []);
  assert.deepEqual(meaningFlags("Call me.", "Call me."), []);
});

test("plain prompts use no invented style guidance", () => {
  const prompt = localGenerationPrompt({plain:true}, {context:"email", goal:"Email Dana about the invoice.", audience:"", draft:""});
  assert.match(prompt, /Email Dana about the invoice/);
  assert.doesNotMatch(prompt, /Measured style guidance|sentence length/);
});
