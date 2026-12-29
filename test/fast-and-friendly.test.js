import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { dashboardPage, dashboardShell, dashboardPiece } from "../src/ui.js";
import { ASSISTANT_JS } from "../src/assistant.js";
import { SERVICE_WORKER, sendPush } from "../src/alerts.js";
import { quickAnswer } from "../src/push-answer.js";

const J = { "content-type": "application/json" };
const store = () => {
  const m = new Map();
  return { m, get: async (k, t) => (m.has(k) ? (t === "json" ? JSON.parse(m.get(k)) : m.get(k)) : null), put: async (k, v) => void m.set(k, String(v)), delete: async (k) => void m.delete(k), list: async ({ prefix = "" } = {}) => ({ keys: [...m.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }) };
};
const setUp = async (more = {}) => {
  const env = { ADMIN_PASSWORD: "a-long-admin-password", STATE: store(), ...more };
  const req = (path, o = {}) => worker.fetch(new Request("https://x.test" + path, o), env, { waitUntil() {} });
  const r = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }), redirect: "manual" });
  const cookie = r.headers.get("set-cookie").split(";")[0];
  const api = (method, path, body) => req(path, { method, headers: { ...J, cookie }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const { code } = await (await api("POST", "/api/codes", { type: "enroll" })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "X1", manufacturer: "Acme" } }) })).json();
  const sync = (body) => req("/agent/sync", { method: "POST", headers: { ...J, authorization: "Bearer " + token }, body: JSON.stringify(body) });
  const id = token.split(".")[0], dev = async () => (await (await api("GET", "/api/devices")).json()).find((d) => d.id === id);
  return { env, req, api, sync, dev, id, cookie };
};

test("the page in pieces is the same page: every piece is there, checked by its name, and Abe comes when he is needed", async () => {
  const { req, cookie } = await setUp({ RUNTIME: "pi", PRIMARY_URL: "https://pi.example", BACKUP_URL: "https://cf.example/" });
  const shell = await (await req("/", { headers: { cookie } })).text();
  assert.ok(shell.length < 8000, "the first page is small: " + shell.length);
  assert.match(shell, /CDN="https:\/\/cf\.example"/, "the quick server is asked first");
  const list = JSON.parse(/LIST=(\[.*?\])/.exec(shell)[1]), late = /get\('([\w-]+\.js)'\)\.then\(run/.exec(shell)[1], css = /get\('([\w-]+\.css)'\)/.exec(shell)[1];
  const get = async (n) => { const r = await req("/app/" + n); assert.equal(r.status, 200, n); assert.match(r.headers.get("cache-control"), /immutable/); assert.equal(r.headers.get("access-control-allow-origin"), "*"); return r.text(); };
  let js = "";
  for (const n of list) {
    const t = await get(n); js += t;
    assert.equal(Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t))).toString("base64url") + ".js", n, "named after what is in it");
  }
  const whole = dashboardPage().replace(/\r\n/g, "\n"), abe = await get(late), all = whole.slice(whole.indexOf("<script>\n//") + 8, whole.lastIndexOf("</script></body>"));
  assert.equal(abe, ASSISTANT_JS.replace(/\r\n/g, "\n"));
  assert.equal(js, all.replace(abe, () => ""), "nothing lost, nothing twice");
  new Function(js); new Function([...shell.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)[1]);
  assert.ok((await get(css)).includes(".card"));
  assert.equal((await req("/app/nothing.js")).status, 404);
  assert.match(await dashboardShell(""), /CDN=""/); assert.equal(await dashboardPiece("/app/x"), null);
});

test("inside the phone app the page still comes whole", async () => {
  const { req, cookie } = await setUp({ RUNTIME: "phone" });
  assert.ok((await (await req("/", { headers: { cookie } })).text()).length > 1000000);
});

test("a request can be answered from the notification: once, only by its own secret, only by whoever may change things", async () => {
  const { env, req, api, sync, dev, cookie } = await setUp();
  const endpoint = "https://fcm.googleapis.com/fcm/send/me", real = globalThis.fetch;
  const push = (path, b) => req(path, { method: "POST", headers: J, body: JSON.stringify(b) });
  const latest = async (e = endpoint) => (await push("/push/latest", { endpoint: e })).json();
  await api("POST", "/api/push/subscribe", { endpoint });
  globalThis.fetch = async () => new Response(null, { status: 201 });
  try {
    await sync({ siteRequests: [{ url: "https://www.khanacademy.org/math", minutes: 30 }] });
    const a = await latest();
    assert.equal(a.ask.yes, "Allow 30 min");
    assert.equal((await push("/push/answer", { endpoint, id: a.id, token: "wrong", answer: "yes" })).status, 403);
    assert.equal((await push("/push/answer", { endpoint: endpoint + "x", id: a.id, token: a.ask.token, answer: "yes" })).status, 403);
    assert.equal(Object.keys((await dev()).config.sites).length, 0, "nothing opened by those");
    const r = await push("/push/answer", { endpoint, id: a.id, token: a.ask.token, answer: "yes" });
    assert.equal(r.status, 200); assert.match((await r.json()).said, /khanacademy\.org is allowed for 30 min/);
    let d = await dev();
    const s = d.config.sites["domain:khanacademy.org"];
    assert.equal(s.type, "domain"); assert.ok(s.until > Date.now() && s.until <= Date.now() + 30 * 60000);
    assert.equal(d.siteRequests.length, 0);
    assert.equal((await push("/push/answer", { endpoint, id: a.id, token: a.ask.token, answer: "yes" })).status, 410, "once");

    await sync({ appRequests: [{ kind: "time", minutes: 0 }] });
    const t = await latest(); assert.equal(t.ask.yes, "Give 15 min");
    assert.equal((await push("/push/answer", { endpoint, id: t.id, token: t.ask.token, answer: "yes" })).status, 200);
    assert.equal(JSON.parse(env.STATE.m.get("device:" + d.id)).queue.at(-1).args.minutes, 15);

    await sync({ appRequests: [{ kind: "app", pkg: "com.chess", label: "Chess" }] });
    const c = await latest();
    assert.equal((await push("/push/answer", { endpoint, id: c.id, token: c.ask.token, answer: "no" })).status, 200);
    d = await dev(); assert.equal(d.appRequests.length, 0); assert.equal((d.config.apps["com.chess"] || {}).mode, undefined, "no means no");

    await sync({ siteRequests: [{ url: "https://a.example/" }, { url: "https://b.example/" }] });
    assert.equal((await latest()).ask, undefined, "two at once: the dashboard asks");

    // Another parent who may only look gets the news, not the buttons; one who was removed gets nothing.
    await api("POST", "/api/helpers", { name: "Grandma", loginName: "grandma", password: "long-enough", viewOnly: true });
    const lr = await req("/login", { method: "POST", body: new URLSearchParams({ loginName: "grandma", password: "long-enough" }), redirect: "manual" });
    await req("/api/push/subscribe", { method: "POST", headers: { ...J, cookie: lr.headers.get("set-cookie").split(";")[0] }, body: JSON.stringify({ endpoint: endpoint + "-g" }) });
    const al = JSON.parse(env.STATE.m.get("alerts") || "{}");
    if (!(al.push || []).some((x) => x.login === "grandma")) await env.STATE.put("alerts", JSON.stringify({ ...al, push: [...(al.push || []), { endpoint: endpoint + "-g", who: "Grandma", login: "grandma" }] }));
    await sync({ siteRequests: [{ url: "https://c.example/" }] });
    const g = await latest(endpoint + "-g"), mine = await latest();
    assert.ok(g.title && !g.ask, "told, without the buttons");
    assert.equal((await push("/push/answer", { endpoint: endpoint + "-g", id: mine.id, token: mine.ask.token, answer: "yes" })).status, 403);
    await api("DELETE", "/api/helpers/grandma");
    assert.deepEqual(await latest(endpoint + "-g"), {});
  } finally { globalThis.fetch = real; }
  assert.equal(quickAnswer("site", { url: "https://www.youtube.com/watch?v=abcdefghijk" }), null, "a video is looked at first");
  new Function(SERVICE_WORKER);
});

test("a phone has a color and a picture, and an old one can be put away until it checks in again", async () => {
  const { req, api, sync, dev, id, cookie, env } = await setUp();
  const p = "/api/devices/" + id, jpg = new Uint8Array(400).fill(1); jpg.set([0xff, 0xd8, 0xff]);
  assert.equal((await api("PUT", p + "/look", { color: "red;x" })).status, 400);
  assert.equal((await api("PUT", p + "/look", { color: "#7c3aed" })).status, 200);
  const put = (b, c = cookie) => req(p + "/photo", { method: "PUT", headers: { cookie: c, "content-type": "image/jpeg" }, body: b });
  assert.equal((await put(new Uint8Array(400))).status, 400, "only a JPEG");
  assert.equal((await put(jpg)).status, 200);
  const d = await dev(); assert.equal(d.look.color, "#7c3aed"); assert.ok(d.look.photo);
  const g = await req(p + "/photo", { headers: { cookie } });
  assert.equal(g.headers.get("content-type"), "image/jpeg"); assert.equal((await g.arrayBuffer()).byteLength, 400);
  assert.equal((await req(p + "/photo")).status, 401, "not for a stranger");
  await api("DELETE", p + "?lost=1"); await api("POST", "/api/deleted-devices/" + id + "/restore");
  assert.equal((await req(p + "/photo", { headers: { cookie } })).status, 200, "back with the phone");
  assert.equal((await api("DELETE", p + "/photo")).status, 200);
  assert.ok(!(await dev()).look.photo); assert.equal(env.STATE.m.has("devphoto:" + id), false);
  await api("PUT", p + "/away", { on: true }); assert.equal((await dev()).away, true);
  await new Promise((r) => setTimeout(r, 15)); await sync({ info: { model: "X1" }, packages: [] });
  assert.equal((await dev()).away, false, "it checked in: back on the list");
});
