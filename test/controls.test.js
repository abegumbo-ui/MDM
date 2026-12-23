import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { buildAgentPolicy, normalizeConfig, normalizeModeNow, normalizeBlockLooks, DEFAULT_MODES } from "../src/policy.js";
import { inQuietHours, mergeAlerts, sendAlert, flushHeldAlerts, DEFAULT_ALERTS } from "../src/alerts.js";

const kvEnv = () => {
  const kv = new Map();
  return { kv, env: { ADMIN_PASSWORD: "pw", STATE: {
    get: async (k, t) => (kv.has(k) ? (t === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null),
    put: async (k, v) => void kv.set(k, v), delete: async (k) => void kv.delete(k),
    list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) } } };
};

test("modes: School, Bedtime and Travel to start with; a running one reaches the phone, locks the clock and ends", () => {
  assert.deepEqual(normalizeConfig({}).modes.map((m) => m.name), DEFAULT_MODES.map((m) => m.name));
  assert.deepEqual(normalizeConfig({ modes: [] }).modes, [], "all deleted stays deleted");
  const p = buildAgentPolicy(normalizeConfig({ modeNow: { name: "School", until: Date.now() + 3600e3, allowApps: ["com.example.calc", "bad pkg!"], noInternet: true } }), [], {});
  assert.deepEqual(p.modeNow.allowApps, ["com.example.calc"]);
  assert.equal(p.modeNow.noInternet, true);
  assert.ok(p.restrictions.includes("no_config_date_time"));
  assert.equal(normalizeModeNow({ name: "School", until: Date.now() - 1 }), null);
});

test("block page design: only known colors, short pictures and real apps are kept", () => {
  const l = normalizeBlockLooks({ "*": { title: " {app}  is  closed ", color: "#0F766E", icon: "🔒", noCode: true }, "com.a.b": { color: "red", icon: "<b>" }, "no good!": { title: "x" } });
  assert.deepEqual(l, { "*": { title: "{app} is closed", color: "#0F766E", icon: "🔒", noCode: true } });
});

test("quiet hours: past midnight, held, one message afterwards, and a call for help never waits", async () => {
  const a = { ...mergeAlerts(DEFAULT_ALERTS, { quiet: true, quietFrom: "22:00", quietTo: "07:00", quietTz: "America/New_York" }), url: "https://hooks.example.com/x" };
  const night = Date.parse("2026-12-22T04:00:00Z"), noon = Date.parse("2026-12-22T17:00:00Z"); // 11 PM and noon in New York
  assert.equal(inQuietHours(a, night), true);
  assert.equal(inQuietHours(a, noon), false);
  assert.equal(mergeAlerts(a, { quietTz: "Not/AZone" }).quietTz, "America/New_York");
  const { kv, env } = kvEnv();
  kv.set("alerts", JSON.stringify(a));
  const sent = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (u, o) => { sent.push(JSON.parse(o.body).text); return { ok: true, status: 200 }; };
  try {
    await sendAlert(env, "Phone", "one", a, { now: night });
    await sendAlert(env, "Phone", "two", a, { now: night });
    assert.equal(sent.length, 0);
    await sendAlert(env, "Phone", "HELP", a, { now: night, urgent: true });
    assert.equal(sent.length, 1);
    assert.equal(await flushHeldAlerts(env, night), false);
    assert.equal(await flushHeldAlerts(env, noon), true);
    assert.equal(sent.length, 2);
    assert.match(sent[1], /one[\s\S]*two/);
    assert.equal(await flushHeldAlerts(env, noon + 900e3), false, "only once");
  } finally {
    globalThis.fetch = real;
  }
});

test("copying chosen parts leaves the rest alone and can be undone", async () => {
  const { kv, env } = kvEnv();
  const call = (p, init = {}) => worker.fetch(new Request("https://x.test" + p, init), env);
  const cookie = (await call("/login", { method: "POST", body: new URLSearchParams({ password: "pw" }) })).headers.get("set-cookie").split(";")[0];
  const from = "aaaaaaaaaaaaaaaa", to = "bbbbbbbbbbbbbbbb";
  const mk = (id, name, config) => kv.set("device:" + id, JSON.stringify({ id, name, tokenHash: "x", lastSeen: Date.now(), info: {}, packages: [], config: normalizeConfig(config) }));
  mk(from, "From", { screenTime: { dailyLimit: 45 }, maxVolume: 30, modeNow: { name: "School", until: Date.now() + 1e7 } });
  mk(to, "To", { screenTime: { dailyLimit: 200 }, maxVolume: 80 });
  const cfg = () => JSON.parse(kv.get("device:" + to)).config;
  const H = { "content-type": "application/json", cookie };
  const copy = (parts) => call(`/api/devices/${to}/clone-from`, { method: "POST", headers: H, body: JSON.stringify({ sourceId: from, parts }) });
  const volume = cfg().maxVolume;
  assert.equal((await copy([])).status, 400);
  assert.equal((await copy(["time"])).status, 200);
  assert.equal(cfg().screenTime.dailyLimit, 45);
  assert.equal(cfg().maxVolume, volume, "not a chosen part");
  assert.equal(cfg().modeNow, null, "what runs right now is not copied");
  const h = (await (await call(`/api/devices/${to}/config-history`, { headers: { cookie } })).json()).history;
  assert.match(h[0].changes[0], /copied from From/);
  await call(`/api/devices/${to}/config-history`, { method: "PUT", headers: H, body: JSON.stringify({ at: h[0].at }) });
  assert.equal(cfg().screenTime.dailyLimit, 200);
});

test("a phone's settings carry when they changed; the backup's own tidying never makes old settings look new", async () => {
  const { stampConfig } = await import("../src/index.js");
  const pi = { ROLE: "main" }, cf = { ROLE: "backup" };
  const d = { config: { a: 1 } };
  stampConfig(pi, d);
  const first = d.cfgAt;
  assert.ok(first > 0);
  stampConfig(pi, d);
  assert.equal(d.cfgAt, first, "nothing changed");
  const copy = JSON.parse(JSON.stringify(d));
  d.config.a = 2;
  stampConfig(pi, d);
  assert.ok(d.cfgAt > first, "a change on the Pi is newer");
  copy.config.b = 1;
  stampConfig(cf, copy);
  assert.equal(copy.cfgAt, first, "the backup tidied its old copy: still old");
  copy.config.a = 3;
  stampConfig(cf, copy, true);
  assert.ok(copy.cfgAt > first, "a change saved on the backup's dashboard counts");
});

test("our own Browser, YouTube and Music can be kept open in a mode, like any app", () => {
  const ours = ["com.familymdm.agent.browser", "com.familymdm.agent.youtube", "com.familymdm.agent.music"];
  const p = buildAgentPolicy(normalizeConfig({ modeNow: { name: "School", until: Date.now() + 3600e3, allowApps: ours } }), [], {});
  assert.deepEqual(p.modeNow.allowApps, ours);
});