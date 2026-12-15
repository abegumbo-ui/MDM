// Abe's map of the whole dashboard: settings, switches and drop-downs learned from the dashboard itself, the trained
// weights that match what is said to them, reading the phone's settings as they are, and the web look-up.
import test from "node:test";
import assert from "node:assert/strict";
import { assistantReply } from "../src/assistant.js";
import { SETTINGS_INDEX, SETTINGS_SWITCHES, SETTINGS_CHOICES } from "../src/search-index.js";
import { ABE_MODEL } from "../src/abe-model.js";
import { parseBing, compose, abeLookup } from "../src/abe-web.js";

const catalog = { index: SETTINGS_INDEX, switches: SETTINGS_SWITCHES, choices: SETTINGS_CHOICES, model: ABE_MODEL };
const config = { maxVolume: 50, callsIn: "contacts", blockAds: true, locationEvery: 30, browserFilter: "moderate", screenTime: { dailyLimit: 180 } };
const apps = [{ p: "com.google.android.youtube", l: "YouTube" }, { p: "com.whatsapp", l: "WhatsApp" }, { p: "com.zhiliaoapp.musically", l: "TikTok" }];
const say = (t, extra) => assistantReply(t, { apps, plans: [], now: Date.parse("2026-12-14T15:00:00"), config, catalog, ...(extra || {}) });
const patch = (r) => (r.actions || []).filter((a) => a.type === "config").map((a) => a.patch);

test("the dashboard's drop-downs are learned, each choice with what it sets", () => {
  const names = SETTINGS_CHOICES.map((c) => c[0]);
  for (const n of ["Volume limit", "Incoming calls", "Outgoing calls", "Automatic screenshots", "Note where the phone is", "Pictures on web pages"]) assert.ok(names.includes(n), n);
  const vol = SETTINGS_CHOICES.find((c) => c[0] === "Volume limit");
  assert.deepEqual(vol[4].find((o) => /50/.test(o[0]))[1], { maxVolume: 50 });
  // A setting inside a group is changed on its own, never the whole group ("quietMode/beforeMin", not all of quietMode).
  assert.ok(SETTINGS_CHOICES.some((c) => c[4].some((o) => Object.keys(o[1]).some((k) => k.includes("/")))));
});

test("every choice of every drop-down can be asked for by name", () => {
  let ok = 0, n = 0;
  for (const c of SETTINGS_CHOICES) for (const [label, p] of c[4]) {
    n++;
    const r = say("set " + c[0].toLowerCase() + " to " + label.toLowerCase());
    if (JSON.stringify(patch(r)[0]) === JSON.stringify(p) || /already/.test(r.say) || r.guarded) ok++;
  }
  assert.ok(ok / n >= 0.9, ok + " of " + n);
});

test("the trained weights find the right setting most of the time on requests they never saw", () => {
  assert.ok(ABE_MODEL.test >= 0.78, "test accuracy " + ABE_MODEL.test);
  const sum = Object.values(ABE_MODEL.w).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 0.01);
});

test("changes through drop-downs, in everyday words", () => {
  assert.deepEqual(patch(say("limit the volume to 30%")), [{ maxVolume: 30 }]);
  assert.deepEqual(patch(say("volume limit 70")), [{ maxVolume: 70 }]);
  assert.deepEqual(patch(say("take screenshots every hour")), [{ autoShotEvery: 60 }]);
  assert.deepEqual(patch(say("set location history to every hour")), [{ locationEvery: 60 }]);
  assert.deepEqual(patch(say("he can only call contacts")), [{ callsOut: "contacts" }]);
  assert.deepEqual(patch(say("let anyone call him")), [{ callsIn: "all" }]);
  assert.match(say("only contacts can call him").say, /already/);
  assert.ok(say("limit the volume to 30%").why);
});

test("choices that loosen the protection are never made", () => {
  for (const t of ["turn off youtube restricted mode", "set pictures on web pages to show all pictures"]) {
    const r = say(t);
    assert.equal(patch(r).length, 0, t);
    assert.ok(r.guarded, t);
  }
});

test("questions about settings are answered from the phone's settings as they are now, not acted on", () => {
  let r = say("is block ads on?");
  assert.equal(patch(r).length, 0);
  assert.match(r.say, /Block ads.*is on right now/);
  r = say("what is the volume limit");
  assert.match(r.say, /Half \(50%\)/);
  assert.ok(r.ask.options.some((o) => /Quiet/.test(o.label)));
  r = say("who can call him?");
  assert.match(r.say, /Incoming calls: Only the phone's contacts/);
  r = say("how often is the location noted");
  assert.match(r.say, /Every 30 minutes/);
  r = say("how is his phone set up");
  assert.match(r.say, /Volume limit: Half \(50%\)/);
  assert.match(r.say, /Screen time: 3 hours a day/);
  r = say("what music settings are there");
  assert.match(r.say, /YouTube Music/);
  // Still asked to do it ("can you turn on ...?") is done, not explained.
  assert.deepEqual(patch(say("can you turn on block image search?")), [SETTINGS_SWITCHES.find((s) => s[0] === "Block image search")[3]]);
});

test("a question about an app is the app's own answer, not a setting with its name", () => {
  const r = say("is youtube blocked", { status: (q) => (q.pkg === "com.google.android.youtube" ? "YouTube is allowed." : null) });
  assert.match(r.say, /YouTube is allowed/);
});

test("not sure: the closest settings to pick from, and outside questions go to a web search", () => {
  let r = say("search for minecraft age rating");
  assert.equal(r.lookup, "minecraft age rating");
  assert.ok(r.web);
  r = say("look up how to get around the filter");
  assert.ok(r.guarded);
  assert.equal(r.lookup, undefined);
  assert.equal(say("search for porn").lookup, undefined);
});

test("web results: read from the search page, adult results dropped, summed up in plain words", async () => {
  const page = '<ol><li class="b_algo"><h2><a href="https://www.example.org/zepeto-review">Is Zepeto Safe for Kids?</a></h2><div class="b_caption"><p>Zepeto is rated 12+ and lets kids chat with strangers. In-app purchases are common.</p></div></li>' +
    '<li class="b_algo"><h2><a href="https://bad.example/x">Nude avatars</a></h2><p>xxx</p></li>' +
    '<li class="b_algo"><h2><a href="https://www.bing.com/ck/a?!&amp;u=a1aHR0cHM6Ly9raWRzLmV4YW1wbGUuY29tL3o">Zepeto guide</a></h2><p>Ages 13 and up.</p></li></ol>';
  const res = parseBing(page);
  assert.equal(res.length, 2);
  assert.equal(res[1].url, "https://kids.example.com/z");
  const text = compose({ answer: "", results: res });
  assert.match(text, /12\+/);
  assert.match(text, /strangers/);
  assert.match(text, /in-app purchases/);
  assert.deepEqual(await abeLookup({ RUNTIME: "cloudflare" }, "zepeto"), { unsupported: true });
  assert.ok((await abeLookup({ RUNTIME: "pi" }, "porn sites")).error);
});
