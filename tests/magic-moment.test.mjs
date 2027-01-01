import assert from "node:assert/strict";
import test from "node:test";
import {makeProfile, parseProfile} from "../public/core.js";
import {approvedPreference, compareReturned} from "../public/revision.js";
import {taskContext, voiceKit} from "../public/workflows.js";

const concise = [
  "I walked the site with Eva. We found two doors catching on the floor. I marked both on the plan. Can you check them before Friday? We can meet the contractor in the morning. I’ll send photos after lunch. The north entrance can stay open.",
  "I packed the smaller sample box. We can take it upstairs when the room opens at nine.",
  "We don’t need both finishes on the first board. I kept the oak. I added a photo of the joint. Can we put the white finish on the second board? That gives the client two clear options. We can make the change before the review."
].join("\n\n");
const analytical = [
  "The site walkthrough identified two doors whose lower edges rub against the finished floor, a condition that may become more noticeable as the timber moves through seasonal humidity changes. The marks on the plan identify the affected openings and distinguish them from the north entrance, which remains usable while the contractor assesses the door clearances.",
  "The first presentation board keeps the oak joint visible because it shows how the joinery resolves at the edge, while the second board can carry the white finish for a direct comparison. Taking both finishes to the review will help the client distinguish a material decision from a separate question about the proposed construction sequence. A short note on the boards should identify which details are fixed already and which can still change. The project coordinator can collect the decision in one place once the drawings are signed."
].join("\n\n");
const task = "Write an email to the installer asking to check the two doors before Friday.";

test("two real writing styles produce distinct, measurable instructions for the same task", () => {
  const first = makeProfile("Site notes",concise);
  const second = makeProfile("Site report",analytical);
  const directBrief = voiceKit(first,{goal:task});
  const reportBrief = voiceKit(second,{goal:task});
  assert.match(directBrief,/Voice Brief · Email/);
  assert.match(directBrief,/First-person openings/);
  assert.match(directBrief,/sentences have ten words or fewer/);
  assert.doesNotMatch(reportBrief,/First-person openings|sentences have ten words or fewer/);
  assert.notEqual(first.patterns.middle,second.patterns.middle);
  assert.deepEqual(parseProfile(first).patterns,first.patterns);
  assert.doesNotMatch(JSON.stringify(first) + directBrief,/I walked the site|Eva|sample box/);
  assert.doesNotMatch(JSON.stringify(second) + reportBrief,/seasonal humidity changes|construction sequence/);
  assert.equal(taskContext("article",task),"article");
  assert.equal(taskContext("general","Summarize an article we discussed in an email."),"general");
});

test("pasted text compares directly with the sample and short text avoids strong cues", () => {
  const profile = makeProfile("Site notes",concise);
  const result = compareReturned(analytical,profile);
  assert.ok(result.highlight.length);
  assert.ok(result.suggestions.includes("Keep sentences focused on one main idea."));
  assert.ok(result.rows.find(row => row.label === "Sentences opening with I or we").difference < 0);
  assert.deepEqual(compareReturned("Can you check the doors?",profile).suggestions,[]);
  const {patterns,...legacy} = profile;
  assert.ok(compareReturned(analytical,legacy).rows.some(row => row.reference === null));
});

test("approved fixes work without an original and stay scoped across profile reloads", () => {
  const profile = makeProfile("Site notes",concise);
  const local = approvedPreference("Please check the door.", "email", "Put the deadline in the first sentence.");
  const general = approvedPreference("Please check the door.", "general", "Use plain language.");
  const restored = parseProfile({...profile,memory:[local,general]});
  const brief = voiceKit(restored,{goal:task});
  assert.ok(brief.indexOf(local.note) < brief.indexOf(general.note));
  assert.match(brief,/Put the deadline/);
  assert.doesNotMatch(voiceKit(restored,{goal:"Write an article on door finishes."}),/Put the deadline/);
  assert.doesNotMatch(JSON.stringify(restored),/Please check the door/);
});
