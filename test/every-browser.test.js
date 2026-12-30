// Inspection on by itself, every browser filtered whatever it is called, apps from a file kept offline, no pictures in Maps and Waze.
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeConfig, buildAgentPolicy, cleanStartConfig, summarizeConfigChange, normalizeFileAppsLet } from "../src/policy.js";
import { assistantReply } from "../src/assistant.js";
import { applyPlan } from "../src/plans.js";
import { deniedConfigKeys } from "../src/perms.js";
import worker from "../src/index.js";

const F1 = "a".repeat(24), F2 = "b".repeat(24), S = "c".repeat(24);

test("Inspection is on by itself: for a new phone, and for one that started with it off without anyone choosing that", () => {
  assert.equal(normalizeConfig(cleanStartConfig()).tlsInspection, true);
  assert.equal(normalizeConfig({}).tlsInspection, true);
  const old = normalizeConfig({ openWeb: true, tlsInspectionOff: true, tlsInspection: false });
  assert.deepEqual([old.tlsInspection, old.tlsInspectionOff, old.inspectionV], [true, false, 2]);
  assert.equal(buildAgentPolicy(old, []).tlsInspection, true);
  assert.ok(buildAgentPolicy(old, []).restrictions.includes("no_config_credentials"), "the child cannot take the certificate away");
});

test("a phone whose whole filter the parent switched off gets nothing switched on by itself", () => {
  const cfg = normalizeConfig({ openWeb: true, tlsInspectionOff: true, networkFilterOff: true });
  assert.deepEqual([cfg.tlsInspection, cfg.networkFilterOff], [false, true]);
  assert.equal(normalizeConfig(cfg).tlsInspection, false, "also after it was saved");
  assert.equal(normalizeConfig({ networkFilterOff: true }).tlsInspection, true, "never said anything about Inspection: as before");
});

test("the parent's own switch turns it off, and it stays off", () => {
  const cfg = normalizeConfig({ openWeb: true });
  cfg.tlsInspection = false;
  cfg.tlsInspectionOff = true; // what the switch on the page does
  const saved = normalizeConfig(JSON.parse(JSON.stringify(normalizeConfig(cfg))));
  assert.deepEqual([saved.tlsInspection, saved.tlsInspectionOff], [false, true]);
  assert.deepEqual(summarizeConfigChange(normalizeConfig({}), saved).filter((l) => /inspection/i.test(l)), ["Browser inspection: off"]);
  saved.tlsInspectionOff = false;
  assert.equal(normalizeConfig(saved).tlsInspection, true);
});

test("the phone is told which 'not filtered' apps the parent chose, so it can take any browser off the rest by itself", () => {
  const p = buildAgentPolicy(normalizeConfig({ filterSkipApps: ["com.bank.app"] }), ["com.bank.app", "com.kid.calculator", "com.android.chrome"]);
  assert.deepEqual(p.filterSkipOwn, ["com.bank.app", "com.google.android.projection.gearhead"]);
  assert.deepEqual(p.filterSkipApps.sort(), ["com.bank.app", "com.google.android.projection.gearhead", "com.kid.calculator"]);
});

test("apps from a file have no internet unless the parent says so", () => {
  const cfg = normalizeConfig({});
  assert.deepEqual(buildAgentPolicy(cfg, []).fileApps, { open: false, let: {} });
  const let1 = normalizeConfig({ fileAppsLet: { "com.kid.calc": { f: F1 }, "com.mod.app": { s: S, f: F1 }, "bad name!": { f: F1 }, "com.x": { f: "nope" }, "com.y": null } });
  assert.deepEqual(let1.fileAppsLet, { "com.kid.calc": { f: F1 }, "com.mod.app": { s: S } });
  assert.deepEqual(buildAgentPolicy(let1, []).fileApps.let, let1.fileAppsLet);
  assert.deepEqual(normalizeFileAppsLet([1, 2]), {});
  assert.deepEqual(summarizeConfigChange(cfg, let1).filter((l) => /file/.test(l)), ["Apps from a file that may go online: com.kid.calc, com.mod.app"]);
  assert.equal(buildAgentPolicy(normalizeConfig({ fileAppsOpen: true }), []).fileApps.open, true);
});

test("no pictures in Google Maps and in Waze: two switches", () => {
  assert.deepEqual(buildAgentPolicy(normalizeConfig({}), []).picturesOffIn, []);
  assert.deepEqual(buildAgentPolicy(normalizeConfig({ mapsNoPictures: true }), []).picturesOffIn, ["com.google.android.apps.maps"]);
  assert.deepEqual(buildAgentPolicy(normalizeConfig({ mapsNoPictures: true, wazeNoPictures: true }), []).picturesOffIn, ["com.google.android.apps.maps", "com.waze"]);
  assert.deepEqual(summarizeConfigChange(normalizeConfig({}), normalizeConfig({ wazeNoPictures: true })).filter((l) => /Pictures in/.test(l)), ["Pictures in Waze: hidden"]);
  for (const [id, hidden] of [["calls", true], ["chosen", true], ["apps", true], ["filtered", false]]) {
    const c = applyPlan({}, [], { id });
    assert.deepEqual([c.mapsNoPictures, c.wazeNoPictures], [hidden, hidden], id);
  }
});

test("someone who may only change websites can set the pictures, not the apps from a file", () => {
  const before = normalizeConfig({}), after = normalizeConfig({ mapsNoPictures: true, wazeNoPictures: true, fileAppsOpen: true, fileAppsLet: { "com.kid.calc": { f: F1 } } });
  assert.deepEqual(deniedConfigKeys(before, after, new Set(["browser"])), ["fileAppsLet", "fileAppsOpen"]);
  assert.deepEqual(deniedConfigKeys(before, after, new Set(["apps"])), ["mapsNoPictures", "wazeNoPictures"]);
});

const ctx = { apps: [{ p: "com.google.android.apps.maps", l: "Maps" }, { p: "com.waze", l: "Waze" }, { p: "com.kid.calc", l: "Calculator" }], config: normalizeConfig({}), requests: [] };
const patch = (text) => { const r = assistantReply(text, ctx); return r.actions && r.actions[0] && r.actions[0].patch; };

test("Abe hides the pictures, and never shows them again", () => {
  assert.deepEqual(patch("hide the pictures in google maps"), { mapsNoPictures: true });
  assert.deepEqual(patch("no photos in waze please"), { wazeNoPictures: true });
  assert.deepEqual(patch("take the pictures out of maps and waze"), { mapsNoPictures: true, wazeNoPictures: true });
  for (const t of ["show the pictures in google maps again", "turn on pictures in waze"]) {
    const r = assistantReply(t, ctx);
    assert.deepEqual(r.actions, [], t);
    assert.match(r.say, /don’t loosen/, t);
  }
});

test("Abe leaves an app from a file to its own card", () => {
  const r = assistantReply("approve the last request", { ...ctx, requests: [{ kind: "fileapp", pkg: "com.kid.calc", label: "Calculator (not from an app store) going online", key: "a:fileapp:com.kid.calc", rkey: "fileapp:com.kid.calc", at: Date.now() }] });
  assert.deepEqual(r.actions, []);
  assert.match(r.say, /its card under Requests/);
});

test("the parent is asked once for each file, and the question goes away with its answer", async () => {
  const kv = new Map();
  const env = {
    ADMIN_PASSWORD: "pw pw pw",
    STATE: {
      get: async (k, t) => (kv.has(k) ? (t === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null),
      put: async (k, v) => void kv.set(k, v),
      delete: async (k) => void kv.delete(k),
      list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
    },
  };
  const J = { "content-type": "application/json" };
  const req = (p, init) => worker.fetch(new Request("https://x.test" + p, init), env);
  const cookie = (await req("/login", { method: "POST", body: new URLSearchParams({ password: "pw pw pw" }) })).headers.get("set-cookie").split(";")[0];
  const { code } = await (await req("/api/codes", { method: "POST", headers: { cookie, ...J }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "G" } }) })).json();
  const id = token.split(".")[0];
  const sync = async (files) => (await req("/agent/sync", { method: "POST", headers: { authorization: `Bearer ${token}`, ...J }, body: JSON.stringify({ info: { model: "G", fileApps: files }, packages: [] }) })).json();
  const phone = async () => (await (await req("/api/devices", { headers: { cookie } })).json()).find((d) => d.id === id);
  const waiting = async () => (await phone()).appRequests.map((r) => [r.kind, r.pkg, r.f, r.by]);
  const calc = (f, st = "closed") => ({ p: "com.kid.calc", l: "Calculator", st, f, s: S, by: "computer" });

  const first = await sync([calc(F1), { p: "com.old.mod", l: "Old", st: "old", s: S }]);
  assert.deepEqual(first.policy.fileApps, { open: false, let: {} });
  assert.deepEqual(await waiting(), [["fileapp", "com.kid.calc", F1, "computer"]], "only the new one is asked about");
  await req(`/api/devices/${id}/app-requests?key=${encodeURIComponent("fileapp:com.kid.calc")}`, { method: "DELETE", headers: { cookie } });
  await sync([calc(F1)]);
  assert.deepEqual(await waiting(), [], "kept offline: not asked again");
  await sync([calc(F2)]);
  assert.deepEqual(await waiting(), [["fileapp", "com.kid.calc", F2, "computer"]], "he changed it: asked again");
  // let online, on the page of the apps instead of on the request
  const cfg = { ...(await phone()).config, fileAppsLet: { "com.kid.calc": { f: F2 } } };
  assert.equal((await req(`/api/devices/${id}/config`, { method: "PUT", headers: { cookie, ...J }, body: JSON.stringify(cfg) })).status, 200);
  const after = await sync([calc(F2)]);
  assert.deepEqual(after.policy.fileApps.let, { "com.kid.calc": { f: F2 } });
  assert.deepEqual(await waiting(), [], "answered there: gone here too");
  await sync([{ ...calc(F1), p: "com.other", f: F1 }]);
  await sync([]);
  assert.deepEqual(await waiting(), [], "the app is gone: so is the question");
});
