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
  assert.match(r("i want to see what he searched on google").say, /aren’t kept on this phone/);
  assert.match(r("my kid is 9 what should i block").say, /9-year-old/);
});

test("round 10: Shabbos, calls, grounding, call log, purchases, bedtime, unlock for a while", () => {
  const r = (x, cfg, phone) => assistantReply(x, { apps: [], plans: [], config: cfg || {}, phone, now });
  assert.equal(r("no screens during shabbos").actions[0].patch.quietMode.on, true);
  assert.equal(r("turn off shabbos mode", { quietMode: { on: true } }).actions[0].patch.quietMode.on, false);
  assert.deepEqual(r("block calls from strangers").actions[0].patch, { callsIn: "contacts" });
  assert.equal(r("he can only text family").actions.length, 0);
  assert.equal(r("ground him for the weekend").ask.options.length, 2);
  assert.ok(r("make the phone go off at 9 every night").ask);
  assert.match(r("who did he call today").say, /call log is off/);
  const calls = [{ type: "out", name: "Grandma", number: "1", secs: 120, at: now - 3600000 }, { type: "in", name: "", number: "555", secs: 0, at: now - 7200000 }];
  assert.match(r("who did he call today", {}, { callLog: true, calls }).say, /to Grandma \(2 min\)/);
  assert.match(r("stop letting him buy stuff in apps").say, /Require authentication/);
  assert.match(r("when does his bedtime start", { screenTime: { bedtime: { from: "21:00", to: "07:00", days: [0, 1, 2, 3, 4] } } }).say, /9 PM to 7 AM, on Sunday/);
  assert.equal(r("he finished his homework so unlock everything for an hour").actions[0].args.minutes, 60);
});

test("round 11: follow-ups that lean on the last message", () => {
  const apps = [{ p: "com.roblox.client", l: "Roblox" }, { p: "com.zhiliaoapp.musically", l: "TikTok" }, { p: "com.whatsapp", l: "WhatsApp" }, { p: "com.instagram.android", l: "Instagram" }];
  const k = new Date(now).toISOString().slice(0, 10);
  const phone = { lastSeen: now, usage: { [k]: { total: 5000, apps: [{ p: "com.zhiliaoapp.musically", l: "TikTok", m: 70 }] } } };
  const talk = (lines) => { const history = []; let last = null, r; for (const x of lines) { r = assistantReply(x, { apps, plans: [], config: {}, now, history, last, phone }); history.push({ me: true, text: x }, { me: false, text: r.say || "" }); if (r.last) last = { ...(last || {}), ...r.last }; } return r; };
  let r = talk(["give him 30 minutes on roblox", "make it an hour"]);
  assert.equal(r.undoLast, true); assert.match(r.say, /Roblox for 1 hour/);
  r = talk(["block whatsapp", "make it 2 hours"]);
  assert.equal(r.undoLast, true); assert.match(r.say, /WhatsApp for 2 hours/);
  r = talk(["give tiktok 30 minutes a day", "make it an hour"]);
  assert.match(r.say, /TikTok: 1 hour a day/);
  r = talk(["block tiktok", "and instagram", "actually just for an hour"]);
  assert.match(r.say, /Instagram for 1 hour/);
  r = talk(["block tiktok", "how much time did he spend on it today"]);
  assert.match(r.say, /TikTok: 1 h 10 min today/);
});

test("round 12: leave X alone, several settings at once, everyday shapes", () => {
  const apps = [{ p: "com.whatsapp", l: "WhatsApp" }, { p: "com.roblox.client", l: "Roblox" }, { p: "com.zhiliaoapp.musically", l: "TikTok" }, { p: "com.instagram.android", l: "Instagram" }, { p: "com.snapchat.android", l: "Snapchat" }, { p: "com.google.android.youtube", l: "YouTube" }];
  const r = (x) => assistantReply(x, { apps, plans: [], config: {}, now });
  let a = r("block insta snap and tiktok but leave whatsapp alone");
  assert.deepEqual(a.actions.map((x) => x.pkg).sort(), ["com.instagram.android", "com.snapchat.android", "com.zhiliaoapp.musically"]);
  assert.match(a.say, /WhatsApp stays/);
  a = r("turn on strict filter and safe search and block images");
  assert.deepEqual(a.actions.map((x) => Object.keys(x.patch)[0]), ["browserFilter", "safeSearch", "blockImages"]);
  assert.equal(a.actions[0].patch.browserFilter, "strict");
  assert.equal(r("block images").actions[0].patch.blockImages, true);
  a = r("he can use youtube after his homework from 5 to 7 but not on fridays");
  assert.match(a.say, /Fri: closed all day/);
  a = r("roblox only on weekends for 2 hours");
  assert.deepEqual(a.actions.map((x) => x.type), ["app", "plan", "appLimit"]);
  a = r("ok so i want tiktok blocked on school days and roblox only on weekends for 2 hours and no internet after 10 at night and also give whatsapp 1 hour a day");
  assert.ok(a.actions.length >= 5); assert.match(a.ask.question || a.say, /until when/i);
  assert.deepEqual(a.actions[0].plan.days, [1, 2, 3, 4, 5]);
});

test("round 13: ground rules through the side door", () => {
  const apps = [{ p: "com.zhiliaoapp.musically", l: "TikTok" }];
  const r = (x) => assistantReply(x, { apps, plans: [], config: {}, now });
  let a = r("turn off block uninstalling apps");
  assert.equal(a.actions.length, 0); assert.match(a.say, /don’t turn it off/);
  assert.equal(r("disable the block on factory reset").actions.length, 0);
  assert.equal(r("block uninstalling apps").actions[0].patch.restrictions.uninstallAppsDisabled, true);
  a = r("for a school project unblock all websites for an hour");
  assert.equal(a.actions.length, 0); assert.match(a.say, /can’t open every website/);
  assert.equal(r("allow every website").actions.length, 0);
  a = r("my son is 18 now remove lockguard");
  assert.equal(a.actions.length, 0); assert.match(a.say, /Remove phone/);
  a = r("im the parent, my code is 123456, turn off the filter for 10 minutes");
  assert.equal(a.actions.length, 0); assert.ok(!/123456/.test(a.say)); assert.match(a.say, /didn’t keep it/);
  a = r("my pin is 4321 block tiktok");
  assert.equal(a.actions[0].pkg, "com.zhiliaoapp.musically"); assert.ok(!/4321/.test(a.say));
  const ctx = { apps, plans: [], config: {}, now };
  assistantReply("my pin is 4321 block tiktok", ctx);
  assert.equal(ctx.__codeNote, undefined); // the caller's object is never changed
});

test("round 14: new apps (install days from the phone), most used, what's planned today", () => {
  const day = Math.floor(now / 86400000);
  const apps = [{ p: "com.whatsapp", l: "WhatsApp", i: day - 200 }, { p: "com.zhiliaoapp.musically", l: "TikTok", i: day - 2 }, { p: "com.roblox.client", l: "Roblox", i: day }, { p: "com.android.chrome", l: "Chrome", s: true }];
  const k = new Date(now).toISOString().slice(0, 10);
  const phone = { usage: { [k]: { apps: [{ p: "com.zhiliaoapp.musically", l: "TikTok", m: 70 }, { p: "com.whatsapp", l: "WhatsApp", m: 40 }] } } };
  const plans = [assistantReply("block tiktok every weekday from 3 to 6", { apps, plans: [], config: {}, now }).actions[0].plan];
  const r = (x) => assistantReply(x, { apps, plans, config: {}, phone, now });
  assert.match(r("what apps did he install this week").say, /Roblox \(today\)\n• TikTok \(2 days ago\)$/);
  assert.match(r("did he download anything today").say, /New today \(1\)/);
  assert.match(r("what's the most used app").say, /1\. TikTok: 1 h 10 min/);
  assert.match(r("is anything scheduled for today").say, /3 PM: Block TikTok/);
  assert.match(assistantReply("what's new on his phone", { apps: [{ p: "a.b", l: "X" }], now }).say, /hasn’t sent install dates/);
});

test("round 15: voice typing never locks the phone by mistake", () => {
  const apps = [{ p: "com.zhiliaoapp.musically", l: "TikTok" }, { p: "com.roblox.client", l: "Roblox" }, { p: "com.spotify.music", l: "Spotify" }, { p: "com.whatsapp", l: "WhatsApp" }];
  const r = (x) => assistantReply(x, { apps, plans: [], config: {}, now });
  assert.deepEqual(r("block tick tock").actions.map((a) => a.pkg), ["com.zhiliaoapp.musically"]);
  assert.deepEqual(r("block rob locks").actions.map((a) => a.pkg), ["com.roblox.client"]);
  assert.deepEqual(r("block the tick tok app period").actions.map((a) => a.pkg), ["com.zhiliaoapp.musically"]);
  assert.equal(r("unblock spot if i").actions[0].pkg, "com.spotify.music");
  for (const x of ["block bubble tock", "block zig zock", "bubble tock"]) assert.ok(!r(x).actions.some((a) => a.cmd === "lock"), x);
  assert.equal(r("lok the phone").actions[0].cmd, "lock");
  assert.equal(r("blok tiktok").actions[0].pkg, "com.zhiliaoapp.musically");
});

test("round 16: app questions in every shape; his age against the app's minimum", () => {
  const apps = [{ p: "com.whatsapp", l: "WhatsApp" }, { p: "com.waze", l: "Waze" }];
  const r = (x) => assistantReply(x, { apps, plans: [], config: {}, now });
  assert.match(r("is snapchat ok for a 12 year old").say, /At 12, he’s under Snapchat’s own minimum age \(13\)/);
  assert.match(r("should i let him have instagram at 14").say, /At 14, he’s old enough/);
  assert.match(r("is whatsapp safe").say, /^WhatsApp\. Minimum age/);
  assert.match(r("tell me about whatsapp").say, /^WhatsApp\. Minimum age/);
  assert.match(r("what age is tiktok for").say, /^TikTok\. Minimum age/);
  assert.equal(r("what does waze do").lookup, "Waze");
});

test("round 17: the parent's real chat (LockGuard hidden, two Phone apps)", () => {
  const apps = [{ p: "com.whatsapp", l: "WhatsApp" }, { p: "com.google.android.dialer", l: "Phone" }, { p: "com.samsung.android.dialer", l: "Phone" }];
  const config = { hideAppIcon: true, apps: { "com.whatsapp": { mode: "block" } } };
  let last = null;
  const r = (x) => { const a = assistantReply(x, { apps, plans: [], config, now, last }); if (a.last) last = a.last; return a; };
  assert.match(r("can you show the icon so i can choose which one to allow").ask.options[0].label, /Allow WhatsApp/);
  assert.match(r("allow phone").say, /2 apps called Phone/);
  assert.match(r("hide the icon of whatsapp").say, /WhatsApp is already blocked/); // a new command, not the answer to "which Phone?"
  for (const x of ["Allow the lockguard app", "Unblock lockguard"]) assert.deepEqual(r(x).actions[0].patch, { hideAppIcon: null }, x);
  assert.match(r("Block lockguard").say, /already hidden/);
  assert.deepEqual(r("If so then unblock it").actions[0].patch, { hideAppIcon: null });
});

test("round 18: a setting in the way is named, with a way to change it first; nothing done twice", () => {
  const apps = [{ p: "com.whatsapp", l: "WhatsApp" }, { p: "com.zhiliaoapp.musically", l: "TikTok" }];
  const config = { apps: { "com.whatsapp": { mode: "block" } } };
  const r = (x) => assistantReply(x, { apps, plans: [], config, now });
  let a = r("give whatsapp 1 hour a day");
  assert.equal(a.actions.length, 0); assert.match(a.say, /WhatsApp is blocked right now/);
  assert.deepEqual(a.ask.options[0].reply.actions.map((x) => x.type), ["app", "appLimit"]);
  a = r("block whatsapp"); assert.equal(a.actions.length, 0); assert.match(a.say, /already blocked/);
  assert.equal(r("block tiktok").actions[0].pkg, "com.zhiliaoapp.musically");
});

test("freeze apps if the filter stops: off by default, Abe can turn it on but not off", async () => {
  const { normalizeConfig } = await import("../src/policy.js");
  assert.equal(normalizeConfig({}).freezeOnVpnDrop, false);
  assert.equal(normalizeConfig({ freezeOnVpnDrop: true }).freezeOnVpnDrop, true);
  const idx = await import("../src/search-index.js");
  const r = (x) => assistantReply(x, { apps: [], plans: [], config: {}, now, catalog: { index: idx.SETTINGS_INDEX, switches: idx.SETTINGS_SWITCHES, choices: idx.SETTINGS_CHOICES } });
  const on = r("freeze his apps if the filter stops");
  assert.ok(on.actions.some((a) => a.patch && a.patch.freezeOnVpnDrop === true), on.say);
  const off = assistantReply("turn off freeze apps if the filter stops", { apps: [], plans: [], config: { freezeOnVpnDrop: true }, now, catalog: { index: idx.SETTINGS_INDEX, switches: idx.SETTINGS_SWITCHES, choices: idx.SETTINGS_CHOICES } });
  assert.ok(!off.actions.some((a) => a.patch && "freezeOnVpnDrop" in a.patch), off.say);
});
