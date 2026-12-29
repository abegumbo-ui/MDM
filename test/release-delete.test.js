// Release first, delete after: a released phone stays on the dashboard with its settings and can come back with a reconnect code.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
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
const J = { "content-type": "application/json" };
const req = (p, init) => worker.fetch(new Request("https://x.test" + p, init), env);
const post = (p, body, headers) => req(p, { method: "POST", headers: { ...J, ...headers }, body: JSON.stringify(body) });
let cookie;
const admin = async () => (cookie ||= (await req("/login", { method: "POST", body: new URLSearchParams({ password: "pw pw pw" }) })).headers.get("set-cookie").split(";")[0]);
const code = async (extra = {}) => (await (await post("/api/codes", { type: "enroll", ...extra }, { cookie: await admin() })).json()).code;
const enroll = async (c, extra = {}) => post("/agent/enroll", { code: c, info: { model: "A16" }, ...extra });
const newPhone = async () => { const { token } = await (await enroll(await code())).json(); return { token, id: token.split(".")[0] }; };
const sync = async (token, body = {}) => (await post("/agent/sync", body, { authorization: `Bearer ${token}` }));
const seen = async (id) => (await (await req("/api/devices", { headers: { cookie: await admin() } })).json()).find((d) => d.id === id);
const del = async (id, q = "") => req(`/api/devices/${id}${q}`, { method: "DELETE", headers: { cookie: await admin() } });
const pause = () => new Promise((r) => setTimeout(r, 5));

test("a phone that is still managed cannot be deleted by accident", async () => {
  const p = await newPhone();
  assert.equal((await seen(p.id)).released, 0);
  assert.equal((await del(p.id)).status, 409);
  await post(`/api/devices/${p.id}/command`, { type: "release", args: {} }, { cookie });
  assert.equal((await del(p.id)).status, 409, "asked to let go, but the phone has not said it did");
  assert.ok(await seen(p.id));
  assert.equal((await del(p.id, "?lost=1")).status, 200, "a phone that is lost or broken");
});

test("a released phone stays with its settings, and comes back with a reconnect code", async () => {
  const p = await newPhone();
  await req(`/api/devices/${p.id}/config`, { method: "PUT", headers: { cookie, ...J }, body: JSON.stringify({ blockUnlisted: true }) });
  await post(`/api/devices/${p.id}/command`, { type: "release", args: {} }, { cookie });
  const cmd = (await (await sync(p.token)).json()).commands.find((c) => c.type === "release");
  await post(`/api/devices/${p.id}/command`, { type: "wipe" }, { cookie }); // pressed while the phone was letting go
  await pause();
  const last = await (await sync(p.token, { results: [{ id: cmd.id, type: "release", ok: true, msg: "released" }] })).json();
  assert.deepEqual(last.commands, []);
  let d = await seen(p.id);
  assert.ok(d.released > 0);
  assert.equal(d.pending, 0, "nothing waits for it, least of all a wipe");
  assert.equal((await post(`/api/devices/${p.id}/command`, { type: "lock", args: {} }, { cookie })).status, 409);

  await pause();
  const back = await (await enroll(await code({ reconnect: true, deviceId: p.id }))).json();
  assert.equal(back.token.split(".")[0], p.id);
  d = await seen(p.id);
  assert.equal(d.released, 0);
  assert.equal(d.config.blockUnlisted, true);
  assert.deepEqual((await (await sync(back.token)).json()).commands.filter((c) => c.type === "wipe"), []);
});

test("a released phone can be deleted; one that checks in again was not released after all", async () => {
  const p = await newPhone(), gone = { results: [{ id: "phone-release", type: "release", ok: true, msg: "" }] };
  await pause();
  await sync(p.token, gone);
  assert.ok((await seen(p.id)).released);
  await pause();
  await sync(p.token, { info: { model: "A16" } });
  assert.equal((await seen(p.id)).released, 0);
  assert.equal((await del(p.id)).status, 409);
  await pause();
  await sync(p.token, gone);
  assert.equal((await del(p.id)).status, 200);
});

test("a phone that is set up only takes its own reconnect code, and a wrong try does not use the code up", async () => {
  const a = await newPhone(), b = await newPhone();
  const fresh = await code(), forB = await code({ reconnect: true, deviceId: b.id });
  assert.equal((await enroll(fresh, { reconnect: a.id })).status, 403, "not a code for a new phone");
  assert.equal((await enroll(forB, { reconnect: a.id })).status, 403, "not another phone's");
  assert.equal((await enroll(forB, { reconnect: b.id })).status, 200);
});

test("every new phone starts with the administrator's reset-protection account", async () => {
  const mine = "118273645564738291027", other = "118273645564738291028";
  const put = async (accounts) => req("/api/reset-account", { method: "PUT", headers: { cookie: await admin(), ...J }, body: JSON.stringify({ accounts }) });
  assert.notEqual((await req("/api/reset-account")).status, 200, "not without signing in");
  assert.equal((await put(["me@example.com"])).status, 400);
  const before = await newPhone();
  await sync(before.token);
  assert.equal((await put([mine])).status, 200);
  const p = await newPhone(), policy = (await (await sync(p.token)).json()).policy;
  assert.deepEqual(policy.frpAccounts, [mine]);
  const cfg = async (id) => ({ ...(await seen(id)).config, frpAccounts: null });
  assert.deepEqual(await cfg(p.id), await cfg(before.id), "nothing else about a new phone changes");
  const own = (await (await enroll(await code(), { config: { frpAccounts: [other] } })).json()).token;
  assert.deepEqual((await seen(own.split(".")[0])).config.frpAccounts, [other], "a phone that brings its own keeps it");
  assert.deepEqual((await seen(before.id)).config.frpAccounts, [], "phones that were there already are left alone");
  await put([]);
});

test("the phone never signs itself out", () => {
  const java = fs.readFileSync(new URL("../android/app/src/main/java/com/familymdm/agent/AgentService.java", import.meta.url), "utf8");
  assert.ok(!/remove\("token"\)/.test(java));
});
