import test from "node:test";
import assert from "node:assert/strict";
import { buildAgentPolicy, groupOf, groupUntil, hasTimeRules, normalizeConfig, summarizeConfigChange } from "../src/policy.js";
import { kindOf } from "../src/plans.js";
import { quickAnswer } from "../src/push-answer.js";
import { assistantReply } from "../src/assistant.js";

const IG = "com.instagram.android", FB = "com.facebook.katana", CH = "com.android.chrome", tz = -300;
const at = (h, m = 0) => Date.UTC(2026, 11, 30, h + 5, m); // that time on the phone's clock (5 hours behind UTC)
const G = { id: "g1", name: "Night", apps: [IG, FB], from: "00:45", to: "07:00", ask: 15, auto: false };
const cfg = (more = {}, over = {}) => normalizeConfig({ appHours: [{ ...G, ...over }], ...more });
const build = (c, now) => buildAgentPolicy(c, [IG, FB, CH], { now, tz, kinds: { [IG]: "social", [FB]: "social", [CH]: "browsers" } });
const EVERY = [0, 1, 2, 3, 4, 5, 6];

test("a group of apps closes and opens together, and only those apps", () => {
  const c = cfg(), p = build(c, at(22));
  assert.deepEqual(p.schedules, { [IG]: { days: EVERY, from: "07:00", to: "00:45" }, [FB]: { days: EVERY, from: "07:00", to: "00:45" } });
  assert.deepEqual(p.askMinutes, { [IG]: 15, [FB]: 15 });
  assert.ok(hasTimeRules(c) && p.restrictions.includes("no_config_date_time"));
  assert.ok(summarizeConfigChange(normalizeConfig({}), c).some((l) => l.includes("App groups: Night (2 apps) closed 12:45 AM to 7:00 AM")));
});

test("the group goes before the kinds closed at night, an app's own hours before the group", () => {
  const own = { days: [1], from: "10:00", to: "11:00" };
  const p = build(cfg({ screenTime: { kindHours: { kinds: ["social", "browsers"], from: "23:00", to: "06:00" } }, apps: { [FB]: { mode: "allow", schedule: own } } }), at(22));
  assert.deepEqual(p.schedules, { [IG]: { days: EVERY, from: "07:00", to: "00:45" }, [FB]: own, [CH]: { days: EVERY, from: "06:00", to: "23:00" } });
});

test("more minutes tonight move the moment it closes, for the whole group", () => {
  const c = cfg(), now = at(1, 20);
  assert.equal(groupUntil(c, "g1", 15, now, tz), at(1, 35), "closed: from now");
  assert.equal(groupUntil(c, "g1", 15, at(0, 30), tz), at(1), "still open: after its own closing time");
  const more = normalizeConfig({ ...c, appHoursMore: { g1: Date.now() + 60000 } });
  assert.ok(more.appHoursMore.g1, "kept in the settings");
  c.appHoursMore = { g1: at(1, 35) };
  assert.equal(build(c, now).schedules[IG].to, "01:35");
  assert.equal(build(c, at(1, 36)).schedules[IG].to, "00:45", "over: the usual hours again");
  c.appHoursMore = { g1: at(7, 10) };
  assert.equal(build(c, at(6, 55)).schedules[IG], undefined, "past the morning: simply open");
});

test("who is asked, and once a night", () => {
  const c = cfg({}, { auto: true });
  assert.equal(groupOf(c, IG, at(12), tz), null, "open: nothing to ask for");
  assert.equal(groupOf(c, CH, at(2), tz), null);
  assert.equal(groupOf(c, IG, at(2), tz).given, false);
  c.appHoursMore = { g1: at(1) };
  assert.equal(groupOf(c, IG, at(2), tz).given, true, "had its minutes tonight");
  assert.equal(groupOf(c, IG, at(26), tz).given, false, "the next night it can again");
  assert.deepEqual(build(cfg({}, { ask: 0 }), at(2)).askOff.apps, [IG, FB]);
  assert.deepEqual([quickAnswer("app", { kind: "app", pkg: IG, group: "g1", groupName: "Night", minutes: 15 }).yes, quickAnswer("app", { kind: "app", pkg: IG, group: "g1", minutes: 15 }).group], ["Give 15 min", "g1"]);
});

test("nonsense is no group, and an app is in one group only", () => {
  assert.deepEqual(normalizeConfig({ appHours: [null, { ...G, from: "9" }, { ...G, to: "00:45" }, { ...G, apps: [] }, { ...G, id: "../" }] }).appHours, []);
  assert.deepEqual(normalizeConfig({ appHours: [G, { ...G, id: "g2", name: "B", apps: [IG, CH] }] }).appHours[1].apps, [CH]);
});

test("an app allowed for a while opens at night too, also when its kind is closed then", () => {
  const p = build(normalizeConfig({ screenTime: { kindHours: { kinds: ["social"], from: "01:00", to: "07:00" } }, apps: { [IG]: { mode: "allow", until: at(2, 30) } } }), at(2));
  assert.equal(p.schedules[IG], undefined);
  assert.ok(p.schedules[FB]);
});

test("gambling is a kind of its own, and closed with the games as before", () => {
  const k = (p, l, play) => kindOf({ p, l, k: play });
  assert.deepEqual([k("a.b", "Lucky Spins", "GAME_CASINO"), k("com.fanduel.sportsbook", "FanDuel", "SPORTS"), k("a.c", "Mega Slots", "GAME_CASUAL"), k("a.d", "Texas Poker", "")], ["gambling", "gambling", "gambling", "gambling"]);
  assert.deepEqual([k("a.e", "Solitaire", "GAME_CARD"), k("a.f", "Time Slots", "PRODUCTIVITY"), k("a.g", "ESPN", "SPORTS")], ["games", "work", "life"]);
  const hidden = (shut) => buildAgentPolicy(normalizeConfig({ blockAppGroups: shut }), ["a.b", "a.e"], { categories: { "a.b": 0, "a.e": 0 }, kinds: { "a.b": "gambling", "a.e": "games" } }).hide;
  assert.deepEqual([hidden(["games"]), hidden(["gambling"]), hidden([])], [["a.b", "a.e"], ["a.b"], []]);
});

test("Abe: what is on the phone, and a group in one go", () => {
  const apps = [{ p: IG, l: "Instagram", kind: "social" }, { p: "yt", l: "YouTube", kind: "video", s: true }, { p: "g.g", l: "Subway Surf", kind: "games" }, { p: "d.d", l: "Phone", kind: "basic", s: true }], kindNames = [["social", "Social media"], ["video", "Video and TV"], ["games", "Games"], ["gambling", "Gambling and casino"]];
  const say = (t, more) => assistantReply(t, { apps, kindNames, config: { appHours: [] }, now: at(12), history: [], ...more });
  assert.equal(say("what gemes does he ave on the device").say, "Games (1): Subway Surf.");
  assert.ok(say("is youtube social media").say.includes("under Video and TV, not Social media"));
  assert.ok(say("list me all the apps on the phone").say.startsWith("3 apps on this phone:"));
  const ask = say("make a group that should go off from 12:45 a.m. to 7:00 a.m., and he is allowed to ask for 15 minutes more every night").ask;
  const g = say(ask.multi.text.replace("{list}", IG + "|yt")).actions[0].patch.appHours[0];
  assert.deepEqual([g.apps, g.from, g.to, g.ask, g.auto], [[IG, "yt"], "00:45", "07:00", 15, false]);
  assert.deepEqual(say("make a group with instagram on his phone from 1 am to 6 am").actions[0].patch.appHours[0].apps, [IG], "not the app called Phone");
  const when = say("make a group called Night with Instagram and YouTube");
  const later = say("12:45 am to 7 am", { history: [{ ask: when.ask }] }).actions[0].patch.appHours[0];
  assert.deepEqual([later.name, later.apps.length, later.from, later.to], ["Night", 2, "00:45", "07:00"]);
  assert.deepEqual(say("block gambling", { config: { browserFilter: "custom", filterKinds: ["adult"] } }).actions[0].patch, { blockAppGroups: ["gambling"], filterKinds: ["adult", "gambling"] });
});
