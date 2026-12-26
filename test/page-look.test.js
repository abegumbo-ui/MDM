import test from "node:test";
import assert from "node:assert/strict";
import { normalizeConfig, buildAgentPolicy, cleanStartConfig } from "../src/policy.js";

test("unknown websites are judged by their own page, unless the parent turns that off", () => {
  const p = (c) => buildAgentPolicy(normalizeConfig({ ...cleanStartConfig(), ...c }), []);
  assert.equal(p({}).pageLook, true, "also on a phone whose settings were saved before this existed");
  assert.equal(p({ pageLookOff: true }).pageLook, false);
  assert.equal(p({ pageLookOff: "yes" }).pageLook, true, "only a real switch turns it off");
});
