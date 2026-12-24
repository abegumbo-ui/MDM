import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAppUpdates, normalizeConfig, buildAgentPolicy, normalizeStore, summarizeConfigChange } from "../src/policy.js";

test("app updates settings: safe defaults, bad values dropped", () => {
  assert.deepEqual(normalizeAppUpdates(undefined), { user: "all", userApps: [], never: [], ask: [], auto: "off", others: "ask", abeApproves: false });
  assert.deepEqual(
    normalizeAppUpdates({ user: "chosen", userApps: ["com.waze", "not a package", 5], never: ["com.whatsapp"], auto: "night" }),
    { user: "chosen", userApps: ["com.waze"], never: ["com.whatsapp"], ask: [], auto: "night", others: "ask", abeApproves: false });
  assert.equal(normalizeAppUpdates({ user: "everything", auto: "always" }).user, "all");
  assert.equal(normalizeAppUpdates({ user: "off", auto: "always" }).auto, "off");
});

test("an app installed while the Play Store was open with a code waits for the parent, even with approval mode off", () => {
  const cfg = normalizeConfig({ approveNew: false });
  const p = buildAgentPolicy(cfg, ["com.new.game", "com.whatsapp"], { known: ["com.whatsapp"], heldNew: ["com.new.game"] });
  assert.ok(p.hide.includes("com.new.game"));
  assert.ok(p.pending.includes("com.new.game"));
  assert.ok(!p.hide.includes("com.whatsapp"));
  const allowed = buildAgentPolicy(normalizeConfig({ approveNew: false, apps: { "com.new.game": { mode: "allow" } } }), ["com.new.game"], { heldNew: ["com.new.game"] });
  assert.ok(!allowed.hide.includes("com.new.game"), "once the parent allows it, it shows");
  // What the phone tells a yes from: "allowed" names it, or the server knew it was held (heldSeen) and shows it all the same.
  assert.deepEqual(p.heldSeen, ["com.new.game"]);
  assert.ok(allowed.allowed.includes("com.new.game"));
  // An answer made before the server heard that it is held (an app was shown again three seconds after it was held).
  const stale = buildAgentPolicy(cfg, ["com.new.game", "com.whatsapp"], { known: ["com.whatsapp"] });
  assert.ok(stale.show.includes("com.new.game"), "no rule about it, so it is on the show list");
  assert.ok(!stale.allowed.includes("com.new.game") && stale.heldSeen === undefined, "but nothing in it is a yes");
});test("app store rules: on by default, dating needs an OK, Teen at most; bad values dropped", () => {
  assert.deepEqual(normalizeStore(undefined), { v: 2, on: false, mode: "all", cats: ["DATING"], maxAge: 13, allowApps: [], blockApps: [], ask: false, anyHeld: false, details: false }, "no store until the parent switches it on");
  assert.equal(normalizeStore({ on: true }).on, false, "on only because everything was on before");
  for (const chosen of [{ v: 2 }, { mode: "chosen" }, { ask: true }, { maxAge: 7 }, { cats: ["DATING", "GAME"] }, { allowApps: ["com.whatsapp"] }]) assert.equal(normalizeStore({ on: true, ...chosen }).on, true, JSON.stringify(chosen));
  assert.equal(normalizeStore(normalizeStore({ on: true, ask: true })).on, true, "stays the same when it is read again");
  const s = normalizeStore({ on: false, mode: "chosen", cats: ["COMMUNICATION", "NOT_A_CAT"], maxAge: 99, allowApps: ["com.whatsapp", "not a package"], ask: true });
  assert.equal(s.on, false);
  assert.deepEqual(s.cats, ["COMMUNICATION"]);
  assert.equal(s.maxAge, 13);
  assert.deepEqual(s.allowApps, ["com.whatsapp"]);
  assert.equal(normalizeConfig({}).store.on, false);
});

test("an app installed from our store under the rules is not held as new, even in approval mode", () => {
  const cfg = normalizeConfig({ approveNew: true });
  const p = buildAgentPolicy(cfg, ["com.new.app", "com.other"], { known: [], storeApps: ["com.new.app"] });
  assert.ok(!p.pending.includes("com.new.app"));
  assert.ok(p.pending.includes("com.other"));
  assert.equal(p.store.maxAge, 13, "the phone gets the store rules");
});
test("the closed Play Store may keep working in the background: off unless switched on, and it says so in the history", () => {
  assert.equal(normalizeConfig({}).storeBackground, false);
  const closed = { apps: { "com.android.vending": { mode: "block" } } };
  assert.equal(buildAgentPolicy(normalizeConfig(closed), []).storeBackground, undefined);
  const on = buildAgentPolicy(normalizeConfig({ ...closed, storeBackground: true }), [{ p: "com.android.vending", l: "Google Play Store", s: true }]);
  assert.equal(on.storeBackground, true);
  assert.ok(on.hide.includes("com.android.vending"), "still closed: the phone freezes it instead of taking it away");
  assert.deepEqual(summarizeConfigChange(normalizeConfig(closed), normalizeConfig({ ...closed, storeBackground: true })), ["Closed Play Store: keeps working in the background"]);
});
