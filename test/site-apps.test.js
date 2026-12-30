import test from "node:test";
import assert from "node:assert/strict";
import { buildAgentPolicy, normalizeConfig, summarizeConfigChange } from "../src/policy.js";

test("websites as apps: only real https addresses, a name, no doubles, and the phone gets them", () => {
  const cfg = normalizeConfig({ siteApps: [
    { id: "sabc1", url: "https://app.example.org", name: "  First Aid ", at: 5 }, { id: "sabc1", url: "https://twice.example.org", name: "Twice" },
    { id: "sabc2", url: "https://www.example.com/start", name: "" }, { id: "sabc3", url: "http://plain.example.com", name: "x" },
    { id: "sabc4", url: "javascript:alert(1)", name: "x" }, { id: "../x", url: "https://a.example", name: "x" }, { id: "sabc5", url: "https://me:pw@a.example", name: "x" }, null] });
  assert.deepEqual(cfg.siteApps, [{ id: "sabc1", url: "https://app.example.org/", name: "First Aid", at: 5 }, { id: "sabc2", url: "https://www.example.com/start", name: "example.com", at: 0 }]);
  assert.deepEqual(buildAgentPolicy(cfg, []).siteApps, cfg.siteApps);
  assert.equal(buildAgentPolicy(normalizeConfig({}), []).siteApps, undefined);
  assert.ok(summarizeConfigChange(normalizeConfig({}), cfg).includes("Websites as apps: First Aid, example.com"));
});
