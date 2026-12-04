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

test("Shabbos mode, data limits and the block page are kept tidy and reach the phone", () => {
  const c = normalizeConfig({
    quietMode: { on: true, how: "sunset", beforeMin: 18, afterMin: 72, allowApps: ["com.siddur", "bad!"], noInternet: true, lat: 40.71284, lon: -74.00601 },
    dataLimits: { "com.google.android.youtube": 500, "com.tiny": 1, "bad name": 100 },
    blockPageMessage: "  Not for our home.   Ask Dad. ", blockPageColor: "#0F766E",
  });
  assert.equal(c.quietMode.on, true);
  assert.equal(c.quietMode.afterMin, 72);
  assert.deepEqual(c.quietMode.allowApps, ["com.siddur"]);
  assert.equal(c.quietMode.lat, 40.7128, "a fallback place for sunset");
  assert.equal(c.quietMode.fromDay, 5, "set times default to Friday to Saturday");
  assert.deepEqual(c.dataLimits, { "com.google.android.youtube": 500 }, "too small or not an app: left out");
  assert.equal(c.blockPageMessage, "Not for our home. Ask Dad.");
  assert.equal(c.blockPageColor, "#0F766E");
  assert.equal(normalizeConfig({ blockPageColor: "javascript:alert(1)" }).blockPageColor, "", "only the offered colours");
  assert.equal(normalizeConfig({ quietMode: { on: true, beforeMin: 999 } }).quietMode.beforeMin, 18);
  const p = buildAgentPolicy(c, []);
  for (const k of ["quietMode", "dataLimits", "blockPageMessage", "blockPageColor"]) assert.deepEqual(p[k], c[k], k + " reaches the phone");
});

test("app groups share one allowance: tidy, at most 20, and they reach the phone", () => {
  const c = normalizeConfig({ screenTime: { groups: [
    { name: " Games\u0007 ", apps: ["com.roblox.client", "com.chess", "com.chess", "bad app"], minutes: 60, days: [120, null, "x", null, null, null, 0] },
    { name: "No apps", apps: [], minutes: 30 },
    { name: "No time", apps: ["a.b"], minutes: 0 },
    { name: "", apps: ["a.b"], minutes: 9999 },
    "nonsense",
  ] } });
  const g = c.screenTime.groups;
  assert.equal(g.length, 1, "a group needs apps and some time");
  assert.deepEqual(g[0], { name: "Games", apps: ["com.roblox.client", "com.chess"], minutes: 60, days: [120, null, null, null, null, null, 0] });
  assert.equal(normalizeConfig({ screenTime: { groups: [{ apps: ["a.b"], days: [null, 45, null, null, null, null, null] }] } }).screenTime.groups[0].name, "Group 1", "a group with only a day's time is kept and named");
  assert.equal(normalizeConfig({ screenTime: { groups: Array.from({ length: 25 }, () => ({ apps: ["a.b"], minutes: 10 })) } }).screenTime.groups.length, 20);
  assert.deepEqual(buildAgentPolicy(c, []).screenTime.groups, g, "the phone gets them");
  assert.ok(summarizeConfigChange(normalizeConfig({}), c).some((l) => /Shared time for app groups: Games/.test(l)));
});

test("limits for single days of the week: 7 days, Sunday first, usual = null, 0 = no limit", () => {
  const st = normalizeConfig({ screenTime: { dailyLimit: 120, dayLimits: [240, null, null, null, null, null, 0], appDayLimits: { "com.chess": [null, 30, null, null, null, null, null], "com.none": [null, null, null, null, null, null, null], "bad app": [1, 1, 1, 1, 1, 1, 1] } } }).screenTime;
  assert.deepEqual(st.dayLimits, [240, null, null, null, null, null, 0]);
  assert.deepEqual(st.appDayLimits, { "com.chess": [null, 30, null, null, null, null, null] }, "all-usual and bad names are dropped");
  assert.equal(normalizeConfig({ screenTime: { dayLimits: [1, 2, 3] } }).screenTime.dayLimits, null, "not 7 days: ignored");
  assert.deepEqual(normalizeConfig({ screenTime: { dayLimits: [99999, -1, 1.5, "2", null, null, 60] } }).screenTime.dayLimits, [null, null, null, null, null, null, 60], "out of range values are the usual limit");
  assert.ok(summarizeConfigChange(normalizeConfig({}), normalizeConfig({ screenTime: { dayLimits: [60, null, null, null, null, null, null] } })).includes("Limits for single days changed"));
});

test("website hours: open only / closed at set hours, tidy, and they reach the phone", () => {
  const c = normalizeConfig({ siteSchedules: [
    { host: "https://www.YouTube.com/watch?v=1", mode: "only", days: [0, 1, 2, 3, 4, 9], from: "16:00", to: "18:00" },
    { host: "news.com", mode: "never", days: [1, 2, 3, 4, 5], from: "22:00", to: "06:00" },
    { host: "news.com", mode: "weird", days: [6], from: "10:00", to: "11:00" },
    { host: "not a site", mode: "only", days: [1], from: "10:00", to: "11:00" },
    { host: "x.com", mode: "only", days: [], from: "10:00", to: "11:00" },
    { host: "y.com", mode: "only", days: [1], from: "10:00", to: "10:00" },
  ] });
  assert.deepEqual(c.siteSchedules, [
    { host: "youtube.com", mode: "only", days: [0, 1, 2, 3, 4], from: "16:00", to: "18:00" },
    { host: "news.com", mode: "never", days: [1, 2, 3, 4, 5], from: "22:00", to: "06:00" },
    { host: "news.com", mode: "only", days: [6], from: "10:00", to: "11:00" },
  ]);
  assert.equal(normalizeConfig({ siteSchedules: Array.from({ length: 50 }, () => ({ host: "a.com", days: [1], from: "08:00", to: "09:00" })) }).siteSchedules.length, 40);
  assert.deepEqual(buildAgentPolicy(c, []).siteSchedules, c.siteSchedules, "the phone gets them");
  assert.deepEqual(buildAgentPolicy(normalizeConfig({}), []).siteSchedules, [], "none by default");
  assert.ok(summarizeConfigChange(normalizeConfig({}), c).some((l) => /Website hours: youtube\.com, news\.com/.test(l)));
});

test("picture levels: strict / normal / light, and a level for single browsers", () => {
  assert.equal(normalizeConfig({}).pictureLevel, "normal");
  const c = normalizeConfig({ pictureLevel: "strict", pictureLevelApps: { "com.android.chrome": "light", "com.familymdm.browser": "strict", "com.bad": "extreme", "bad app": "light" } });
  assert.equal(c.pictureLevel, "strict");
  assert.deepEqual(c.pictureLevelApps, { "com.android.chrome": "light", "com.familymdm.browser": "strict" });
  assert.equal(normalizeConfig({ pictureLevel: "max" }).pictureLevel, "normal");
  const p = buildAgentPolicy(c, []);
  assert.equal(p.pictureLevel, "strict");
  assert.deepEqual(p.pictureLevelApps, c.pictureLevelApps);
  assert.ok(summarizeConfigChange(normalizeConfig({}), c).some((l) => /Picture check: strict \(2 app/.test(l)));
});

test("Focus times: kept tidy, at most 10, past midnight allowed, and they reach the phone", () => {
  const c = normalizeConfig({ focusTimes: [
    { name: "School time", days: [1, 2, 3, 4, 5, 5, 9], from: "08:00", to: "15:00", allowApps: ["com.calc", "bad app"], noInternet: false },
    { name: "  Late\u0007 night ", days: [5], from: "22:00", to: "07:00", noInternet: true, on: false },
    { name: "No days", days: [], from: "08:00", to: "09:00" },
    { name: "Same time", days: [1], from: "08:00", to: "08:00" },
    { name: "Bad time", days: [1], from: "8am", to: "09:00" },
    "nonsense",
  ] });
  assert.equal(c.focusTimes.length, 2, "only the usable ones");
  assert.deepEqual(c.focusTimes[0], { name: "School time", on: true, days: [1, 2, 3, 4, 5], from: "08:00", to: "15:00", allowApps: ["com.calc"], noInternet: false });
  assert.equal(c.focusTimes[1].name, "Late night", "control characters and spaces trimmed");
  assert.equal(c.focusTimes[1].on, false);
  assert.equal(c.focusTimes[1].to, "07:00", "a time past midnight is fine");
  assert.equal(normalizeConfig({ focusTimes: Array.from({ length: 14 }, () => ({ days: [1], from: "08:00", to: "09:00" })) }).focusTimes.length, 10);
  assert.deepEqual(buildAgentPolicy(c, []).focusTimes, c.focusTimes, "the phone gets them");
  assert.ok(summarizeConfigChange(normalizeConfig({}), c).some((l) => /Focus times: School time/.test(l)), "the change log names them");
});
