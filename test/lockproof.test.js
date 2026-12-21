import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import worker from "../src/index.js";
import { summarizeConfigChange, buildAgentPolicy, cleanStartConfig, normalizeConfig, hasTimeRules, NEW_PHONE_LOCKS } from "../src/policy.js";
import { KvStore } from "../pi/kv.mjs";

const J = { "content-type": "application/json" };
function boot() {
  const kv = new Map();
  const env = { ADMIN_PASSWORD: "pw", STATE: {
    get: async (k, t) => (kv.has(k) ? (t === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null),
    put: async (k, v) => void kv.set(k, v), delete: async (k) => void kv.delete(k),
    list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) } };
  return { kv, call: (p, init = {}) => worker.fetch(new Request("https://x.test" + p, init), env) };
}

test("a time limit locks the clock even when the switch is off; no time rule leaves it alone", () => {
  const off = normalizeConfig({ ...cleanStartConfig(), restrictions: { ...cleanStartConfig().restrictions, dateTimeDisabled: false } });
  assert.equal(hasTimeRules(off), false);
  assert.ok(!buildAgentPolicy(off, [], {}).restrictions.includes("no_config_date_time"));
  const limited = normalizeConfig({ ...off, screenTime: { dailyLimit: 60 } });
  assert.ok(buildAgentPolicy(limited, [], {}).restrictions.includes("no_config_date_time"));
});

test("'Cut the internet if the filter stops' is off unless chosen, and reaches the phone", () => {
  assert.equal(buildAgentPolicy(normalizeConfig({}), [], {}).filterLockdown, false);
  assert.equal(buildAgentPolicy(normalizeConfig({ filterLockdown: true }), [], {}).filterLockdown, true);
});

test("the dashboard's protection list is the list a new phone starts with", () => {
  const ui = fs.readFileSync(new URL("../src/ui.js", import.meta.url), "utf8");
  const line = ui.split("\n").find((l) => l.startsWith("const CORE_LOCKS="));
  for (const k of NEW_PHONE_LOCKS) assert.ok(line.includes("'" + k + "'"), k);
});

test("settings history: a change can be undone, and the undo can be undone", async () => {
  const { kv, call } = boot();
  const login = await call("/login", { method: "POST", body: new URLSearchParams({ password: "pw" }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const id = "0123456789abcdef";
  kv.set("device:" + id, JSON.stringify({ id, name: "phone", tokenHash: "x", lastSeen: Date.now(), info: {}, packages: [], config: normalizeConfig({ maxVolume: 50 }) }));
  const put = (p, body) => call("/api/devices/" + id + "/" + p, { method: "PUT", headers: { ...J, cookie }, body: JSON.stringify(body) });
  const cfg = () => JSON.parse(kv.get("device:" + id)).config;
  assert.equal((await put("config", { __mergePatch: { restrictions: { cameraDisabled: true } } })).status, 200);
  assert.equal(cfg().restrictions.cameraDisabled, true);
  const hist = async () => (await (await call("/api/devices/" + id + "/config-history", { headers: { cookie } })).json()).history;
  const h1 = await hist();
  assert.equal(h1.length, 1);
  assert.equal(h1[0].cfg, undefined, "the settings themselves are not listed");
  assert.equal((await put("config-history", { at: h1[0].at })).status, 200);
  assert.equal(cfg().restrictions.cameraDisabled, false);
  const h2 = await hist();
  assert.equal(h2.length, 2);
  assert.equal((await put("config-history", { at: h2[0].at })).status, 200);
  assert.equal(cfg().restrictions.cameraDisabled, true);
  assert.equal((await put("config-history", { at: 1 })).status, 404);
  assert.notEqual((await call("/api/devices/" + id + "/config-history")).status, 200, "signed out: nothing");
});

test("the Pi keeps one dated backup a day, the newest 14", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kvb-"));
  const s = new KvStore(dir);
  await s.init();
  await s.put("a", "1");
  let day = Date.UTC(2026, 0, 1);
  s.now = () => day;
  for (let i = 0; i < 20; i++) { s.snapshot(); s.snapshot(); day += 86400000; }
  const list = fs.readdirSync(path.join(dir, "backups"));
  assert.equal(list.length, 14);
  s.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("every saved change has words, so the history never misses one", () => {
  const a = normalizeConfig({});
  assert.deepEqual(summarizeConfigChange(a, normalizeConfig({ filterLockdown: true })), ["Cut the internet if the filter stops: on"]);
  for (const patch of [{ filterFast: true }, { nudityAlerts: true }, { maxVolume: 40 }, { lockedInternet: ["com.example.app"] }, { filterSkipApps: ["com.example.app"] }]) {
    const b = normalizeConfig(patch);
    if (JSON.stringify(a) !== JSON.stringify(b)) assert.ok(summarizeConfigChange(a, b).length > 0, JSON.stringify(patch));
  }
});

test("every restriction has one place on the dashboard, and the groups name only real ones", async () => {
  const { RESTRICTIONS } = await import("../src/policy.js");
  const ui = fs.readFileSync(new URL("../src/ui.js", import.meta.url), "utf8");
  const part = ui.slice(ui.indexOf("const RESTRICTION_GROUPS="), ui.indexOf("let restrictionSearch"));
  const groups = part.slice(0, part.indexOf("const RESTRICTION_WHY"));
  const keys = [...groups.matchAll(/'(\w+Disabled)'/g)].map((m) => m[1]);
  assert.equal(new Set(keys).size, keys.length, "none twice");
  for (const k of [...part.matchAll(/'?(\w+Disabled)'?/g)].map((m) => m[1])) assert.ok(RESTRICTIONS[k], k);
});
