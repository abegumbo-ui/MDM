import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAppUpdates } from "../src/policy.js";

test("app updates settings: safe defaults, bad values dropped", () => {
  assert.deepEqual(normalizeAppUpdates(undefined), { user: "all", userApps: [], never: [], auto: "off" });
  assert.deepEqual(
    normalizeAppUpdates({ user: "chosen", userApps: ["com.waze", "not a package", 5], never: ["com.whatsapp"], auto: "night" }),
    { user: "chosen", userApps: ["com.waze"], never: ["com.whatsapp"], auto: "night" });
  assert.equal(normalizeAppUpdates({ user: "everything", auto: "always" }).user, "all");
  assert.equal(normalizeAppUpdates({ user: "off", auto: "always" }).auto, "off");
});
