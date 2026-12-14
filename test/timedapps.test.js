import test from "node:test";
import assert from "node:assert/strict";
import { normalizeConfig, buildAgentPolicy } from "../src/policy.js";

test("an app allowed for a while is shown, and the phone is told when to block it again", () => {
  const until = Date.now() + 3600e3;
  const p = buildAgentPolicy({ apps: { "com.game": { mode: "allow", label: "Game", until } } }, ["com.game"]);
  assert.ok(p.show.includes("com.game"));
  assert.ok(!p.hide.includes("com.game"));
  assert.equal(p.appsUntil["com.game"], until);
});

test("once its time is up the app is blocked again, on the dashboard too", () => {
  const until = Date.now() - 1000;
  const c = normalizeConfig({ apps: { "com.game": { mode: "allow", label: "Game", until } } });
  assert.equal(c.apps["com.game"].mode, "block");
  assert.equal(c.apps["com.game"].until, undefined);
  const p = buildAgentPolicy({ apps: { "com.game": { mode: "allow", label: "Game", until } } }, ["com.game"]);
  assert.ok(p.hide.includes("com.game"));
  assert.equal(p.appsUntil["com.game"], undefined);
});

test("an app allowed always has no end time", () => {
  const p = buildAgentPolicy({ apps: { "com.mail": { mode: "allow", label: "Mail" } } }, ["com.mail"]);
  assert.deepEqual(p.appsUntil, {});
  assert.ok(p.show.includes("com.mail"));
});
