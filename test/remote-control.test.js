import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createApp, readEnv } from "../pi/server.mjs";
import worker, { cleanControlAction } from "../src/index.js";

const made = []; // each of these folders can be 45 MB: gone again when the tests are done
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), "mdm-rc-")); made.push(d); return d; };
process.on("exit", () => { for (const d of made) try { fs.rmSync(d, { recursive: true, force: true }); } catch {} });
const listen = (app) => new Promise((r) => app.server.listen(0, "127.0.0.1", () => r(app.server.address().port)));
const JPEG = "A".repeat(400);

test("remote control actions are checked", () => {
  assert.deepEqual(cleanControlAction({ t: "tap", x: 0.5, y: 0.25 }), { t: "tap", x: 0.5, y: 0.25 });
  assert.equal(cleanControlAction({ t: "tap", x: 1.5, y: 0 }), null, "off the screen");
  assert.equal(cleanControlAction({ t: "swipe", x: 0, y: 0, x2: 1, y2: 1, ms: 99999 }).ms, 3000);
  assert.deepEqual(cleanControlAction({ t: "key", k: "back" }), { t: "key", k: "back" });
  assert.equal(cleanControlAction({ t: "key", k: "factoryReset" }), null);
  assert.equal(cleanControlAction({ t: "text", s: "" }), null);
  assert.deepEqual(cleanControlAction({ t: "open", p: "accessibility" }), { t: "open", p: "accessibility" });
  assert.deepEqual(cleanControlAction({ t: "open", p: "appinfo:com.example.app" }), { t: "open", p: "appinfo:com.example.app" });
  assert.equal(cleanControlAction({ t: "open", p: "intent://evil" }), null);
  assert.equal(cleanControlAction({ t: "shell", s: "rm" }), null);
  assert.deepEqual(cleanControlAction({ t: "pick", x: 0.5, y: 0.9 }), { t: "pick", x: 0.5, y: 0.9 }, "pick a part: a spot, nothing else");
  assert.deepEqual(cleanControlAction({ t: "blackout", on: true, extra: 1 }), { t: "blackout", on: true }, "black out the child's screen");
  assert.deepEqual(cleanControlAction({ t: "blackout", on: "yes" }), { t: "blackout", on: false });
});

test("remote control on the Pi: start, pictures in, taps out at once, stop", async (t) => {
  const app = await createApp({ dataDir: tmp(), vars: readEnv({ ADMIN_PASSWORD: "correct horse" }), replication: false, scheduleMs: 0 });
  const base = `http://127.0.0.1:${await listen(app)}`;
  t.after(() => app.stop());
  const ok = await fetch(base + "/login", { method: "POST", body: new URLSearchParams({ password: "correct horse" }), redirect: "manual" });
  const cookie = ok.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const J = { "content-type": "application/json" };
  const { code } = await (await fetch(base + "/api/codes", { method: "POST", headers: { cookie, ...J }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await fetch(base + "/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "RC" } }) })).json();
  const phone = { authorization: `Bearer ${token}`, ...J };
  const id = token.split(".")[0];
  const admin = (p, init = {}) => fetch(base + `/api/devices/${id}` + p, { ...init, headers: { cookie, ...J, ...(init.headers || {}) } });

  // Not started: the phone is told to stop.
  assert.deepEqual(await (await fetch(base + "/agent/control", { method: "POST", headers: phone, body: JSON.stringify({ jpeg: JPEG }) })).json(), { stop: true });

  assert.equal((await admin("/command", { method: "POST", body: JSON.stringify({ type: "control" }) })).status, 200);
  const sync = await (await fetch(base + "/agent/sync", { method: "POST", headers: phone, body: "{}" })).json();
  assert.ok(sync.commands.some((c) => c.type === "control"), "the phone is asked to start");

  // A picture in; no taps yet, so the phone waits a moment and gets an empty list.
  const t0 = Date.now();
  const first = await (await fetch(base + "/agent/control", { method: "POST", headers: phone, body: JSON.stringify({ jpeg: JPEG, w: 1080, h: 2340, app: "com.android.settings" }) })).json();
  assert.deepEqual(first, { actions: [] });
  assert.ok(Date.now() - t0 >= 100, "waited a moment for taps (short, so pictures keep coming fast)");

  const frame = await (await admin("/control?after=0")).json();
  assert.equal(frame.jpeg, JPEG);
  assert.equal(frame.app, "com.android.settings");
  assert.equal(frame.w, 1080);

  // A tap while the phone is waiting reaches it at once.
  const waiting = fetch(base + "/agent/control", { method: "POST", headers: phone, body: JSON.stringify({ jpeg: JPEG }) }).then((r) => r.json());
  await new Promise((r) => setTimeout(r, 30));
  const t1 = Date.now();
  assert.equal((await admin("/control", { method: "POST", body: JSON.stringify({ actions: [{ t: "tap", x: 0.5, y: 0.5 }, { t: "bogus" }] }) })).status, 200);
  let got = await waiting;
  // The phone waits only a moment (pictures keep coming fast): the tap is in that answer or the very next one.
  if (!got.actions.length) got = await (await fetch(base + "/agent/control", { method: "POST", headers: phone, body: JSON.stringify({ jpeg: JPEG }) })).json();
  assert.ok(Date.now() - t1 < 650, "reaches the phone at once");
  assert.deepEqual(got.actions, [{ t: "tap", x: 0.5, y: 0.5 }], "odd actions are dropped");

  // "Pick a part to block": the phone's answer (what is at that spot) and the website a browser shows reach the dashboard once.
  const sent = fetch(base + "/agent/control", { method: "POST", headers: phone, body: JSON.stringify({ jpeg: JPEG, app: "com.android.chrome", host: "news.example",
    pickPkg: "com.instagram.android", pick: [{ viewId: "com.instagram.android:id/reels_tab", desc: "Reels", text: "", cls: "android.widget.FrameLayout", l: 0.4, t: 0.9, r: 0.6, b: 2 }, "junk"] }) }).then((r) => r.json());
  await new Promise((r) => setTimeout(r, 100));
  assert.equal((await admin("/control", { method: "POST", body: JSON.stringify({ actions: [{ t: "pick", x: 0.5, y: 0.95 }] }) })).status, 200);
  await sent;
  const withPick = await (await admin("/control?after=0")).json();
  assert.equal(withPick.host, "news.example");
  assert.equal(withPick.pick.pkg, "com.instagram.android");
  assert.deepEqual(withPick.pick.parts, [{ viewId: "com.instagram.android:id/reels_tab", desc: "Reels", text: "", cls: "android.widget.FrameLayout", l: 0.4, t: 0.9, r: 0.6, b: 1 }], "cleaned, kept inside the screen");
  assert.equal((await (await admin("/control?after=" + withPick.at)).json()).pick, undefined, "not repeated with later pictures");

  // Stop: the phone is told so on its next picture.
  assert.equal((await admin("/control", { method: "POST", body: JSON.stringify({ stop: true }) })).status, 200);
  assert.deepEqual(await (await fetch(base + "/agent/control", { method: "POST", headers: phone, body: JSON.stringify({ jpeg: JPEG }) })).json(), { stop: true });
  assert.equal((await fetch(base + "/agent/control", { method: "POST", headers: { ...J }, body: "{}" })).status, 401, "a stranger is refused");
});

test("Cloudflare does not do remote control", async () => {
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
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: "pw pw pw" }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const J = { "content-type": "application/json" };
  const { code } = await (await req("/api/codes", { method: "POST", headers: { cookie, ...J }, body: JSON.stringify({ type: "enroll" }) })).json();
  const { token } = await (await req("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "CF" } }) })).json();
  const id = token.split(".")[0];
  assert.equal((await req(`/api/devices/${id}/command`, { method: "POST", headers: { cookie, ...J }, body: JSON.stringify({ type: "control" }) })).status, 409);
  assert.equal((await req("/agent/control", { method: "POST", headers: { authorization: `Bearer ${token}`, ...J }, body: "{}" })).status, 409);
});
