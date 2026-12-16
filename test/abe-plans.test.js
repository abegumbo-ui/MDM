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

test("date ranges: starting a day, until the end of a month, next month, from-to dates, this afternoon", () => {
  const ap = [{ p: "com.roblox.client", l: "Roblox" }];
  const plan = (x) => { const r = assistantReply(x, { apps: ap, plans: [], config: {}, now }); return (r.actions.find((a) => a.type === "plan") || {}).plan || {}; };
  let p = plan("starting monday block roblox on school days from 7 am to 3 pm until the end of january");
  assert.equal(p.from, "2026-12-21"); assert.equal(p.to, "2027-01-31"); assert.deepEqual(p.days, [1, 2, 3, 4, 5]); assert.equal(p.seconds, 8 * 3600);
  p = plan("every weekday next month lock the phone at 10 pm for 8 hours");
  assert.equal(p.from, "2027-01-01"); assert.equal(p.to, "2027-01-31");
  p = plan("from december 20 to january 2 no internet every night from 11 pm to 7 am");
  assert.equal(p.from, "2026-12-20"); assert.equal(p.to, "2027-01-02");
  p = plan("open the play store on and off every 30 minutes this afternoon");
  assert.equal(p.to, "2026-12-16"); assert.equal(p.until, "18:00");
});

test("round 9: free day, camera, Shorts/Reels, search history, age question", () => {
  const ap = [{ p: "com.google.android.youtube", l: "YouTube" }, { p: "com.google.android.apps.youtube.music", l: "YouTube Music" }, { p: "com.instagram.android", l: "Instagram" }];
  const r = (x, cfg) => assistantReply(x, { apps: ap, plans: [], config: cfg || {}, now });
  let a = r("he is sick today let him have the phone all day");
  assert.equal(a.actions[0].cmd, "addTime"); assert.equal(a.actions[0].args.minutes, 539);
  assert.equal(r("remove all the limits for today").actions[0].cmd, "addTime");
  assert.equal(r("turn off the camera").actions[0].patch.restrictions.cameraDisabled, true);
  assert.equal(r("turn the camera back on").actions[0].patch.restrictions.cameraDisabled, false);
  a = r("block shorts");
  assert.deepEqual(a.actions[0].patch.blockedParts.map((x) => x.pkg + ":" + x.desc), ["com.google.android.youtube:Shorts"]);
  assert.deepEqual(r("unblock shorts", { blockedParts: a.actions[0].patch.blockedParts }).actions[0].patch.blockedParts, []);
  assert.equal(r("he keeps watching youtube shorts what can i do").actions.length, 0);
  assert.equal(r("block reels").actions[0].patch.blockedParts[0].pkg, "com.instagram.android");
  assert.match(r("i want to see what he searched on google").say, /not the words he typed/);
  assert.match(r("my kid is 9 what should i block").say, /9-year-old/);
});
