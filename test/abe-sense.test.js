import test from "node:test";
import assert from "node:assert/strict";
import { ABE_SENSE } from "../src/abe-sense-model.js";
import { abeSense } from "../src/abe-sense.js";
import { assistantReply, ASSISTANT_JS } from "../src/assistant.js";
import { CHECK, INTENTS, practise } from "../scripts/practice-abe.mjs";
import { apps, kindNames } from "./abe-ways.js";

const ctx = { apps, kindNames, plans: [], config: { appHours: [] }, now: Date.UTC(2026, 11, 30, 20), history: [], deviceName: "Phone" };

test("the practised model knows most sentences it never learned from, and is small", () => {
  const right = CHECK.filter(([t, want]) => abeSense(t, ctx, ABE_SENSE).best === want).length;
  assert.ok(right / CHECK.length >= 0.85, right + " of " + CHECK.length);
  assert.ok(JSON.stringify(ABE_SENSE).length < 120000);
  assert.deepEqual(ABE_SENSE.c, INTENTS.map((x) => x[0]));
});

test("what the model offers is something Abe understands, and it only offers", () => {
  const r = abeSense("im done with these games all of them", ctx, ABE_SENSE);
  assert.equal(r.list[0].text, "block all games apps");
  assert.equal(r.actions, undefined);
  for (const [id, text] of INTENTS) {
    const t = text.replace("{app}", "Chess").replace(/\{(\w+)\|([^}]*)\}/g, "$2").replace("{dur}", "30 minutes"), x = assistantReply(t, ctx);
    assert.ok(!/I’m not sure what you mean|I didn’t understand|say it another way/.test(x.say || ""), id + ": " + t + " => " + x.say);
  }
  assert.deepEqual(abeSense("zzz qqq", ctx, ABE_SENSE).list, []);
});

test("practising works from nothing, and the page gets the model", () => {
  const r = practise({ rounds: 4, seed: 7 });
  assert.ok(r.right > CHECK.length / 2, String(r.right));
  const f = new Function(ASSISTANT_JS + "\nreturn abeSense('he should be asleep between 10 and 7',{apps:[]},ABE_SENSE).list.map(function(x){return x.text})")();
  assert.ok(f.some((t) => /^bedtime from 10 to 7/.test(t)), JSON.stringify(f));
});
