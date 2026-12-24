import test from "node:test";
import assert from "node:assert/strict";
import { buildAgentPolicy, normalizeConfig, summarizeConfigChange } from "../src/policy.js";
import { KINDS, PLANS, SITE_KINDS, noAskOf, planNoAsk } from "../src/plans.js";
import { assistantReply } from "../src/assistant.js";

const kinds = { "com.dating": "dating", "com.vpn": "around", "com.game": "games", "com.tiktok": "social" }, all = Object.keys(kinds);
const shut = { apps: Object.fromEntries(all.map((p) => [p, { mode: "broken", label: p }])) };

test("what can't be asked for goes by the plan, and the parent can change any kind", () => {
  const none = buildAgentPolicy(normalizeConfig(shut), all, { kinds }).askOff;
  assert.deepEqual(none.apps.sort(), ["com.dating", "com.vpn"], "without a plan: dating and ways around the filter");
  assert.deepEqual(none.sites, ["adult", "gambling", "drugs", "scams", "piracy", "dating"]);
  const plan = (id, more = {}) => normalizeConfig({ ...shut, phonePlan: { id, at: 1 }, ...more });
  assert.deepEqual(buildAgentPolicy(plan("apps"), all, { kinds }).askOff.apps.sort(), ["com.dating", "com.tiktok", "com.vpn"], "what the plan closes is not up for discussion");
  assert.deepEqual(noAskOf(plan("apps")).sites, ["*"], "a phone without websites: none can be asked for");
  assert.deepEqual(noAskOf(plan("filtered")), planNoAsk(null));
  assert.ok(!noAskOf(plan("chosen")).apps.includes("games"), "only picked apps: the rest may be asked for, but not a browser");
  assert.ok(noAskOf(plan("chosen")).apps.includes("browsers"));
  for (const p of PLANS) for (const k of planNoAsk(p).apps) assert.ok(KINDS.some((x) => x[0] === k), k);
  assert.deepEqual(noAskOf(plan("apps", { askOff: { apps: ["games"] } })), { apps: ["games"], sites: ["*"] }, "only the part the parent changed");
  assert.deepEqual(normalizeConfig({ askOff: { apps: ["games", "nope"], sites: ["adult", "*"] } }).askOff, { apps: ["games"], sites: ["*"] });
  assert.equal(normalizeConfig({ askOff: null }).askOff, null);
  assert.deepEqual(buildAgentPolicy(normalizeConfig({ ...shut, askOff: { apps: [], sites: [] } }), all, { kinds }).askOff, { apps: [], sites: [] }, "everything may be asked for");
  assert.deepEqual(buildAgentPolicy(normalizeConfig({}), all, { kinds }).askOff.apps, [], "an open app needs no asking");
  assert.ok(summarizeConfigChange(normalizeConfig({}), normalizeConfig({ askOff: { apps: ["games"], sites: ["*"] } })).includes("Can't be asked for: Games, every website"));
  assert.ok(summarizeConfigChange(normalizeConfig({}), normalizeConfig({ blockAppeal: false })).includes("Asking for closed apps and websites: off"));
});

test("Abe: who can ask for what", () => {
  const ctx = (config = {}) => ({ apps: [{ p: "com.tiktok", l: "TikTok" }], plans: [], config, now: Date.now(), kindNames: KINDS, siteKinds: SITE_KINDS, noAskByPlan: planNoAsk(null) });
  const patch = (t, c) => { const r = assistantReply(t, ctx(c)); return r.actions[0] && r.actions[0].patch; };
  assert.deepEqual(patch("he cant ask for games").askOff.apps, ["around", "dating", "games"]);
  assert.deepEqual(patch("dont let him ask for social media or games").askOff.apps.sort(), ["around", "dating", "games", "social"]);
  assert.deepEqual(patch("let him ask for dating").askOff.apps, ["around"]);
  assert.deepEqual(patch("he cant ask for websites").askOff, { sites: ["*"] });
  assert.deepEqual(patch("dont let him ask for anything"), { blockAppeal: false });
  assert.deepEqual(patch("let him ask for things again", { blockAppeal: false }), { blockAppeal: true });
  assert.deepEqual(patch("he cant ask for tiktok"), { blockLooks: { "com.tiktok": { noAsk: true } } });
  assert.deepEqual(patch("let him ask for tiktok", { blockLooks: { "com.tiktok": { noAsk: true, title: "No" } } }), { blockLooks: { "com.tiktok": { title: "No" } } });
});
