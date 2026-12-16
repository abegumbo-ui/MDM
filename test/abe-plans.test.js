import test from "node:test";
import assert from "node:assert/strict";
import { assistantReply } from "../src/assistant.js";
const apps = [{ p: "com.zhiliaoapp.musically", l: "TikTok" }];
const now = Date.parse("2026-12-16T15:00:00");
const mk = (t) => assistantReply(t, { apps, plans: [], config: {}, now }).actions.find((a) => a.type === "plan").plan;
const plans = [mk("block tiktok every weekday from 3 to 6"), mk("lock the phone every day from 9 pm to 7 am")];
const say = (t) => assistantReply(t, { apps, plans, config: {}, now });
test("the same plan twice: already planned, nothing changes", () => {
  const r = say("block tiktok every weekday from 3 to 6");
  assert.match(r.say, /already planned/);
  assert.equal(r.actions.length, 0);
});
test("a plan on top of a different one for the same app still asks", () => {
  assert.ok(say("allow tiktok every weekday from 4 to 5").ask);
});
test("stay up later tonight: unlock after the usual lock, lock again later, tonight only", () => {
  const r = say("let him use his phone until 10 tonight");
  const ps = r.actions.map((a) => a.plan);
  assert.equal(ps.length, 2);
  assert.equal(ps[0].type, "unlock"); assert.equal(ps[0].at, "21:01"); assert.ok(ps[0].date);
  assert.equal(ps[1].type, "lock"); assert.equal(ps[1].at, "22:00"); assert.equal(ps[1].seconds, 9 * 3600); assert.ok(ps[1].date);
  assert.match(say("let him stay up until 8").say, /Nothing locks/);
});
