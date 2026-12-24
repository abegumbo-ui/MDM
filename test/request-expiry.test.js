import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { askedUntil, freshRequests, midnightAfter, requestEnds } from "../src/requests.js";
import { weeklyReport } from "../src/alerts.js";

const H = 3600e3, DAY = 24 * H;
const at = Date.parse("2026-12-23T19:14:00Z"); // 2:14 PM in New York (tz -300)

test("more time for today goes away at midnight by the phone's own clock, everything else after a day", () => {
  const time = { key: "time", kind: "time", at }, app = { key: "app:x", kind: "app", at }, site = { url: "https://a.example/", at };
  const midnight = Date.parse("2026-12-24T05:00:00Z"); // midnight in New York
  assert.equal(midnightAfter(at, -300), midnight);
  assert.deepEqual(freshRequests([time, app, site], midnight - 1000, -300), [time, app, site]);
  assert.deepEqual(freshRequests([time, app, site], midnight + 1000, -300), [app, site], "a new day brings new time");
  assert.deepEqual(freshRequests([app, site], at + DAY - 1000), [app, site]);
  assert.deepEqual(freshRequests([app, site], at + DAY + 1000), [], "nobody answered for a day");
  assert.equal(requestEnds(time, null), at + DAY, "a phone that never told its clock: a day");
  assert.deepEqual(freshRequests([{ key: "old" }], at), [{ key: "old" }], "one without a time stays, as before");
  assert.deepEqual(freshRequests(undefined, at), []);
});

test("a request ends when the phone says what it was about is over", () => {
  const school = { key: "app:x", kind: "app", at, until: at + 46 * 60e3 }; // closed for school until 3 PM
  assert.equal(freshRequests([school], at + 45 * 60e3).length, 1);
  assert.equal(freshRequests([school], at + 47 * 60e3).length, 0);
  // Asked at bedtime: it runs past midnight, until the morning.
  const night = { key: "time", kind: "time", at, until: at + 12 * H };
  assert.equal(freshRequests([night], at + 11 * H, -300).length, 1);
  assert.equal(freshRequests([night], at + 13 * H, -300).length, 0);
  assert.equal(requestEnds({ at, until: at + 90 * DAY }), at + DAY, "never longer than a day, whatever the phone sends");
  assert.deepEqual(askedUntil({ until: at + H }, at), { until: at + H });
  assert.deepEqual(askedUntil({ until: at + DAY }, at), {}, "a plain day needs no words");
  assert.deepEqual(askedUntil({}, at), {});
  assert.deepEqual(askedUntil({ until: "soon" }, at), {});
  assert.equal(askedUntil({ until: at - 1 }, at), null, "over before it got here");
});

test("the weekly report counts only the requests that still wait", () => {
  const now = at + 2 * DAY;
  const r = weeklyReport([{ name: "Phone", lastSeen: now, siteRequests: [{ url: "https://a.example/", at }], appRequests: [{ key: "app:x", kind: "app", at: now - H }] }], now);
  assert.match(r, /Requests waiting for you: 1/);
});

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

test("from the phone to the dashboard: the end comes along, how much time was asked for is kept, and a stale one never shows", async () => {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const { code } = await (await req("/api/codes", { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "T", tz: -300 } }) })).json();
  const auth = { ...J, authorization: `Bearer ${token}` };
  const sync = async (body) => await (await req("/agent/sync", { method: "POST", headers: auth, body: JSON.stringify(body) })).json();
  const device = async () => (await (await req("/api/devices", { headers: { cookie } })).json())[0];
  const now = Date.now();

  await sync({
    appRequests: [{ kind: "time", minutes: 30, until: now + 2 * H }, { kind: "app", pkg: "com.game", label: "Game", until: now + DAY }, { kind: "app", pkg: "com.gone", label: "Gone", until: now - H }],
    siteRequests: [{ url: "https://opens-later.example/", until: now + H }, { url: "https://over.example/", until: now - 1 }],
  });
  let d = await device();
  assert.deepEqual(d.appRequests.map((r) => r.key), ["time", "app:com.game"], "the one that is over already is not shown");
  assert.equal(d.appRequests[0].minutes, 30, "how much time was asked for");
  assert.equal(d.appRequests[0].until, now + 2 * H);
  assert.equal(d.appRequests[1].until, undefined);
  assert.deepEqual(d.siteRequests.map((r) => [r.url, r.until]), [["https://opens-later.example/", now + H]]);

  // Two hours later only the app is left, and the same thing can be asked for again.
  const real = Date.now;
  Date.now = () => now + 2 * H + 1000;
  try {
    d = await device();
    assert.deepEqual(d.appRequests.map((r) => r.key), ["app:com.game"]);
    assert.deepEqual(d.siteRequests, []);
    await sync({ appRequests: [{ kind: "time", minutes: 15, until: now + 5 * H }] });
    assert.deepEqual((await device()).appRequests.map((r) => [r.key, r.minutes]), [["app:com.game", undefined], ["time", 15]]);
  } finally {
    Date.now = real;
  }
});

test("a request can be taken back on the phone", async () => {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const { code } = await (await req("/api/codes", { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "Taken back" } }) })).json();
  const auth = { ...J, authorization: `Bearer ${token}` };
  const sync = async (body) => await (await req("/agent/sync", { method: "POST", headers: auth, body: JSON.stringify(body) })).json();
  const device = async () => (await (await req("/api/devices", { headers: { cookie } })).json()).find((d) => d.info.model === "Taken back");
  const waiting = (d) => [...d.appRequests.map((r) => r.key), ...d.siteRequests.map((r) => r.url)];

  await sync({ appRequests: [{ kind: "time", minutes: 30 }, { kind: "app", pkg: "com.game", label: "Game" }], siteRequests: [{ url: "https://a.example/" }, { url: "https://b.example/" }] });
  assert.deepEqual(waiting(await device()), ["time", "app:com.game", "https://a.example/", "https://b.example/"]);
  const reply = await sync({ cancelRequests: ["app:com.game", "site:https://a.example/", "app:never.asked"] });
  assert.deepEqual(waiting(await device()), ["time", "https://b.example/"]);
  assert.equal((reply.requestAnswers || []).length, 0, "taken back is not an answer");

  // Asked and taken back before the phone was online: the parent never sees it. The other one asked with it is there.
  await sync({ appRequests: [{ kind: "app", pkg: "com.other", label: "Other", cancelled: true }, { kind: "store" }], cancelRequests: ["app:com.other"] });
  assert.deepEqual(waiting(await device()), ["time", "store", "https://b.example/"]);
  // One that waited behind another one in the phone's list and comes later, marked.
  await sync({ siteRequests: [{ url: "https://late.example/", cancelled: true }] });
  assert.deepEqual(waiting(await device()), ["time", "store", "https://b.example/"]);
  // It can be asked for again.
  await sync({ appRequests: [{ kind: "app", pkg: "com.game", label: "Game", minutes: 60 }] });
  assert.deepEqual(waiting(await device()), ["time", "store", "app:com.game", "https://b.example/"]);
  await sync({ cancelRequests: "nonsense" });
  assert.equal(waiting(await device()).length, 4);
});
test("a request carries its reason; asking again takes its place; the phone is told that this dashboard takes reasons", async () => {
  const kv = new Map();
  const env = { ADMIN_PASSWORD: "correct horse", STATE: { get: async (k, ty) => (kv.has(k) ? (ty === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null), put: async (k, v) => void kv.set(k, v), delete: async (k) => void kv.delete(k), list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) } };
  const req = (path, init) => worker.fetch(new Request("https://x.test" + path, init), env), J = { "content-type": "application/json" };
  const cookie = (await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) })).headers.get("set-cookie").split(";")[0];
  const { code } = await (await req("/api/codes", { method: "POST", headers: { ...J, cookie }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "Kid" } }) })).json();
  const sync = async (body) => (await req("/agent/sync", { method: "POST", headers: { ...J, authorization: "Bearer " + token }, body: JSON.stringify(body) })).json();
  const dev = async () => (await (await req("/api/devices", { headers: { cookie } })).json())[0];
  const reply = await sync({});
  assert.equal(reply.askNotes, true);
  assert.equal((await dev()).config.store.on, false, "LockGuard's app store starts off on a new phone");

  const app = { kind: "app", pkg: "com.chess", label: "Chess", minutes: 60, note: "  for the \n club " };
  await sync({ appRequests: [app] });
  assert.deepEqual((({ key, minutes, note }) => ({ key, minutes, note }))((await dev()).appRequests[0]), { key: "app:com.chess", minutes: 60, note: "for the club" });
  const first = (await dev()).appRequests[0].at;
  await sync({ appRequests: [app] });
  assert.equal((await dev()).appRequests[0].at, first, "the same one sent twice is one request");
  await sync({ appRequests: [{ ...app, minutes: 30, note: "x".repeat(900) }] });
  const again = (await dev()).appRequests;
  assert.equal(again.length, 1);
  assert.equal(again[0].minutes, 30);
  assert.equal(again[0].note.length, 300);
  await sync({ appRequests: [{ kind: "time", minutes: 15 }, { kind: "storeapp", pkg: "com.duolingo", label: "Duolingo", note: "Spanish" }] });
  const all = (await dev()).appRequests;
  assert.equal(all.find((r) => r.kind === "time").note, undefined, "no reason, nothing kept");
  assert.equal(all.find((r) => r.kind === "storeapp").note, "Spanish");
});

test("a phone that had the app store on keeps it", async () => {
  const { normalizeConfig } = await import("../src/policy.js");
  assert.equal(normalizeConfig({}).store.on, false, "settings from before that never named it");
  assert.equal(normalizeConfig({ store: { on: true, v: 2 } }).store.on, true, "switched on by the parent");
  assert.equal(normalizeConfig({ store: { on: true } }).store.on, false, "on from the time when it was on everywhere");
  assert.equal(normalizeConfig({ store: { on: false } }).store.on, false);
});
