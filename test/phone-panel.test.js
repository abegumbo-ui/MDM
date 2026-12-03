import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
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

async function enroll(cookie, model) {
  const { code } = await (await req("/api/codes", { method: "POST", headers: { cookie, ...J }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model } }) })).json();
  return { token, id: token.split(".")[0] };
}

test("the phone app's own screen: signed in to its one phone, only from that screen, nothing else", async () => {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: "pw pw pw" }) });
  const admin = login.headers.get("set-cookie").split(";")[0];
  const a = await enroll(admin, "PhoneA");
  const b = await enroll(admin, "PhoneB");

  const key = "0123456789abcdef0123456789abcdef";
  const keyHash = createHash("sha256").update(key).digest("hex");
  assert.equal((await req("/agent/admin-ticket", { method: "POST", headers: J, body: JSON.stringify({ keyHash }) })).status, 401, "needs the phone's own login");
  const { url } = await (await req("/agent/admin-ticket", { method: "POST", headers: { ...J, authorization: `Bearer ${a.token}` }, body: JSON.stringify({ keyHash }) })).json();
  const ticketPath = new URL(url).pathname + new URL(url).search;

  const opened = await req(ticketPath, { redirect: "manual" });
  assert.equal(opened.status, 303);
  assert.equal(opened.headers.get("location"), `/#device/${a.id}`);
  const cookie = opened.headers.get("set-cookie").split(";")[0];
  assert.match(opened.headers.get("set-cookie"), /Max-Age=1800/, "30 minutes");
  assert.equal((await req(ticketPath, { redirect: "manual" })).status, 401, "a ticket works once");

  const ua = { "user-agent": "Mozilla/5.0 (Linux; Android 16) LGPanel/" + key };
  const as = (p, init = {}) => req(p, { ...init, headers: { cookie, ...ua, ...J, ...(init.headers || {}) } });
  // Without the screen's secret (the in-app Browser shares the cookie), the cookie is worth nothing.
  assert.equal((await req("/api/state", { headers: { cookie } })).status, 401);
  assert.equal((await req("/api/state", { headers: { cookie, "user-agent": "LGPanel/ffffffffffffffffffffffffffffffff" } })).status, 401);

  const state = await (await as("/api/state")).json();
  assert.equal(state.session.phone, a.id);
  const list = await (await as("/api/devices")).json();
  assert.deepEqual(list.map((d) => d.id), [a.id], "it sees only its own phone");
  assert.equal((await as(`/api/devices/${a.id}/config`, { method: "PUT", body: JSON.stringify({ blockUnlisted: true }) })).status, 200, "it can change its own phone");
  assert.equal((await as(`/api/devices/${a.id}/command`, { method: "POST", body: JSON.stringify({ type: "sync" }) })).status, 200);
  assert.notEqual((await as(`/api/devices/${b.id}/config`, { method: "PUT", body: JSON.stringify({ blockUnlisted: true }) })).status, 200, "never another phone");
  assert.equal((await as(`/api/devices/${a.id}`, { method: "DELETE" })).status, 403, "it cannot delete its phone from the dashboard");
  assert.equal((await as("/api/codes", { method: "POST", body: JSON.stringify({ type: "enroll" }) })).status, 403, "no enrolment codes");
  assert.equal((await as("/api/codes", { method: "POST", body: JSON.stringify({ type: "install", deviceId: a.id }) })).status, 200, "its own install code is fine");
  for (const p of ["/api/clients", "/api/templates", "/api/audit", "/api/helpers", "/api/deleted-devices"]) assert.equal((await as(p)).status, 403, p + " is the dashboard's");
  const audit = await (await req("/api/audit", { headers: { cookie: admin } })).json();
  assert.ok(JSON.stringify(audit).includes("On the phone"), "the change log says it was done on the phone");
});
