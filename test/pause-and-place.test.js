import test from "node:test";
import assert from "node:assert/strict";
import { buildAgentPolicy, normalizeConfig, normalizeAppPauses, cleanStartConfig, rememberBack, timeConflicts } from "../src/policy.js";
import { appKinds, phoneApps } from "../src/plans.js";
import { assistantReply } from "../src/assistant.js";

const now = Date.now();

test("an app paused for some minutes reaches the phone, and is forgotten when it is over", () => {
  const cfg = normalizeConfig({ appPauses: { "com.tt": { until: now + 600e3, from: now }, "com.old": { until: now - 1, from: now - 600e3 }, "com.long": { until: now + 9 * 86400e3, from: now }, "bad name!": { until: now + 600e3 } } });
  assert.deepEqual(cfg.appPauses, { "com.tt": { until: now + 600e3, from: now } });
  const rules = buildAgentPolicy(cfg, ["com.tt"], {});
  assert.deepEqual(rules.appPauses, { "com.tt": { until: now + 600e3, from: now } });
  assert.ok(!rules.hide.includes("com.tt"), "paused, not blocked");
  assert.equal(buildAgentPolicy(cfg, ["com.tt"], { now: now + 601e3 }).appPauses, undefined);
  assert.deepEqual(normalizeAppPauses(null), {});
});

test("blocked apps keep their place when the parent wants that: frozen, not hidden", () => {
  const apps = { "com.game": { mode: "block", label: "Game" }, "com.android.vending": { mode: "block", label: "Play" } }, here = ["com.game", "com.android.vending", "com.new"];
  const off = buildAgentPolicy(normalizeConfig({ apps }), here, {});
  assert.ok(off.hide.includes("com.game") && !off.crashApps.includes("com.game"), "as before without the switch");
  const on = buildAgentPolicy(normalizeConfig({ apps, keepPlace: true, approveNew: true }), here, { known: ["com.game", "com.android.vending"] });
  assert.ok(!on.hide.includes("com.game") && on.crashApps.includes("com.game") && on.show.includes("com.game"));
  assert.ok(on.hide.includes("com.android.vending"), "the Play Store is closed its own way");
  assert.ok(on.hide.includes("com.new"), "a new app that waits has no place yet");
  assert.equal(cleanStartConfig().keepPlace, true, "new phones start with it");
  assert.equal(normalizeConfig({}).keepPlace, false, "phones from before stay as they are");
});

test("only what can really get around LockGuard on this phone counts as such", () => {
  const packages = [["ch.protonvpn.android", "Proton VPN"], ["com.oasisfeng.island", "Island"], ["moe.shizuku.privileged.api", "Shizuku"], ["me.weishu.kernelsu", "KernelSU"], ["org.torproject.torbrowser", "Tor Browser"], ["com.lbe.parallel.intl", "Parallel Space"]].map(([p, l]) => ({ p, l }));
  const kinds = (info, config) => Object.values(appKinds(phoneApps({ packages, info, config })));
  assert.deepEqual(kinds({}, {}), Array(6).fill("around"), "nothing known about the phone: all of them");
  assert.deepEqual(kinds({ deviceOwner: true, bootloader: "locked" }, { restrictions: { debuggingDisabled: true } }), ["around", "tools", "tools", "tools", "around", "around"]);
  assert.deepEqual(kinds({ deviceOwner: true, bootloader: "unlocked" }, { restrictions: {}, networkFilterOff: true }), ["around", "tools", "around", "around", "around", "around"]);
});

test("the network's YouTube filter is ignored only when the parent says so, and never with a Restricted Mode of the parent's own", () => {
  const real = (c) => buildAgentPolicy(normalizeConfig(c), [], {}).youtubeReal;
  assert.equal(real({}), false);
  assert.equal(real({ youtubeReal: true }), true);
  assert.equal(real({ youtubeReal: true, youtubeDns: "strict" }), false);
});

test("an app allowed for an hour goes back to exactly what it was", () => {
  const was = { apps: { "com.a": { mode: "broken", onTap: "screen", label: "A" }, "com.b": { mode: "block", label: "B" }, "com.c": { mode: "allow", label: "C", schedule: { days: [1, 2], from: "16:00", to: "18:00" } } } };
  const until = Date.now() + 3600e3, hour = (l) => ({ mode: "allow", label: l, until });
  const during = rememberBack(normalizeConfig(was), normalizeConfig({ apps: { "com.a": hour("A"), "com.b": hour("B"), "com.c": hour("C"), "com.d": hour("D") } }));
  assert.deepEqual(during.apps["com.a"].back, { mode: "broken", onTap: "screen" });
  // Ten minutes more on top: it still knows what it was at first.
  const again = rememberBack(during, normalizeConfig({ apps: { "com.a": { ...hour("A"), until: until + 600e3 } } }));
  assert.equal(again.apps["com.a"].back.mode, "broken");
  const here = ["com.a", "com.b", "com.c", "com.d"], open = buildAgentPolicy(during, here, {}), after = buildAgentPolicy(during, here, { now: until + 1 });
  assert.deepEqual([open.hide, open.crashApps, open.appsBack], [[], [], ["com.a"]]);
  assert.ok(after.crashApps.includes("com.a") && !after.hide.includes("com.a"), "locked with our page, as before");
  assert.ok(after.hide.includes("com.b") && after.hide.includes("com.d"));
  assert.deepEqual(after.schedules["com.c"], { days: [1, 2], from: "16:00", to: "18:00" });
});

test("Abe pauses an app and ends the pause", () => {
  const go = (t, config) => assistantReply(t, { apps: [{ p: "com.tt", l: "TikTok" }], plans: [], config: config || {}, now });
  for (const [t, m] of [["pause tiktok for 10 minutes", 10], ["pause tiktok", 10], ["give him a break from tiktok for 15 min", 15], ["stop tiktok for 1 hour", 60]]) {
    const x = go(t).actions[0].patch["appPauses/com.tt"];
    assert.equal(Math.round((x.until - x.from) / 60000), m, t);
  }
  assert.deepEqual(go("unpause tiktok", { appPauses: { "com.tt": { until: now + 600e3, from: now } } }).actions, [{ type: "config", patch: { "appPauses/com.tt": null } }]);
});

test("bedtime: every night can have its own hours, and is in one set of them only", () => {
  const bed = (b) => normalizeConfig({ screenTime: { bedtime: b } }).screenTime.bedtime;
  assert.deepEqual(bed({ days: [0, 1, 2], from: "21:00", to: "07:00" }), { days: [0, 1, 2], from: "21:00", to: "07:00" }, "as before");
  assert.deepEqual(bed({ days: [0, 1, 2, 5], from: "21:00", to: "07:00", more: [{ days: [2, 3], from: "22:00", to: "07:00" }, { days: [5], from: "23:00", to: "08:00" }, { days: [6], from: "00:30", to: "09:00" }] }),
    { days: [0, 1, 2, 5], from: "21:00", to: "07:00", more: [{ days: [3], from: "22:00", to: "07:00" }, { days: [6], from: "00:30", to: "09:00" }] });
  assert.deepEqual(bed({ days: [], from: "21:00", to: "07:00", more: [{ days: [4], from: "22:00", to: "07:00" }] }), { days: [4], from: "22:00", to: "07:00" });
  assert.equal(bed({ days: [], more: [] }), null);
});

test("bedtime switched off keeps its hours, and the apps that stay open can differ", () => {
  const bed = { days: [0, 1, 2], from: "21:15", to: "06:45" };
  const before = normalizeConfig({ screenTime: { bedtime: bed } }), off = rememberBack(before, normalizeConfig({ screenTime: { bedtime: null } }));
  assert.deepEqual([off.screenTime.bedtime, off.screenTime.bedtimeLast], [null, bed]);
  const c = normalizeConfig({ lockApps: ["phone"], limitApps: ["phone", "com.maps", "no good!"], screenTime: { schoolApps: ["com.calc"] } });
  assert.deepEqual([c.limitApps, c.screenTime.schoolApps, normalizeConfig({}).limitApps], [["phone", "com.maps"], ["com.calc"], null]);
  assert.deepEqual(buildAgentPolicy(c, []).limitApps, ["phone", "com.maps"]);
});

test("time rules that contradict each other are found, ordinary ones are not", () => {
  const all = [0, 1, 2, 3, 4, 5, 6], bedtime = { days: all, from: "21:00", to: "07:00" };
  const ids = (c) => timeConflicts(normalizeConfig(c)).map((x) => x.id);
  const app = (from, to, days = all) => ({ "com.a.b": { mode: "allow", label: "Chess", schedule: { days, from, to } } });
  assert.deepEqual(ids({ screenTime: { bedtime, schoolTime: { days: [1, 2, 3, 4, 5], from: "08:00", to: "15:00" }, schoolBreak: { from: "12:00", to: "12:45" }, dailyLimit: 120, appLimits: { "com.a.b": 60 } }, apps: app("16:00", "22:00") }), []);
  assert.deepEqual(ids({ screenTime: { bedtime }, apps: app("22:00", "23:00") }), ["bed:com.a.b"]);
  assert.deepEqual(ids({ screenTime: { bedtime }, apps: app("01:00", "05:00", [3]) }), ["bed:com.a.b"], "the morning belongs to the night before");
  assert.deepEqual(ids({ lockApps: ["com.a.b"], screenTime: { bedtime }, apps: app("22:00", "23:00") }), [], "it is one of the apps that open at night");
  assert.deepEqual(ids({ screenTime: { bedtime, schoolTime: { days: [1], from: "06:30", to: "15:00" } } }), ["bed-school"]);
  assert.deepEqual(ids({ screenTime: { bedtime: { ...bedtime, days: [6] }, schoolTime: { days: [0], from: "06:30", to: "15:00" } } }), ["bed-school"], "Saturday night runs into Sunday");
  assert.deepEqual(ids({ screenTime: { bedtime: { ...bedtime, days: [6] }, schoolTime: { days: [1], from: "06:30", to: "15:00" } } }), []);
  assert.deepEqual(ids({ screenTime: { schoolTime: { days: [1], from: "08:00", to: "11:00" }, schoolBreak: { from: "12:00", to: "12:45" } } }), ["break"]);
  assert.deepEqual(ids({ screenTime: { dailyLimit: 60, appLimits: { "com.a.b": 120 } } }), ["limit:com.a.b"]);
  assert.match(timeConflicts(normalizeConfig({ screenTime: { bedtime }, apps: app("22:00", "23:00") }))[0].text, /^Chess is set to open 10:00 PM to 11:00 PM, but on Sunday Bedtime \(9:00 PM to 7:00 AM\)/);
});
