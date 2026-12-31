import test from "node:test";
import assert from "node:assert/strict";
import {makeProfile,parseProfile} from "../public/core.js";
import {revisionSummary,memoryFromRevision,memoryBrief,parseDraftRecord} from "../public/revision.js";
const before=("I wrote this draft with longer sentences and several words that were repeated repeated. ").repeat(8);
const after=("I wrote this draft. I prefer a short sentence and a clear example. ").repeat(8);
test("revision comparison presents real before/after metrics without an authorship score",()=>{
 const p=makeProfile("Voice",before),r=revisionSummary(before,after,p);
 assert.equal(r.changed,true);assert.ok(r.beforeWords);assert.ok(r.afterWords);assert.ok(r.metrics[0].before>r.metrics[0].after);assert.equal(r.metrics[0].baseline,p.metrics.sentenceLength);assert.equal("score" in r,false);
});
test("approved feedback requires changed drafts and a note and omits raw text",()=>{
 assert.throws(()=>memoryFromRevision(before,before,"social","note"));
 assert.throws(()=>memoryFromRevision(before,after,"social",""));
 assert.throws(()=>memoryFromRevision(before,"very short","social","note"));
 const m=memoryFromRevision(before,after,"social","Prefer a shorter opening.");
 assert.equal(m.note,"Prefer a shorter opening.");assert.ok(!JSON.stringify(m).includes(after));
 const p=parseProfile({...makeProfile("Voice",before),memory:[m]});
 assert.match(memoryBrief(p,"social"),/Prefer a shorter opening/);assert.equal(memoryBrief(p,"email"),"");
});
test("draft storage accepts bounded records and strips unexpected fields",()=>{
 const row=parseDraftRecord({id:"a".repeat(36),title:" Test ",text:"A draft",updated:new Date().toISOString(),secret:"not retained"});
 assert.equal(row.title,"Test");assert.equal("secret" in row,false);assert.throws(()=>parseDraftRecord({...row,text:""}));
 assert.throws(()=>parseDraftRecord({...row,text:"x".repeat(100001)}));
});
