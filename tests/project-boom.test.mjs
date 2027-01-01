import test from "node:test";
import assert from "node:assert/strict";
import {analyze, makeProfile, parseProfile} from "../public/core.js";
import {cardLink, readCardLink, voiceCard} from "../public/card.js";
import {memoryFromRevision, parseDraftRecord, saveDraftVersion} from "../public/revision.js";
import {voiceKit} from "../public/workflows.js";

const first = "A sentence ends here\nThen the next line ends here.";
const second = "Different things happen in writing. ".repeat(20).trim();

test("samples pool word, sentence and paragraph counts without joining their boundaries", () => {
  const profile = makeProfile("My voice", [first, "", second]);
  assert.equal(profile.words, 110);
  assert.equal(profile.sampleCount, 2);
  assert.equal(profile.metrics.sentenceLength, 110 / 22);
  assert.equal(profile.metrics.paragraphLength, 55);
  assert.deepEqual(parseProfile(profile), profile);
  assert.throws(() => makeProfile("Voice", [first, first]), /100 words/);
  assert.throws(() => makeProfile("Voice", Array(9).fill(second)), /eight/);
});

test("style observations recognize line endings and common contractions without counting possessives", () => {
  const data = analyze("I don't know.\nIt’s fine.\nAri’s notes help。");
  assert.equal(data.sentences, 3);
  assert.equal(data.profile.contractions, 200 / data.words);
});

test("card links contain only approved public fields and work across sessions", () => {
  const profile = {...makeProfile("Private name 🪻", second), preferences:"Private preference", memory:[{note:"Private note"}]};
  const card = voiceCard(profile, false, "moss");
  const url = new URL(cardLink(card,"https://preview.example/?other=secret#voice"));
  assert.equal(url.search, "");
  assert.doesNotMatch(decodeURIComponent(url.hash), /Private|Different things/);
  assert.deepEqual(readCardLink(url.hash), card);
  assert.equal(readCardLink(new URL(cardLink(voiceCard(profile,true))).hash).name, profile.name);
  assert.equal(readCardLink("#card=%E0"), null);
  assert.equal(readCardLink("#card=" + encodeURIComponent('[1,"orchid",false,"",100,-1,4,5]')), null);
  assert.equal(readCardLink("#card=" + "x".repeat(1600)), null);
});

test("professional kits include explicit settings and relevant approved feedback, with draft opt-in", () => {
  const personal = makeProfile("My voice", second);
  const changed = second + " A clearer ending.";
  const note = memoryFromRevision(second,changed,"professional","Lead with the decision.");
  const other = memoryFromRevision(second,changed,"social","Open with an example.");
  personal.memory = [note, other];
  assert.equal(parseProfile(personal).memory[0].context,"professional");
  personal.settings = {tone:"Formal and precise", structure:"Continuous prose", unsupported:"Private value"};
  const kit = voiceKit(personal,{context:"professional",audience:"Editorial team",goal:"Decide what ships"});
  assert.match(kit,/Editorial team/);
  assert.match(kit,/Decide what ships/);
  assert.match(kit,/Lead with the decision/);
  assert.match(kit,/Formal and precise/);
  assert.doesNotMatch(kit,/Open with an example|Different things|Private value/);
  assert.match(voiceKit(personal,{draft:"Explicit draft"}),/Explicit draft/);
  const detailedTask = "Consider a recurring audience need. ".repeat(10) + "End with a clear decision.";
  assert.match(voiceKit(personal,{goal:detailedTask}),/End with a clear decision/);
});

test("a real task produces first-draft instructions without needing an example draft", () => {
  const profile = makeProfile("Voice", second);
  const goal = "Ask a client to review the proposal by Thursday.";
  const brief = voiceKit(profile, {goal});
  assert.match(brief,/Writing task: Ask a client/);
  assert.match(brief,/Write a first draft/);
  assert.match(brief,/Typical sentence length: 5.0 words/);
  assert.doesNotMatch(brief,/Revise the supplied draft|Draft to review|Different things/);
  const revision = voiceKit(profile,{goal,draft:"Original email"});
  assert.match(revision,/Revise the supplied draft/);
  assert.match(revision,/Draft to review:\nOriginal email/);
  assert.doesNotMatch(revision,/Write a first draft/);
});

test("saved drafts retain backward compatibility and cap distinct text snapshots", () => {
  const legacy = {id:"a".repeat(36),title:"Legacy",text:"Version 0",updated:"2025-10-24T12:00:00Z"};
  assert.deepEqual(parseDraftRecord(legacy),legacy);
  let saved = legacy;
  for (let i = 1; i <= 8; i++) {
    saved = saveDraftVersion(saved,{...saved,text:"Version " + i,context:"professional",audience:"Team"});
  }
  assert.equal(saved.context,"professional");
  assert.equal(saved.audience,"Team");
  assert.deepEqual(saved.versions.map(version => version.text),[7,6,5,4,3].map(i => "Version " + i));
  assert.deepEqual(saveDraftVersion(saved,{...saved,title:"Renamed"}).versions,saved.versions);
});
