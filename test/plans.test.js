import test from "node:test";
import assert from "node:assert/strict";
import { buildAgentPolicy, normalizeConfig, summarizeConfigChange, cleanStartConfig, STORE_CATEGORIES } from "../src/policy.js";
import { assistantReply } from "../src/assistant.js";
import { GOOGLE_APP, KINDS, KIND_IDS, PLANS, appKinds, applyPlan, kindOf, planApps, planInfo, planPreview, planUndo } from "../src/plans.js";
import { setUp } from "./helpers/fake-page.mjs";

// An ordinary phone: what LockGuard reports about it (p = package, l = name, s = came with the phone, c = Android's category, k = Play's).
const PHONE = [
  { p: "com.samsung.android.dialer", l: "Phone", s: true }, { p: "com.google.android.apps.messaging", l: "Messages", s: true, k: "COMMUNICATION" },
  { p: "com.sec.android.app.clockpackage", l: "Clock", s: true }, { p: "com.sec.android.app.camera", l: "Camera", s: true }, { p: "com.android.settings", l: "Settings", s: true },
  { p: "com.oem.gallery", l: "Gallery", s: true }, { p: "com.samsung.android.weirdthing", l: "AR Zone", s: true },
  { p: "com.android.chrome", l: "Chrome", s: true, k: "COMMUNICATION" }, { p: "com.sec.android.app.sbrowser", l: "Samsung Internet", s: true, k: "COMMUNICATION" }, { p: "com.familymdm.browser", l: "Browser" },
  { p: GOOGLE_APP, l: "Google", s: true, k: "TOOLS" }, { p: "com.android.vending", l: "Google Play Store", s: true },
  { p: "com.google.android.youtube", l: "YouTube", s: true, k: "VIDEO_PLAYERS" }, { p: "app.morphe.android.youtube", l: "YouTube Morphe" }, { p: "app.morphe.android.apps.youtube.music", l: "YT Music Morphe" },
  { p: "com.instagram.android", l: "Instagram", k: "SOCIAL" }, { p: "com.whatsapp", l: "WhatsApp", c: 4, k: "COMMUNICATION" }, { p: "com.google.android.gm", l: "Gmail", s: true, c: 7, k: "COMMUNICATION" },
  { p: "com.openai.chatgpt", l: "ChatGPT", k: "PRODUCTIVITY" }, { p: "com.example.tiles", l: "Tile Fun", k: "GAME_PUZZLE" }, { p: "com.chase.sig.android", l: "Chase", k: "FINANCE" },
  { p: "com.waze", l: "Waze", c: 6, k: "MAPS_AND_NAVIGATION" }, { p: "com.side.loaded", l: "Homework Helper" }, { p: "com.familymdm.agent", l: "LockGuard" },
];
const names = PHONE.map((a) => a.p);
const opts = (known = names) => ({ known, kinds: appKinds(PHONE), kindsKnown: true, system: PHONE.filter((a) => a.s).map((a) => a.p), categories: Object.fromEntries(PHONE.filter((a) => a.c != null).map((a) => [a.p, a.c])) });
const rules = (cfg, known) => buildAgentPolicy(cfg, names, opts(known));
const plan = (id, more = {}, before = {}) => applyPlan(normalizeConfig(before), PHONE, { id, ...more });
const state = (cfg, p) => planApps(cfg, PHONE).find((a) => a.p === p).state;

test("what kind of app each one is: by name, by what Play files it under, and nothing guessed about the rest", () => {
  const k = appKinds(PHONE);
  for (const p of ["com.samsung.android.dialer", "com.google.android.apps.messaging", "com.sec.android.app.clockpackage", "com.sec.android.app.camera", "com.android.settings", "com.oem.gallery", "com.familymdm.agent"]) assert.equal(k[p], "basic", p);
  assert.equal(k["com.samsung.android.weirdthing"], "builtin");
  for (const p of ["com.android.chrome", "com.sec.android.app.sbrowser", "com.familymdm.browser", GOOGLE_APP]) assert.equal(k[p], "browsers", p);
  assert.equal(k["com.android.vending"], "stores");
  assert.equal(k["com.google.android.youtube"], "video");
  assert.equal(k["app.morphe.android.youtube"], "video", "a patched one is YouTube all the same");
  assert.equal(k["app.morphe.android.apps.youtube.music"], "music");
  assert.equal(k["com.instagram.android"], "social");
  assert.equal(k["com.whatsapp"], "messaging", "messaging is not social media");
  assert.equal(k["com.google.android.gm"], "email");
  assert.equal(k["com.openai.chatgpt"], "ai", "by name: Play files it under Productivity");
  assert.equal(k["com.example.tiles"], "games");
  assert.equal(k["com.chase.sig.android"], "money");
  assert.equal(k["com.side.loaded"], "", "nobody knows: said so, not guessed");
  assert.equal(kindOf({ p: "com.x.filebrowser", l: "File Browser", k: "TOOLS" }), "tools", "a file browser is not a web browser");
  assert.equal(kindOf({ p: "com.some.gallery", l: "Gallery" }), "", "an app that only calls itself Gallery is not a part of the phone");
  assert.equal(kindOf(null), "");
  // Seen on a real phone with 174 apps.
  for (const [p, l, k, c, s, kind] of [["app.tfs.prod", "24Six", "ENTERTAINMENT", , 0, "music"], ["com.calltheloop.app", "Orbit", "ENTERTAINMENT", , 0, "music"], ["com.roku.remote", "Roku Remote", "ENTERTAINMENT", , 0, ""], ["com.netflix.mediaclient", "Netflix", "ENTERTAINMENT", , 0, "video"],
    ["com.some.stream", "Some Stream", "ENTERTAINMENT", 2, 0, "video"], ["com.vizio.vue.launcher", "VIZIO", "ENTERTAINMENT", , 0, ""], ["ch.protonvpn.android", "Proton VPN", "TOOLS", , 0, "around"], ["com.oasisfeng.island", "Island", "TOOLS", 7, 0, "around"], ["com.fast.free.unblock", "Turbo VPN", "TOOLS", , 0, "around"],
    ["org.chromium.webapk.a343a_v2", "Some Website", , , 0, "browsers"], ["com.reddit.frontpage.morphe", "Reddit Morphe", , , 0, "social"], ["app.morphe.android.apps.photos", "Photos", , , 0, "photos"], ["app.revanced.android.gms", "MicroG RE", , , 0, "tools"], ["org.schabi.newpipe", "NewPipe", , , 0, "video"],
    ["com.ios27.appstore", "Appndroid Store", , , 0, "stores"], ["com.samsung.android.app.galaxyraw", "Expert RAW", , , 0, "builtin"], ["com.google.android.apps.authenticator2", "Authenticator", "TOOLS", 7, 0, "tools"], ["com.android.stk", "SIM Toolkit", , , 1, "basic"]]) {
    assert.equal(kindOf({ p, l, k, c, s: !!s }), kind, l);
  }
  // What the phone cannot do without is never touched, whoever made it.
  for (const a of [{ p: "com.google.android.inputmethod.latin", l: "Gboard", s: true, k: "TOOLS" }, { p: "com.touchtype.swiftkey", l: "SwiftKey", k: "PRODUCTIVITY" }, { p: "com.google.android.marvin.talkback", l: "TalkBack", s: true, k: "TOOLS" },
    { p: "com.verizon.messaging.vzmsgs", l: "Message+", s: true, k: "COMMUNICATION" }, { p: "com.teslacoilsw.launcher", l: "Nova Launcher", k: "PERSONALIZATION" }, { p: "com.odd.dialer", l: "Dial", k: "COMMUNICATION", u: 1 }]) assert.equal(kindOf(a), "basic", a.l);
  assert.equal(kindOf({ p: "com.google.android.projection.gearhead", l: "Android Auto", s: true, k: "AUTO_AND_VEHICLES" }), "builtin");
  assert.equal(new Set(KIND_IDS).size, KINDS.length);
});

test("no plan ever closes the basic parts of a phone, and every closed app has a reason", () => {
  for (const x of PLANS) {
    const cfg = plan(x.id), r = rules(cfg), apps = planApps(cfg, PHONE);
    for (const a of apps) {
      if (a.kind === "basic") assert.equal(a.state, "never", x.id + " " + a.l);
      assert.ok(a.why && a.why !== "Closed on the phone", x.id + ": " + a.l + " has no reason");
      if (a.kind === "basic" || a.kind === "builtin") assert.ok(!r.hide.includes(a.p) && !r.crashApps.includes(a.p), x.id + " " + a.l);
    }
    assert.ok(!r.hide.includes(GOOGLE_APP), x.id + ": Google is only ever locked, never taken away (Android Auto needs it running)");
  }
});

test("the camera, the clock and the messages never wait as a new app; an app installed under such a name does", () => {
  for (const x of PLANS) {
    const r = rules(plan(x.id), []); // the phone says it saw none of its apps before: after an Android update, or put back by hand
    for (const p of ["com.samsung.android.dialer", "com.google.android.apps.messaging", "com.sec.android.app.clockpackage", "com.sec.android.app.camera", "com.oem.gallery"]) assert.ok(!r.hide.includes(p) && !r.pending.includes(p), x.id + " " + p);
    if (x.id !== "porn") assert.ok(r.pending.includes("com.chase.sig.android") || r.hide.includes("com.chase.sig.android"), "every other new app waits"); // that one closes porn and nothing else
  }
  const fake = [{ p: "com.android.camera2", l: "Camera" }, { p: "com.odd.keys", l: "Keys", u: 1 }];
  const r = buildAgentPolicy(plan("apps"), fake.map((a) => a.p), { known: [], kinds: appKinds(fake), kindsKnown: true, system: [] });
  assert.ok(r.pending.includes("com.android.camera2"), "it did not come with the phone");
});

test("each plan does what its card says", () => {
  const open = (cfg) => planApps(cfg, PHONE).filter((a) => a.state === "open").map((a) => a.l).sort();
  const calls = plan("calls"), chosen = plan("chosen"), apps = plan("apps"), filtered = plan("filtered");
  assert.deepEqual(open(calls), ["AR Zone", "Chase", "Waze"]);
  assert.ok(calls.internetOnlyApps && calls.internetApps.length === 0, "no internet for anything");
  assert.equal(calls.store.on, false);
  assert.deepEqual(open(chosen), ["AR Zone"], "nothing until it is picked");
  assert.equal(chosen.blockUnlisted, true);
  assert.deepEqual(open(apps), ["AR Zone", "Chase", "Gmail", "Google Play Store", "Tile Fun", "Waze", "WhatsApp", "YT Music Morphe"]);
  assert.equal(apps.browserFilter, "off");
  assert.equal(apps.inAppBrowsers, "all", "no websites inside apps either");
  assert.equal(apps.approveNew, true);
  assert.equal(planApps(filtered, PHONE).filter((a) => a.state === "closed").length, 0, "everything on this phone stays open");
  assert.equal(filtered.browserFilter, "custom");
  assert.ok(filtered.filterKinds.includes("adult") && !filtered.filterKinds.includes("social"));
  assert.equal(filtered.inAppBrowsers, "off", "a link in an app opens: the web is filtered everywhere");
  for (const c of [calls, chosen, apps, filtered]) assert.ok(c.safeSearch && !c.safeSearchOff && !c.openWeb && !c.adultListOff && !c.networkFilterOff, "a new phone starts wide open: every plan ends that");
});

test("Only adult sites blocked: nothing else is closed, nothing slows the internet down, and what gets around a filter stays shut", () => {
  const phone = [...PHONE, { p: "ch.protonvpn.android", l: "Proton VPN", k: "TOOLS" }], had = { pictureGuard: "skin", blockImageSearch: true, approveNew: true };
  const cfg = applyPlan(normalizeConfig(had), phone, { id: "porn" });
  assert.deepEqual(planApps(cfg, phone).filter((a) => a.state !== "open" && a.state !== "never").map((a) => a.l), ["Proton VPN"]);
  assert.deepEqual([cfg.browserFilter, cfg.filterKinds], ["custom", ["adult"]]);
  assert.ok(cfg.safeSearch && !cfg.approveNew && !cfg.blockImageSearch && !cfg.blockAds && cfg.youtubeDns === "off" && cfg.fileAppsOpen);
  const r = buildAgentPolicy(cfg, phone.map((a) => a.p), { known: [], kinds: appKinds(phone), kindsKnown: true, system: [] });
  assert.equal(r.filterFast, true, "only the names of websites pass the filter");
  assert.equal(r.tlsInspection, false, "nothing is looked into");
  assert.equal(r.pictureGuard, "off");
  assert.deepEqual(r.pending, [], "a new app opens by itself");
  assert.equal(planInfo(cfg, phone).changes.length, 0, "the plan as it is: nothing counts as changed by the parent");
  const next = applyPlan(cfg, phone, { id: "filtered" });
  assert.ok(!next.filterFast && next.tlsInspection && !next.fileAppsOpen && next.approveNew, "another plan has the whole filter again");
  assert.equal(planUndo({ ...cfg, approveNew: true }, phone, "set:New apps").approveNew, false);
  for (const said of ["he only wants to block porn", "just block porn", "block only porn", "block nothing but porn", "just adult sites", "I want it to only block porn, nothing else", "literally only porn blocked", "he wants to block porn and nothing else"]) {
    const x = assistantReply(said, { apps: PHONE, plans: [], config: normalizeConfig({}), planList: PLANS.map((p) => ({ id: p.id, name: p.name, text: p.text })), plan: null, now: Date.now() });
    assert.equal(x.links && x.links[0] && x.links[0].plan, "porn", said + " → " + x.say);
  }
});

test("Only adult sites blocked: they install app files themselves; leaving that plan locks it again", () => {
  const locked = normalizeConfig(cleanStartConfig());
  assert.equal(locked.restrictions.installUnknownSourcesDisabled, true, "a new phone starts locked");
  const on = applyPlan(locked, [], { id: "porn" });
  assert.equal(on.restrictions.installUnknownSourcesDisabled, false);
  assert.equal(on.restrictions.vpnConfigDisabled, true, "and nothing else is unlocked");
  assert.ok(planPreview(locked, [], { id: "porn" }).also.some((l) => /Installing an APK: they do it themselves/.test(l)));
  assert.equal(applyPlan(on, [], { id: "filtered" }).restrictions.installUnknownSourcesDisabled, true);
  // A phone that got the plan before this: shown as a difference, and one tap follows the plan.
  const old = normalizeConfig({ ...on, restrictions: { ...on.restrictions, installUnknownSourcesDisabled: true } }), line = planInfo(old, []).changes.find((c) => /Installing an APK/.test(c.text));
  assert.ok(line);
  assert.equal(planUndo(old, [], line.k).restrictions.installUnknownSourcesDisabled, false);
  assert.equal(planInfo(on, []).changes.some((c) => /Installing an APK/.test(c.text)), false);
});

test("a blocked app is announced on the phone unless the parent says no; app files can be refused outright", () => {
  assert.equal(rules(normalizeConfig({})).blockNotes, true);
  assert.equal(rules(normalizeConfig({ blockNotes: false })).blockNotes, false);
  assert.equal(rules(normalizeConfig({ fileNoAsk: true })).fileNoAsk, true);
  assert.equal(kindOf({ p: "com.opera.mini.native", l: "Opera Mini" }), "around");
  for (const t of ["let him install apk files", "allow apks", "can he install an apk"]) assert.equal((assistantReply(t, { apps: [], config: {} }).links || [])[0]?.s, "get", t);
});

test("Android's own messages are cleared away only when the parent wants it, because that needs notification access", () => {
  assert.equal(normalizeConfig({}).clearSystemNotes, false);
  assert.equal(rules(normalizeConfig({})).clearSystemNotes, false);
  assert.equal(rules(normalizeConfig({ clearSystemNotes: true })).clearSystemNotes, true);
  assert.equal(PLANS.some((p) => p.set && "clearSystemNotes" in p.set), false, "no plan switches it on");
  assert.ok(summarizeConfigChange(normalizeConfig({}), normalizeConfig({ clearSystemNotes: true })).some((l) => /cleared away/.test(l)));
});

test("the assistant button: the phone's own, always Gemini, or nothing", () => {
  assert.equal(normalizeConfig({}).assistKey, "");
  assert.equal(normalizeConfig({ assistKey: "bixby" }).assistKey, "");
  assert.equal(rules(normalizeConfig({ assistKey: "off" })).assistKey, "off");
  assert.ok(summarizeConfigChange(normalizeConfig({}), normalizeConfig({ assistKey: "gemini" })).some((l) => /Assistant button: only Gemini/.test(l)));
});

test("an app nobody knows: it waits for the parent, or stays open under a filter; a phone that has not looked its apps up yet does not hide them all", () => {
  const p = "com.side.loaded";
  assert.ok(rules(plan("apps")).pending.includes(p) && rules(plan("apps")).hide.includes(p));
  assert.equal(state(plan("apps"), p), "decide");
  assert.equal(state(plan("filtered"), p), "open");
  assert.equal(state(plan("chosen"), p), "closed");
  assert.ok(!rules(plan("chosen")).pending.includes(p), "not asked about: in this plan everything that was not picked is closed");
  const bare = PHONE.map(({ k, ...a }) => a), cfg = applyPlan({}, bare, { id: "apps" });
  const r = buildAgentPolicy(cfg, names, { known: names, kinds: appKinds(bare), kindsKnown: false });
  assert.ok(!r.hide.includes(p) && !r.hide.includes("com.chase.sig.android"));
  assert.ok(r.hide.includes("com.android.chrome"), "what is known by name is closed all the same");
  assert.equal(planPreview({}, bare, { id: "apps" }).kindsKnown, false, "and the preview can say so");
});

test("music filed under Entertainment is not closed as video; what nobody can tell is left to the parent, with a word about it", () => {
  const list = [...PHONE, { p: "app.tfs.prod", l: "24Six", k: "ENTERTAINMENT" }, { p: "com.roku.remote", l: "Roku Remote", k: "ENTERTAINMENT" }, { p: "ch.protonvpn.android", l: "Proton VPN", k: "TOOLS" }];
  const by = (id) => Object.fromEntries(planPreview({}, list, { id }).apps.map((a) => [a.l, a.state + ": " + a.why]));
  assert.equal(by("apps")["24Six"], "open: Music and audio");
  assert.equal(by("apps")["Roku Remote"], "decide: Entertainment");
  assert.equal(by("filtered")["Roku Remote"], "open: Entertainment");
  for (const id of ["calls", "apps", "filtered"]) assert.equal(by(id)["Proton VPN"], "closed: It can get around the filter", id);
});

test("the preview is what will happen: the same apps open and closed as in the rules the phone gets", () => {
  for (const x of PLANS) for (const more of [{}, { kinds: { games: "close", browsers: "open" } }, { apps: { "com.whatsapp": "close", "com.instagram.android": "open", "com.side.loaded": "open" }, look: "page" }]) {
    const before = normalizeConfig({ apps: { "com.waze": { mode: "block" }, "com.google.android.youtube": { mode: "allow" } } });
    const seen = planPreview(before, PHONE, { id: x.id, ...more }, opts()), cfg = applyPlan(before, PHONE, { id: x.id, ...more }), r = rules(cfg);
    for (const a of seen.apps) {
      const shut = r.hide.includes(a.p) || r.crashApps.includes(a.p), waits = r.pending.includes(a.p);
      assert.equal(a.state, waits ? "decide" : shut ? "closed" : a.kind === "basic" ? "never" : "open", x.id + " " + a.l);
    }
    const info = planInfo(cfg, PHONE, r);
    assert.equal(info.closed, seen.apps.filter((a) => a.state === "closed").length);
    assert.equal(info.open, seen.apps.filter((a) => a.state === "open" || a.state === "never").length);
    assert.equal(info.decide, seen.apps.filter((a) => a.state === "decide").length);
  }
});

test("a fresh plan has no changes by the parent; each change shows, and goes back one by one or all together", () => {
  for (const x of PLANS) assert.deepEqual(planInfo(plan(x.id, {}, cleanStartConfig()), PHONE).changes, [], x.id);
  let cfg = plan("apps", { kinds: { games: "close", video: "open" }, apps: { "com.instagram.android": "open", "com.whatsapp": "close" } });
  cfg = normalizeConfig({ ...cfg, safeSearch: false, safeSearchOff: true, approveNew: false });
  assert.deepEqual(planInfo(cfg, PHONE).changes.map((c) => c.text), ["Video and TV: open", "Games: closed", "SafeSearch: off", "New apps: open by themselves", "Instagram: open", "WhatsApp: closed"]);
  for (const [key, check] of [["kind:games", (c) => state(c, "com.example.tiles") === "open"], ["kind:video", (c) => state(c, "com.google.android.youtube") === "closed"], ["set:SafeSearch", (c) => c.safeSearch && !c.safeSearchOff],
    ["app:com.instagram.android", (c) => state(c, "com.instagram.android") === "closed"], ["app:com.whatsapp", (c) => state(c, "com.whatsapp") === "open"]]) {
    const back = planUndo(cfg, PHONE, key);
    assert.ok(check(back), key);
    assert.equal(planInfo(back, PHONE).changes.length, 5, key);
  }
  assert.deepEqual(planInfo(planUndo(cfg, PHONE, "all"), PHONE).changes, []);
  assert.equal(planUndo(cfg, PHONE, "nonsense"), null);
  assert.equal(planUndo({}, PHONE, "all"), null, "no plan: nothing to go back to");
  const f = plan("filtered", { sites: { news: "close", gambling: "open" } });
  assert.deepEqual(planInfo(f, PHONE).changes.map((c) => c.text), ["Gambling websites: open", "News websites: closed"]);
  assert.ok(!planUndo(f, PHONE, "site:news").filterKinds.includes("news"));
  // Changed somewhere else (Abe, the Apps page): the plan sees it, because the kinds are kept in one place only.
  const other = normalizeConfig({ ...plan("apps"), blockAppGroups: ["browsers", "around", "social", "dating", "ai", "video", "shopping"] });
  assert.deepEqual(planInfo(other, PHONE).changes.map((c) => c.text), ["Shopping: closed"]);
});

test("Chosen apps: what is picked opens, a whole kind can be opened too, and picking is not counted as a change", () => {
  const cfg = plan("chosen", { apps: { "com.whatsapp": "open", "com.side.loaded": "open", "com.samsung.android.weirdthing": "close" }, kinds: { maps: "open" } });
  const by = Object.fromEntries(planApps(cfg, PHONE).map((a) => [a.l, a.state]));
  assert.equal(by.WhatsApp, "open");
  assert.equal(by["Homework Helper"], "open");
  assert.equal(by.Waze, "open", "its kind was opened");
  assert.equal(by.Chase, "closed");
  assert.equal(by["AR Zone"], "closed", "what came with the phone can be closed by hand");
  assert.deepEqual(planInfo(cfg, PHONE).changes.map((c) => c.text), ["Maps and travel: open", "AR Zone: closed"]);
  assert.equal(state(planUndo(cfg, PHONE, "all"), "com.whatsapp"), "open", "going back to the plan keeps the apps that were picked");
});

test("what the parent decided before stays, unless they start clean; hours of an app that stays open always stay", () => {
  const schedule = { days: [0, 1, 2, 3, 4], from: "16:00", to: "18:00" };
  const before = { apps: { "com.waze": { mode: "block" }, "com.android.chrome": { mode: "allow" }, "com.whatsapp": { mode: "allow", schedule } } };
  const keep = plan("apps", {}, before);
  assert.equal(state(keep, "com.waze"), "closed");
  assert.equal(state(keep, "com.android.chrome"), "open");
  assert.equal(planPreview(normalizeConfig(before), PHONE, { id: "apps" }).own, 3);
  const clean = plan("apps", { reset: true }, before);
  assert.equal(state(clean, "com.waze"), "open");
  assert.equal(state(clean, "com.android.chrome"), "closed");
  assert.deepEqual(clean.apps["com.whatsapp"].schedule, normalizeConfig(before).apps["com.whatsapp"].schedule);
});

test("the parent's own list of YouTube channels is not opened wider by a plan; Calls only has no YouTube at all", () => {
  for (const id of ["chosen", "apps", "filtered"]) {
    const cfg = plan(id, {}, { youtubeMode: "channels" });
    assert.equal(cfg.youtubeMode, "channels", id);
    assert.deepEqual(planInfo(cfg, PHONE).changes.map((c) => c.text), ["YouTube: only what you allow"]);
  }
  assert.equal(plan("calls", {}, { youtubeMode: "channels" }).youtubeMode, "blocked");
  // YouTube off is for videos: our Music icon keeps working in a plan that leaves music open.
  assert.equal(buildAgentPolicy(plan("apps", {}, { youtubeMode: "open" })).musicMode, "open");
  assert.equal(buildAgentPolicy(plan("chosen", {}, { youtubeMode: "open" })).musicMode, "blocked");
  assert.equal(buildAgentPolicy(plan("chosen", { kinds: { music: "open" } }, { youtubeMode: "open" })).musicMode, "open");
});

test("closed apps can keep their icon and show our block page; an app with internet in Calls only is one the parent opened", () => {
  const r = rules(plan("apps", { look: "page", apps: { "com.whatsapp": "close" } }));
  for (const p of ["com.android.chrome", "com.instagram.android", "com.whatsapp", GOOGLE_APP]) assert.ok(r.crashApps.includes(p) && !r.hide.includes(p) && !r.crashPlain.includes(p), p);
  const hidden = rules(plan("apps", { apps: { "com.whatsapp": "close" } }));
  assert.ok(hidden.hide.includes("com.whatsapp") && hidden.hide.includes("com.android.chrome") && hidden.crashApps.includes(GOOGLE_APP));
  assert.deepEqual(plan("calls", { apps: { "com.whatsapp": "open" } }).internetApps, ["com.whatsapp"]);
});

test("LockGuard's own app store follows the plan: a closed kind is not offered there either", () => {
  const cfg = plan("apps", { apps: { "com.instagram.android": "open" }, kinds: { games: "close" } }, { store: { on: true, v: 2 } }), s = rules(cfg).store;
  assert.equal(s.on, true, "a store that was on stays on");
  assert.equal(s.ask, true, "apps you say yes to: every app is asked for");
  for (const c of ["SOCIAL", "DATING", "GAME", "VIDEO_PLAYERS", "ENTERTAINMENT", "COMMUNICATION"]) assert.ok(s.cats.includes(c), c);
  assert.ok(!s.cats.includes("EDUCATION"));
  assert.ok(s.blockApps.includes("com.android.chrome") && s.blockApps.includes("com.openai.chatgpt") && s.blockApps.includes("com.roblox.client"));
  assert.ok(!s.blockApps.includes("com.instagram.android") && s.allowApps.includes("com.instagram.android"), "opened by hand: free there too");
  assert.deepEqual(cfg.store.cats, ["DATING"], "the parent's own store settings are not touched");
  const f = rules(plan("filtered")).store;
  assert.equal(f.ask, false);
  assert.deepEqual(f.cats, ["DATING"]);
  assert.ok(f.blockApps.includes("com.wireguard.android"), "no other VPN from there");
  const chosenCats = rules(plan("filtered", { kinds: { games: "close" } }, { store: { mode: "chosen", cats: ["GAME", "EDUCATION"] } })).store.cats;
  assert.deepEqual(chosenCats, ["EDUCATION"]);
  assert.ok(STORE_CATEGORIES.includes("GAME"));
  assert.deepEqual(buildAgentPolicy(normalizeConfig({}), names, opts()).store, normalizeConfig({}).store, "no plan: exactly the parent's own rules");
});

test("phones without a plan keep working exactly as before", () => {
  for (const before of [{}, cleanStartConfig(), { blockAppGroups: ["social", "games", "video"] }, { blockUnlisted: true, apps: { "com.whatsapp": { mode: "allow" } } }, { approveNew: true, apps: { [GOOGLE_APP]: { mode: "block" } } }]) {
    const cfg = normalizeConfig({ ...before, blockNetworks: false }), known = names.slice(0, 15), { kinds, kindsKnown, ...old } = opts(known); // the servers of blocked apps do go by kinds: copies.test.js
    assert.deepEqual(rules(cfg, known), buildAgentPolicy(cfg, names, old));
    assert.equal(planInfo(cfg, PHONE), null);
  }
  assert.equal(normalizeConfig({ phonePlan: { id: "made-up" } }).phonePlan, null);
  assert.deepEqual(normalizeConfig({ phonePlan: { id: "apps", at: 5, look: "??", extra: 1 } }).phonePlan, { id: "apps", at: 5, look: "hide" });
  // One of the new kinds closed on a phone without a plan.
  assert.ok(rules(normalizeConfig({ blockAppGroups: ["ai"] })).hide.includes("com.openai.chatgpt"));
});

test("changing the plan that is on touches only what was tapped", () => {
  const mine = normalizeConfig({ ...plan("filtered", { kinds: { games: "close" }, sites: { news: "close" }, look: "page" }), safeSearch: false, safeSearchOff: true, blockImageSearch: false });
  const next = applyPlan(mine, PHONE, { id: "filtered", keep: true, kinds: { social: "close" }, apps: { "com.waze": "close" } });
  assert.deepEqual(planInfo(next, PHONE).changes.map((c) => c.text), ["Social media: closed", "Games: closed", "News websites: closed", "SafeSearch: off", "Image search: open", "Waze: closed"]);
  assert.equal(next.phonePlan.look, "page");
  assert.equal(next.phonePlan.at, mine.phonePlan.at);
  assert.equal(applyPlan(mine, PHONE, { id: "apps", keep: true }).safeSearch, true, "another plan is a fresh start all the same");
  // Email opened in Calls only gets internet; nothing else does.
  const email = plan("calls", { kinds: { email: "open" } });
  assert.deepEqual(email.internetApps, ["com.google.android.gm"]);
  assert.equal(state(email, "com.google.android.gm"), "open");
  assert.deepEqual(applyPlan(email, PHONE, { id: "calls", keep: true, apps: { "com.waze": "close" } }).internetApps, ["com.google.android.gm"]);
});

test("Abe knows the plan, opens the preview of another one, and closes a whole kind as one change", () => {
  const planList = PLANS.map((p) => ({ id: p.id, name: p.name, text: p.text })), apps = PHONE.map((a) => ({ ...a, kind: kindOf(a) })), now = Date.parse("2026-12-23T15:00:00");
  const ctx = (config) => ({ apps, plans: [], config, planList, kindNames: KINDS, plan: planInfo(config, PHONE), now });
  const on = ctx(plan("apps", { kinds: { games: "close" } })), none = ctx(normalizeConfig({}));
  const link = (r) => (r.links && r.links[0]) || {};
  let r = assistantReply("what plan is he on?", on);
  assert.match(r.say, /Apps, no browser: \d+ apps open, \d+ closed.*Games: closed/);
  assert.deepEqual([link(r).g, link(r).s], ["overview", "setup"]);
  r = assistantReply("what plan is this phone on", none);
  assert.match(r.say, /no plan yet/);
  assert.equal(link(r).plan, "pick");
  for (const [said, id] of [["put him on the calls only plan", "calls"], ["make it a calls only phone", "calls"], ["change the plan to filtered internet", "filtered"], ["i want the chosen apps plan", "chosen"], ["switch to the no browser plan", "apps"], ["change the plan", "pick"], ["show me the plans", "pick"]]) {
    r = assistantReply(said, id === "apps" ? none : on);
    assert.equal(link(r).plan, id, said + " → " + r.say);
    assert.equal((r.actions || []).length, 0, said + ": nothing changes from here");
  }
  assert.match(assistantReply("switch to the no browser plan", on).say, /already/);
  const groups = (said, c) => { const x = assistantReply(said, c); return x.actions.length === 1 && x.actions[0].type === "config" ? x.actions[0].patch.blockAppGroups : null; };
  assert.ok(groups("close all shopping apps", on).includes("shopping"));
  assert.ok(groups("block all news apps", on).includes("news"));
  assert.ok(!groups("open browsers again", on).includes("browsers"));
  assert.match(assistantReply("open browsers", on).say, /Chrome.*only open the websites you approved/);
  assert.match(assistantReply("block all games", on).say, /closed already/);
  // With a time it is a time rule, and a phone without a plan keeps going app by app.
  assert.equal(groups("block all shopping apps for 2 hours", on), null);
  assert.equal(groups("block all games", none), null);
  assert.ok(assistantReply("block all games", none).actions.some((a) => a.pkg === "com.example.tiles"));
  assert.equal(link(assistantReply("only calls for 2 hours", on)).plan, undefined);
});

test("the history says which plan, and only names the kinds the parent changed in it", () => {
  const lines = summarizeConfigChange(normalizeConfig({}), plan("apps", { kinds: { games: "close", ai: "open" } }));
  assert.ok(lines.includes("Plan: Apps, no browser"));
  assert.ok(lines.includes("Games: blocked") && lines.includes("AI chats: open"));
  assert.ok(!lines.some((l) => /^(Browsers|Social media apps|Dating apps)/.test(l)), lines.join(" | "));
  assert.ok(summarizeConfigChange(plan("apps"), normalizeConfig({ ...plan("apps"), phonePlan: null })).includes("Plan: none"));
});

test("the dashboard: a dry run changes nothing, using it does, one change goes back, and an account without the right to is refused", async () => {
  const { call: req, cookie } = await setUp();
  const J = { "content-type": "application/json" };
  const { code } = await (await req("/api/codes", { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "A16", manufacturer: "Test" } }) })).json();
  // The phone says which apps it has, and gets its rules back.
  const sync = async () => (await req("/agent/sync", { method: "POST", headers: { ...J, authorization: "Bearer " + token }, body: JSON.stringify({ packages: PHONE, info: { model: "A16" } }) })).json();
  await sync();
  const all = async () => (await req("/api/devices", { headers: { cookie } })).json();
  const id = (await all()).find((d) => d.packages.some((p) => p.p === "com.side.loaded")).id;
  const get = async () => (await all()).find((d) => d.id === id);
  const post = (body, c = cookie) => req(`/api/devices/${id}/plan`, { method: "POST", headers: { ...J, cookie: c }, body: JSON.stringify(body) });
  const was = JSON.stringify((await get()).config);
  const dry = await (await post({ id: "apps", dry: true })).json();
  assert.equal(dry.name, "Apps, no browser");
  assert.equal(dry.apps.find((a) => a.l === "Chrome").why, "It opens websites");
  assert.equal(JSON.stringify((await get()).config), was, "looking changes nothing");
  assert.equal((await get()).plan, null);
  assert.equal((await post({ id: "nothing" })).status, 400);
  const used = await (await post({ id: "apps", kinds: { games: "close" } })).json();
  assert.equal(used.ok, true);
  const d = await get();
  assert.equal(d.plan.name, "Apps, no browser");
  assert.deepEqual(d.plan.changes, [{ k: "kind:games", text: "Games: closed" }]);
  assert.equal(d.plan.look, "page", "a new phone: closed apps stay in their place");
  assert.ok(d.applied.crashApps.includes("com.android.chrome") && d.applied.crashApps.includes("com.example.tiles"));
  assert.equal(d.packages.find((p) => p.p === "com.whatsapp").kind, "messaging");
  assert.equal(d.pushLog.at(-1).changes[0], "Plan: Apps, no browser");
  const policy = (await sync()).policy;
  assert.ok(policy.crashApps.includes("com.android.chrome") && policy.crashApps.includes(GOOGLE_APP) && !policy.hide.includes("com.waze"), "the phone gets the same");
  assert.ok(policy.pending.includes("com.side.loaded"));
  assert.equal((await post({ undo: "kind:games" })).status, 200);
  assert.deepEqual((await get()).plan.changes, []);
  const hist = await (await req(`/api/devices/${id}/config-history`, { headers: { cookie } })).json();
  assert.equal(hist.history.length >= 2, true, "each step can be gone back to");
  assert.equal((await post({ stop: true })).status, 200);
  const free = await get();
  assert.equal(free.plan, null);
  assert.ok(free.config.blockAppGroups.includes("browsers"), "stopping the plan leaves every setting as it is");
  // An account that may change the apps, but not the web filter: a plan changes both.
  await req("/api/clients", { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ loginName: "pat", name: "Pat", password: "pat-password-1" }) });
  await req("/api/clients/pat/perms", { method: "PUT", headers: { ...J, cookie }, body: JSON.stringify({ perms: ["apps"] }) });
  await req(`/api/devices/${id}/owner`, { method: "PUT", headers: { ...J, cookie }, body: JSON.stringify({ ownerId: "pat" }) });
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ loginName: "pat", password: "pat-password-1" }) });
  const pat = (login.headers.get("set-cookie") || "").split(";")[0];
  assert.equal((await post({ id: "filtered", dry: true }, pat)).status, 200, "looking is allowed");
  const no = await post({ id: "filtered" }, pat);
  assert.equal(no.status, 403);
  assert.match((await no.json()).error, /This account may not change/);
});

test("Strict internet: everyday websites open, and the same kinds are closed as apps and as websites", () => {
  const strict = PLANS.find((p) => p.id === "strict"), out = buildAgentPolicy(applyPlan({}, PHONE, { id: "strict" }), PHONE.map((a) => a.p), {});
  for (const k of ["social", "video", "games", "dating", "ai"]) assert.ok(strict.closed.includes(k) && out.filterExtras.includes(k), k);
  for (const k of ["adult", "gambling", "drugs", "scams", "piracy"]) assert.ok(out.filterExtras.includes(k), k);
  assert.deepEqual(["news", "shopping"].filter((k) => out.filterExtras.includes(k)), [], "those stay open");
  assert.equal(out.pictureGuard, "nudity");
  const mild = applyPlan(applyPlan({}, PHONE, { id: "strict" }), PHONE, { id: "filtered" });
  assert.equal(mild.pictureGuard, "off", "what only this plan sets goes with it");
  assert.equal(mild.youtubeMode, "auto");
  const planList = PLANS.map((p) => ({ id: p.id, name: p.name, text: p.text }));
  for (const said of ["strict mode", "strict internet", "put him on the strict plan"]) assert.equal(assistantReply(said, { apps: PHONE, plans: [], config: normalizeConfig({}), planList, plan: null, now: Date.now() }).links[0].plan, "strict", said);
  assert.deepEqual([...PLANS.map((p) => p.name + p.text)].filter((x) => /porn/i.test(x)), [], "the word is not on the screen");
  assert.equal(applyPlan({ ...applyPlan({}, PHONE, { id: "strict" }), pictureGuard: "skin" }, PHONE, { id: "filtered" }).pictureGuard, "skin", "the parent's own choice stays");
});
