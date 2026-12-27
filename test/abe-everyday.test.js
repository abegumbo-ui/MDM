// Everyday messages that are not "block X" (assistant.js, Round 21), each with what must come out of it.
import test from "node:test";
import assert from "node:assert/strict";
import { assistantReply } from "../src/assistant.js";

const apps = [["com.whatsapp", "WhatsApp"], ["com.zhiliaoapp.musically", "TikTok"], ["com.google.android.youtube", "YouTube"], ["com.roblox.client", "Roblox"], ["com.spotify.music", "Spotify"], ["com.facebook.katana", "Facebook"], ["com.netflix.mediaclient", "Netflix"], ["com.waze", "Waze"]].map(([p, l]) => ({ p, l }));
const base = { apps: { "com.zhiliaoapp.musically": { mode: "block" } }, screenTime: { dailyLimit: 120, bedtime: { days: [0, 1, 2, 3, 4], from: "22:00", to: "07:00" }, appLimits: {} }, browserFilter: "moderate", safeSearch: true };
const now = new Date(2026, 11, 23, 15, 0).getTime(); // 3 PM
const usage = { "2026-12-22": { total: 90, apps: [] }, "2026-12-23": { total: 75, apps: [{ p: "com.roblox.client", l: "Roblox", m: 40 }] } };
const say = (t, config = base) => assistantReply(t, { apps, plans: [], now, config, phone: { usage }, history: [], requests: [], findSettings: () => [], findSwitches: () => [], status: () => "", deviceName: "Dovid", agent: { build: 1490, latest: 1500 } });
const patch = (r) => Object.assign({}, ...(r.actions || []).filter((a) => a.type === "config").map((a) => a.patch));

test("bedtime moves later, earlier or to a time, and keeps its days and its end", () => {
  assert.deepEqual(say("make bedtime half an hour later").actions, [{ type: "bedtime", schedule: { days: [0, 1, 2, 3, 4], from: "22:30", to: "07:00" } }]);
  assert.equal(say("move bedtime to 9:30").actions[0].schedule.from, "21:30");
  assert.match(say("can he use his phone at night").say, /^No\. It locks from 10 PM to 7 AM/);
});
test("modes start for a time, ask how long when it was not said, and end", () => {
  const m = patch(say("start travel mode until 5")).modeNow;
  assert.equal(m.name, "Travel");
  assert.equal(m.until, now + 120 * 60000);
  assert.deepEqual(m.allowApps, ["com.spotify.music", "com.waze"], "never TikTok, whose package name says music");
  assert.equal(say("put the phone in school mode").ask.options.length, 4);
  assert.equal(patch(say("only calls for 2 hours")).modeNow.allowApps.length, 0);
  const on = { ...base, modeNow: { name: "School", until: now + 1e6 } };
  assert.equal(patch(say("end school mode", on)).modeNow, null);
});
test("a message or a ring goes to the phone", () => {
  assert.deepEqual(say("send him a message saying come home").actions, [{ type: "command", cmd: "message", args: { text: "Come home" } }]);
  assert.equal(say("say dinner is ready on his phone").actions[0].args.text, "Dinner is ready");
  assert.equal(say("tell him to call me").actions[0].args.text, "Call me");
  assert.equal(say("ring the phone i cant find it").actions[0].cmd, "ring");
});
test("questions change nothing", () => {
  for (const q of ["why cant he open tiktok", "how much was he on roblox today", "can he factory reset it", "is reddit blocked", "is there an update", "what is he looking at right now", "how long was he on the phone yesterday"]) assert.deepEqual(say(q).actions, [], q);
  assert.match(say("how much was he on roblox today").say, /Roblox: 40 min today, of 1 h 15 min in all/);
  assert.match(say("how long was he on the phone yesterday").say, /^1 h 30 min/);
});
test("a channel or a singer is looked up, never opened as the whole of YouTube", () => {
  const r = say("allow the nasa channel on youtube");
  assert.deepEqual(r.actions, []);
  assert.deepEqual(r.links[0].find, { kind: "channel", q: "nasa" });
  assert.deepEqual(say("let him play avraham fried songs").links[0].find, { kind: "music", q: "avraham fried" });
});
test("what was already stricter is never loosened", () => {
  assert.deepEqual(say("i dont want him to see pictures of women online", { ...base, blockImages: true }).actions, []);
  assert.deepEqual(say("i dont want him to see pictures of women online", { ...base, pictureGuard: "nudity", pictureRemove: "people" }).actions, []);
  assert.deepEqual(patch(say("i dont want him to see pictures of women online", { ...base, pictureGuard: "skin" })), { pictureRemove: "women" }, "covering skin stays on");
  assert.deepEqual(say("dont let strangers call him", { ...base, callsIn: "list" }).actions, []);
  assert.deepEqual(say("no gambling sites").actions, []);
  assert.ok(say("turn off the filter for 10 minutes").actions.length === 0);
  assert.ok(say("remove lockguard").actions.length === 0);
});
test("web safety in plain words", () => {
  assert.deepEqual(patch(say("i dont want him to see pictures of women online")), { pictureGuard: "nudity", pictureRemove: "women" });
  assert.deepEqual(patch(say("cover the skin of women in pictures")), { pictureGuard: "skin", skinWho: "women" });
  for (const [t, who] of [["black out the whole person in pictures", "all"], ["just black the whole woman out including all the clothes", "women"], ["cover women completely in pictures", "women"], ["cover the men completely with their clothes", "men"], ["cover men and women completely", "all"]])
    assert.deepEqual(patch(say(t)), { pictureGuard: "skin", coverWhole: true, skinWho: who }, t);
  assert.deepEqual(patch(say("stop videos from playing on websites")), { blockVideos: true });
  assert.deepEqual(patch(say("he keeps getting ads")), { blockAds: true });
  assert.deepEqual(patch(say("dont let him use incognito")), { "chromePolicy/noIncognito": true });
  assert.deepEqual(patch(say("block news websites")), { filterExtras: ["news"] });
  assert.deepEqual(patch(say("dont let strangers call him")), { callsIn: "contacts" });
  assert.deepEqual(patch(say("lower the volume max to half")), { maxVolume: 50 });
  const r = say("let him on espn just for today");
  assert.equal(r.actions[0].host, "espn.com");
  assert.equal(r.actions[0].until, new Date(2026, 11, 24).getTime());
});
test("an app is not deleted from the chat, and the reason given is not part of the request", () => {
  assert.deepEqual(say("uninstall netflix").actions, []);
  assert.equal(say("make facebook unusable but leave the icon").actions[0].mode, "broken");
  const r = say("give him an extra half hour today because he cleaned his room");
  assert.equal(r.actions[0].cmd, "addTime");
  assert.equal(r.actions[0].args.minutes, 30);
});

const phoneApps = [["com.samsung.android.dialer", "Phone"], ["com.samsung.android.messaging", "Messages"], ["com.google.android.googlequicksearchbox", "Google"], ["com.google.android.apps.maps", "Maps"], ["com.zhiliaoapp.musically", "TikTok"], ["com.instagram.android", "Instagram"]].map(([p, l]) => ({ p, l }));
const say2 = (t, config = {}) => assistantReply(t, { apps: phoneApps, plans: [], now, config, phone: {}, history: [], requests: [], findSettings: () => [], findSwitches: () => [], status: () => "" });

test("locking the phone locks the phone, not an app that is called Phone", () => {
  assert.deepEqual(say2("lock the phone for 90 minutes").actions, [{ type: "command", cmd: "lock", args: { minutes: 90 } }]);
  assert.deepEqual(say2("lock his phone").actions[0].cmd, "lock");
  const long = say2("lock the phone for 12 hours").actions[0]; // one lock lasts 8 hours at most
  assert.equal(long.patch.modeNow.until, now + 720 * 60000);
  assert.deepEqual(say2("unlock the phone").actions[0].cmd, "unlock");
});
test("asking to stop a thing never does the thing", () => {
  assert.deepEqual(say2("dont let him take screenshots").actions, []);
  assert.deepEqual(say2("turn off his location").actions, []);
  assert.deepEqual(say2("dont block google maps").actions.map((a) => a.label + " " + a.mode), ["Maps allow"], "Maps only, not Google");
  assert.deepEqual(say2("unblock everything", { apps: { "com.zhiliaoapp.musically": { mode: "block" } } }).actions, [], "asks first");
});
test("grounded for a week, and ungrounded", () => {
  const m = patch(say2("hes grounded for a week")).modeNow;
  assert.equal(m.until, now + 7 * 1440 * 60000);
  assert.equal(say2("hes grounded for 2 hours").actions[0].cmd, "lock");
  assert.equal(say2("ungrounded").actions[0].cmd, "unlock");
});
test("a basic phone asks first and keeps calls and texts", () => {
  const r = say2("make it like a basic phone");
  assert.deepEqual(r.actions, []);
  const blocked = r.ask.options[0].reply.actions.map((a) => a.label);
  assert.ok(blocked.includes("TikTok") && !blocked.includes("Phone") && !blocked.includes("Messages"));
});
test("weekday and weekend time, and an app only on Saturday nights", () => {
  const r = say2("only 1 hour a day on weekdays and 3 on weekends");
  assert.deepEqual(r.actions, [{ type: "dailyLimit", minutes: 60 }, { type: "config", patch: { "screenTime/weekendLimit": 180, "screenTime/weekendDays": [0, 6] } }]);
  const y = say2("let him use instagram only on saturday nights");
  assert.equal(y.actions[0].mode, "block");
  assert.deepEqual(y.actions[1].plan.days, [6]);
});

test("one night, modes and plain questions: nothing is changed for longer or wider than asked", async () => {
  const { assistantReply } = await import("../src/assistant.js");
  const apps = [{ p: "com.snapchat.android", l: "Snapchat" }, { p: "com.zhiliaoapp.musically", l: "TikTok" }, { p: "com.spotify.music", l: "Spotify" }, { p: "com.google.android.youtube", l: "YouTube" }];
  const config = { apps: { "com.zhiliaoapp.musically": { mode: "soft" } }, screenTime: { bedtime: { days: [0, 1, 2, 3, 4], from: "22:00", to: "07:00" } } };
  const at = (when, text) => assistantReply(text, { apps, plans: [], config, now: new Date(2026, 11, 23, ...when).getTime() });
  const one = at([15, 0], "no bedtime tonight").actions;
  assert.equal(one.length, 1);
  assert.deepEqual([one[0].plan.type, one[0].plan.at, one[0].plan.minutes, one[0].plan.date], ["addTime", "22:00", 540, "2026-12-23"], "bedtime itself stays");
  assert.equal(at([22, 30], "he can stay up till midnight tonight").actions[0].plan.minutes, 90);
  const two = at([15, 0], "move bedtime to 9 on school nights and 11 on weekends").actions;
  assert.equal(two[0].schedule.from, "21:00");
  assert.deepEqual([two[0].schedule.more[0].from, two[0].schedule.more[0].days], ["23:00", [5, 6]], "Friday and Saturday have their own hours");
  const keep = at([15, 0], "keep our youtube open in school mode");
  assert.deepEqual(keep.actions, [], "asked first, and never opens all of YouTube");
  assert.deepEqual(keep.ask.options[0].reply.actions[0].patch.modes[0].allowApps, ["com.familymdm.agent.youtube"]);
  const away = at([15, 0], "take away snapchat until friday").actions;
  assert.equal(away[0].type, "plan");
  assert.ok(away[0].plan.seconds > 0, "it ends by itself");
  assert.deepEqual(at([15, 0], "stop him from factory resetting it").actions[0].patch, { "restrictions/factoryResetDisabled": true });
  assert.match(at([15, 0], "what's blocked right now").say, /TikTok/, "an app behind our block page counts as blocked");
  assert.match(at([15, 0], "allow the channel mark rober").say, /mark rober/);
});

test("a typo in the time never makes it for good, and days end on their last day", async () => {
  const { assistantReply } = await import("../src/assistant.js");
  const { normalizePlans, applySettingPlans } = await import("../src/policy.js");
  const now = new Date(2026, 11, 23, 15, 0).getTime();
  const say = (text) => assistantReply(text, { apps: [{ p: "com.snapchat.android", l: "Snapchat" }, { p: "com.android.chrome", l: "Chrome" }], plans: [], config: {}, now });
  const minutes = (text) => Math.round((say(text).actions[0].until - now) / 60000);
  assert.equal(minutes("allow snapchat for 45 mni"), 45);
  assert.equal(minutes("allow snapchat for an huor"), 60);
  assert.equal(minutes("allow snapchat for 2 months"), 60 * 1440);
  assert.equal(say("pls bock acccess to chrome").actions[0].mode, "block", "never the opposite");
  const tz = -new Date(now).getTimezoneOffset();
  const shutOn = (text, ...day) => !!applySettingPlans({ apps: {}, plans: normalizePlans([say(text).actions[0].plan]) }, new Date(...day).getTime(), tz).config.apps["com.snapchat.android"];
  assert.deepEqual([shutOn("block snapchat for 6 days", 2026, 11, 23, 15, 1), shutOn("block snapchat for 6 days", 2026, 11, 29, 20), shutOn("block snapchat for 6 days", 2026, 11, 30, 9)], [true, true, false]);
  assert.deepEqual([shutOn("no snapchat until december 25", 2026, 11, 24, 20), shutOn("no snapchat until december 25", 2026, 11, 25, 9)], [true, false]);
});

test("plain questions are answered as asked, and an answer to a new app never changes a setting", async () => {
  const { assistantReply } = await import("../src/assistant.js");
  const say = (text, config, more) => assistantReply(text, { apps: [{ p: "com.new.game", l: "New Game" }], plans: [], config: config || {}, now: Date.now(), ...(more || {}) });
  assert.match(say("is porn blocked").say, /^Yes/);
  assert.match(say("is porn blocked", { networkFilterOff: true }).say, /^No/);
  assert.match(say("is porn blocked", { adultListOff: true }).say, /off/);
  assert.deepEqual(say("approve the new app").actions, []);
  assert.deepEqual(say("approve the new app", {}, { waiting: [{ p: "com.new.game", l: "New Game" }] }).actions, [{ type: "app", pkg: "com.new.game", label: "New Game", mode: "allow" }]);
  assert.deepEqual(say("block unknown numbers").actions[0].patch, { callsIn: "contacts" });
  assert.deepEqual(say("block unknown numbers", { callsIn: "list" }).actions, [], "never looser than it is");
  assert.deepEqual(say("only let him go on 5 websites").actions, []);
  assert.deepEqual(say("change the lock screen pin to 4321").actions, []);
});

test("screen time by the calendar: yesterday is yesterday, and a week is compared with the one before", async () => {
  const { assistantReply } = await import("../src/assistant.js");
  const now = new Date(2026, 11, 23, 15, 0).getTime(), usage = {};
  const key = (n) => { const d = new Date(2026, 11, 23 - n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  usage[key(0)] = { total: 30, apps: [{ p: "com.a", l: "Alpha", m: 30 }] };
  for (let n = 2; n <= 13; n++) usage[key(n)] = { total: n <= 8 ? 120 : 60, apps: [{ p: "com.a", l: "Alpha", m: 50 }] }; // nothing for yesterday
  const say = (text, u = usage) => assistantReply(text, { apps: [{ p: "com.a", l: "Alpha" }], plans: [], config: {}, now, phone: { usage: u } }).say;
  assert.match(say("how much was he on it today"), /30 min/);
  assert.match(say("how much was he on it yesterday"), /hasn’t sent.*yesterday.*December 21/s);
  assert.match(say("how many hours a week is he on"), /2 h a day on average.*1 h more a day than the week before/s);
  assert.match(say("how much alpha this week"), /Alpha: 50 min a day/);
  assert.match(say("how much was he on this week", {}), /don’t have a full day/);
  const at = { [key(0)]: { total: 63, apps: [{ p: "com.a", l: "Alpha", m: 63, w: [[600, 25], [912, 38]] }] }, [key(1)]: { total: 10, apps: [{ p: "com.a", l: "Alpha", m: 10 }] } };
  assert.match(say("when did he use alpha today", at), /Alpha, 1 h 3 min today:.*10(:00)? AM, for 25 min.*3:12 PM, for 38 min/s);
  assert.match(say("what time was he on alpha", at), /for 38 min/);
  assert.match(say("when was alpha used yesterday", at), /10 min yesterday.*exact times/);
  const w = assistantReply("give him 2 hours a week", { apps: [], plans: [], config: {}, now });
  assert.deepEqual(w.actions, []); assert.match(w.say, /counted by the day/);
});
test("pictures that go away: swimwear, short clothing, any person", () => {
  assert.deepEqual(patch(say("no pictures with swimwear")), { pictureGuard: "nudity", pictureRemove: "swim" });
  assert.deepEqual(patch(say("remove pictures of people in bathing suits", { ...base, pictureGuard: "skin" })), { pictureRemove: "swim" }, "covering skin stays on");
  assert.deepEqual(patch(say("hide immodest pictures")), { pictureGuard: "nudity", pictureRemove: "short" });
  assert.deepEqual(patch(say("i dont want pictures of people on websites")), { pictureGuard: "nudity", pictureRemove: "people" });
  const on = say("hide pictures with bikinis", { ...base, pictureGuard: "nudity", pictureRemove: "short" });
  assert.deepEqual(on.actions, []);
  assert.match(on.say, /already on/);
  assert.deepEqual(patch(say("hide pictures with short skirts", { ...base, pictureGuard: "nudity", pictureRemove: "women" })), { pictureRemove: "short" }, "women does not hold short clothing");
  assert.deepEqual(patch(say("no pictures of men and women")), { pictureGuard: "nudity", pictureRemove: "people" });
});
test("a no in front of let or allow is a no: WhatsApp pictures, Status and Channels", () => {
  for (const t of ["dont let him send pictures on whatsapp", "do not let him send photos on whatsapp", "never let her send videos on whatsapp", "no pictures on whatsapp"]) assert.deepEqual(patch(say(t)), { waTextOnly: true }, t);
  assert.deepEqual(patch(say("can you not let him watch status on whatsapp")), { blockWaStatus: true });
  assert.deepEqual(patch(say("dont let her see statuses on whatsapp")), { blockWaStatus: true });
  assert.deepEqual(patch(say("never let him use whatsapp channels")), { blockWaChannels: true });
  assert.deepEqual(patch(say("let him send pictures on whatsapp")), { waTextOnly: false });
});
