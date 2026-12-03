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

test("give an app every permission: checked command, and installs can ask for it", async () => {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: "pw pw pw" }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const { code } = await (await req("/api/codes", { method: "POST", headers: { cookie, ...J }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "G" } }) })).json();
  const id = token.split(".")[0];
  const cmd = (type, args) => req(`/api/devices/${id}/command`, { method: "POST", headers: { cookie, ...J }, body: JSON.stringify({ type, args }) });
  assert.equal((await cmd("grantAll", { packageName: "not a package!" })).status, 400);
  assert.equal((await cmd("grantAll", { packageName: "com.example.app" })).status, 200);
  assert.equal((await cmd("install", { url: "https://example.com/a.apk", grantAll: true })).status, 200);
  const sync = await (await req("/agent/sync", { method: "POST", headers: { authorization: `Bearer ${token}`, ...J }, body: "{}" })).json();
  assert.deepEqual(sync.commands.find((c) => c.type === "grantAll").args, { packageName: "com.example.app" });
  assert.equal(sync.commands.find((c) => c.type === "install").args.grantAll, true);
});
