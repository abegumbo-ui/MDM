import test from "node:test";
import assert from "node:assert/strict";
import { buildAgentPolicy, groupOf, groupUntil, hasTimeRules, normalizeConfig, summarizeConfigChange } from "../src/policy.js";
import { kindOf } from "../src/plans.js";
import { quickAnswer } from "../src/push-answer.js";
import { assistantReply } from "../src/assistant.js";
import { abeGroups } from "../src/abe-groups.js";
import { apps as WAYS_APPS, kindNames as WAYS_KINDS, count, sentence, wrong } from "./abe-ways.js";

const IG = "com.instagram.android", FB = "com.facebook.katana", CH = "com.android.chrome", tz = -300;
const DAY0 = new Date(Date.now() + 86400000); // tomorrow: what is over is dropped from the settings, whatever the year
const at = (h, m = 0) => Date.UTC(DAY0.getUTCFullYear(), DAY0.getUTCMonth(), DAY0.getUTCDate(), h + 5, m); // that time on the phone's clock (5 hours behind UTC)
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
  assert.equal(say("what gemes does he ave on the device").say, "Games (1):\n1. Subway Surf");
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

test("open till a set time: asked only until then, and open exactly until then", () => {
  const c = cfg({}, { askTo: "01:00" }), g = c.appHours[0];
  assert.deepEqual([g.ask, g.askTo], [15, "01:00"]);
  assert.equal(cfg({}, { askTo: "00:30" }).appHours[0].askTo, undefined, "before it closes: not a time to ask");
  assert.equal(groupUntil(c, "g1", 15, at(0, 50), tz), at(1), "not 15 minutes from now: till 1:00");
  assert.equal(groupUntil(c, "g1", 30, at(0, 50), tz), at(1, 20), "the parent can still give more");
  assert.equal(groupUntil(c, "g1", 15, at(2), tz), at(2, 15), "after 1:00 the parent's own press still gives minutes");
  assert.equal(groupOf(c, IG, at(0, 50), tz).askEnd, at(1));
  assert.deepEqual(build(c, at(0, 50)).groupHours, { [IG]: { from: "00:45", to: "01:00" }, [FB]: { from: "00:45", to: "01:00" } });
  assert.deepEqual(build(cfg(), at(0, 50)).groupHours[IG], {});
  assert.equal(quickAnswer("app", { kind: "app", pkg: IG, group: "g1", minutes: 15, askTo: "01:00" }).yes, "Open till 1:00 AM");
});

test("an app that is not on the phone yet joins its group when it is installed", () => {
  const c = cfg({}, { later: ["Roblox", "Call of Duty"] }), of = (labels, system = []) => Object.keys(buildAgentPolicy(c, Object.keys(labels), { now: at(22), tz, labels, system }).schedules).sort();
  assert.deepEqual(of({}), [FB, IG].sort());
  assert.deepEqual(of({ "r.b": "Roblox", "c.d": "Call of Duty: Mobile", "x.y": "Robloxia" }), [FB, IG, "r.b", "c.d"].sort());
  assert.equal(groupOf(c, "r.b", at(2), tz, "Roblox").id, "g1");
  assert.equal(normalizeConfig({ appHours: [{ ...G, apps: [], later: ["Roblox"] }] }).appHours.length, 1, "only names is a group too");
});

test("Abe keeps the thread, with everything said the messy way", () => {
  const A = (p, l, kind, s) => ({ p, l, kind, s });
  const apps = [A(IG, "Instagram", "social"), A(FB, "Facebook", "social"), A("yt", "YouTube", "video", true), A(CH, "Chrome", "browsers", true), A("g.a", "Angry Birds", "games"), A("g.b", "Chess", "games"), A("g.c", "Hole.io", "games"), A("g.d", "Subway Surf", "games"), A("d.d", "Phone", "basic", true)];
  const kindNames = [["browsers", "Browsers"], ["social", "Social media"], ["video", "Video and TV"], ["games", "Games"]];
  let hist = [], c = { appHours: [] }, n = 0;
  const say = (text) => {
    const r = assistantReply(text, { apps, kindNames, config: c, now: at(12) + ++n * 1000, history: hist.slice() });
    hist.push({ me: 1, text }, { text: r.say, ask: r.ask || null });
    for (const a of r.actions) if (a.type === "config") c = normalizeConfig({ ...c, ...a.patch });
    return r;
  };
  const P = "I want you to make app list that will only be closed, from 11 p.m. to 6:30 a.m.";
  say(say(P).ask.multi.text.replace("{list}", [IG, "yt", CH].join("|")));
  assert.deepEqual([c.appHours[0].from, c.appHours[0].to, c.appHours[0].apps], ["23:00", "06:30", [IG, "yt", CH]]);
  const second = say(P);
  assert.ok(!second.ask.options.some((o) => [IG, "yt", CH].includes(o.value)), "what is in a group already is not shown again");
  assert.ok(second.say.includes("Instagram, YouTube, Chrome"), "but said");
  const games = say("however, all the stuff in the games category that I just listed, could you tell me while you put the other ones on hold?").say;
  assert.ok(games.includes("1. Angry Birds\n2. Chess\n3. Hole.io") && games.includes("on hold"));
  say("oh, okay, so the first 3 of the games that you listed, I want it that if he tries opening it from 12:45 to 1 o'clock, it should give him the option to open it for 15 minutes. Meaning, it should be locked from 12:45 to 12:45 p.m. to 7 p.m. to 7 a.m. Everything's a.m.");
  const g = c.appHours[1];
  assert.deepEqual([g.name, g.apps, g.from, g.to, g.askTo], ["Games", ["g.a", "g.b", "g.c"], "00:45", "07:00", "01:00"]);
  assert.equal(say("back to the other group").ask.options.length, 2, "the first one waited");
  say("Before I said 11 p.m. to 6:30 a.m. I really meant to say 12:45 a.m. to 7 a.m.");
  assert.deepEqual([c.appHours[0].from, c.appHours[0].to, c.appHours[1].from], ["00:45", "07:00", "00:45"], "the group with the wrong hours is put right");

  hist = []; c = normalizeConfig({ appHours: [{ ...G, apps: ["yt"], askTo: "01:00" }] });
  say("list all the apps on the phone");
  assert.ok(say("okay so the second app on the list, what's the name again?").say.startsWith("2. Facebook"));
  say("okay add that in the group, but that specific app should open till 1:15");
  assert.deepEqual(c.appHours.map((x) => [x.apps, x.from, x.askTo]), [[["yt"], "00:45", "01:00"], [[FB], "00:45", "01:15"]]);
  say("add roblox to the night group");
  assert.deepEqual(c.appHours[0].later, ["Roblox"]);
  assert.equal(say("add instgram to the night group").ask.question, "Did you mean Instagram?");
  assert.ok(say("make the third one do the thing").ask.question.includes("Did you mean one of these?"));
  hist = hist.map((x) => ({ me: x.me, text: x.text })).slice(0, 2);
  assert.ok(say("what's the third app on the list called").say.startsWith("3. Instagram"), "also after the page was loaded again");

  hist = []; c = { appHours: [] };
  assert.deepEqual(say("open the apps screen").open, { g: "apps", s: "main" });
  assert.ok(say("make a group with instagram from 11 pm to 7 am and lock it 10 pm to 6 am").ask.question.includes("Which one did you mean?"));
  say("make a group with chess between 11 and 7, he can ask from 11 to 11:30");
  assert.deepEqual([c.appHours[0].from, c.appHours[0].to, c.appHours[0].askTo], ["23:00", "07:00", "23:30"]);
  const lost = say("blorp the zork");
  assert.ok(abeGroups("blorp the zork", { apps, kindNames, config: c, history: [] }, true).ask.options.length > 1, "not understood: something to pick from (" + lost.say.slice(0, 20) + ")");
});

test("Abe: thousands of ways to say which apps close, when, and until when they may ask", () => {
  const ctx = { apps: WAYS_APPS, kindNames: WAYS_KINDS, config: { appHours: [] }, history: [], now: 1 }, bad = [];
  for (let k = 0, i = 0; k < 8000; k++, i += 7919 * 197) { const x = sentence(i % count), w = wrong(x, abeGroups(x.text, ctx)); if (w) bad.push(x.text + " => " + w); }
  for (let k = 0, i = 5; k < 250; k++, i += 104729 * 13) { const x = sentence(i % count), w = wrong(x, assistantReply(x.text, ctx)); if (w) bad.push("(whole Abe) " + x.text + " => " + w); }
  assert.deepEqual(bad.slice(0, 5), []);
});

test("Abe never gives a day of screen time by mistake, and shows the icons of a list", () => {
  const ctx = { apps: WAYS_APPS, kindNames: WAYS_KINDS, config: { appHours: [] }, now: at(2), history: [] };
  const r = assistantReply("block all games from 1245 am to 7am and when they ask for more give them only till 1 am", ctx);
  assert.deepEqual([r.actions.length, r.actions[0].patch.appHours[0].askTo], [1, "01:00"]);
  assert.deepEqual(assistantReply("give 23 hours of extra screen time", ctx).actions, []);
  const l = assistantReply("can you show me their logos", { ...ctx, history: [{ me: 1, text: "what are the games on this phone" }, { text: "Games (3): Angry Birds, Chess, Hole.io." }] });
  assert.deepEqual(l.ask.groupList, ["g.a", "g.b", "g.c"]);
  const only = assistantReply("he can play games only from 7 am to 10 pm", ctx).actions;
  assert.ok(!only.length || (only[0].patch && only[0].patch.appHours[0].from === "22:00"), "only open from 7 to 10 is closed from 10 to 7");
});

test("groups hold whole kinds: a browser installed later is closed too, one that was taken out is not", async () => {
  const { buildAgentPolicy, normalizeConfig, groupOf } = await import("../src/policy.js"), { kindOf } = await import("../src/plans.js");
  const cfg = normalizeConfig({ appHours: [{ id: "gk", name: "Browsers", apps: [], kinds: ["browsers", "nonsense"], not: ["com.keep.me"], from: "00:45", to: "07:00", ask: 15 }] });
  assert.deepEqual(cfg.appHours[0].kinds, ["browsers"]);
  const pk = ["com.new.surf", "com.keep.me", "com.some.game"], out = buildAgentPolicy(cfg, pk, { tz: 0, kinds: { "com.new.surf": "browsers", "com.keep.me": "browsers", "com.some.game": "games" } });
  assert.deepEqual(Object.keys(out.schedules), ["com.new.surf"]);
  assert.equal(groupOf(cfg, "com.new.surf", Date.UTC(2026, 11, 30, 2), 0, "Surf", "browsers").id, "gk");
  assert.equal(groupOf(cfg, "com.keep.me", Date.UTC(2026, 11, 30, 2), 0, "Keep", "browsers"), null);
  assert.equal(kindOf({ p: "com.innocent.notes", l: "My Notes", k: "PRODUCTIVITY", w: 1 }), "browsers", "it opens any website, whatever its name");
  assert.equal(kindOf({ p: "com.innocent.notes", l: "My Notes", k: "PRODUCTIVITY" }), "work");
});

test("Abe: the whole kind goes in the group, nearly all of a kind is asked about, and groups are shown to choose from", () => {
  const ctx = { apps: WAYS_APPS, kindNames: WAYS_KINDS, config: { appHours: [] }, now: at(2), history: [] };
  const go = (t, c) => assistantReply(t, { ...ctx, config: { appHours: c || [] } }), hours = (r) => r.actions[0].patch.appHours;
  const one = hours(go("block all games from 12:45 am to 7 am"));
  assert.deepEqual(one[0].kinds, ["games"]);
  let r = go("make a group from 1 am to 7 am group-apps:g.a|g.b");
  assert.equal(r.actions.length, 0);
  assert.match(r.ask.question, /Games \(all but Hole\.io\)/);
  const besides = hours(go(r.ask.options[0].text))[0];
  assert.deepEqual([besides.kinds, besides.not], [["games"], ["g.c"]]);
  assert.equal(hours(go(r.ask.options[2].text))[0].kinds, undefined);
  r = go("block instagram and facebook from 12:45 am to 8 am", one);
  assert.equal(r.actions.length, 0);
  assert.deepEqual(r.ask.options.map((o) => o.label.split(" ")[0]), ["Into", "Into", "A"]);
  const joined = hours(go(r.ask.options[0].text, one)), wider = hours(go(r.ask.options[1].text, one)), apart = hours(go(r.ask.options[2].text, one));
  assert.deepEqual([joined.length, joined[0].to, joined[0].apps.includes(IG)], [1, "07:00", true]);
  assert.deepEqual([wider.length, wider[0].to], [1, "08:00"]);
  assert.deepEqual([apart.length, apart[1].to], [2, "08:00"]);
});

test("leeway is minutes to ask for on that app, never extra time for the whole phone; hours of the day are not called night", () => {
  const apps = [{ p: CH, l: "Chrome", kind: "browsers" }, { p: IG, l: "Instagram", kind: "social" }], kindNames = [["browsers", "Browsers"], ["social", "Social media"]];
  const say = (t, h = 10, m = 52, appHours = []) => assistantReply(t, { apps, kindNames, now: new Date(2026, 11, 30, h, m).getTime(), config: normalizeConfig({ appHours }) });
  const made = (t, h, m) => { const r = say(t, h, m), a = r.actions; assert.equal(a.length, 1, t + ": " + JSON.stringify(a) + r.say); const g = a[0].patch.appHours[0]; return [g.from, g.to, g.ask, g.askTo || "", g.name, /every (day|night)/.exec(r.say)[1]].join(" "); };
  for (const t of ["with a 3 minute leeway", "with 3 minutes leeway", "and give 3 minutes leeway", "with a three-minute buffer", "with a leeway of 3 minutes", ", 3 min grace period", "and give him 3 minutes of wiggle room", "and give 3 minutes", "with a 3-minute buffer to request more time", "and let them ask for 3 more minutes"])
    assert.equal(made("block chrome from 10:55 to 11:55 " + t), "10:55 11:55 3  Chrome hours day", t);
  assert.equal(made("block chrome from 10:55 am to 11:55 am, they can ask for more time till 10:58"), "10:55 11:55 3 10:58 Chrome hours day");
  assert.equal(made("block chrome from 10:55 to 11:55 with 3 minutes leeway", 20), "22:55 23:55 3  Night apps night", "said in the evening: the evening");
  assert.equal(made("block chrome from 10 to 12 with 3 minutes leeway"), "10:00 12:00 3  Chrome hours day");
  assert.equal(made("block chrome from 10 to 12 with 3 minutes leeway", 20), "22:00 00:00 3  Night apps night");
  assert.equal(made("block chrome from 9 to 11 at night with 5 min grace period"), "21:00 23:00 5  Night apps night");
  assert.equal(made("block chrome from 9 to 7 with 10 minutes leeway"), "21:00 07:00 10  Night apps night");
  for (const t of ["block chrome, give 3 minutes", "block chrome with a 3 minute leeway", "block chrome for an hour with 3 minutes leeway", "block chrome on mondays from 9 to 10 with 3 minutes leeway"]) assert.deepEqual(say(t).actions, [], t);
  assert.equal(say("block instagram and give him 30 minutes of extra time").actions[1].cmd, "addTime", "said as extra time: extra time");
  const r = say("let them ask for 3 minutes in the group Night", 10, 52, [G]);
  assert.equal(r.actions[0].patch.appHours[0].ask, 3);
});

test("an hour if he asks: one choice, at once; only till 11: what is left until then", () => {
  const apps = [{ p: CH, l: "Chrome", kind: "browsers" }, { p: IG, l: "Instagram", kind: "social" }], say = (t) => assistantReply(t, { apps, kindNames: [["browsers", "Browsers"], ["social", "Social media"]], config: normalizeConfig({}) });
  const made = (t) => { const a = say(t).actions; assert.equal(a.length, 1, t); const g = normalizeConfig(a[0].patch).appHours[0]; return [g.from, g.to, g.ask, g.askTo || "-", g.auto ? "at once" : "asks"].join(" "); };
  for (const t of ["and give him an hour leeway if he asks", "if he asks give him an hour", "and when he asks give him 1 hour", "with an hour leeway", "and give him only one hour if he asks", "and if he asks he gets an hour", "with a leeway of an hour"]) assert.equal(made("block chrome from 10:55 p.m. to 11:00 a.m. " + t), "22:55 11:00 60 - at once", t);
  for (const t of ["he can ask for an hour", "and let him ask for an hour", "and he can ask me for 1 hour more"]) assert.equal(made("block chrome from 10:55 pm to 11 am, " + t), "22:55 11:00 60 - asks", t);
  for (const t of ["and if he asks give him only an hour till 11:00 pm", "and give him leeway till 11 pm", "and if he asks give him till 11 pm", "and when he asks give him only till 11 pm", "and give him an hour till 11 pm"]) assert.equal(made("block chrome from 10 pm to 11 am " + t), "22:00 11:00 60 23:00 at once", t);
  assert.equal(made("block chrome from 10 pm to 11 am, he can ask for more till 11 pm"), "22:00 11:00 60 23:00 asks");
  assert.equal(made("block chrome from 10 pm to 11 am, half an hour leeway"), "22:00 11:00 30 - at once");
  assert.equal(made("block instagram and chrome from 10 pm to 7 am, if he asks give him 2 hours"), "22:00 07:00 120 - at once");
  const till = normalizeConfig({ appHours: [{ id: "g1", name: "N", apps: [CH], from: "22:00", to: "11:00", ask: 60, askTo: "23:00", auto: true }] });
  assert.deepEqual([groupUntil(till, "g1", 60, at(22, 15), tz), groupUntil(till, "g1", 60, at(22, 17), tz)], [at(23), at(23)], "it closes at 11:00, whenever they ask");
  assert.deepEqual(build(till, at(22, 15)).askNow, [CH]);
  till.appHoursMore = { g1: at(23) };
  assert.equal(build(till, at(23, 5)).askNow, undefined, "once a night");
  assert.deepEqual(build(till, at(46, 5)).askNow, [CH], "and the next night again");
});

test("Abe asks what a new group is called, and a group can be renamed", () => {
  const apps = [{ p: CH, l: "Chrome", kind: "browsers" }, { p: IG, l: "Instagram", kind: "social" }], kindNames = [["browsers", "Browsers"], ["social", "Social media"]], config = normalizeConfig({}), history = [];
  const say = (t) => { const r = assistantReply(t, { apps, kindNames, config, history }); history.push({ me: 1, text: t }, { text: r.say, ask: r.ask }); for (const a of r.actions || []) if (a.type === "config") Object.assign(config, normalizeConfig({ ...config, ...a.patch })); return r; };
  const names = () => config.appHours.map((g) => g.name).join(), block = "block chrome and instagram from 10 pm to 7 am";
  assert.match(say(block).ask.question, /call it/); assert.equal(names(), "Night apps", "it works before it has a name");
  assert.match(say("Shabbos night").say, /Shabbos night/); assert.equal(names(), "Shabbos night");
  say("rename Shabbos night to Quiet time"); assert.equal(names(), "Quiet time");
  say("call it School"); assert.equal(names(), "School");
  assert.deepEqual(config.appHours[0].apps.slice().sort(), [CH, IG].sort());
  for (const [t, n] of [["school", "school"], ["Bedtime apps", "Bedtime apps"], ["games", "games"], ["Yossi's phone", "Yossi's phone"], ["keep the name", "Night apps"], ["block chrome", "Night apps"], ["where is he?", "Night apps"], ["thanks", "Night apps"], ["never mind", "Night apps"], ["lock the phone", "Night apps"]]) {
    config.appHours = []; history.length = 0; say(block); say(t); assert.equal(names(), n, t);
  }
  config.appHours = []; history.length = 0;
  assert.equal(say("make a group called homework with chrome from 4 pm to 6 pm").ask.question, "", "named already: not asked");
});

test("Abe turns split tunneling on and off for one app, never for a browser", () => {
  const CAR = "com.google.android.projection.gearhead", apps = [{ p: "com.waze", l: "Waze" }, { p: CH, l: "Chrome", kind: "browsers" }], ask = (t, c) => assistantReply(t, { apps, kindNames: [], config: normalizeConfig(c || {}), history: [] });
  const patch = (t, c) => ask(t, c).actions[0].patch;
  assert.deepEqual(patch("turn on split tunneling for waze", { filterOnlyApps: ["com.waze"] }), { filterSkipApps: ["com.waze"], filterOnlyApps: [] });
  assert.deepEqual(patch("turn split tunneling off for Waze", { filterSkipApps: ["com.waze"] }), { filterSkipApps: [], filterOnlyApps: ["com.waze"] });
  assert.deepEqual(patch("turn off split tunneling for android auto"), { filterSkipApps: [], filterOnlyApps: [CAR] });
  for (const t of ["turn on split tunneling for chrome", "enable split tunneling", "what is split tunneling?"]) assert.deepEqual(ask(t).actions, [], t);
});

test("Abe says which rule closes an app and asks what to do, and never turns a real word into another", () => {
  const apps = [{ p: CH, l: "Chrome", kind: "browsers" }, { p: IG, l: "Instagram", kind: "social" }], now = new Date(2026, 11, 31, 11, 48).getTime(), G = { id: "g1", name: "Night apps", apps: [CH, IG], from: "10:55", to: "11:55", ask: 15, auto: false };
  const start = (c) => {
    const cfg = normalizeConfig(c), history = [], put = (r) => { for (const a of r.actions || []) if (a.type === "app") cfg.apps[a.pkg] = { mode: a.mode, label: a.label, ...(a.until ? { until: a.until } : {}) }; else for (const [k, v] of Object.entries(a.patch)) { const ps = k.split("/"), last = ps.pop(); let o = cfg; for (const p of ps) o = o[p] = o[p] || {}; if (v === null) delete o[last]; else o[last] = v; } history.push({ text: r.say, ask: r.ask }); return r; };
    const say = (t) => { const r = assistantReply(t, { apps, kindNames: [["browsers", "Browsers"]], config: cfg, history: history.slice(), now }); history.push({ me: 1, text: t }); return put(r); };
    const tap = (label) => { const o = history[history.length - 1].ask.options.find((x) => x.label.startsWith(label)); assert.ok(o, "a button: " + label); return o.reply ? put(JSON.parse(JSON.stringify(o.reply))) : say(o.text); };
    return { cfg, say, tap };
  };
  for (const t of ["Allow chrome", "Take off the time limits from chrome", "unblock Google Chrome", "remove the restrictions from chrome", "take the limit off chrome", "why is chrome closed?", "open chrome again please"]) {
    const x = start({ appHours: [G] }), r = x.say(t);
    assert.match(r.say, /closed right now: your group “Night apps” closes it every day from 10:55 AM to 11:55 AM/, t); assert.equal(r.actions.length, 0, t);
    assert.deepEqual(r.ask.options.map((o) => o.label), ["Only now, until 11:55 AM", "Take it out for good", "Change the hours", "Leave it"], t);
  }
  let x = start({ appHours: [G] }); x.say("allow chrome"); x.tap("Only now");
  assert.equal(x.cfg.apps[CH].until, new Date(2026, 11, 31, 11, 55).getTime()); assert.deepEqual(x.cfg.appHours[0].apps, [CH, IG], "the rule stays");
  x = start({ appHours: [G] }); x.say("allow chrome"); x.tap("Take it out"); assert.deepEqual(x.cfg.appHours[0].apps, [IG]);
  x = start({ appHours: [G] }); x.say("allow chrome"); x.tap("Change the hours"); assert.match(x.say("10 to 7").ask.question, /AM or PM/); x.say("10 pm to 7 am");
  assert.deepEqual([x.cfg.appHours[0].from, x.cfg.appHours[0].to, x.cfg.appHours[0].name, x.cfg.appHours[0].apps.length], ["22:00", "07:00", "Night apps", 2]);
  for (const t of ["take it out for good", "permanently", "remove it"]) { x = start({ appHours: [G] }); x.say("allow chrome"); x.say(t); assert.deepEqual(x.cfg.appHours[0].apps, [IG], "said, not tapped: " + t); }
  for (const t of ["only now", "just for now", "just this time"]) { x = start({ appHours: [G] }); x.say("allow chrome"); x.say(t); assert.ok(x.cfg.apps[CH].until > now, t); }
  for (const t of ["change the hours", "change its time"]) { x = start({ appHours: [G] }); x.say("allow chrome"); assert.match(x.say(t).ask.question, /When should/, t); }
  x = start({ screenTime: { appLimits: { [CH]: 60 } } }); assert.match(x.say("take off the time limits from chrome").say, /1 hour a day/); x.tap("Take it out"); assert.equal(x.cfg.screenTime.appLimits[CH], undefined);
  x = start({ apps: { [CH]: { mode: "allow", schedule: { days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "10:00" } } } }); x.say("allow chrome"); x.tap("Change the hours"); x.say("9 am to 9 pm");
  assert.deepEqual([x.cfg.apps[CH].schedule.from, x.cfg.apps[CH].schedule.to], ["09:00", "21:00"]);
  x = start({ screenTime: { kindHours: { kinds: ["browsers"], from: "11:00", to: "12:00" } } }); x.say("allow chrome"); x.tap("Take it out"); assert.deepEqual(x.cfg.screenTime.kindHours.stay, [CH]);
  x = start({ appHours: [G] }); assert.deepEqual(x.say("allow chrome for 1 hour").actions.map((a) => a.type), ["app"], "a time was said: done at once");
  x = start({}); assert.match(x.say("take off the time limits from chrome").say, /no time limit, no hours and no group/); assert.equal(x.say("allow chrome").actions[0].mode, "allow");
  for (const t of ["take that thing away", "make it look nice", "give me the game back"]) assert.ok(!/Did you mean “/.test((assistantReply(t, { apps, config: normalizeConfig({}), history: [] }).ask || {}).question || ""), t);
});
