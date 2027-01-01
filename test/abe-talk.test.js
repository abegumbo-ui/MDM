// Abe in a conversation: each message leans on the ones before it. Runs the replies the way the dashboard does, undo included.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assistantReply } from "../src/assistant.js";
import { SETTINGS_INDEX, SETTINGS_SWITCHES, SETTINGS_CHOICES } from "../src/search-index.js";
import { ABE_MODEL } from "../src/abe-model.js";

const catalog = { index: SETTINGS_INDEX, switches: SETTINGS_SWITCHES, choices: SETTINGS_CHOICES, model: ABE_MODEL }; // as on the dashboard

const NOW = new Date(2026, 11, 23, 15, 0).getTime();
const APPS = [["com.whatsapp", "WhatsApp"], ["com.zhiliaoapp.musically", "TikTok"], ["com.instagram.android", "Instagram"], ["com.snapchat.android", "Snapchat"], ["com.google.android.youtube", "YouTube"], ["com.roblox.client", "Roblox"]].map(([p, l]) => ({ p, l }));

function talk(...lines) {
  let last = null, r = null; const history = [], snaps = [], s = { config: { apps: {}, screenTime: {} }, plans: [] };
  for (const text of lines) {
    r = assistantReply(text, { apps: APPS, plans: s.plans, last, history: history.slice(), now: NOW, config: s.config, requests: [], waiting: [], phone: { usage: { "2026-12-23": { total: 200, apps: [{ p: "com.google.android.youtube", l: "YouTube", m: 130 }] } } }, deviceName: "Dovid", catalog });
    if (r.undoLast && snaps.length) Object.assign(s, JSON.parse(snaps.pop()));
    if ((r.actions || []).length) snaps.push(JSON.stringify(s));
    for (const a of r.actions || []) {
      if (a.type === "app") s.config.apps[a.pkg] = { mode: a.mode, ...(a.until ? { until: a.until } : {}) };
      if (a.type === "plan") s.plans.push(a.plan);
      if (a.type === "bedtime") s.config.screenTime.bedtime = a.schedule;
      if (a.type === "appLimit") (s.config.screenTime.appLimits ||= {})[a.pkg] = a.minutes;
    }
    if (r.last) last = r.last;
    history.push({ me: 1, text }, { text: r.say || "", ask: r.ask || null, asked: r.asked || text, list: r.list, acts: (r.actions || []).map((a) => a.type) });
  }
  return { ...s, r };
}
const mode = (t, p) => (t.config.apps[p] || {}).mode;

test("a correction replaces the last request, piece by piece", () => {
  const t = talk("block tiktok", "actually only on weekdays", "from 3 to 6", "and instagram too");
  assert.equal(mode(t, "com.zhiliaoapp.musically"), undefined, "not blocked for good any more");
  assert.deepEqual(t.plans.map((p) => [Object.keys(p.set.apps)[0], p.at, p.seconds, p.days.join()]), [["com.zhiliaoapp.musically", "15:00", 10800, "1,2,3,4,5"], ["com.instagram.android", "15:00", 10800, "1,2,3,4,5"]]);
});

test("a shorter time never becomes no limit", () => {
  const t = talk("block youtube", "unblock it", "but only for 20 minutes");
  assert.equal(t.config.apps["com.google.android.youtube"].until, NOW + 20 * 60000);
  assert.equal(talk("open snapchat for 30 minutes", "make it an hour").config.apps["com.snapchat.android"].until, NOW + 60 * 60000);
  assert.equal(talk("give him 30 minutes", "no i meant 15").r.actions[0].args.minutes, 15);
});

test("too much, then a number", () => {
  const t = talk("how long was he on youtube today", "thats too much", "make it an hour", "no 45 minutes");
  assert.equal(t.config.screenTime.appLimits["com.google.android.youtube"], 45);
});

test("it, the third one, the last one, except", () => {
  assert.equal(mode(talk("is discord safe", "block it"), "com.discord"), "block");
  const t = talk("what apps does he have", "block the third one", "and the last one");
  assert.deepEqual(Object.keys(t.config.apps).sort(), ["com.google.android.youtube", "com.snapchat.android"], "alphabetical list: Instagram, Roblox, Snapchat, TikTok, WhatsApp, YouTube");
});

test("bedtime in three messages, then taken off again", () => {
  assert.deepEqual(talk("set bedtime 9 to 7", "only on school nights").config.screenTime.bedtime.days, [0, 1, 2, 3, 4]);
  assert.equal(talk("set bedtime 9 to 7", "never mind take it off").config.screenTime.bedtime, undefined);
});

test("small talk in between does not lose the thread", () => {
  assert.equal(mode(talk("block snapchat", "ok", "and roblox"), "com.roblox.client"), "block");
});

test("undo puts back only what the change touched", () => {
  const src = readFileSync(new URL("../src/ui-assistant.js", import.meta.url), "utf8"), i = src.indexOf("function abeRevert"), revert = new Function(src.slice(i, src.indexOf("async function runAssistant")) + ";return abeRevert")();
  const before = { apps: { a: { mode: "allow" } }, safeSearch: true, sites: { x: 1 } }, after = { apps: { a: { mode: "block" }, b: { mode: "block" } }, safeSearch: true, sites: { x: 1 }, blockAds: true };
  const now = { apps: { a: { mode: "block" }, b: { mode: "block" }, c: { mode: "block" } }, safeSearch: false, sites: { x: 1, y: 2 }, blockAds: true };
  revert(now, before, after);
  assert.deepEqual(now, { apps: { a: { mode: "allow" }, c: { mode: "block" } }, safeSearch: false, sites: { x: 1, y: 2 } });
});

test("a clock time is a clock time, tonight or every night, one digit or two", () => {
  assert.deepEqual(talk("lock his phone at 10").r.actions, [], "asks morning or evening; never locks at once");
  const t = talk("lock his phone at 9", "every night", "no make it 10", "except friday");
  assert.deepEqual(t.plans.map((p) => [p.type, p.at, p.days.join("")]), [["lock", "22:00", "012346"]]);
  assert.equal(t.config.quietMode, undefined, "Shabbos mode is left alone");
  assert.deepEqual(talk("bedtime at 10 pm except friday").config.screenTime.bedtime, { days: [0, 1, 2, 3, 4, 6], from: "22:00", to: "07:00" });
});

test("only our YouTube, that one, off early, more on weekends", () => {
  assert.equal(mode(talk("allow youtube", "actually allow it but only our youtube"), "com.google.android.youtube"), "block");
  assert.equal(talk("which app does he use the most", "limit that one to 30 minutes").config.screenTime.appLimits["com.google.android.youtube"], 30);
  assert.equal(talk("ground him", "until sunday", "ok let him off early").r.actions.length > 0, true);
  assert.deepEqual(talk("limit youtube to 2 hours on weekends").r.actions[0].patch["screenTime/appDayLimits/com.google.android.youtube"], [120, null, null, null, null, null, 120]);
  const both = talk("block reddit").r.actions.map((a) => a.type);
  assert.deepEqual(both, ["app", "site"], "the app and its website");
});

test("a third dozen: asking is never allowing, and adding a day keeps the first", () => {
  assert.deepEqual(talk("give me the schedule for tiktok").r.actions, []);
  assert.match(talk("whats his limit").r.say, /no daily limit/);
  assert.deepEqual(talk("allow instagram on saturday", "and sunday").plans.map((p) => p.date), ["2026-12-26", "2026-12-27"]);
  const limits = talk("snapchat 30 min a day", "tiktok same", "youtube double").config.screenTime.appLimits;
  assert.deepEqual(limits, { "com.snapchat.android": 30, "com.zhiliaoapp.musically": 30, "com.google.android.youtube": 60 });
  assert.equal(talk("open snapchat for 20 minutes", "20 more").config.apps["com.snapchat.android"].until, NOW + 40 * 60000);
  const today = talk("whats his limit", "raise it to 3 hours", "only today").r;
  assert.deepEqual([today.actions, today.undoLast], [[], true], "not a limit for every day");
  const bed = talk("set bedtime 10 to 7", "make it 11 on fridays", "and wake up at 8").config.screenTime.bedtime;
  assert.deepEqual(bed, { days: [0, 1, 2, 3, 4, 6], from: "22:00", to: "08:00", more: [{ days: [5], from: "23:00", to: "08:00" }] });
  const till = talk("block roblox", "until tomorrow").r;
  assert.ok(till.undoLast && till.actions[0].patch["appPauses/com.roblox.client"].until > NOW, "closed now, and it ends by itself");
});
