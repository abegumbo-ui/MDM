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
