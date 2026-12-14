import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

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

test("a Play Store request can name the one app to update; the parent can update just that app", async () => {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const { code } = await (await req("/api/codes", { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "U" } }) })).json();
  const auth = { ...J, authorization: `Bearer ${token}` };
  await req("/agent/sync", { method: "POST", headers: auth, body: JSON.stringify({ appRequests: [{ kind: "store", pkg: "com.whatsapp", label: "WhatsApp", minutes: 15 }] }) });
  const d = (await (await req("/api/devices", { headers: { cookie } })).json())[0];
  const r = d.appRequests.find((x) => x.kind === "store");
  assert.equal(r.pkg, "com.whatsapp");
  assert.equal(r.label, "WhatsApp");
  assert.equal(r.minutes, 15);

  const ok = await req(`/api/devices/${d.id}/command`, { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ type: "updateApp", args: { packageName: "com.whatsapp" } }) });
  assert.equal(ok.status, 200, await ok.clone().text());
  const reply = await (await req("/agent/sync", { method: "POST", headers: auth, body: "{}" })).json();
  assert.ok(reply.commands.some((c) => c.type === "updateApp" && c.args.packageName === "com.whatsapp"), "the phone is told to update just that app");
});
