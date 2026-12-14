import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAppUpdates, normalizeConfig, buildAgentPolicy } from "../src/policy.js";

test("app updates settings: safe defaults, bad values dropped", () => {
  assert.deepEqual(normalizeAppUpdates(undefined), { user: "all", userApps: [], never: [], auto: "off" });
  assert.deepEqual(
    normalizeAppUpdates({ user: "chosen", userApps: ["com.waze", "not a package", 5], never: ["com.whatsapp"], auto: "night" }),
    { user: "chosen", userApps: ["com.waze"], never: ["com.whatsapp"], auto: "night" });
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
});