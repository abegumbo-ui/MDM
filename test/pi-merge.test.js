import test from "node:test";
import assert from "node:assert/strict";
import { mergePhoneRecords } from "../pi/sync.mjs";

// When the Pi takes back what Cloudflare saved while a phone used it, a phone's settings are decided field by field against what
// the Pi last copied to Cloudflare. Seen 2026-12-04: after a Pi restart, Cloudflare's older settings replaced an app the Pi had
// allowed a minute before, and the phone hid the app again.
const rec = (o) => JSON.stringify(o);

test("a setting changed on the Pi after the last copy is kept when Cloudflare did not change it", () => {
  const base = { config: { apps: {} }, queue: [] };
  const pi = { id: "d", lastSeen: 10, config: { apps: { "com.x": { mode: "allow" } }, selfUpdateApps: ["com.x"] }, queue: [] };
  const cf = { id: "d", lastSeen: 20, config: { apps: {} }, queue: [], events: ["checked in on Cloudflare"] };
  const out = JSON.parse(mergePhoneRecords(rec(pi), rec(cf), { real: base }));
  assert.equal(out.config.apps["com.x"].mode, "allow", "the Pi's newer setting stays");
  assert.deepEqual(out.config.selfUpdateApps, ["com.x"]);
  assert.deepEqual(out.events, ["checked in on Cloudflare"], "routine state from whichever server saw the phone last");
});

test("a change made on Cloudflare during the outage wins; both changed: merged key by key", () => {
  const base = { config: { apps: {}, blockAds: false }, queue: [{ id: "c1" }] };
  const pi = { lastSeen: 30, config: { apps: { "com.x": { mode: "allow" } }, blockAds: false }, queue: [{ id: "c1" }] };
  const cf = { lastSeen: 20, config: { apps: {}, blockAds: true }, queue: [] }; // an admin on Cloudflare, and the phone took its command there
  const out = JSON.parse(mergePhoneRecords(rec(pi), rec(cf), { real: base }));
  assert.equal(out.config.blockAds, true, "Cloudflare's change");
  assert.equal(out.config.apps["com.x"].mode, "allow", "and the Pi's own change, both kept");
  assert.deepEqual(out.queue, [], "the command the phone already took on Cloudflare is not sent again");
});

test("nothing known about the last copy: the Pi (main server) keeps its settings", () => {
  const pi = { lastSeen: 10, config: { apps: { "com.x": { mode: "allow" } } } };
  const cf = { lastSeen: 20, config: { apps: {} }, events: ["e"] };
  const out = JSON.parse(mergePhoneRecords(rec(pi), rec(cf), undefined));
  assert.equal(out.config.apps["com.x"].mode, "allow");
  assert.deepEqual(out.events, ["e"]);
});

test("a copy that was under way when the Pi restarted is not taken for a change made on Cloudflare", async () => {
  const { startReplication } = await import("../pi/sync.mjs");
  const before = { id: "1", lastSeen: 1, cfgAt: 1, config: { plan: "apps", store: true } }, calls = { ...before, cfgAt: 2, config: { plan: "calls", store: false } }, strict = { ...before, lastSeen: 9, cfgAt: 3, config: { plan: "strict", store: true } };
  const last = { real: { ...before }, sending: { ...calls } };
  assert.deepEqual(JSON.parse(mergePhoneRecords(JSON.stringify(strict), JSON.stringify(calls), last)).config, strict.config, "what the parent chose after the restart stays");
  assert.equal(JSON.parse(mergePhoneRecords(JSON.stringify(strict), JSON.stringify(calls), { real: before })).config.plan, "strict", "without that note: the newer of two changes wins");
  const onCf = { ...calls, cfgAt: 5, config: { plan: "calls", store: false, added: 1 } };
  assert.equal(JSON.parse(mergePhoneRecords(JSON.stringify({ ...strict, config: calls.config, cfgAt: 2 }), JSON.stringify(onCf), last)).config.added, 1, "a real change on Cloudflare still comes back");
  // The note is on the disk before anything is sent.
  const map = new Map([["repl:imported", { t: "s", v: "1" }]]);
  const kv = { map, inflate: (r) => r, async put(k, v) { map.set(k, { t: "s", v }); }, replaceAll() {} };
  let noted = null;
  const answer = (data) => ({ status: 200, text: async () => JSON.stringify(data) });
  const r = startReplication({ kv, vars: { REPLICA_SECRET: "x", BACKUP_URL: "https://b.example" }, fetchFn: async (u) => { if (u.endsWith("/replicate")) noted = JSON.parse(map.get("repl:copied").v); return answer({ ok: true }); } });
  kv.onChange("device:1", { t: "s", v: JSON.stringify(calls) });
  await r.flush();
  r.stop();
  assert.deepEqual(noted[0][1].sending.config, calls.config);
  const after = JSON.parse(map.get("repl:copied").v)[0][1];
  assert.deepEqual([after.real.config, after.sending], [calls.config, undefined], "and closed once it arrived");
});
