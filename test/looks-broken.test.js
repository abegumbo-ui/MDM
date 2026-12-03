import test from "node:test";
import assert from "node:assert/strict";
import { buildAgentPolicy, normalizeConfig } from "../src/policy.js";

const GOOGLE = "com.google.android.googlequicksearchbox";

test("'Looks broken': the app stays shown and allowed, and is sent to the phone as a crash app", () => {
  const cfg = { apps: { [GOOGLE]: { mode: "broken", label: "Google" } }, blockUnlisted: true };
  assert.equal(normalizeConfig(cfg).apps[GOOGLE].mode, "broken");
  const p = buildAgentPolicy(cfg, [GOOGLE, "com.example.other"]);
  assert.deepEqual(p.crashApps, [GOOGLE]);
  assert.equal(p.show.includes(GOOGLE), true, "stays visible");
  assert.equal(p.hide.includes(GOOGLE), false, "is not hidden: Android Auto needs it installed and running");
  assert.equal(p.allowed.includes(GOOGLE), true);
  assert.equal(p.hide.includes("com.example.other"), true, "the rest is still blocked");
});

test("'Keep Settings closed' adds Settings to the crash apps; off by default", () => {
  assert.deepEqual(buildAgentPolicy({}, []).crashApps, []);
  assert.deepEqual(buildAgentPolicy({ lockSettings: true }, []).crashApps, ["com.android.settings"]);
  assert.equal(normalizeConfig({ lockSettings: "yes" }).lockSettings, false, "only a real true turns it on");
});
