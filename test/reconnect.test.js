import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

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
const req = (p, init) => worker.fetch(new Request("https://x.test" + p, init), env);
const J = { "content-type": "application/json" };

test("reconnect code: a phone that lost its sign-in goes back to its own record, settings kept", async () => {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: "pw pw pw" }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const { code } = await (await req("/api/codes", { method: "POST", headers: { cookie, ...J }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "S25" } }) })).json();
  const id = token.split(".")[0];
  const rec = JSON.parse(kv.get(`device:${id}`));
  rec.config = { ...(rec.config || {}), blockAds: true };
  kv.set(`device:${id}`, JSON.stringify(rec));

  const re = await (await req("/api/codes", { method: "POST", headers: { cookie, ...J }, body: JSON.stringify({ type: "enroll", reconnect: true, deviceId: id }) })).json();
  const back = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code: re.code, info: { model: "S25" } }) })).json();
  assert.equal(back.reconnected, true);
  assert.equal(back.token.split(".")[0], id);
  assert.notEqual(back.token, token);
  const after = JSON.parse(kv.get(`device:${id}`));
  assert.equal(after.config.blockAds, true);
  assert.equal([...kv.keys()].filter((k) => k.startsWith("device:")).length, 1);
  // The new sign-in works; the lost one no longer does.
  assert.equal((await req("/agent/sync", { method: "POST", headers: { authorization: `Bearer ${back.token}`, ...J }, body: "{}" })).status, 200);
  assert.equal((await req("/agent/sync", { method: "POST", headers: { authorization: `Bearer ${token}`, ...J }, body: "{}" })).status, 401);
});
