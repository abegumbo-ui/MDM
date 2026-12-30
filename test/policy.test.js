import test from "node:test";
import assert from "node:assert/strict";
import { endSitesEarly, normalizeTimedHosts, normalizeBlockedScreens, buildAgentPolicy, isBlockedAdultHost, isProtected, normalizeConfig, normalizeSchedule, normalizeSite, normalizeSites, RESTRICTIONS, siteAllowed, summarizeConfigChange, FILTER_EXTRAS, normalizeFilterExtras } from "../src/policy.js";

test("hides unlisted unprotected apps, shows protected and allowed ones", () => {
  const cfg = normalizeConfig({ blockUnlisted: true, apps: { "com.google.android.apps.maps": { mode: "allow" } } });
  const p = buildAgentPolicy(cfg, [
    "com.google.android.apps.maps",
    "com.android.chrome",
    "com.android.systemui",
    "com.motorola.launcher3",
  ]);
  assert.deepEqual(p.hide, ["com.android.chrome"]);
  assert.ok(p.show.includes("com.google.android.apps.maps"));
  assert.ok(p.show.includes("com.android.systemui"));
  assert.ok(p.show.includes("com.motorola.launcher3"));
});

test("freezeUpdates defaults off and passes through when set", () => {
  assert.equal(buildAgentPolicy({}, []).freezeUpdates, false);
  assert.equal(buildAgentPolicy({ freezeUpdates: true }, []).freezeUpdates, true);
});

test("blockAccessibility defaults off and passes through when set", () => {
  assert.equal(buildAgentPolicy({}, []).blockAccessibility, false);
  assert.equal(buildAgentPolicy({ blockAccessibility: true }, []).blockAccessibility, true);
});

test("the dashboard inside the phone is off unless switched on, also for older phones and older settings", () => {
  const off = buildAgentPolicy({ phoneAdminLocked: false }, []); // what every phone's settings said before
  assert.equal(off.phoneDashboard, false);
  assert.equal(off.phoneAdminLocked, true, "a phone that is not updated yet: the code is not accepted there");
  const on = buildAgentPolicy({ phoneDashboard: true }, []);
  assert.equal(on.phoneDashboard, true);
  assert.equal(on.phoneAdminLocked, false);
});

test("hideAppIcon defaults off and passes through when set", () => {
  assert.equal(buildAgentPolicy({}, []).hideAppIcon, false);
  assert.equal(buildAgentPolicy({ hideAppIcon: true }, []).hideAppIcon, true);
});

test("LockGuard Browser is off until it is switched on", () => {
  assert.equal(buildAgentPolicy({}, []).webBrowser, false);
  assert.equal(buildAgentPolicy({ webBrowser: "yes" }, []).webBrowser, false);
  assert.equal(buildAgentPolicy({ webBrowser: true }, []).webBrowser, true);
});

test("browserAddonEnabled defaults off and passes through when set", () => {
  assert.equal(buildAgentPolicy({}, []).browserAddonEnabled, false);
  assert.equal(buildAgentPolicy({ browserAddonEnabled: true }, []).browserAddonEnabled, true);
});

test("wholeAppBlocklist defaults empty, passes through, and sanitizes junk entries", () => {
  assert.deepEqual(buildAgentPolicy({}, []).wholeAppBlocklist, {});
  const p = buildAgentPolicy({ wholeAppBlocklist: { "com.example.a": { paused: true }, "bad pkg!": { paused: true }, "com.example.b": {} } }, []);
  assert.deepEqual(p.wholeAppBlocklist, { "com.example.a": { paused: true }, "com.example.b": { paused: false } });
});

test("restrictions: every android.os.UserManager.DISALLOW_* key is listed, and every new one defaults off", () => {
  const keys = Object.values(RESTRICTIONS).map((v) => v.key);
  assert.equal(keys.length, 77, "should cover every known DISALLOW_* restriction");
  assert.equal(new Set(keys).size, keys.length, "no duplicate keys");
  const defaultOnCount = Object.values(RESTRICTIONS).filter((v) => v.on).length;
  assert.equal(defaultOnCount, 8, "only the original core-lockdown restrictions default on; everything added since defaults off");
  for (const key of ["no_camera", "no_sms", "no_bluetooth", "disallow_biometric", "no_cellular_2g", "no_sim_globally"]) {
    assert.ok(keys.includes(key), key + " should be listed");
    assert.ok(!buildAgentPolicy({}, []).restrictions.includes(key), key + " should default off");
  }
});

test("new location/network/VPN restrictions default off, and turn on only when asked", () => {
  const off = buildAgentPolicy({}, []);
  for (const key of ["no_config_location", "no_airplane_mode", "no_config_mobile_networks", "no_config_tethering", "no_config_vpn", "disallow_config_private_dns"]) {
    assert.ok(!off.restrictions.includes(key), key + " should default off");
  }
  const on = buildAgentPolicy({ restrictions: { locationConfigDisabled: true, tetheringDisabled: true, vpnConfigDisabled: true, privateDnsDisabled: true } }, []);
  assert.ok(on.restrictions.includes("no_config_location"));
  assert.ok(on.restrictions.includes("no_config_tethering"));
  assert.ok(on.restrictions.includes("no_config_vpn"));
  assert.ok(on.restrictions.includes("disallow_config_private_dns"));
  assert.ok(!on.restrictions.includes("no_airplane_mode"));
});

test("summarizeConfigChange: reports what actually changed, in plain English, and nothing when nothing did", () => {
  const before = normalizeConfig({});
  const afterRestriction = normalizeConfig({ restrictions: { cameraDisabled: true } });
  assert.deepEqual(summarizeConfigChange(before, afterRestriction), ["Disable the camera entirely: on"]);

  const afterApp = normalizeConfig({ apps: { "com.example.app": { mode: "block", label: "Example" } } });
  assert.deepEqual(summarizeConfigChange(before, afterApp), ["Example: block"]);

  assert.deepEqual(summarizeConfigChange(before, normalizeConfig({})), [], "an identical save reports no changes");
});

test("explicit block overrides protection", () => {
  const p = buildAgentPolicy({ apps: { "com.android.settings": { mode: "block" } } }, ["com.android.settings"]);
  assert.deepEqual(p.hide, ["com.android.settings"]);
});

test("blockUnlisted is off by default and leaves unknown apps visible", () => {
  const p = buildAgentPolicy({}, ["x.y"]);
  assert.deepEqual(p.show, ["x.y"]);
  assert.deepEqual(p.hide, []);
});

test("explicit blocks apply even if the device never reported the package", () => {
  const p = buildAgentPolicy({ apps: { "com.example.game": { mode: "block" } } }, []);
  assert.deepEqual(p.hide, ["com.example.game"]);
});

test("explicit allow applies even if this sync's package report omits it -- it never silently falls back to blockUnlisted's hide", () => {
  // Android Auto has no stable moment it's guaranteed to appear in a given sync's package report;
  // an admin who already set it to Allow must not have it drop out of `allowed`/`show` (and get
  // hidden by blockUnlisted) just because one sync's reported-packages list happens to omit it.
  const p = buildAgentPolicy(
    { homeScreen: true, blockUnlisted: true, apps: { "com.google.android.projection.gearhead": { mode: "allow" } } },
    [], // the device's last report doesn't include it this time
  );
  assert.ok(p.allowed.includes("com.google.android.projection.gearhead"));
  assert.ok(p.show.includes("com.google.android.projection.gearhead"));
  assert.ok(!p.hide.includes("com.google.android.projection.gearhead"));
});

test("soft block: stays visible (never hidden) and never appears in the home-screen allowed list", () => {
  const p = buildAgentPolicy({ homeScreen: true, apps: { "com.example.game": { mode: "soft" }, "com.example.maps": { mode: "allow" } } }, [
    "com.example.game",
    "com.example.maps",
  ]);
  assert.ok(p.show.includes("com.example.game"), "soft-blocked apps are never hidden");
  assert.ok(!p.hide.includes("com.example.game"));
  assert.ok(!p.allowed.includes("com.example.game"), "soft-blocked apps don't appear in the home-screen launcher");
  assert.ok(p.allowed.includes("com.example.maps"));
  // Also applies to a soft-blocked app the device hasn't reported yet.
  const q = buildAgentPolicy({ homeScreen: true, apps: { "com.example.other": { mode: "soft" } } }, []);
  assert.ok(q.show.includes("com.example.other"));
  assert.ok(!q.hide.includes("com.example.other"));
});

test("a harsh Block still hides the app even with blockUnlisted off, unlike soft block", () => {
  const p = buildAgentPolicy({ homeScreen: true, apps: { "com.example.a": { mode: "block" }, "com.example.b": { mode: "soft" } } }, [
    "com.example.a",
    "com.example.b",
  ]);
  assert.deepEqual(p.hide, ["com.example.a"]);
  assert.ok(p.show.includes("com.example.b"));
});

test("a leftover \"soft\" entry goes back to Default once Home screen mode is off", () => {
  const cfg = normalizeConfig({ homeScreen: false, apps: { "com.example.game": { mode: "soft" }, "com.example.b": { mode: "allow" } } });
  assert.deepEqual(cfg.apps, { "com.example.b": { mode: "allow", label: undefined } }, "the soft entry is dropped, not just unselectable");
  const kept = normalizeConfig({ homeScreen: true, apps: { "com.example.game": { mode: "soft" } } });
  assert.equal(kept.apps["com.example.game"].mode, "soft", "kept while Home screen mode is actually on");
});

test("Google Play Store is protected from automatic hiding, but an explicit Block still hides it", () => {
  assert.ok(isProtected("com.android.vending"), "never auto-hidden by blockUnlisted/approveNew");
  const p = buildAgentPolicy({ apps: { "com.android.vending": { mode: "block" } } }, ["com.android.vending"]);
  assert.deepEqual(p.hide, ["com.android.vending"], "an explicit Block always wins, even over protection");
});

test("developer options and factory reset are blocked by default; toggles work", () => {
  const p = buildAgentPolicy({}, []);
  assert.ok(p.restrictions.includes("no_factory_reset"));
  assert.ok(p.restrictions.includes("no_debugging_features"));
  const q = buildAgentPolicy({ restrictions: { debuggingDisabled: false, safeBootDisabled: false } }, []);
  assert.ok(!q.restrictions.includes("no_debugging_features"));
  assert.ok(!q.restrictions.includes("no_safe_boot"));
});

test("schedules are validated and passed to the phone", () => {
  assert.deepEqual(normalizeSchedule({ days: [1, 1, 3, 9, -1], from: "08:00", to: "17:30" }), { days: [1, 3], from: "08:00", to: "17:30" });
  assert.equal(normalizeSchedule({ days: [1], from: "8:00", to: "17:30" }), null);
  assert.equal(normalizeSchedule({ days: [], from: "08:00", to: "17:30" }), null);
  assert.equal(normalizeSchedule({ days: [1], from: "09:00", to: "09:00" }), null);
  const p = buildAgentPolicy({
    apps: {
      "a.b": { mode: "allow", schedule: { days: [0, 6], from: "10:00", to: "12:00" } },
      "c.d": { mode: "block", schedule: { days: [1], from: "10:00", to: "12:00" } },
    },
  }, ["a.b"]);
  assert.deepEqual(Object.keys(p.schedules), ["a.b"]);
});

test("the file picker is protected so in-app APK install keeps working", () => {
  assert.ok(isProtected("com.android.documentsui"));
  assert.ok(isProtected("com.google.android.documentsui"));
});

test("agent package is protected; garbage config is sanitized", () => {
  assert.ok(isProtected("com.familymdm.agent"));
  assert.ok(isProtected("com.familymdm.browser"));
  assert.deepEqual(normalizeConfig({ apps: { a: { mode: "evil" }, b: { mode: "block" } } }).apps, { b: { mode: "block", label: undefined } });
});

test("approval mode sends the approved baseline to the phone", () => {
  const p = buildAgentPolicy({ approveNew: true }, ["a.b", "c.d"], { known: ["a.b"] });
  assert.deepEqual(p.known, ["a.b"]);
  assert.deepEqual(p.pending, ["c.d"]);
  assert.equal(buildAgentPolicy({}, ["a.b"], { known: ["a.b"] }).known, undefined);
});

test("home-screen mode: the phone gets the apps that may be opened", () => {
  const p = buildAgentPolicy(
    { homeScreen: true, apps: { "a.b": { mode: "allow" }, "c.d": { mode: "block" } } },
    ["a.b", "c.d", "e.f"],
    { overrides: { "e.f": "allow" } },
  );
  assert.equal(p.homeScreen, true);
  assert.deepEqual(p.allowed.sort(), ["a.b", "e.f"]);
  assert.equal(buildAgentPolicy({}, ["a.b"]).homeScreen, false);
});

test("Factory Reset Protection account IDs are validated and sent to the phone", async () => {
  const { normalizeFrpAccounts } = await import("../src/policy.js");
  assert.deepEqual(normalizeFrpAccounts(["people/118273645564738291027", "118273645564738291027", "me@gmail.com", "123", " 118273645564738291028 "]),
    ["118273645564738291027", "118273645564738291028"]);
  assert.equal(normalizeFrpAccounts("nope").length, 0);
  assert.equal(normalizeFrpAccounts(Array.from({ length: 9 }, (_, i) => "11827364556473829102" + i)).length, 3, "at most 3");
  const p = buildAgentPolicy({ frpAccounts: ["118273645564738291027"] }, []);
  assert.deepEqual(p.frpAccounts, ["118273645564738291027"]);
  assert.deepEqual(buildAgentPolicy({}, []).frpAccounts, []);
});

test("normalizeSite: validates, normalizes host, fills defaults", () => {
  assert.equal(normalizeSite(null), null);
  assert.equal(normalizeSite({ type: "bogus", url: "x.com" }), null);
  assert.equal(normalizeSite({ type: "domain", url: "" }), null);
  const d = normalizeSite({ type: "domain", url: "WWW.NYTimes.com" });
  assert.equal(d.host, "nytimes.com");
  assert.equal(d.url, "https://WWW.NYTimes.com");
  assert.equal(d.blockImages, false);
  assert.equal(d.installable, true);
  assert.equal(d.label, "nytimes.com");
  // YouTube Music and YouTube are separate: the same id as a song and as a video are two entries, and each matches only its own address.
  {
    const sites = normalizeSites({
      a: { type: "exact", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
      b: { type: "exact", url: "https://music.youtube.com/watch?v=dQw4w9WgXcQ" },
      c: { type: "exact", url: "https://youtu.be/dQw4w9WgXcQ" }, // the same video as a (just written differently)
    });
    assert.equal(sites.length, 2, "one video and one song; the youtu.be link is the same video");
    const songOnly = [sites.find((s) => s.url.includes("music.youtube.com"))];
    const videoOnly = [sites.find((s) => !s.url.includes("music.youtube.com"))];
    assert.equal(siteAllowed("https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=x", songOnly), true);
    assert.equal(siteAllowed("https://www.youtube.com/watch?v=dQw4w9WgXcQ", songOnly), false, "a song does not open on YouTube");
    assert.equal(siteAllowed("https://m.youtube.com/watch?v=dQw4w9WgXcQ", videoOnly), true);
    assert.equal(siteAllowed("https://music.youtube.com/watch?v=dQw4w9WgXcQ", videoOnly), false, "a video does not open on YouTube Music");
  }
  // The search-result pictures have a plain choice too: hide, skin covered, or as they are.
  assert.equal(normalizeConfig({ youtubeSearchPictures: "show" }).youtubeSearchPictures, "show");
  assert.equal(normalizeConfig({ youtubeSearchPictures: "skin" }).youtubeSearchPictures, "skin");
  assert.equal(normalizeConfig({ youtubeSearchPictures: "junk" }).youtubeSearchPictures, "hide");
  assert.equal(normalizeConfig({}).youtubeSearchPictures, "hide");
  const e = normalizeSite({ type: "exact", url: "https://example.com/a/b/", label: "Page B", blockImages: true });
  assert.equal(e.label, "Page B");
  assert.equal(e.blockImages, true);
});

test("a known adult site is never accepted as an allowlist entry, from any source", () => {
  assert.ok(isBlockedAdultHost("pornhub.com"));
  assert.ok(isBlockedAdultHost("www.pornhub.com"));
  assert.ok(isBlockedAdultHost("sub.pornhub.com"));
  assert.ok(!isBlockedAdultHost("notpornhub.com"));
  assert.equal(normalizeSite({ type: "domain", url: "pornhub.com" }), null);
  assert.equal(normalizeSite({ type: "exact", url: "https://pornhub.com/video" }), null);
  const cfg = normalizeConfig({ sites: { a: { type: "domain", url: "pornhub.com" }, b: { type: "domain", url: "khanacademy.org" } } });
  assert.deepEqual(Object.keys(cfg.sites), ["b"]);
});

test("normalizeSites: drops invalid entries, de-duplicates", () => {
  const sites = normalizeSites({
    a: { type: "domain", url: "nytimes.com" },
    b: { type: "domain", url: "www.nytimes.com" }, // same as a once normalized
    c: { type: "exact", url: "https://example.com/page/" },
    d: { type: "exact", url: "https://example.com/page" }, // same as c (trailing slash)
    e: { type: "domain", url: "" }, // invalid, dropped
  });
  assert.equal(sites.length, 2);
});

test("siteAllowed: domain covers subpages and subdomains, not other domains", () => {
  const sites = normalizeSites({ a: { type: "domain", url: "nytimes.com" } });
  assert.equal(siteAllowed("https://nytimes.com/section/world", sites), true);
  assert.equal(siteAllowed("https://www.nytimes.com/", sites), true);
  assert.equal(siteAllowed("https://m.nytimes.com/x", sites), true);
  assert.equal(siteAllowed("https://notnytimes.com/", sites), false);
  assert.equal(siteAllowed("https://evilnytimes.com/", sites), false);
});

test("siteAllowed: exact only covers that one page, ignoring query/fragment/trailing slash", () => {
  const sites = normalizeSites({ a: { type: "exact", url: "https://example.com/safe-page" } });
  assert.equal(siteAllowed("https://example.com/safe-page", sites), true);
  assert.equal(siteAllowed("https://example.com/safe-page/", sites), true);
  assert.equal(siteAllowed("https://example.com/safe-page?x=1#y", sites), true);
  assert.equal(siteAllowed("https://example.com/other-page", sites), false);
  assert.equal(siteAllowed("https://example.com/", sites), false);
});

test("sites reach the agent policy", () => {
  const p = buildAgentPolicy({ sites: { a: { type: "domain", url: "khanacademy.org" } } }, []);
  assert.equal(p.sites.length, 1);
  assert.equal(p.sites[0].host, "khanacademy.org");
});

test("sites allowed for a while: sent with their end time, dropped once it is up", () => {
  const soon = Date.now() + 3600e3;
  const sites = normalizeSites({
    a: { type: "domain", url: "games.example", until: soon },
    b: { type: "domain", url: "over.example", until: Date.now() - 1000 },
    c: { type: "domain", url: "always.example" },
  });
  assert.deepEqual(sites.map((s) => s.host).sort(), ["always.example", "games.example"]);
  assert.equal(sites.find((s) => s.host === "games.example").until, soon);
  assert.equal(sites.find((s) => s.host === "always.example").until, undefined, "no end time: always");
});

test("ended early in the Browser's Allow list: ends on the dashboard too, only the exact entry", () => {
  const now = Date.now(), until = now + 3600e3;
  const cfg = { sites: {
    a: { type: "domain", url: "https://games.example", until },
    b: { type: "domain", url: "https://other.example", until },
    c: { type: "youtube", id: "@chan", url: "https://www.youtube.com/@chan", until },
  } };
  assert.equal(endSitesEarly(cfg, [{ type: "domain", url: "https://games.example", until }, { type: "youtube", id: "@Chan", until }], now), true);
  assert.equal(cfg.sites.a.until, now);
  assert.equal(cfg.sites.c.until, now);
  assert.equal(cfg.sites.b.until, until, "the others are untouched");
  assert.equal(endSitesEarly(cfg, [{ type: "domain", url: "https://other.example", until: until + 5 }], now), false, "a different end time (allowed again) is not ended");
  const sent = normalizeSites(cfg.sites).map((s) => s.host);
  assert.deepEqual(sent, ["other.example"]);
});

test("computers: sites allowed for a while keep their end time, the latest per site, and drop once over", () => {
  const now = Date.now();
  const out = normalizeTimedHosts([
    { host: "https://Games.example/x", until: now + 3600e3 },
    { host: "games.example", until: now + 7200e3 },
    { host: "over.example", until: now - 1 },
    { host: "", until: now + 5 },
    "junk",
  ], now);
  assert.deepEqual(out, [{ host: "games.example", until: now + 7200e3 }]);
  const cfg = normalizeConfig({ dnsAllowTimed: [{ host: "khanacademy.org", until: now + 60e3 }] });
  assert.equal(cfg.dnsAllowTimed[0].host, "khanacademy.org");
});

test("signing in to YouTube is off unless allowed; whole screens blocked on the phone are kept clean and reach it", () => {
  assert.equal(normalizeConfig({}).youtubeSignIn, false);
  assert.equal(normalizeConfig({ youtubeSignIn: "yes" }).youtubeSignIn, false, "only exactly true");
  assert.equal(buildAgentPolicy(normalizeConfig({ youtubeSignIn: true }), []).youtubeSignIn, true);
  const sep = "\u001f";
  const good = "com.android.settings" + sep + "Accessibility" + sep + "Installed apps";
  assert.deepEqual(normalizeBlockedScreens([good, good, "no-separator", "bad pkg!" + sep + "x", "com.x.y" + sep + "", 5, null, "com.x.y" + sep + "a".repeat(81)]), [good]);
  const p = buildAgentPolicy(normalizeConfig({ blockedScreens: [good] }), []);
  assert.deepEqual(p.blockedScreens, [good], "the phone is told");
});

test("per-site pictures and videos: the boxes on each approved site become the phone's lists", () => {
  const cfg = {
    sites: {
      a: { type: "domain", url: "https://maps.example.com", pictures: "allow", videos: "block" },
      b: { type: "domain", url: "https://www.news.example.org", pictures: "block", videos: "allow" },
      c: { type: "domain", url: "https://plain.example.net" },
      d: { type: "domain", url: "https://old.example.io", blockImages: true },
      e: { type: "domain", url: "https://junk.example.io", pictures: "maybe", videos: 5 },
      y: { type: "youtube", id: "@somebody", pictures: "block", videos: "block" },
    },
    blockVideos: true,
  };
  const p = buildAgentPolicy(cfg, []);
  assert.deepEqual(p.imagesAllow, ["maps.example.com"], "Allow pictures");
  assert.deepEqual([...p.noPictureSites].sort(), ["news.example.org", "old.example.io"], "Block pictures (and the older single tick)");
  assert.deepEqual(p.videoAllow, ["news.example.org"], "Allow videos");
  assert.deepEqual(p.noVideoSites, ["maps.example.com"], "Block videos");
  assert.equal(p.blockVideos, true, "the everywhere switch");
  const s = normalizeSites(cfg.sites);
  assert.equal(s.find((x) => x.host === "junk.example.io").pictures, undefined, "an unknown value is dropped");
  assert.equal(s.find((x) => x.host === "junk.example.io").videos, undefined);
  assert.equal(normalizeSite({ type: "domain", url: "https://x.test", pictures: "block" }).blockImages, true, "Block pictures also sets the older flag");
  assert.equal(buildAgentPolicy({}, []).blockVideos, false, "videos are shown unless switched off");
  assert.deepEqual(buildAgentPolicy({}, []).noVideoSites, []);
});

test("extra categories (news, shopping...) reach the phone only with a level on, and never twice", () => {
  assert.deepEqual(FILTER_EXTRAS, ["social", "news", "shopping", "games", "video", "dating", "ai"]);
  assert.deepEqual(normalizeFilterExtras(["news", "bogus", "news", 5, "shopping"]), ["news", "shopping"], "unknown and repeated ids are dropped");
  assert.deepEqual(normalizeFilterExtras("news"), []);
  const pol = (cfg) => buildAgentPolicy(cfg, []).filterExtras;
  assert.deepEqual(pol({ browserFilter: "strict", filterExtras: ["news", "shopping", "social"] }), ["news", "shopping"], "Strict already closes social media");
  assert.deepEqual(pol({ browserFilter: "moderate", filterExtras: ["social", "news"] }), ["social", "news"], "Medium plus social media and news");
  assert.deepEqual(pol({ browserFilter: "off", filterExtras: ["news"] }), [], "Approved sites only: nothing else to close");
  assert.deepEqual(pol({ filterExtras: ["games"] }), [], "no level, no extras");
  const lines = summarizeConfigChange(normalizeConfig({}), normalizeConfig({ filterExtras: ["news", "games"] }));
  assert.ok(lines.some((l) => /Also closed in every browser: news, games/.test(l)), "the change is written to the dashboard log");
});
test("YouTube and YouTube Music: regular, regular filtered, or ours (real app off, our icon on) reach the phone as instructions", () => {
  const MUSIC = "com.google.android.apps.youtube.music", YT = "com.google.android.youtube";
  const policy = (cfg) => buildAgentPolicy(normalizeConfig({ appsFilterDefault: "filter", ...cfg }), [MUSIC, YT, "a.b"]);
  // With apps "not filtered" by default (the default), YouTube's own apps are still left to the YouTube page.
  const byDefault = buildAgentPolicy(normalizeConfig({ youtubeDns: "strict" }), [MUSIC, YT, "a.b", "com.android.chrome"]);
  assert.deepEqual(byDefault.filterSkipApps, ["com.google.android.projection.gearhead", "a.b"], "other apps skip the filter; YouTube, Music and browsers do not");
  // Ours (Music): the real app is hidden, our icon is on, YouTube is left alone.
  const ours = policy({ apps: { [MUSIC]: { mode: "block" } }, youtubeMusicAddon: true });
  assert.ok(ours.hide.includes(MUSIC) && !ours.hide.includes(YT), "the real Music app is hidden, the real YouTube is not");
  assert.equal(ours.youtubeMusicAddon, true);
  // Regular, no filter: the real app is shown even when a whole group is blocked, our icon is off, and the filter skips it.
  const free = policy({ apps: { [YT]: { mode: "allow" } }, blockUnlisted: true, filterSkipApps: [YT], youtubeDns: "moderate" });
  assert.ok(free.show.includes(YT) && !free.hide.includes(YT), "an explicit Allow beats blocking everything not listed");
  assert.deepEqual(free.filterSkipApps, [YT, "com.google.android.projection.gearhead"], "the phone is told not to filter it");
  assert.equal(free.youtubeAddon, false);
  // Regular, filtered: shown, not skipped, Restricted Mode on.
  const filtered = policy({ apps: { [MUSIC]: { mode: "allow" } }, youtubeDns: "strict" });
  assert.ok(filtered.show.includes(MUSIC) && !(filtered.filterSkipApps || []).includes(MUSIC));
  assert.equal(filtered.youtubeDns, "strict");
  assert.equal(filtered.youtubeMusicAddon, false);
});

test("our YouTube Music has its own strictness (musicMode); 'auto' follows YouTube", () => {
  const policy = (cfg) => buildAgentPolicy(normalizeConfig(cfg), []);
  assert.equal(policy({ youtubeMode: "restricted" }).musicMode, "restricted", "auto: the same as YouTube");
  assert.equal(policy({ youtubeMode: "restricted", musicMode: "channels" }).musicMode, "channels", "its own choice wins");
  assert.equal(policy({ youtubeMode: "restricted", musicMode: "channels" }).youtubeMode, "restricted", "and YouTube keeps its own");
  assert.equal(normalizeConfig({ musicMode: "nonsense" }).musicMode, "auto", "a wrong value falls back to auto");
});

test("the strictest option (read every text and call) is off by default, forces the call log and the texts log with the words on, and leaves their own switches alone", () => {
  const plain = normalizeConfig({});
  assert.equal(plain.strictComms, false);
  const off = buildAgentPolicy(plain, [], {});
  assert.equal(off.strictComms, false);
  assert.equal(off.callLog, false);
  assert.equal(off.textLog, false);
  assert.equal(off.textContent, false);

  const cfg = normalizeConfig({ strictComms: true });
  assert.equal(cfg.strictComms, true);
  assert.equal(cfg.callLog, false, "the plain switches keep their own values underneath");
  assert.equal(cfg.textLog, false);
  const on = buildAgentPolicy(cfg, [], {});
  assert.equal(on.strictComms, true);
  assert.equal(on.callLog, true, "the phone is told to read every call");
  assert.equal(on.textLog, true, "and every text");
  assert.equal(on.textContent, true, "with the words");

  assert.equal(normalizeConfig({ strictComms: "yes" }).strictComms, false, "only a real true switches it on");
  // Turning it off again puts the phone back to what the plain switches say.
  const back = buildAgentPolicy(normalizeConfig({ strictComms: false, textLog: true }), [], {});
  assert.equal(back.callLog, false);
  assert.equal(back.textLog, true);
  assert.equal(back.textContent, false);

  const lines = summarizeConfigChange(plain, cfg);
  assert.ok(lines.some((l) => /Read every text and call: on/.test(l)), "the audit log says it: " + JSON.stringify(lines));
});

test("per site, pictures and videos each have their own choice (normal, allow/show, filter, block), independently", () => {
  const site = (extra) => normalizeSite({ type: "domain", url: "https://example.com", ...extra });
  assert.equal(site({}).pictures, undefined, "nothing chosen: follows the phone's general settings");
  assert.equal(site({}).videos, undefined);
  for (const v of ["allow", "filter", "nudity", "block"]) {
    assert.equal(site({ pictures: v }).pictures, v);
    assert.equal(site({ videos: v }).videos, v);
  }
  assert.equal(site({ pictures: "nonsense", videos: "other" }).pictures, undefined, "an unknown choice is ignored");
  assert.equal(site({ pictures: "block" }).blockImages, true, "hiding pictures keeps the older switch in step");
  assert.equal(site({ pictures: "filter" }).blockImages, false, "filtering pictures does not hide them");

  // Filtered pictures but no videos on one site, the reverse on another, each in its own list for the phone.
  const cfg = normalizeConfig({ sites: {
    a: { type: "domain", url: "https://filterpics.example", pictures: "filter", videos: "block" },
    b: { type: "domain", url: "https://filtervids.example", pictures: "block", videos: "filter" },
    c: { type: "domain", url: "https://plain.example" },
    d: { type: "domain", url: "https://showall.example", pictures: "allow", videos: "allow" },
  } });
  const p = buildAgentPolicy(cfg, [], {});
  assert.deepEqual(p.pictureFilterSites, ["filterpics.example"], "pictures to filter");
  assert.deepEqual(p.videoFilterSites, ["filtervids.example"], "videos to filter");
  assert.deepEqual(p.noVideoSites, ["filterpics.example"], "videos blocked where only the pictures are filtered");
  assert.ok(p.noPictureSites.includes("filtervids.example") && !p.noPictureSites.includes("filterpics.example"), "pictures hidden only where chosen");
  assert.deepEqual(p.imagesAllow, ["showall.example"]);
  assert.deepEqual(p.videoAllow, ["showall.example"]);
  assert.deepEqual(buildAgentPolicy(normalizeConfig({}), [], {}).pictureFilterSites, [], "no sites, no lists");

  // "Filter nudity only" has its own lists, apart from "Filter nudity and skin", pictures and videos each on their own.
  const nude = buildAgentPolicy(normalizeConfig({ sites: {
    a: { type: "domain", url: "https://nudepics.example", pictures: "nudity", videos: "filter" },
    b: { type: "domain", url: "https://nudevids.example", pictures: "filter", videos: "nudity" },
    c: { type: "domain", url: "https://plain.example" },
  } }), [], {});
  assert.deepEqual(nude.pictureNudityFilterSites, ["nudepics.example"], "pictures to check for nudity only");
  assert.deepEqual(nude.videoNudityFilterSites, ["nudevids.example"], "videos to check for nudity only");
  assert.deepEqual(nude.pictureFilterSites, ["nudevids.example"], "nudity and skin for pictures is a separate list");
  assert.deepEqual(nude.videoFilterSites, ["nudepics.example"], "nudity and skin for videos is a separate list");
  assert.equal(normalizeConfig({ sites: { a: { type: "domain", url: "https://x.example", pictures: "nudity" } } }).sites.a.blockImages, false, "checking for nudity does not hide pictures");
  assert.deepEqual(buildAgentPolicy(normalizeConfig({}), [], {}).videoNudityFilterSites, [], "no sites, no lists");
  // "Show as they are" for pictures is its own list too (the general picture filter skips those sites).
  assert.deepEqual(p.pictureShowSites, ["showall.example"], "pictures shown as they are");
  assert.deepEqual(buildAgentPolicy(normalizeConfig({}), [], {}).pictureShowSites, [], "no sites, no list");
});

test("a setting plan can open our App store for its time", async () => {
  const { applySettingPlans } = await import("../src/policy.js");
  const now = Date.parse("2026-12-15T15:10:00Z");
  const cfg = { store: { on: false }, plans: [{ id: "a", on: true, type: "setting", date: "2026-12-15", at: "15:00", seconds: 3600, set: { storeOn: true } }] };
  assert.equal(applySettingPlans(cfg, now, 0).config.store.on, true);
  assert.equal(applySettingPlans(cfg, now + 3600000, 0).config.store, cfg.store);
});
