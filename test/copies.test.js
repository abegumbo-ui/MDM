// A blocked app closes its servers too, so a rebuilt copy of it (Instagram from Piko) can be installed but does not load; and a copy is the kind of app it was made from.
import test from "node:test";
import assert from "node:assert/strict";
import { FAMILIES, copiesIn, copyOf } from "../src/copies.js";
import { buildAgentPolicy, normalizeConfig, summarizeConfigChange } from "../src/policy.js";
import { appKinds, kindOf } from "../src/plans.js";
import { assistantReply } from "../src/assistant.js";
import { setUp } from "./helpers/fake-page.mjs";

const IG = "com.instagram.android", CH = "com.android.chrome", FB = "com.facebook.katana", MSG = "com.facebook.orca";
const PIKO = { p: "com.chat.helper", l: "Chat Helper", o: "com.instagram.modal" }, ODD = { p: "com.some.thing", l: "Thing" };
const PHONE = [{ p: IG, l: "Instagram", k: "SOCIAL" }, { p: CH, l: "Chrome", s: true }, { p: "com.waze", l: "Waze", k: "MAPS_AND_NAVIGATION" }, { p: "com.samsung.part", l: "Part", s: true }, PIKO, ODD];
const build = (c, list = PHONE, more = {}) => buildAgentPolicy(normalizeConfig(c), list.map((a) => a.p), { now: Date.now(), kinds: appKinds(list), copies: copiesIn(list), kindsKnown: true, system: list.filter((a) => a.s).map((a) => a.p), ...more });
const BLOCK = { apps: { [IG]: { mode: "block" } } };

test("a copy is known by its id, its name, or what is inside it, and has the kind of the real app", () => {
  for (const a of [PIKO, { p: "com.instagram.android.piko", l: "Piko" }, { p: "app.morphe.android.instagram", l: "Instagram" }, { p: "x.y.z", l: "InstaPro 2" }]) { assert.equal(copyOf(a).id, "instagram", JSON.stringify(a)); assert.equal(kindOf(a), "social"); }
  assert.equal(kindOf({ p: "a.b.c", l: "Helper", o: "com.ss.android" }), "social");
  assert.equal(copyOf({ p: "a.b.c", l: "Helper", o: "com.snapchat.android" }).id, "snapchat");
  assert.equal(kindOf({ p: "a.b.c", l: "Pics", o: "com.pinterest.activity" }), "social");
  // the real ones, what Google Play knows, and apps that only carry a part of them along
  for (const a of [PHONE[0], { p: "com.repost.app", l: "Instagram Repost", k: "TOOLS" }, { p: "a.b.c", l: "My Game", o: "com.facebook.ads" }, { p: "a.b.c", l: "Threads", o: "com.instagram.barcelona" }, { p: "com.cellularisrael.portal", l: "CI Portal" }, { p: "app.revanced.android.photos", l: "Photos" }, { p: "app.morphe.android.youtube", l: "YouTube" }]) assert.equal(copyOf(a), null, JSON.stringify(a));
  for (const f of FAMILIES) for (const p of f.ids) assert.equal(copyOf({ p, l: f.name }), null);
});

test("blocked Instagram: its servers close in the browsers, in the copy and in apps nobody knows, and nowhere else", () => {
  const p = build(BLOCK);
  assert.ok(p.dnsBlocklist.includes("instagram.com") && p.dnsBlocklist.includes("cdninstagram.com") && !p.dnsBlocklist.includes("fbcdn.net"));
  assert.deepEqual(Object.keys(p.appSiteBlocks).sort(), [PIKO.p, ODD.p].sort(), "those two go through the filter; Waze and the phone's own parts stay around it");
  assert.deepEqual(p.netOff, ["Instagram"]);
  for (const c of [{}, { ...BLOCK, blockNetworks: false }, { ...BLOCK, networkFilterOff: true }, { apps: { [IG]: { mode: "allow" } } }]) { const q = build(c); assert.ok(!(q.dnsBlocklist || []).includes("instagram.com") && !q.netOff && !Object.keys(q.appSiteBlocks).length, JSON.stringify(c)); }
  assert.ok(!build({ apps: { ...BLOCK.apps, [PIKO.p]: { mode: "allow" } } }).appSiteBlocks[PIKO.p], "a copy the parent allowed by hand works");
  assert.ok(!build({ ...BLOCK, filterSkipApps: [ODD.p] }).appSiteBlocks[ODD.p], "sent around the filter by hand");
});

test("blocked ahead, by its kind, and together with the apps that share its servers", () => {
  const without = PHONE.filter((a) => a.p !== IG);
  assert.deepEqual(build(BLOCK, without).netOff, ["Instagram"], "blocked before it is installed");
  assert.ok(build({ blockAppGroups: ["social"] }, without).netOff.includes("TikTok"), "the whole kind is closed");
  assert.ok(build({ blockAppGroups: ["social"], keepPlace: false }).hide.includes(PIKO.p), "and the copy with it");
  assert.ok(!build({}, without).netOff);
  assert.ok(!build({ blockAppGroups: ["social"], apps: { [IG]: { mode: "allow" } } }).netOff.includes("Instagram"), "all but Instagram");
  const fb = [{ p: FB, l: "Facebook", k: "SOCIAL" }, { p: MSG, l: "Messenger", k: "COMMUNICATION" }, PHONE[1]], c = { apps: { [FB]: { mode: "block" } } };
  assert.ok(build(c, fb).dnsBlocklist.includes("facebook.com"), "Messenger goes around the filter: nothing happens to it");
  const fast = build({ ...c, filterFast: true }, fb); // here every app asks the filter for names
  assert.ok(!(fast.dnsBlocklist || []).includes("facebook.com") && fast.appSiteBlocks[CH].includes("facebook.com") && !fast.appSiteBlocks[MSG], "Messenger keeps working");
  assert.ok(!build({ approveNew: true }, PHONE, { known: [CH] }).netOff, "an app that only waits for a yes is not a blocked one");
  assert.match(summarizeConfigChange(normalizeConfig({}), normalizeConfig({ blockNetworks: false })).join(), /websites and copies: left open/);
});

test("WhatsApp stays open while everything around it is blocked", () => {
  const WA = "com.whatsapp", list = [...PHONE, { p: WA, l: "WhatsApp", k: "COMMUNICATION" }, { p: FB, l: "Facebook", k: "SOCIAL" }, { p: "com.gbwhatsapp", l: "GBWhatsApp", o: "com.whatsapp.app" }], allow = { [WA]: { mode: "allow" } };
  for (const c of [{ blockAppGroups: ["social", "messaging"], apps: allow }, { blockUnlisted: true, apps: allow }, { blockAppGroups: ["social"] }, { apps: { [IG]: { mode: "block" }, [FB]: { mode: "block" } } }, { blockAppGroups: ["social", "messaging"], apps: allow, filterFast: true }]) {
    const p = build({ keepPlace: false, ...c }, list);
    assert.ok(!p.hide.includes(WA) && !p.crash?.includes(WA) && !p.netOff.includes("WhatsApp") && !(p.dnsBlocklist || []).some((h) => /whatsapp|wa\.me/.test(h)) && !p.appSiteBlocks[WA], JSON.stringify(c));
    assert.ok(p.netOff.includes("Instagram"));
  }
  assert.ok(build({ keepPlace: false, blockAppGroups: ["messaging"], apps: allow }, list).hide.includes("com.gbwhatsapp"), "a rebuilt WhatsApp is a messaging app too");
  const off = build({ apps: { [WA]: { mode: "block" } } }, list);
  assert.ok(off.netOff.includes("WhatsApp") && off.appSiteBlocks["com.gbwhatsapp"].includes("whatsapp.net"));
});

test("the phone's own list never makes these addresses permanent", async () => {
  const { call, cookie } = await setUp(), J = { "content-type": "application/json" };
  const { code } = await (await call("/api/codes", { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await call("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "M" } }) })).json(), id = token.split(".")[0];
  const sync = async (b) => (await call("/agent/sync", { method: "POST", headers: { ...J, authorization: "Bearer " + token }, body: JSON.stringify({ packages: PHONE, info: {}, ...b }) })).json();
  await sync({});
  await call(`/api/devices/${id}/config`, { method: "PUT", headers: { ...J, cookie }, body: JSON.stringify({ __mergePatch: { ...BLOCK, dnsBlocklist: ["mine.com"] } }) });
  await sync({ dnsBlocklistRev: Date.now() + 1000, dnsBlocklistValue: ["mine.com", "new.com", "instagram.com", "cdninstagram.com"] });
  const d = (await (await call("/api/devices", { headers: { cookie } })).json()).find((x) => x.id === id);
  assert.deepEqual(d.config.dnsBlocklist, ["mine.com", "new.com"]);
  assert.ok(d.applied.dnsBlocklist.includes("instagram.com"));
  assert.deepEqual(d.copies, { [PIKO.p]: "instagram" });
});

test("Abe: what is its package name", () => {
  const say = (t) => assistantReply(t, { apps: PHONE.map((a) => ({ p: a.p, l: a.l, kind: kindOf(a) })), config: {}, history: [] }).say;
  for (const t of ["whats the instagrms packge name", "what is instagram's package name?", "package name of instagram", "instagram package id", "whats the pakage name for instagram"]) assert.equal(say(t), "Instagram: " + IG, t);
  assert.match(say("what is the package name of tiktok"), /can’t find an app called “tiktok”/);
});
