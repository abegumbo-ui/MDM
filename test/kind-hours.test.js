import test from "node:test";
import assert from "node:assert/strict";
import { buildAgentPolicy, hasTimeRules, normalizeConfig, summarizeConfigChange } from "../src/policy.js";

const kinds = { "com.android.chrome": "browsers", "com.instagram.android": "social", "com.facebook.katana": "social", "com.pinterest": "social", "com.reddit.frontpage": "social", "com.chess": "games" };
const night = (kindHours, more = {}) => normalizeConfig({ ...more, screenTime: { kindHours } });

test("kinds of apps closed at night: open the rest of the day, their own rules first", () => {
  const cfg = night({ kinds: ["browsers", "social", "nonsense"], from: "01:00", to: "07:00", stay: ["com.reddit.frontpage"] }, {
    apps: { "com.android.chrome": { mode: "allow" }, "com.facebook.katana": { mode: "block" }, "com.pinterest": { mode: "allow", schedule: { days: [1], from: "10:00", to: "11:00" } } } });
  assert.deepEqual(cfg.screenTime.kindHours, { kinds: ["browsers", "social"], from: "01:00", to: "07:00", stay: ["com.reddit.frontpage"] });
  const p = buildAgentPolicy(cfg, Object.keys(kinds), { kinds });
  const open = { days: [0, 1, 2, 3, 4, 5, 6], from: "07:00", to: "01:00" };
  assert.deepEqual(p.schedules, { "com.pinterest": { days: [1], from: "10:00", to: "11:00" }, "com.android.chrome": open, "com.instagram.android": open });
  assert.ok(hasTimeRules(cfg) && p.restrictions.includes("no_config_date_time"), "the clock cannot be moved to get around it");
  assert.ok(summarizeConfigChange(normalizeConfig({}), cfg).some((l) => l.includes("closed at night: Browsers, Social media, 01:00 to 07:00")));
});

test("kinds of apps closed at night: nonsense is no rule", () => {
  for (const v of [null, { kinds: [], from: "01:00", to: "07:00" }, { kinds: ["social"], from: "01:00", to: "01:00" }, { kinds: ["social"], from: "25:00", to: "07:00" }]) assert.equal(night(v).screenTime.kindHours, undefined);
  assert.deepEqual(buildAgentPolicy(night(null), Object.keys(kinds), { kinds }).schedules, {});
});
