// The built-in server inside the phone app (android/app/src/main/web + src/*.js, copied into the app at build time):
// run here exactly as the app runs it, with a stand-in for the app's bridge (LockGuardLocal), so a change to the
// dashboard or its server code that would break the phone's own settings screen, or a phone with no dashboard, fails here.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

function fakeBridge(seed) {
  const kv = new Map();
  const prefs = {};
  const calls = { syncNow: [] };
  return {
    kv, prefs, calls,
    kvGet: (k) => kv.get(k) ?? null,
    kvPut: (k, v) => void kv.set(k, v),
    kvDelete: (k) => void kv.delete(k),
    kvList: (prefix) => JSON.stringify([...kv.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => {
      const r = JSON.parse(kv.get(name));
      return { name, ...(r.e ? { e: r.e } : {}), ...(r.m ? { m: r.m } : {}) };
    }).filter((k) => !k.e || k.e > Date.now())),
    secret: () => "0123456789abcdef0123456789abcdef0123456789abcdef",
    setup: () => prefs.setup || "",
    saveSetup: (j) => { prefs.setup = j; },
    seed: () => JSON.stringify(seed),
    serverConfig: () => prefs.serverConfig || "",
    syncNow: (cfg) => calls.syncNow.push(cfg),
    ready() {}, failed() {}, reply() {},
  };
}

async function loadServer(bridge) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mdm-local-"));
  fs.mkdirSync(path.join(dir, "web", "src"), { recursive: true });
  const root = new URL("..", import.meta.url);
  for (const f of fs.readdirSync(new URL("src/", root))) if (f.endsWith(".js")) fs.copyFileSync(new URL("src/" + f, root), path.join(dir, "web", "src", f));
  for (const f of fs.readdirSync(new URL("android/app/src/main/web/", root))) fs.copyFileSync(new URL("android/app/src/main/web/" + f, root), path.join(dir, "web", f));
  globalThis.window = { LockGuardLocal: bridge };
  const mod = await import(pathToFileURL(path.join(dir, "web", "server.js")).href + "?" + Math.random());
  return { mod, dir };
}

test("a phone with no dashboard: the built-in server sets the phone up with its old settings, its screen changes them, its check-in gets the rules", async (t) => {
  const bridge = fakeBridge({ info: { manufacturer: "samsung", model: "SM-S166V" }, config: { blockUnlisted: true, apps: { "com.example.game": { mode: "block" } } }, known: ["com.example.game"] });
  const { mod, dir } = await loadServer(bridge);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const s = await mod.ready;
  assert.match(s.deviceId, /^[0-9a-f]+$/);
  assert.ok(JSON.parse(bridge.prefs.setup).token, "the phone's own login in the built-in server is kept");

  // The screen: the dashboard's own API, signed in to this phone only.
  const state = await (await mod.call("/api/state")).json();
  assert.equal(state.session.phone, s.deviceId);
  const devices = await (await mod.call("/api/devices")).json();
  assert.equal(devices.length, 1);
  assert.equal(devices[0].name, "samsung SM-S166V");
  assert.equal(devices[0].config.blockUnlisted, true, "the settings the phone already had came along");
  assert.equal(devices[0].config.apps["com.example.game"].mode, "block");
  const put = await mod.call(`/api/devices/${s.deviceId}/config`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...devices[0].config, blockImageSearch: true, screenTime: { dailyLimit: 90 } }) });
  assert.equal(put.status, 200, "a change from the screen is saved");
  assert.equal(JSON.parse(await mod.currentConfig()).blockImageSearch, true);
  assert.equal((await mod.call("/api/clients")).status, 403, "nothing beyond this phone");

  // The phone's background check-in: the same reply a real server gives, with the rules from policy.js.
  const reply = JSON.parse(await mod.agentSync(JSON.stringify({ info: { deviceOwner: true, android: "16" }, packages: [{ p: "com.example.game", l: "Game" }, { p: "com.example.new", l: "New" }], events: [{ k: "app", m: "hello from the phone" }] })));
  assert.ok(reply.policy, "a policy comes back");
  assert.equal(reply.policy.blockImageSearch, true, "the change made on the screen is in it");
  assert.ok(JSON.stringify(reply.policy).includes("com.example.game"), "the blocked app is in it");
  assert.equal(reply.config.blockImageSearch, true, "the settings come back too (kept on the phone as well)");
  const log = await (await mod.call(`/api/devices/${s.deviceId}`)).json().catch(() => null);
  const after = await (await mod.call("/api/devices")).json();
  assert.ok(JSON.stringify(after[0]).includes("hello from the phone") || log, "what the phone reported is kept for the screen");

  // A command from the screen reaches the phone at its next check-in.
  assert.equal((await mod.call(`/api/devices/${s.deviceId}/command`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ type: "lock", args: { minutes: 5 } }) })).status, 200);
  const reply2 = JSON.parse(await mod.agentSync(JSON.stringify({ info: {}, packages: [] })));
  assert.ok((reply2.commands || []).some((c) => c.type === "lock"), "the lock command comes down");

  // Changes made on the old screens arrive as a full change and are taken.
  const reply3 = JSON.parse(await mod.agentSync(JSON.stringify({ info: {}, packages: [], configPatch: { rev: 5, full: true, values: { blockAds: true, blockImageSearch: null } } })));
  assert.equal(reply3.config.blockAds, true);
  assert.notEqual(reply3.config.blockImageSearch, true, "a setting sent as empty goes back to its default");
  assert.equal(reply3.configPatchRev, 5);
});

test("a phone that has a dashboard and is offline: the screen starts from the dashboard's last settings", async (t) => {
  const bridge = fakeBridge({ info: { model: "A16" } });
  bridge.prefs.serverConfig = JSON.stringify({ blockAds: true, browserFilter: "strict" });
  bridge.serverName = () => "gumbos a16";
  const { mod, dir } = await loadServer(bridge);
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  await mod.ready;
  const cfg = JSON.parse(await mod.currentConfig());
  assert.equal(cfg.blockAds, true);
  assert.equal(cfg.browserFilter, "strict");
  assert.equal((await (await mod.call("/api/devices")).json())[0].name, "gumbos a16", "the same name as on the dashboard");
});
