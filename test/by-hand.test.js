// Everything by hand, and at once: no plan that starts a minute later, no change a waiting phone misses, and the quick buttons can be found.
import test from "node:test";
import assert from "node:assert/strict";
import { assistantReply } from "../src/assistant.js";
import { SETTINGS_INDEX } from "../src/search-index.js";
import { fuzzyScore, fuzzySynonyms, SYNONYM_GROUPS } from "../src/fuzzy.js";
import { buildAgentPolicy, normalizeConfig, normalizePlans } from "../src/policy.js";
import { setUp } from "./helpers/fake-page.mjs";
import { UI_HAND } from "../src/ui-hand.js";

const SYN = fuzzySynonyms(SYNONYM_GROUPS);
const CH = "com.android.chrome", SB = "com.sec.android.app.sbrowser", NOW = new Date(2027, 0, 1, 8, 15).getTime();
const apps = [{ p: CH, l: "Chrome", kind: "browsers" }, { p: SB, l: "Samsung Internet", kind: "browsers" }, { p: "com.waze", l: "Waze", kind: "maps" }];
const say = (t, more = {}) => assistantReply(t, { apps, config: {}, history: [], now: NOW, ...more });

test("blocking for a while closes it now", () => {
  for (const t of ["block chrome for 3 minutes", "close chrome for 2 hours", "block chrome until 11 pm"]) {
    const r = say(t), p = r.actions[0].patch["appPauses/" + CH];
    assert.ok(r.actions.length === 1 && p.from === NOW && p.until > NOW, t);
    assert.ok(normalizeConfig({ appPauses: { [CH]: { from: Date.now(), until: Date.now() + p.until - p.from } } }).appPauses[CH], "the server keeps it");
  }
  assert.equal(say("block chrome for 3 minutes").actions[0].patch["appPauses/" + CH].until, NOW + 180000);
});

test("block it and allow 3 min: open now for that long, then closed", () => {
  for (const t of ["block the browser and allow 3 min", "block the browser and allow it for 3 minutes", "block the browser but give him 3 minutes"]) {
    const r = say(t);
    assert.deepEqual(r.actions.map((a) => [a.pkg, a.mode, a.until - Date.now() < 181000]), [[CH, "allow", true], [SB, "allow", true]], t);
  }
  assert.equal(say("allow 3 min", { last: { target: { kind: "app", pkg: CH, label: "Chrome" } } }).actions[0].pkg, CH);
  assert.deepEqual(say("allow 3 min").actions, [], "nothing was talked about: nothing opens");
});

test("Samsung Internet is an app, not the internet", () => {
  assert.deepEqual(say("block samsung internet").actions, [{ type: "app", pkg: SB, label: "Samsung Internet", mode: "block" }]);
  assert.deepEqual(say("no internet for samsung internet").actions, [{ type: "appNet", pkg: SB, on: false }]);
});

test("ring and every night", () => {
  for (const t of ["ring", "ringer", "ring it", "play a sound"]) assert.equal((say(t).actions[0] || {}).cmd, "ring", t);
  assert.equal(say("lock the phone every night at 10 pm for 2 hours").actions[0].plan.days.length, 7);
});

test("searching finds the quick buttons", () => {
  const best = (q) => SETTINGS_INDEX.map((e) => [Math.max(fuzzyScore(q, e[0], SYN), 0.85 * fuzzyScore(q, e[0] + " " + (e[3] || ""), SYN)), e]).sort((a, b) => b[0] - a[0]).filter((x) => x[0] >= 0.6).slice(0, 5).map((x) => x[1][0]);
  for (const [q, want] of [["ringer", "Make it ring"], ["ring", "Make it ring"], ["find my phone", "Find the phone"], ["lost phone", "Make it ring"], ["pause", "Pause an app"], ["screenshot", "Take a screenshot"], ["restart", "Restart the phone"], ["send message", "Send a message"]]) assert.ok(best(q).includes(want), q + ": " + best(q).join(" | "));
});

test("a plan made by hand is kept as it is", () => {
  const make = new Function("NIGHTS", "clock12", "fmtMin", UI_HAND.slice(UI_HAND.indexOf("function planMade("), UI_HAND.indexOf("function renderPlanner(")) + ";return planMade")(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], (t) => t, (n) => n + " min");
  const P = { app: CH, once: false, days: [5, 1], date: "2099-01-05", from: "22:00", to: "01:00", minutes: 30 }, d = { packages: [{ p: CH, l: "Chrome" }] };
  for (const what of ["block", "allow", "appnet", "net", "lock", "time", "store", "gray", "nopics"]) for (const once of [false, true]) {
    const p = make(d, { ...P, what, once }), [kept] = normalizePlans([p]);
    assert.ok(kept, what + " is kept");
    assert.equal(kept.type, p.type);
    if (what !== "time") assert.equal(kept.seconds, 10800, what + ": three hours, over midnight");
    if (p.set) assert.deepEqual(Object.keys(kept.set), Object.keys(p.set), what);
    assert.deepEqual(once ? kept.date : kept.days, once ? "2099-01-05" : [1, 5]);
  }
});

// Said on 31 December 2026: Chrome was blocked with no end, and the asking was not understood.
test("block for 15 minutes now and allow him to request up to five more minutes", () => {
  for (const t of ["So block chrome for 15 minutes now and allow him to request up to five more minutes", "block chrome for 15 minutes and let him ask for 5 more minutes", "pause chrome for 15 minutes, he can ask for up to 5 more minutes", "block chrome for 15 min now but he can request 5 more", "block chrome for 15 minutes and allow her to ask for an extra 5 minutes".replace("an extra 5", "5 extra")]) {
    const r = say(t), p = ((r.actions[0] || {}).patch || {})["appPauses/" + CH];
    assert.equal(r.actions.length, 1, t + " -> " + r.say);
    assert.deepEqual([p.until - NOW, p.ask], [900000, 5], t);
    assert.match(r.say, /ask for up to 5 more minutes/);
  }
  for (const t of ["block chrome for 15 minutes now", "block chrome for 15 minutes right now please", "block chrome for 15 minutes, thanks"]) assert.equal(say(t).actions[0].patch["appPauses/" + CH].until, NOW + 900000, t);
  // Said afterwards, about what is closed now.
  const r = say("allow him to request up to five more minutes for 15 minutes", { config: { appPauses: { [CH]: { from: NOW - 1000, until: NOW + 800000 } } } });
  assert.deepEqual(r.actions, [{ type: "config", patch: { ["appPauses/" + CH]: { from: NOW - 1000, until: NOW + 800000, ask: 5 } } }]);
});

test("asked for during a pause: yes opens it for those minutes, then it is closed until the pause is over, and open after", async () => {
  const { call, cookie } = await setUp();
  const J = { "content-type": "application/json" }, api = async (method, path, body) => (await call(path, { method, headers: { ...J, cookie }, ...(body ? { body: JSON.stringify(body) } : {}) })).json();
  const { code } = await api("POST", "/api/codes", { type: "enroll" });
  const { token } = await (await call("/agent/enroll", { method: "POST", headers: J, body: JSON.stringify({ code, info: { model: "Pauser", tz: 0 } }) })).json();
  const sync = async (more = {}) => (await call("/agent/sync", { method: "POST", headers: { ...J, authorization: "Bearer " + token }, body: JSON.stringify({ info: { model: "Pauser", tz: 0 }, packages: [{ p: CH, l: "Chrome" }], ...more }) })).json();
  const dev = async () => (await api("GET", "/api/devices")).find((d) => d.id === token.split(".")[0]), put = (c) => api("PUT", "/api/devices/" + token.split(".")[0] + "/config", { __mergePatch: c });
  await sync();
  await put({ apps: { [CH]: { mode: "allow", label: "Chrome" } } });
  const from = Date.now(), until = from + 15 * 60000;
  await put({ appPauses: { [CH]: { from, until, ask: 5 } } });
  const p = (await sync()).policy;
  assert.deepEqual([p.appPauses[CH], p.askMinutes[CH]], [{ from, until }, 5], "closed, and the phone offers 5 minutes");
  await sync({ appRequests: [{ kind: "app", pkg: CH, label: "Chrome", minutes: 60 }] });
  assert.equal((await dev()).appRequests[0].minutes, 5, "never more than the 5");
  await put({ apps: { [CH]: { mode: "allow", label: "Chrome", until: Date.now() + 5 * 60000 } } });
  await api("DELETE", "/api/devices/" + token.split(".")[0] + "/app-requests?key=" + encodeURIComponent("app:" + CH) + "&answer=yes");
  const c = (await dev()).config, x = c.appPauses[CH];
  assert.deepEqual(c.apps[CH], { mode: "allow", label: "Chrome" }, "not closed for good after the 5 minutes");
  assert.ok(x.given && !x.ask && x.until === until && Math.abs(x.open - Date.now() - 300000) < 5000);
  const q = (await sync()).policy;
  assert.ok(!(q.appPauses || {})[CH] && q.schedules[CH] && !(q.appsUntil || {})[CH] && !q.hide.includes(CH), "open now, and the phone closes it again by itself");
  const later = (at) => buildAgentPolicy(normalizeConfig(c), [CH], { now: at, tz: 0 });
  assert.ok(later(x.open + 1000).appPauses[CH] && later(x.open + 1000).askOff.apps.includes(CH), "closed again, and that was it");
  assert.ok(!later(until + 1000).appPauses && !later(until + 1000).schedules[CH], "over: open as before");
  // Paused without minutes to ask for, and the parent says yes for always: the pause is off.
  await put({ appPauses: { [CH]: { from: Date.now(), until: Date.now() + 900000, ask: null, open: null, given: null } } });
  await sync({ appRequests: [{ kind: "app", pkg: CH, label: "Chrome" }] });
  await api("DELETE", "/api/devices/" + token.split(".")[0] + "/app-requests?key=" + encodeURIComponent("app:" + CH) + "&answer=yes");
  assert.ok(!(await dev()).config.appPauses[CH], "the pause is over");
});
