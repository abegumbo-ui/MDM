import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { buildAgentPolicy, normalizeConfig } from "../src/policy.js";

const kv = new Map();
const env = {
  ADMIN_PASSWORD: "correct horse",
  STATE: {
    get: async (k, t) => (kv.has(k) ? (t === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null),
    put: async (k, v) => void kv.set(k, v),
    delete: async (k) => void kv.delete(k),
    list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  },
};
const req = (path, init) => worker.fetch(new Request("https://x.test" + path, init), env);
const J = { "content-type": "application/json" };

async function adminCookie() {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  return login.headers.get("set-cookie").split(";")[0];
}
async function enroll(cookie, extra) {
  const { code } = await (await req("/api/codes", { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ type: "enroll" }) })).json();
  return (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: extra.model }, ...extra.body }) })).json();
}

test("a phone used offline brings its own settings to the dashboard when it connects", async () => {
  const cookie = await adminCookie();
  const local = { apps: { "com.example.game": { mode: "block" } }, blockUnlisted: true, restrictions: { factoryResetDisabled: true } };
  const { token } = await enroll(cookie, { model: "Offline1", body: { config: local, known: ["com.example.game", "bad name!"] } });
  assert.ok(token);
  const dev = (await (await req("/api/devices", { headers: { cookie } })).json()).find((d) => d.name.endsWith("Offline1"));
  const rec = JSON.parse(kv.get(`device:${dev.id}`));
  assert.equal(rec.config.blockUnlisted, true);
  assert.equal(rec.config.apps["com.example.game"].mode, "block");
  assert.deepEqual(rec.known, ["com.example.game"], "only real package names are kept");
});

test("a deleted phone can be restored for 30 days, with the same login and settings", async () => {
  const cookie = await adminCookie();
  const { token } = await enroll(cookie, { model: "Oops1", body: {} });
  const dev = (await (await req("/api/devices", { headers: { cookie } })).json()).find((d) => d.name.endsWith("Oops1"));
  await req(`/api/devices/${dev.id}/config`, { method: "PUT", headers: { cookie, ...J }, body: JSON.stringify({ blockUnlisted: true }) });
  assert.equal((await req(`/api/devices/${dev.id}?lost=1`, { method: "DELETE", headers: { cookie } })).status, 200);
  assert.equal(kv.has(`device:${dev.id}`), false);
  const sync = () => req("/agent/sync", { method: "POST", headers: { ...J, authorization: `Bearer ${token}` }, body: "{}" });
  assert.equal((await sync()).status, 401, "while deleted the phone is not let in");
  const listed = await (await req("/api/deleted-devices", { headers: { cookie } })).json();
  assert.ok(listed.some((d) => d.id === dev.id));
  assert.equal((await req(`/api/deleted-devices/${dev.id}/restore`, { method: "POST", headers: { cookie, ...J }, body: "{}" })).status, 200);
  assert.equal(JSON.parse(kv.get(`device:${dev.id}`)).config.blockUnlisted, true, "settings came back");
  assert.equal((await sync()).status, 200, "the phone's old login works again");
  assert.equal((await req(`/api/deleted-devices/${dev.id}/restore`, { method: "POST", headers: { cookie, ...J }, body: "{}" })).status, 404, "only once");
});

test("automatic screenshots and faster internet reach the phone; odd values are refused", () => {
  assert.equal(buildAgentPolicy({ autoShotEvery: 30, filterFast: true }, []).autoShotEvery, 30);
  assert.equal(buildAgentPolicy({ filterFast: true }, []).filterFast, true);
  assert.equal(normalizeConfig({ autoShotEvery: 1 }).autoShotEvery, 0, "only 15, 30, 60 or 120 minutes");
  assert.equal(normalizeConfig({}).filterFast, false);
});
