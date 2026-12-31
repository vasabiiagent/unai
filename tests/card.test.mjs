import test from "node:test";
import assert from "node:assert/strict";
import {makeProfile,parseProfile,editingBrief} from "../public/core.js";
import {voiceCard,shareText,drawCard} from "../public/card.js";
import {readFileSync} from "node:fs";
const sample=("A simple sentence helps readers. A concrete example matters. ").repeat(15);
test("Voice Card only contains descriptive metrics, not identity or private preferences by default",()=>{
  const p={...makeProfile("Secret profile name",sample),preferences:"Private preference"};
  const card=voiceCard(p);
  assert.equal(card.name,"My writing voice");
  assert.equal(card.facts[0][1],p.metrics.sentenceLength.toFixed(1));
  assert.equal(card.sampleSize,p.words);
  assert.doesNotMatch(JSON.stringify(card),/Secret profile name|Private preference|A simple sentence/);
  assert.equal(voiceCard(p,true).name,p.name);
  assert.doesNotMatch(shareText(card),/Secret profile name|Private preference/);
  assert.match(shareText(card),/https:\/\/unai.mehrad-connect.workers.dev\//);
});
test("demo cards are labelled and don't claim to represent the user",()=>{
  const p={...makeProfile("Demo",sample),demo:true};
  const card=voiceCard(p);
  assert.equal(card.name,"Demo writing sample");
  assert.match(shareText(card),/demo writing sample/i);
  assert.equal(parseProfile(p).demo,true);
});
test("explicit preferences survive profile export and are included in editing brief only",()=>{
  const p=parseProfile({...makeProfile("My voice",sample),preferences:"Prefer short paragraphs."});
  assert.equal(p.preferences,"Prefer short paragraphs.");
  assert.match(editingBrief(p,"general",p.preferences),/Prefer short paragraphs/);
  assert.doesNotMatch(JSON.stringify(voiceCard(p)),/Prefer short paragraphs/);
});
test("canvas render uses 1200 square dimensions and excludes raw writing",()=>{
  const lines=[];const ctx={fillRect(){},strokeRect(){},createLinearGradient(){return{addColorStop(){}}},measureText(s){return{width:s.length*18}},fillText(s){lines.push(s)}};
  const canvas={getContext:()=>ctx};
  drawCard(canvas,voiceCard(makeProfile("Private",sample)));
  assert.equal(canvas.width,1200);assert.equal(canvas.height,1200);
  assert.ok(lines.includes("My writing voice"));
  assert.ok(!lines.join(" ").includes("Private"));
});
test("every statically referenced UI id exists exactly once",()=>{
  const html=readFileSync(new URL("../public/index.html",import.meta.url),"utf8"),js=readFileSync(new URL("../public/app.js",import.meta.url),"utf8");
  const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  for(const [,id] of js.matchAll(/\$\("([^"]+)"\)/g))assert.ok(ids.includes(id),"missing id "+id);
});
