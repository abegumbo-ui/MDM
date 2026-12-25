import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { NEW_PHONE_LOCKS, cleanStartConfig, normalizeConfig, buildAgentPolicy, RESTRICTIONS } from "../src/policy.js";

// A phone enrolled now starts locked against getting around LockGuard (asked for 2026-12-21), with porn closed and everything else on the web still open.
// Phones enrolled before keep what they have.
test("the clean start has the protective locks, Inspection and porn closed, and nothing else chosen", () => {
  const cfg = normalizeConfig(cleanStartConfig());
  assert.ok(Object.keys(RESTRICTIONS).length > 5);
  for (const k of Object.keys(RESTRICTIONS)) assert.equal(cfg.restrictions[k], NEW_PHONE_LOCKS.includes(k), "restriction: " + k);
  for (const k of NEW_PHONE_LOCKS) assert.ok(RESTRICTIONS[k], "a real restriction: " + k);
  assert.equal(cfg.browserFilter, "custom");
  assert.deepEqual(cfg.filterKinds, ["adult"], "adult sites are closed from the first minute, and no other kind");
  assert.equal(cfg.openWeb, false);
  assert.equal(cfg.youtubeMode, "open");
  assert.equal(cfg.tlsInspection, true, "Inspection is on by itself: without it nothing is filtered inside Chrome");
  assert.equal(cfg.autoUpdate, true, "automatic updates are still on for a new phone");
  assert.equal(cfg.blockImages, false);
  assert.equal(cfg.safeSearch, true);
  const policy = buildAgentPolicy(cfg, [], {});
  assert.deepEqual([...policy.restrictions].sort(), [...NEW_PHONE_LOCKS.map((k) => RESTRICTIONS[k].key), "no_config_credentials"].sort(), "only the locks are sent to the phone, and the one that keeps Inspection's certificate on it");
  for (const r of ["no_factory_reset", "no_safe_boot", "no_debugging_features", "no_config_vpn", "disallow_config_private_dns"]) assert.ok(policy.restrictions.includes(r), r);
  assert.equal(policy.youtubeMode, "open");
  assert.equal(policy.safeSearch, true);
  assert.deepEqual(policy.filterExtras, ["adult"]);
});

function boot() {
  const kv = new Map();
  const env = {
    ADMIN_PASSWORD: "pw",
    STATE: {
      get: async (k, t) => (kv.has(k) ? (t === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null),
      put: async (k, v) => void kv.set(k, v),
      delete: async (k) => void kv.delete(k),
      list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
    },
  };
  return { kv, call: (path, init = {}) => worker.fetch(new Request("https://x.test" + path, init), env) };
}
const J = { "content-type": "application/json" };

test("a phone that enrolls now gets the clean start; a phone enrolled before keeps the old defaults", async () => {
  const { kv, call } = boot();
  const login = await call("/login", { method: "POST", body: new URLSearchParams({ password: "pw" }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const code = (await (await call("/api/codes", { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ type: "enroll" }) })).json()).code;
  const enrolled = await (await call("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { manufacturer: "x", model: "NewPhone", versionCode: 999999 } }) })).json();
  const sync = await (await call("/agent/sync", { method: "POST", headers: { ...J, authorization: "Bearer " + enrolled.token }, body: JSON.stringify({ info: { versionCode: 999999 }, packages: [] }) })).json();
  assert.equal(sync.policy.restrictions.length, NEW_PHONE_LOCKS.length + 1, "a new phone starts with the protective locks, and the certificate's");
  assert.equal(sync.policy.tlsInspection, true);
  assert.equal(sync.policy.youtubeMode, "open");
  assert.deepEqual([sync.policy.filterExtras, sync.policy.safeSearch], [["adult"], true], "porn is closed in the very first answer it gets");
  assert.equal(sync.policy.autoUpdate, true);

  const oldId = "0123456789abcdef";
  const secret = "ab".repeat(24);
  const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret))).toString("hex");
  kv.set("device:" + oldId, JSON.stringify({ id: oldId, name: "old phone", tokenHash: hash, lastSeen: Date.now(), info: {}, packages: [] }));
  const oldSync = await (await call("/agent/sync", { method: "POST", headers: { ...J, authorization: "Bearer " + oldId + "." + secret }, body: JSON.stringify({ info: { versionCode: 1 }, packages: [] }) })).json();
  assert.ok(oldSync.policy.restrictions.length > 0, "an older phone keeps its protective defaults");
  assert.equal(oldSync.policy.autoUpdate, false);
});
