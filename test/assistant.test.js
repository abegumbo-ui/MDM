import test from "node:test";
import assert from "node:assert/strict";
import { assistantReply, ASSISTANT_JS } from "../src/assistant.js";
import { normalizePlans } from "../src/policy.js";

// Thursday 2026-12-17, 10:00 local.
const NOW = new Date(2026, 11, 17, 10, 0, 0).getTime();
const apps = [{ p: "com.whatsapp", l: "WhatsApp" }, { p: "com.zhiliaoapp.musically", l: "TikTok" }, { p: "com.waze", l: "Waze" }];
const say = (text, extra) => assistantReply(text, { apps, now: NOW, ...(extra || {}) });

test("open the Play Store to the second", () => {
  const r = say("Open the Play Store for 10 minutes and 30 seconds");
  assert.deepEqual(r.actions, [{ type: "command", cmd: "openStore", args: { minutes: 11, seconds: 630 } }]);
  assert.match(r.say, /10 minutes and 30 seconds/);
});

test("plain minutes and number words", () => {
  assert.deepEqual(say("open playstore for ten minutes").actions[0].args, { minutes: 10 });
  assert.deepEqual(say("open google play for half an hour").actions[0].args, { minutes: 30 });
  assert.deepEqual(say("open the store for an hour and a half").actions[0].args, { minutes: 90 });
  assert.deepEqual(say("open the play store until I close it").actions[0].args, { minutes: 0 });
});

test("no duration -> asks how long", () => {
  const r = say("open the play store");
  assert.equal(r.actions.length, 0);
  assert.equal(r.ask.question, "For how long?");
  assert.deepEqual(say(r.ask.options[2].text).actions[0].args, { minutes: 60 });
});

test("every Thursday at 2 PM -> a plan the phone runs", () => {
  const r = say("Open the Play Store every Thursday at 2:00 p.m. for 1 hour");
  assert.equal(r.actions[0].type, "plan");
  const p = r.actions[0].plan;
  assert.deepEqual(p.days, [4]);
  assert.equal(p.at, "14:00");
  assert.equal(p.type, "openStore");
  assert.equal(p.seconds, 3600);
  assert.match(r.say, /every Thursday at 2:00 PM/);
  assert.equal(normalizePlans([p]).length, 1);
});

test("'it' means the last thing talked about", () => {
  const first = say("open the play store for 5 minutes");
  const r = say("Open it every Thursday at 2:00 p.m. for 30 minutes", { last: first.last });
  assert.equal(r.actions[0].plan.type, "openStore");
});

test("time without am/pm -> asks", () => {
  const r = say("open the play store every thursday at 2 for an hour");
  assert.equal(r.ask.question, "In the morning or the afternoon?");
  const pm = say(r.ask.options[1].text);
  assert.equal(pm.actions[0].plan.at, "14:00");
});

test("typo PGAY -> asks 'Did you mean'", () => {
  const r = say("open the pgay for 10 minutes");
  assert.match(r.ask.question, /Did you mean/);
  assert.match(r.ask.question, /play/i);
  const yes = say(r.ask.options[0].text);
  assert.equal(yes.actions[0].cmd, "openStore");
});

test("typo in a long word is fixed without asking", () => {
  const r = say("open the playstroe for 10 minutes");
  assert.equal(r.actions[0].cmd, "openStore");
});

test("apps: allow for a while, block", () => {
  const a = say("allow whatsapp for 30 minutes");
  assert.equal(a.actions[0].type, "app");
  assert.equal(a.actions[0].pkg, "com.whatsapp");
  assert.ok(a.actions[0].until > Date.now());
  const b = say("block tiktok");
  assert.deepEqual([b.actions[0].pkg, b.actions[0].mode], ["com.zhiliaoapp.musically", "block"]);
  const c = say("let him use waze every weekday at 8 am for 1 hour");
  assert.equal(c.actions[0].plan.type, "allowApp");
  assert.deepEqual(c.actions[0].plan.days, [1, 2, 3, 4, 5]);
});

test("one time: tomorrow, a day name", () => {
  const r = say("lock the phone tomorrow at 9 pm for 8 hours");
  assert.equal(r.actions[0].plan.date, "2026-12-18");
  assert.equal(r.actions[0].plan.at, "21:00");
  const s = say("open the play store on monday at 3 pm for 20 minutes");
  assert.equal(s.actions[0].plan.date, "2026-12-21");
});

test("extra time, internet, restrictions", () => {
  assert.deepEqual(say("give him 20 minutes extra").actions[0], { type: "command", cmd: "addTime", args: { minutes: 20 } });
  const i = say("no internet for 2 hours").actions[0];
  assert.equal(i.type, "config");
  assert.ok(i.patch.internetOffUntil > Date.now());
  assert.deepEqual(say("turn the internet back on").actions[0].patch, { internetOffUntil: 0 });
  assert.ok(say("turn off restrictions for 30 minutes").actions[0].patch.restrictionsOffUntil > 0);
});

test("plans: list and cancel", () => {
  const plans = [{ id: "a1", on: true, days: [4], at: "14:00", type: "openStore", label: "Open the Play Store, every Thursday" }, { id: "b2", on: true, days: [1], at: "08:00", type: "lock", label: "Lock" }];
  assert.match(say("what's planned?", { plans }).say, /every Thursday/);
  const c = say("cancel the thursday plan", { plans });
  assert.deepEqual(c.actions[0], { type: "removePlans", ids: ["a1"] });
});

test("never wipes", () => {
  assert.equal(say("wipe the phone").actions.length, 0);
});

test("settings: explains, or asks 'Did you mean'", () => {
  const findSettings = (q) => (/safe ?search/i.test(q) ? [{ t: "SafeSearch", g: "browser", s: "level", d: "Keeps adult results out of searches.", where: "Browser", sc: 1 }] : /ad/.test(q) ? [{ t: "Block ads", g: "browser", s: "x", sc: 0.7 }, { t: "Adult sites", g: "browser", s: "y", sc: 0.68 }] : []);
  const r = say("what does safesearch mean", { findSettings });
  assert.match(r.say, /SafeSearch/);
  assert.deepEqual(r.ask.options[0].go, { g: "browser", s: "level", t: "SafeSearch" });
  const u = say("adz thing", { findSettings });
  assert.match(u.ask.question, /Did you mean one of these settings/);
  assert.equal(u.ask.options.length, 2);
});

test("questions about how things are now, and websites", () => {
  const status = (q) => (q.kind === "app" ? q.label + " is blocked." : q.kind === "store" ? "The Play Store is closed." : q.kind === "site" ? q.host + " is allowed." : q.kind === "internet" ? "The internet is on." : null);
  assert.equal(say("is whatsapp blocked?", { status }).say, "WhatsApp is blocked.");
  assert.equal(say("is the play store open", { status }).say, "The Play Store is closed.");
  assert.equal(say("is reddit.com allowed?", { status }).say, "reddit.com is allowed.");
  assert.equal(say("is the internet off?", { status }).say, "The internet is on.");
  const a = say("allow www.reddit.com for 30 minutes").actions[0];
  assert.deepEqual([a.type, a.host, a.mode], ["site", "reddit.com", "allow"]);
  assert.ok(a.until > Date.now());
  assert.deepEqual(say("block example.org").actions[0], { type: "site", host: "example.org", mode: "block" });
});

test("knows what Android Auto needs, and sets it up the safe way", () => {
  const q = say("what's essential for android auto?");
  assert.match(q.say, /Google app/);
  assert.match(q.say, /looks broken/);
  const yes = say(q.ask.options[0].text);
  const google = yes.actions.filter((a) => a.pkg === "com.google.android.googlequicksearchbox");
  assert.deepEqual(google.map((a) => a.mode || a.type), ["broken", "noInternet"]);
  assert.ok(yes.actions.some((a) => a.pkg === "com.waze" && a.mode === "allow"));
  assert.equal(say("keep whatsapp blocked").actions[0].mode, "block");
});

test("memory: what did I want for an app", () => {
  const history = [{ at: NOW - 86400000, me: true, text: "allow whatsapp for 30 minutes" }, { at: NOW - 86400000, me: false, text: "Allowed WhatsApp for 30 minutes." }, { at: NOW - 3600000, me: true, text: "block tiktok" }];
  const status = (q) => q.label + " is allowed.";
  const r = say("do you remember what I wanted for whatsapp?", { history, status });
  assert.match(r.say, /allow whatsapp for 30 minutes/);
  assert.doesNotMatch(r.say, /tiktok/);
  assert.match(r.say, /Right now: WhatsApp is allowed/);
  assert.match(say("what did I set for waze", { history }).say, /haven’t asked me about Waze/);
});

test("weeks ahead: on and off every 30 minutes, from-to hours, until a date", () => {
  const r = say("for the next week turn youtube... no: allow waze on and off every 30 minutes from 9 am to 9 pm for a week");
  const p = r.actions[0].plan;
  assert.equal(p.type, "allowApp");
  assert.equal(p.every, 60);
  assert.equal(p.seconds, 1800);
  assert.equal(p.at, "09:00");
  assert.equal(p.until, "21:00");
  assert.equal(p.from, "2026-12-17");
  assert.equal(p.to, "2026-12-23");
  assert.equal(normalizePlans([p])[0].every, 60);
  const s = say("open the play store every day at 4 pm for 20 minutes until january 5");
  assert.equal(s.actions[0].plan.to, "2027-01-05");
  assert.match(s.say, /until/);
  const t = say("allow waze every 2 hours for 15 minutes for a month");
  assert.equal(t.actions[0].plan.every, 120);
});

test("requests: look at the last one, say yes for 30 minutes", () => {
  const requests = [
    { kind: "site", host: "reddit.com", url: "https://reddit.com/", key: "s:1", at: NOW - 7200000 },
    { kind: "app", pkg: "com.whatsapp", label: "WhatsApp", key: "a:2", rkey: "2", at: NOW - 600000, minutes: 60 },
  ];
  const status = (q) => (q.kind === "app" ? q.label + " is blocked." : q.host + " is on your blocked list.");
  const r = say("look at the last request", { requests, status });
  assert.match(r.say, /WhatsApp/);
  assert.match(r.say, /Right now: WhatsApp is blocked/);
  const y = say(r.ask.options[0].text, { requests, status, last: r.last });
  assert.deepEqual([y.actions[0].type, y.actions[0].answer, y.actions[0].secs, y.actions[0].req.pkg], ["answerRequest", "yes", 1800, "com.whatsapp"]);
  assert.match(y.say, /blocked again by itself/);
  const s = say("go look at the last approval for reddit.com and just say yes for 30 minutes then put it back on the block list", { requests, status });
  assert.equal(s.actions[0].req.host, "reddit.com");
  assert.equal(s.actions[0].secs, 1800);
  assert.equal(say("deny the whatsapp request", { requests }).actions[0].answer, "no");
  assert.match(say("any requests?", { requests: [] }).say, /No requests/);
});

test("the browser copy is the same function and parses", () => {
  const fn = new Function(ASSISTANT_JS + "; return assistantReply;")();
  assert.equal(fn("open the play store for 15 minutes", { now: NOW }).actions[0].cmd, "openStore");
});
