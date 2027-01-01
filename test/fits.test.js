// Settings that lean on each other: nothing is shown as on while it does nothing on the phone, and two settings never say the opposite.
import test from "node:test";
import assert from "node:assert/strict";
import { clashes, forcedRestrictions, misfits, settle } from "../src/fits.js";
import { applyMergePatch, buildAgentPolicy, normalizeConfig } from "../src/policy.js";
import { KEY_GROUPS } from "../src/perms.js";
import { GROUPS_OF_PAGES } from "./helpers/page-groups.mjs";
import { assistantReply } from "../src/assistant.js";
import { setUp } from "./helpers/fake-page.mjs";

const IG = "com.instagram.android", WA = "com.whatsapp", N = normalizeConfig, later = () => Date.now() + 3600000;
const group = { id: "g1", name: "Night", apps: [IG], from: "22:00", to: "07:00", ask: 15 };
const withPolicy = (c, x = {}) => misfits(c, { ...x, applied: buildAgentPolicy(c, [IG, WA], { now: Date.now() }), apps: [{ p: IG, l: "Instagram" }] });

// [what it is, the settings, the other facts]. One for every line misfits() can say.
const CASES = [
  ["parent-tab", {}, { master: true }], ["codes", {}, { unlock: true }],
  ["ask", { blockAppeal: false, appHours: [group] }], ["ask", { blockAppeal: false, abeAutoApprove: true }], ["ask", { blockAppeal: false, appPauses: { [IG]: { from: Date.now(), until: later(), ask: 5 } } }],
  ["vpn", { networkFilterOff: true, blockAds: true }], ["vpn", { networkFilterOff: true, internetOffUntil: later() }], ["vpn", { networkFilterOff: true, dnsBlocklist: ["example.com"] }], ["vpn", { networkFilterOff: true, waTextOnly: true }],
  ["fast", { filterFast: true, filterLockdown: true }], ["fast-waits", { filterFast: true, networkBlocklist: { [IG]: { paused: false } } }], ["silent", { neverSilent: true, restrictions: { unmuteDeviceDisabled: true } }],
  ["no-browser", { restrictBrowsing: true, browserAddonEnabled: false }], ["web-browser", { restrictBrowsing: true, browserAddonEnabled: true, webBrowser: true }],
  ["no-numbers", { callsIn: "list" }], ["no-numbers", { callsOut: "list", callsIn: "list" }], ["numbers", { callNumbers: [{ name: "Mom", number: "7325550100" }] }], ["calls-off", { restrictions: { outgoingCallsDisabled: true }, callNumbers: [{ name: "Mom", number: "7325550100" }] }],
  ["sync", { syncContacts: true }], ["sms", { textLog: true, restrictions: { smsDisabled: true } }], ["alerts", { messageAlerts: true, messageGroups: [] }], ["words", { messageWords: ["secret"] }],
  ["net-only", { internetOnlyApps: true }], ["inspect", { inspectionV: 2, tlsInspectionOff: true, blockImageSearch: true }], ["look", { browserFilter: "custom", filterKinds: ["news"] }],
  ["both", { dnsBlocklist: ["example.com"], dnsAllowlist: ["example.com"] }], ["both", { dnsBlocklist: ["mail.example.com"], sites: { a: { type: "domain", url: "example.com" } } }],
  ["icon", { dnsBlocklist: ["example.com"], siteApps: [{ id: "abcd1", url: "https://app.example.com/", name: "App" }] }], ["yt-icon", { youtubeAddon: true, youtubeMode: "blocked" }],
  ["updates", { selfUpdateApps: [IG], appUpdates: { never: [IG] } }], ["timed", { apps: { [IG]: { mode: "block" } }, screenTime: { appLimits: { [IG]: 30 } } }], ["chores", { chores: [{ id: "c1", name: "Dishes", minutes: 15 }] }],
];

test("every setting that does nothing is found, sits on a real page, and its button puts it right", () => {
  const plain = withPolicy(N({}));
  assert.deepEqual(plain, [], "a new phone has nothing to say");
  for (const [id, over, x] of CASES) {
    const c = N(over), m = withPolicy(c, x).find((y) => y.id === id);
    assert.ok(m, id + " is found in " + JSON.stringify(over));
    assert.ok(/[.]$/.test(m.what) && /[.]$/.test(m.why) && m.what.length < 170 && !/undefined|null|\[object|com\./.test(m.what + m.why), id + ": " + m.what + " " + m.why);
    for (const [g, s] of m.at) assert.ok(GROUPS_OF_PAGES.has(g + "/" + s), id + " is about a page that exists: " + g + "/" + s);
    if (!m.fix) continue;
    for (const k of Object.keys(m.fix.patch)) assert.ok(KEY_GROUPS[k], k + " is a setting");
    const after = withPolicy(N(applyMergePatch(c, m.fix.patch)), x);
    assert.ok(!after.some((y) => y.id === id), id + ": “" + m.fix.label + "” puts it right");
    assert.ok(after.filter((y) => !y.soft).length <= withPolicy(c, x).filter((y) => !y.soft).length - (m.soft ? 0 : 1), id + ": and nothing else goes wrong by it: " + after.map((y) => y.what));
  }
});

test("what a change needs, or works against, goes along with it", () => {
  const go = (b, a) => { const before = N(b), next = N(applyMergePatch(before, a)), s = settle(before, next); return { c: N(applyMergePatch(next, s.patch)), also: s.also }; };
  let r = go({ blockAppeal: false }, { appHours: [group] });
  assert.ok(r.c.blockAppeal && r.also.length === 1, "let him ask: asking is on");
  r = go({ blockAppeal: false, appHours: [group] }, { grayscale: { on: true } });
  assert.ok(!r.c.blockAppeal && !r.also.length, "another change leaves it");
  for (const a of [{ blockAds: true }, { internetOffUntil: later() }, { dnsBlocklist: ["example.com"] }, { networkBlocklist: { [IG]: { paused: false } } }, { browserFilter: "strict" }]) assert.equal(go({ networkFilterOff: true }, a).c.networkFilterOff, false, JSON.stringify(a) + " needs the filter");
  assert.equal(go({ networkFilterOff: true, dnsBlocklist: ["a.com", "b.com"] }, { dnsBlocklist: ["a.com"] }).c.networkFilterOff, true, "taking one away does not");
  assert.equal(go({ blockAds: true }, { networkFilterOff: true }).c.networkFilterOff, true, "switching it off is the parent's choice");
  r = go({ restrictions: { unmuteDeviceDisabled: true } }, { neverSilent: true });
  assert.ok(r.c.neverSilent && !r.c.restrictions.unmuteDeviceDisabled);
  r = go({ neverSilent: true }, { restrictions: { unmuteDeviceDisabled: true } });
  assert.ok(!r.c.neverSilent && r.c.restrictions.unmuteDeviceDisabled, "the newest wins");
  assert.ok(go({}, { textStrangers: true }).c.textLog);
  assert.equal(go({ filterFast: true }, { filterLockdown: true }).c.filterFast, false);
  assert.ok(go({ browserAddonEnabled: false }, { restrictBrowsing: true }).c.browserAddonEnabled);
  assert.equal(go({ restrictBrowsing: true }, { webBrowser: true }).c.restrictBrowsing, false);
  assert.deepEqual(go({ appUpdates: { never: [IG] } }, { selfUpdateApps: [IG] }).c.appUpdates.never, []);
  assert.deepEqual(go({ selfUpdateApps: [IG] }, { appUpdates: { never: [IG] } }).c.selfUpdateApps, []);
  r = go({ dnsAllowlist: ["example.com"], sites: { a: { type: "domain", url: "example.com" } } }, { dnsBlocklist: ["example.com"] });
  assert.ok(!r.c.dnsAllowlist.length && !Object.keys(r.c.sites).length && r.c.dnsBlocklist.length === 1, "blocked now: off the allowed list");
  r = go({ dnsBlocklist: ["example.com"] }, { sites: { a: { type: "domain", url: "https://www.example.com" } } });
  assert.ok(!r.c.dnsBlocklist.length && Object.keys(r.c.sites).length === 1, "allowed now: not blocked any more");
  assert.equal(clashes(N({ filterLockdown: true }), N({ filterLockdown: true, filterFast: true })).length, 1);
  assert.equal(clashes(N({}), N({ filterFast: true })).length, 0);
});

test("any two switches, in any order: no new contradiction is ever saved", () => {
  const TURN = [{ blockAppeal: false }, { appHours: [group] }, { abeAutoApprove: true }, { networkFilterOff: true }, { blockAds: true }, { filterFast: true }, { filterLockdown: true }, { neverSilent: true }, { restrictions: { unmuteDeviceDisabled: true } },
    { restrictBrowsing: true }, { webBrowser: true }, { browserAddonEnabled: true }, { textStrangers: true }, { selfUpdateApps: [IG] }, { appUpdates: { never: [IG] } }, { dnsBlocklist: ["example.com"] }, { dnsAllowlist: ["example.com"] }, { waTextOnly: true }, { internetOffUntil: later() }];
  const own = new Set(["networkFilterOff", "blockAppeal", "browserAddonEnabled"]); // switched off by hand while something needs them: allowed, and the page says what stops
  for (const a of TURN) for (const b of TURN) {
    if (a === b || own.has(Object.keys(b)[0])) continue;
    const one = N(a), two = N(applyMergePatch(one, b));
    if (clashes(one, two).length) continue;
    const c = N(applyMergePatch(two, settle(one, two).patch)), was = new Set(misfits(one).map((m) => m.id));
    assert.deepEqual(misfits(c).filter((m) => !m.soft && !was.has(m.id)).map((m) => m.what), [], JSON.stringify(a) + " then " + JSON.stringify(b));
  }
});

test("a rule about one app reaches that app, though most apps go around the filter", () => {
  const build = (o) => buildAgentPolicy(N(o), [WA, IG, "com.some.player", "com.new.app", "com.android.chrome"], { now: Date.now(), kinds: { [WA]: "messaging", [IG]: "social", "com.some.player": "video", "com.new.app": "" } });
  let p = build({ waTextOnly: true });
  assert.ok(p.filterSkipApps.includes(WA) && p.appSiteBlocks[WA].includes("mmg.whatsapp.net"), "WhatsApp's pictures are closed inside WhatsApp itself: the phone then keeps it in the filter");
  p = build({ youtubeOnlyApps: { on: true, allow: [] }, appSiteBlocks: { "com.some.player": ["a.com"] } });
  assert.deepEqual(p.appSiteBlocks["com.some.player"].slice(0, 2), ["a.com", "youtube.com"]);
  assert.ok(p.appSiteBlocks["com.new.app"] && !p.appSiteBlocks[IG] && !p.appSiteBlocks["com.android.chrome"]);
  assert.ok(!build({ youtubeOnlyApps: { on: true, allow: ["com.some.player"] } }).appSiteBlocks["com.some.player"], "the parent allowed it");
  assert.ok(!build({ youtubeOnlyApps: { on: true, allow: [] }, filterSkipApps: ["com.some.player"] }).appSiteBlocks["com.some.player"], "sent around the filter by hand");
  assert.deepEqual(build({}).appSiteBlocks, {});
});

test("the locks the phone keeps on by itself are shown as on", () => {
  const limits = N({ screenTime: { dailyLimit: 60 }, inspectionV: 2, tlsInspectionOff: true }), KEY = { dateTimeDisabled: "no_config_date_time", configCredentialsDisabled: "no_config_credentials" };
  assert.deepEqual(Object.keys(forcedRestrictions(limits)), ["dateTimeDisabled"]);
  for (const c of [limits, N({}), N({ inspectionV: 2, tlsInspectionOff: true })]) for (const k of Object.keys(KEY)) assert.equal(k in forcedRestrictions(c), buildAgentPolicy(c, []).restrictions.includes(KEY[k]), k + " says what the phone gets");
});

test("a code that can't be typed is no code: making one opens the place for it", async () => {
  const { call, cookie } = await setUp(), J = { "content-type": "application/json", cookie };
  const dev = async () => (await (await call("/api/devices", { headers: { cookie } })).json())[0], id = (await dev()).id;
  const send = async (method, path, body) => { const r = await call(path, { method, headers: J, body: JSON.stringify(body) }); assert.equal(r.status, 200, await r.clone().text()); return r.json(); };
  const code = { salt: "a".repeat(32), hash: "b".repeat(64), code: "Secret12" };
  assert.ok(!(await dev()).config.phoneDashboard);
  assert.match((await send("PUT", `/api/devices/${id}/master`, code)).also, /Parent tab is on the phone now/);
  let d = await dev();
  assert.ok(d.config.phoneDashboard && d.applied.phoneDashboard && !d.misfits.some((m) => m.id === "parent-tab"));
  const r = await send("PUT", `/api/devices/${id}/config`, { __mergePatch: { phoneDashboard: false } });
  assert.ok(r.misfits.some((m) => m.id === "parent-tab"), "switched off again by hand: the page says the code opens nothing");
  await send("DELETE", `/api/devices/${id}/master`, {});
  assert.ok(!(await dev()).misfits.some((m) => m.id === "parent-tab"));
  assert.match((await send("POST", "/api/codes", { type: "freebrowse", deviceId: id, minutes: 15 })).also, /They are on now/);
  d = await dev();
  assert.equal(d.config.userMenu.codes, true);
  assert.equal((await send("POST", "/api/codes", { type: "install", deviceId: id })).also, "", "said once");
  await send("PUT", `/api/devices/${id}/config`, { __mergePatch: { userMenu: { codes: false } } });
  assert.match((await send("PUT", `/api/devices/${id}/unlock-code`, { ...code, code: "1234" })).also, /buttons are on/);
  const s = await send("PUT", `/api/devices/${id}/config`, { __mergePatch: { blockAppeal: false } }), t = await send("PUT", `/api/devices/${id}/config`, { __mergePatch: { appHours: [group] } });
  assert.deepEqual([s.also, t.also.length, t.patch], [[], 1, { blockAppeal: true }]);
  assert.equal((await dev()).config.blockAppeal, true);
});

test("Abe: closed at set hours, and he may ask for more", () => {
  const CH = "com.android.chrome", say = (t) => assistantReply(t, { apps: [{ p: CH, l: "Chrome", kind: "browsers" }, { p: "com.waze", l: "Waze", kind: "maps" }], config: {}, history: [], now: new Date(2027, 0, 1, 8, 15).getTime() });
  for (const t of ["close chrome from 10 PM to 7 AM and let him ask for 15 more minutes", "no chrome from 10pm till 7am but he can ask for 15 minutes more"]) {
    const g = say(t).actions[0].patch.appHours[0];
    assert.deepEqual([g.apps, g.from, g.to, g.ask], [[CH], "22:00", "07:00", 15], t);
  }
  assert.match(say("let him ask for 5 more minutes").say, /^No app is closed/);
  for (const t of ["close chrome from 10 pm to 7 am on weekdays and let him ask for 15 more minutes", "close chrome tonight from 10 pm to 7 am and let him ask for 15 more minutes"]) {
    const r = say(t), yes = r.ask.options[0].reply;
    assert.ok(r.actions[0].type === "plan" && !/didn’t understand/.test(r.say), t + " -> " + r.say);
    assert.deepEqual([yes.actions[0].ids, yes.actions[1].patch.appHours[0].ask], [[r.actions[0].plan.id], 15], "every day instead: the plan goes, the group comes");
  }
});
