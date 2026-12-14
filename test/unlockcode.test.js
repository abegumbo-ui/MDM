import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { normalizeConfig, buildAgentPolicy, normalizeUnlockRules } from "../src/policy.js";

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

test("the user code's rules: sites, apps and the Play Store on, 1 hour at most, gambling/drugs/scams locked, by default", () => {
  assert.deepEqual(normalizeConfig({}).unlockCodeRules, { sites: true, apps: true, store: true, maxMinutes: 60, lockedKinds: ["gambling", "drugs", "scams"] });
  const r = normalizeUnlockRules({ sites: false, maxMinutes: 5000, lockedKinds: ["piracy", "adult", "piracy", "junk"] });
  assert.equal(r.sites, false);
  assert.equal(r.maxMinutes, 1440, "at most a day");
  assert.deepEqual(r.lockedKinds, ["piracy"], "unknown kinds dropped (adult is always locked on the phone anyway)");
  assert.equal(normalizeUnlockRules({ maxMinutes: 3 }).maxMinutes, 60, "less than 15 minutes is not allowed");
  assert.deepEqual(buildAgentPolicy({ unlockCodeRules: { apps: false } }, []).unlockCodeRules.apps, false, "the phone is told");
});

test("the user code is set and removed separately from the administrator code, and only its hash reaches the phone", async () => {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const { code } = await (await req("/api/codes", { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "T" } }) })).json();
  const auth = { ...J, authorization: `Bearer ${token}` };
  const sync = async () => await (await req("/agent/sync", { method: "POST", headers: auth, body: "{}" })).json();
  const device = async () => (await (await req("/api/devices", { headers: { cookie } })).json())[0];
  const d = await device();
  assert.equal(d.unlockCodeSet, false);
  assert.equal((await sync()).unlockCode, null);

  const bad = await req(`/api/devices/${d.id}/unlock-code`, { method: "PUT", headers: { ...J, cookie }, body: JSON.stringify({ salt: "nope", hash: "nope" }) });
  assert.equal(bad.status, 400);
  const salt = "a".repeat(32), hash = "b".repeat(64);
  assert.equal((await req(`/api/devices/${d.id}/unlock-code`, { method: "PUT", headers: { ...J, cookie }, body: JSON.stringify({ salt, hash }) })).status, 200);
  assert.equal((await device()).unlockCodeSet, true);
  assert.equal((await device()).masterSet, false, "the administrator code is a different thing");
  const reply = await sync();
  assert.equal(reply.unlockCode.salt, salt);
  assert.equal(reply.unlockCode.hash, hash);
  assert.equal(reply.master, null);

  await req(`/api/devices/${d.id}/unlock-code`, { method: "DELETE", headers: { cookie } });
  assert.equal((await device()).unlockCodeSet, false);
  assert.equal((await sync()).unlockCode, null);
});

test("the dashboard shows the codes themselves; the phone still gets only the hash", async () => {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const { code } = await (await req("/api/codes", { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "Show" } }) })).json();
  const auth = { ...J, authorization: `Bearer ${token}` };
  const sync = async (body = {}) => await (await req("/agent/sync", { method: "POST", headers: auth, body: JSON.stringify(body) })).json();
  const device = async () => (await (await req("/api/devices", { headers: { cookie } })).json()).find((x) => x.info && x.info.model === "Show");
  const d = await device();
  const salt = "c".repeat(32), hash = "d".repeat(64);

  await req(`/api/devices/${d.id}/master`, { method: "PUT", headers: { ...J, cookie }, body: JSON.stringify({ salt, hash, code: "secret42" }) });
  await req(`/api/devices/${d.id}/unlock-code`, { method: "PUT", headers: { ...J, cookie }, body: JSON.stringify({ salt, hash, code: "1234" }) });
  let x = await device();
  assert.equal(x.masterCode, "secret42");
  assert.equal(x.unlockCodeShown, "1234");
  const reply = await sync();
  assert.equal(JSON.stringify(reply).includes("secret42"), false, "the code itself never goes to the phone");
  assert.equal(JSON.stringify(reply).includes("\"1234\""), false);

  // Chosen on the phone: shown too. A phone that does not send it: unknown (not the old one).
  await sync({ masterRev: Date.now() + 1000, masterValue: { salt, hash: "e".repeat(64), iterations: 10000, code: "phonecode" } });
  assert.equal((await device()).masterCode, "phonecode");
  await sync({ masterRev: Date.now() + 5000, masterValue: { salt, hash: "f".repeat(64), iterations: 10000 } });
  assert.equal((await device()).masterCode, null);

  await req(`/api/devices/${d.id}/master`, { method: "DELETE", headers: { cookie } });
  x = await device();
  assert.equal(x.masterSet, false);
  assert.equal(x.masterCode, null);
});
