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

test("a request for a set time arrives with its minutes, and the parent's answer goes back to the phone", async () => {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const { code } = await (await req("/api/codes", { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "T" } }) })).json();
  const auth = { ...J, authorization: `Bearer ${token}` };
  const sync = async (body) => await (await req("/agent/sync", { method: "POST", headers: auth, body: JSON.stringify(body) })).json();
  const device = async () => (await (await req("/api/devices", { headers: { cookie } })).json())[0];

  await sync({
    siteRequests: [{ url: "https://example.com/", note: "Wants the whole site.", minutes: 60 }, { url: "https://forever.example/" }, { url: "https://silly.example/", minutes: -5 }],
    appRequests: [{ kind: "app", pkg: "com.game", label: "Game", minutes: 30 }, { kind: "app", pkg: "com.other", label: "Other", minutes: 999999 }],
  });
  let d = await device();
  assert.equal(d.siteRequests.find((r) => r.url === "https://example.com/").minutes, 60);
  assert.equal(d.siteRequests.find((r) => r.url === "https://forever.example/").minutes, undefined, "no time asked = no minutes");
  assert.equal(d.siteRequests.find((r) => r.url === "https://silly.example/").minutes, undefined, "a bad number is dropped");
  assert.equal(d.appRequests.find((r) => r.pkg === "com.game").minutes, 30);
  assert.equal(d.appRequests.find((r) => r.pkg === "com.other").minutes, 43200, "at most 30 days");

  // The parent says yes to one site and no to the game.
  await req(`/api/devices/${d.id}/site-requests?url=${encodeURIComponent("https://example.com/")}&answer=yes`, { method: "DELETE", headers: { cookie } });
  await req(`/api/devices/${d.id}/app-requests?key=${encodeURIComponent("app:com.game")}&answer=no`, { method: "DELETE", headers: { cookie } });
  // A plain dismiss leaves no answer.
  await req(`/api/devices/${d.id}/site-requests?url=${encodeURIComponent("https://forever.example/")}`, { method: "DELETE", headers: { cookie } });

  // Approved for an hour: the phone is told until when; for good: that too; more time: how much.
  const put = (patch) => req(`/api/devices/${d.id}/config`, { method: "PUT", headers: { ...J, cookie }, body: JSON.stringify({ __mergePatch: patch }) });
  const until = Date.now() + 3600e3;
  await sync({ appRequests: [{ kind: "app", pkg: "com.hour", label: "Hour" }, { kind: "app", pkg: "com.good", label: "Good" }, { kind: "time", minutes: 30 }] });
  await put({ apps: { "com.hour": { mode: "allow", label: "Hour", until }, "com.good": { mode: "allow", label: "Good" }, "app.x.youtube": { mode: "allow", label: "YouTube X", until }, "app.y.youtube": { mode: "allow", label: "YouTube Y" } }, youtubeOnlyApps: { on: true, allow: ["com.mine"] } });
  for (const [key, more] of [["app:com.hour", ""], ["app:com.good", ""], ["time", "&minutes=30"]]) await req(`/api/devices/${d.id}/app-requests?key=${encodeURIComponent(key)}&answer=yes${more}`, { method: "DELETE", headers: { cookie } });
  const spans = await sync({});
  assert.deepEqual(spans.requestAnswers.slice(-3).map((a) => [a.what, a.until, a.always, a.minutes]), [["Hour", until, undefined, undefined], ["Good", undefined, true, undefined], ["more screen time", undefined, undefined, 30]]);
  assert.deepEqual(spans.policy.ytOnly, ["com.mine", "app.x.youtube"], "a YouTube app allowed for an hour also reaches YouTube for that hour");

  const reply = { requestAnswers: spans.requestAnswers.slice(0, 2) };
  assert.deepEqual(reply.requestAnswers.map((a) => [a.what, a.ok]), [["https://example.com/", true], ["Game", false]]);
  assert.ok(reply.requestAnswers[1].at > reply.requestAnswers[0].at, "each answer has its own time, so the phone shows each once");
  d = await device();
  assert.deepEqual(d.siteRequests.map((r) => r.url), ["https://silly.example/"]);
});
