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

test("Locked, two ways: 'Show our screen' (default) is covered by LockGuard; 'Just not allowed' is frozen with Android's box only", () => {
  const A = "com.example.a", B = "com.example.b", C = "com.example.c";
  const cfg = { apps: { [A]: { mode: "broken", label: "A" }, [B]: { mode: "broken", label: "B", onTap: "plain" }, [C]: { mode: "broken", label: "C", onTap: "screen" } } };
  assert.equal(normalizeConfig(cfg).apps[B].onTap, "plain");
  assert.equal(normalizeConfig({ apps: { [A]: { mode: "allow", label: "A", onTap: "plain" } } }).apps[A].onTap, undefined, "only for locked apps");
  const p = buildAgentPolicy(cfg, [A, B, C]);
  assert.deepEqual(p.crashApps.sort(), [A, B, C]);
  assert.deepEqual(p.crashPlain, [B], "only B is frozen with Android's box alone");
  // With the general "blocked-app screen" switch off, an app with no choice of its own goes plain too.
  const q = buildAgentPolicy({ ...cfg, blockAppeal: false }, [A, B, C]);
  assert.deepEqual(q.crashPlain.sort(), [A, B]);
});

test("the Google app may be closed without freezing it, so Android Auto keeps its voice; no other app", async () => {
  const G = "com.google.android.googlequicksearchbox", O = "com.other.app";
  const cfg = normalizeConfig({ apps: { [G]: { mode: "broken", onTap: "close" }, [O]: { mode: "broken", onTap: "close" } } });
  assert.equal(cfg.apps[G].onTap, "close");
  assert.equal(cfg.apps[O].onTap, undefined, "any other app is frozen, as before");
  const p = buildAgentPolicy(cfg, [G, O]);
  assert.deepEqual(p.crashClose, [G]);
  assert.deepEqual(p.crashApps.sort(), [G, O]);
  assert.deepEqual(p.crashPlain, []);
  assert.ok(!("crashClose" in buildAgentPolicy(normalizeConfig({ apps: { [G]: { mode: "broken" } } }), [G])), "nothing new for the phones that do not use it");
  const { assistantReply } = await import("../src/assistant.js");
  const say = (text, config = {}) => assistantReply(text, { apps: [{ p: G, l: "Google" }, { p: "com.google.android.apps.maps", l: "Google Maps" }], plans: [], config, now: Date.now() });
  for (const text of ["close google but keep it on for the car", "block google but keep android auto voice working", "lock google and leave it running in the background"]) assert.deepEqual(say(text).actions, [{ type: "app", pkg: G, label: "Google", mode: "broken", onTap: "close" }], text);
  assert.deepEqual(say("close google but keep it on for the car", { apps: { [G]: { mode: "broken", onTap: "close" } } }).actions, []);
  assert.ok(!JSON.stringify(say("lock google").actions).includes("close"), "just locking it is still the strong lock");
});
