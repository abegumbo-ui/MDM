import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { normalizeShares, withShare } from "../src/time-shares.js";

const J = { "content-type": "application/json" };
const store = () => {
  const m = new Map();
  return { m, get: async (k, t) => (m.has(k) ? (t === "json" ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => void m.set(k, String(v)), delete: async (k) => void m.delete(k), list: async ({ prefix = "" } = {}) => ({ keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) };
};
const setUp = async (more = {}) => {
  const env = { ADMIN_PASSWORD: "a-long-admin-password", STATE: store(), ...more };
  const req = (path, o = {}) => worker.fetch(new Request("https://x.test" + path, o), env, { waitUntil() {} });
  const signIn = async (f) => { const c = (await req("/login", { method: "POST", body: new URLSearchParams(f), redirect: "manual" })).headers.get("set-cookie").split(";")[0]; return (method, path, body) => req(path, { method, headers: { ...J, cookie: c }, ...(body ? { body: JSON.stringify(body) } : {}) }); };
  const api = await signIn({ password: env.ADMIN_PASSWORD });
  const phone = async (model) => {
    const { code } = await (await api("POST", "/api/codes", { type: "enroll" })).json();
    const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model } }) })).json();
    const auth = { ...J, authorization: "Bearer " + token };
    return { id: token.split(".")[0], sync: async (b) => (await req("/agent/sync", { method: "POST", headers: auth, body: JSON.stringify({ info: { model, tz: 0 }, packages: [], ...b }) })).json(), wait: () => req("/agent/wait", { method: "POST", headers: auth, body: "{}" }) };
  };
  return { env, req, api, signIn, phone };
};
const today = () => new Date().toISOString().slice(0, 10), dow = () => new Date().getUTCDay();
const use = (total) => ({ usage: { day: today(), total, ok: true, apps: [] } });

test("the numbers: a phone's own limit still counts, only today is lowered, a day without a limit stays without", () => {
  const s = { minutes: 120, days: null };
  assert.deepEqual(withShare({}, s, 47, 2).dayLimits, [120, 120, 75, 120, 120, 120, 120]);
  assert.equal(withShare({}, s, 500, 2).dayLimits[2], 1, "used up: locked, never 'no limit'");
  assert.equal(withShare({}, s, 119, 2).dayLimits[2], 5);
  assert.equal(withShare({ dailyLimit: 30 }, s, 0, 2).dayLimits[2], 30);
  assert.equal(withShare({ dailyLimit: 30, weekendLimit: 200, weekendDays: [6] }, s, 0, 6).dayLimits[6], 120);
  assert.deepEqual(withShare({ dailyLimit: 60 }, { minutes: 120, days: [0, null, null, null, null, null, 300] }, 0, 0).dayLimits, [60, 60, 60, 60, 60, 60, 60]);
  assert.equal(withShare({}, { minutes: 120, days: [0, null, null, null, null, null, null] }, 90, 0).dayLimits[0], 0);
  const list = normalizeShares([{ phones: ["aaaa", "bbbb"], minutes: 60 }, { phones: ["bbbb", "cccc"], minutes: 60 }, { phones: ["dddd"], minutes: 60 }, { phones: ["eeee", "ffff"], minutes: 0 }], "admin", () => true);
  assert.equal(list.length, 1, "one share for each phone, two phones at least, and a real number");
});

test("a phone and a tablet share the day: each gets what the other left, and the settings on the page stay as they were", async () => {
  const { api, phone, env } = await setUp(), a = await phone("Phone"), b = await phone("Tablet"), c = await phone("Other");
  await b.sync(use(0));
  const r = await api("PUT", "/api/time-shares", { list: [{ phones: [a.id, b.id], minutes: 60 }] });
  assert.equal(r.status, 200); assert.equal((await r.json()).shares.length, 1);
  assert.equal((await (await api("GET", "/api/state")).json()).shares[0].minutes, 60);
  await a.sync(use(40));
  let got = await b.sync(use(0));
  assert.equal(got.policy.screenTime.dayLimits[dow()], 20); assert.equal(got.policy.screenTime.dayLimits[(dow() + 1) % 7], 60);
  assert.equal(got.config.screenTime.dayLimits, null, "the parent's own settings are not changed");
  assert.equal(JSON.parse(env.STATE.m.get("device:" + b.id)).config.screenTime.dayLimits, null);
  assert.equal((await b.sync(use(25))).policy.screenTime.dayLimits[dow()], 20, "its own minutes are counted on the phone, not twice");
  assert.equal((await a.sync(use(40))).policy.screenTime.dayLimits[dow()], 35);
  assert.equal((await c.sync(use(0))).policy.screenTime.dayLimits, null, "a phone outside it is left alone");
  assert.equal((await api("PUT", "/api/time-shares", { list: [] })).status, 200);
  assert.equal((await b.sync(use(25))).policy.screenTime.dayLimits, null, "stopped");
});

test("when the shared time runs out on one, the other is woken at once and nobody else", async () => {
  const { api, phone } = await setUp({ RUNTIME: "pi" }), a = await phone("Phone"), b = await phone("Tablet"), c = await phone("Other");
  await api("PUT", "/api/time-shares", { list: [{ phones: [a.id, b.id], minutes: 60 }] });
  await a.sync(use(10)); await b.sync(use(30));
  let other = "asleep"; const woken = b.wait(); c.wait().then(() => { other = "awake"; });
  await new Promise((r) => setTimeout(r, 30));
  await a.sync(use(31));
  assert.equal((await (await woken).json()).wake, true); assert.equal(other, "asleep");
  assert.equal((await b.sync(use(30))).policy.screenTime.dayLimits[dow()], 30);
  await api("PUT", "/api/time-shares", { list: [] }); // a change wakes everyone: lets the last one go
});

test("a login that only answers requests sees those and nothing else, and its answers count", async () => {
  const { env, api, signIn, phone, req } = await setUp(), a = await phone("Phone");
  assert.equal((await api("POST", "/api/helpers", { name: "Dana", loginName: "dana", password: "long-enough", answerOnly: true })).status, 200);
  const dana = await signIn({ loginName: "dana", password: "long-enough" });
  await a.sync({ siteRequests: [{ url: "https://www.khanacademy.org/math", minutes: 30, note: "homework" }, { url: "https://www.youtube.com/watch?v=abcdefghijk" }, { url: "https://b.example/" }], appRequests: [{ kind: "time", minutes: 0 }] });
  const read = async () => (await (await dana("GET", "/api/devices")).json())[0];
  let d = await read();
  assert.deepEqual([d.config, d.packages, d.usage, d.siteHistory, d.unlockCode, d.masterCode], [{}, [], undefined, undefined, undefined, undefined]);
  assert.equal(d.siteRequests[0].quick.yes, "Allow 30 min"); assert.equal(d.appRequests[0].quick.yes, "Give 15 min");
  const st = await (await dana("GET", "/api/state")).json(); assert.equal(st.session.answerOnly, true); assert.deepEqual(st.shares, []);
  const p = "/api/devices/" + a.id;
  for (const [m, path, body] of [["GET", "/api/audit"], ["GET", "/api/helpers"], ["GET", "/api/clients"], ["GET", p + "/plan"], ["GET", p + "/config-history"], ["PUT", p + "/config", { config: {} }], ["POST", p + "/command", { type: "addTime", args: { minutes: 60 } }], ["DELETE", p + "/site-requests?url=x"], ["PUT", "/api/time-shares", { list: [] }], ["POST", "/api/helpers", { name: "x" }], ["POST", "/api/codes", { type: "enroll" }], ["DELETE", p]])
    assert.equal((await dana(m, path, body)).status, 403, m + " " + path);
  const say = (b) => dana("POST", p + "/answer", b);
  const yes = await say({ kind: "site", key: "https://www.khanacademy.org/math", answer: "yes" });
  assert.equal(yes.status, 200); assert.match((await yes.json()).said, /khanacademy\.org is allowed for 30 min/);
  assert.equal((await say({ kind: "site", key: "https://never-asked.example/", answer: "yes" })).status, 410, "only what was asked for");
  assert.equal((await say({ kind: "site", key: "https://www.youtube.com/watch?v=abcdefghijk", answer: "yes", minutes: 60 })).status, 200);
  assert.equal((await say({ kind: "app", key: d.appRequests[0].key, answer: "yes", minutes: 20 })).status, 200);
  assert.equal((await say({ kind: "site", key: "https://b.example/", answer: "no" })).status, 200);
  d = await read(); assert.equal(d.siteRequests.length + d.appRequests.length, 0);
  const rec = JSON.parse(env.STATE.m.get("device:" + a.id)), sites = rec.config.sites;
  assert.ok(sites["domain:khanacademy.org"].until > Date.now()); assert.equal(sites["domain:b.example"], undefined);
  const v = Object.values(sites).find((x) => x.type === "exact"); assert.match(v.url, /abcdefghijk/); assert.ok(v.until > Date.now());
  assert.equal(rec.queue.at(-1).args.minutes, 20);
  const log = JSON.stringify(await (await api("GET", "/api/audit")).json()); assert.match(log, /Dana/, "the history says who answered");
  await api("DELETE", "/api/helpers/dana"); assert.notEqual((await dana("GET", "/api/devices")).status, 200, "removed: out at once");
  await api("POST", "/api/helpers", { name: "Look", loginName: "look", password: "long-enough", viewOnly: true });
  assert.equal((await (await signIn({ loginName: "look", password: "long-enough" }))("POST", p + "/answer", { kind: "site", key: "x", answer: "no" })).status, 403);
});
