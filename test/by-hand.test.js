// Everything by hand, and at once: no plan that starts a minute later, no change a waiting phone misses, and the quick buttons can be found.
import test from "node:test";
import assert from "node:assert/strict";
import { assistantReply } from "../src/assistant.js";
import { SETTINGS_INDEX } from "../src/search-index.js";
import { fuzzyScore, fuzzySynonyms, SYNONYM_GROUPS } from "../src/fuzzy.js";
import { normalizeConfig, normalizePlans } from "../src/policy.js";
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
