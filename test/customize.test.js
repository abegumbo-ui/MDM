import test from "node:test";
import assert from "node:assert/strict";
import { normalizeConfig, buildAgentPolicy, summarizeConfigChange } from "../src/policy.js";

test("internet per app: Wi-Fi only and set hours are kept, nonsense is dropped", () => {
  const c = normalizeConfig({ appInternet: {
    "com.game": { mode: "wifi" },
    "com.chat": { mode: "hours", days: [1, 2, 3, 4, 5, 9], from: "08:00", to: "20:00" },
    "com.bad": { mode: "hours", days: [], from: "08:00", to: "20:00" },
    "not a package!": { mode: "wifi" },
    "com.odd": { mode: "sometimes" },
  } });
  assert.deepEqual(c.appInternet, { "com.game": { mode: "wifi" }, "com.chat": { mode: "hours", days: [1, 2, 3, 4, 5], from: "08:00", to: "20:00" } });
  assert.deepEqual(buildAgentPolicy(c, []).appInternet, c.appInternet, "the phone gets it");
});

test("ads one part at a time: YouTube, apps that may show ads, a pause that ends by itself (at most a week)", () => {
  const c = normalizeConfig({ blockAds: true, adsYoutubeOff: true, adsAllowedApps: ["com.game", "com.game", "bad name"], adsOffUntil: Date.now() + 365 * 86400e3 });
  assert.equal(c.adsYoutubeOff, true);
  assert.deepEqual(c.adsAllowedApps, ["com.game"]);
  assert.ok(c.adsOffUntil <= Date.now() + 7 * 86400e3 + 1000, "never more than a week");
  const p = buildAgentPolicy(c, []);
  assert.equal(p.blockAds, true);
  assert.equal(p.adsYoutubeOff, true);
  assert.deepEqual(p.adsAllowedApps, ["com.game"]);
  assert.ok(p.adsOffUntil > Date.now(), "the phone's own clock decides when it comes back");
});

test("screen and sound: black and white, volume limit, never silent, lock screen message", () => {
  const c = normalizeConfig({ grayscale: { mode: "hours", days: [0, 1, 2, 3, 4, 5, 6], from: "21:00", to: "07:00" }, maxVolume: 50, neverSilent: true, lockScreenMessage: "  If found,   please call 555-1234  " });
  assert.deepEqual(c.grayscale, { mode: "hours", days: [0, 1, 2, 3, 4, 5, 6], from: "21:00", to: "07:00" }, "a night window past midnight is fine");
  assert.equal(c.maxVolume, 50);
  assert.equal(c.neverSilent, true);
  assert.equal(c.lockScreenMessage, "If found, please call 555-1234");
  assert.deepEqual(normalizeConfig({ grayscale: { mode: "always" } }).grayscale, { mode: "always" });
  assert.deepEqual(normalizeConfig({ grayscale: { mode: "hours", days: [1], from: "09:00", to: "09:00" } }).grayscale, { mode: "off" }, "a window of no length is off");
  assert.equal(normalizeConfig({ maxVolume: 5 }).maxVolume, 0, "a limit too low to hear anything is refused");
  assert.equal(normalizeConfig({}).neverSilent, false);
  const p = buildAgentPolicy(c, []);
  for (const k of ["grayscale", "maxVolume", "neverSilent", "lockScreenMessage"]) assert.deepEqual(p[k], c[k], k + " reaches the phone");
  const lines = summarizeConfigChange(normalizeConfig({}), c);
  assert.ok(lines.some((l) => /Black and white/.test(l)) && lines.some((l) => /Volume limit: 50%/.test(l)) && lines.some((l) => /cannot be silenced/.test(l)), "the change log says it in words");
});
