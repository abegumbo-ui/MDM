import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { BANK_SITES, buildAgentPolicy, normalizeConfig, summarizeConfigChange } from "../src/policy.js";

// Connecting a Browser needs a code made on the dashboard.
async function enrollBrowser(fetcher, cookie, info) {
  const { code } = await (await fetcher("/api/codes", { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ type: "browser" }) })).json();
  return fetcher("/browser/enroll", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code, info }) });
}

const kv = new Map();
const env = {
  ADMIN_PASSWORD: "correct horse",
  STATE: {
    get: async (k, t) => (kv.has(k) ? (t === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null),
    put: async (k, v) => void kv.set(k, v),
    delete: async (k) => void kv.delete(k),
    list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  },
};
const req = (path, init) => worker.fetch(new Request("https://x.test" + path, init), env);

test("the filter level is off unless it is exactly moderate or strict", () => {
  assert.equal(normalizeConfig({}).browserFilter, "off");
  assert.equal(normalizeConfig({ browserFilter: "strict" }).browserFilter, "strict");
  assert.equal(normalizeConfig({ browserFilter: "moderate" }).browserFilter, "moderate");
  for (const bad of ["STRICT", "none", "", null, 1, true, "strict "]) assert.equal(normalizeConfig({ browserFilter: bad }).browserFilter, "off", String(bad));
});

test("the agent's policy carries the filter level and changes are described", () => {
  const strict = normalizeConfig({ browserFilter: "strict" });
  assert.equal(buildAgentPolicy(strict, []).browserFilter, "strict");
  assert.equal(buildAgentPolicy(normalizeConfig({}), []).browserFilter, "off");
  assert.deepEqual(summarizeConfigChange(normalizeConfig({}), strict).filter((l) => l.startsWith("Browser filter")), ["Browser filter: strict"]);
  assert.deepEqual(summarizeConfigChange(strict, strict).filter((l) => l.startsWith("Browser filter")), []);
});

test("a dashboard-connected Browser is told its filter level and where to download the lists", async () => {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const reg = await (await enrollBrowser(req, cookie, { model: "T" })).json();
  assert.ok(reg.token);
  const auth = { authorization: `Bearer ${reg.token}`, "content-type": "application/json" };
  const sync = async () => (await (await req("/browser/sync", { method: "POST", headers: auth, body: "{}" })).json());

  assert.equal((await sync()).filter.tier, "off", "a new Browser starts allowlist-only");

  const browsers = await (await req("/api/browsers", { headers: { cookie } })).json();
  const id = browsers[0].id;
  const put = await req(`/api/browsers/${id}/config`, { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ browserFilter: "moderate" }) });
  assert.equal(put.status, 200);
  const s = await sync();
  assert.equal(s.filter.tier, "moderate");
  assert.match(s.filter.base, /^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\/blocklists$/);
  assert.deepEqual(s.sites, [], "the allowlist is untouched");
});

test("YouTube follows the filter level by default, and an explicit choice always wins", async () => {
  assert.equal(normalizeConfig({}).youtubeMode, "auto");
  for (const bad of ["Restricted", "Open", "", null, 1, "restricted "]) assert.equal(normalizeConfig({ youtubeMode: bad }).youtubeMode, "auto", String(bad));
  for (const ok of ["open", "blocked", "channels", "restricted"]) assert.equal(normalizeConfig({ youtubeMode: ok }).youtubeMode, ok, "the YouTube section's choices are kept: " + ok);
  const mode = (c) => buildAgentPolicy(normalizeConfig(c), []).youtubeMode;
  // auto: Moderate -> restricted (search works); Strict and Off -> only allowed channels/videos
  assert.equal(mode({}), "channels");
  assert.equal(mode({ browserFilter: "off" }), "channels");
  assert.equal(mode({ browserFilter: "moderate" }), "restricted");
  assert.equal(mode({ browserFilter: "strict" }), "channels");
  // an explicit choice overrides the level in both directions
  assert.equal(mode({ browserFilter: "moderate", youtubeMode: "channels" }), "channels");
  assert.equal(mode({ browserFilter: "strict", youtubeMode: "restricted" }), "restricted");
  assert.equal(mode({ browserFilter: "off", youtubeMode: "restricted" }), "restricted");
  assert.deepEqual(summarizeConfigChange(normalizeConfig({}), normalizeConfig({ youtubeMode: "restricted" })).filter((l) => l.startsWith("YouTube")), ["YouTube in the browsers: restricted"]);

  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const reg = await (await enrollBrowser(req, cookie, { model: "Y" })).json();
  const auth = { authorization: `Bearer ${reg.token}`, "content-type": "application/json" };
  const sync = async () => await (await req("/browser/sync", { method: "POST", headers: auth, body: "{}" })).json();
  const id = reg.token.split(".")[0];
  const put = (body) => req(`/api/browsers/${id}/config`, { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) });
  assert.equal((await sync()).filter.youtube, "channels", "a new Browser: off -> channels only");
  await put({ browserFilter: "moderate" });
  assert.equal((await sync()).filter.youtube, "restricted", "Moderate lets him search YouTube");
  await put({ browserFilter: "strict" });
  assert.equal((await sync()).filter.youtube, "channels", "Strict: allowed channels only");
  await put({ browserFilter: "moderate", youtubeMode: "channels" });
  assert.equal((await sync()).filter.youtube, "channels", "an explicit choice wins over the level");
});
test("browser inspection is on unless exactly false, locks the certificate in, skips Google, and its skip list is sanitized", () => {
  assert.equal(normalizeConfig({}).tlsInspection, true, "on by default");
  assert.equal(normalizeConfig({ tlsInspectionOff: true, inspectionV: 2 }).tlsInspection, false, "only an explicit choice turns it off");
  assert.equal(normalizeConfig({ tlsInspectionOff: true }).tlsInspection, true, "the 'off' new phones started with for a while was nobody's choice");
  assert.equal(normalizeConfig({ tlsInspection: false }).tlsInspection, true, "an old stored 'off' that nobody chose does not count");
  assert.equal(normalizeConfig({ inspectSkipGoogle: false }).inspectSkipGoogle, false);
  assert.equal(normalizeConfig({}).inspectSkipGoogle, true);
  // Tolerant on purpose (pasted links and wildcards become plain hostnames); junk is dropped; always lower-case.
  assert.deepEqual(normalizeConfig({ inspectBypass: ["MyBank.com", "bad host!", "https://x.com/y", "pay.example.org", "*.wild.com"] }).inspectBypass.sort(),
    ["mybank.com", "pay.example.org", "wild.com", "x.com"]);
  const p = buildAgentPolicy(normalizeConfig({ inspectBypass: ["mybank.com"] }), []);
  assert.equal(p.tlsInspection, true);
  const own = (l) => l.filter((x) => !BANK_SITES.includes(x)).sort();
  assert.deepEqual(own(p.inspectBypass), ["google.com", "mybank.com"], "Google is skipped too");
  assert.ok(["chase.com", "pnc.com", "tdbank.com"].every((x) => p.inspectBypass.includes(x)), "banks are never looked inside");
  assert.ok(p.restrictions.includes("no_config_credentials"), "with inspection on the certificate cannot be removed");
  const off = buildAgentPolicy(normalizeConfig({ tlsInspectionOff: true, inspectionV: 2, inspectSkipGoogle: false }), []);
  assert.equal(off.tlsInspection, false);
  assert.deepEqual(own(off.inspectBypass), []);
  assert.ok(!off.restrictions.includes("no_config_credentials"));
  assert.deepEqual(summarizeConfigChange(normalizeConfig({ tlsInspectionOff: true, inspectionV: 2 }), normalizeConfig({})).filter((l) => l.startsWith("Browser inspection")), ["Browser inspection: on"]);
});

test("safe search, YouTube Restricted Mode everywhere and picture blocking are off unless chosen, and reach the phone", async () => {
  const d = normalizeConfig({});
  assert.deepEqual([d.safeSearch, d.youtubeDns, d.blockImages, d.imagesAllow], [false, "off", false, []]);
  for (const bad of ["true", 1, null]) assert.equal(normalizeConfig({ safeSearch: bad, blockImages: bad }).safeSearch || normalizeConfig({ blockImages: bad }).blockImages, false);
  for (const bad of ["Strict", "on", true, ""]) assert.equal(normalizeConfig({ youtubeDns: bad }).youtubeDns, "off", String(bad));
  const p = buildAgentPolicy({ safeSearch: true, youtubeDns: "moderate", blockImages: true, imagesAllow: ["Maps.Google.com", "not a host!"] }, []);
  assert.deepEqual([p.safeSearch, p.youtubeDns, p.blockImages, p.imagesAllow], [true, "moderate", true, ["maps.google.com"]]);
  assert.deepEqual(summarizeConfigChange(normalizeConfig({}), normalizeConfig({ safeSearch: true, youtubeDns: "strict", blockImages: true })).filter((l) => /SafeSearch|Restricted Mode|pictures/.test(l)),
    ["Forced SafeSearch: on", "YouTube Restricted Mode everywhere: strict", "Block pictures on web pages: on"]);

  // A standalone Browser is told to hide pictures too.
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const reg = await (await enrollBrowser(req, cookie, { model: "P" })).json();
  const auth = { authorization: `Bearer ${reg.token}`, "content-type": "application/json" };
  const sync = async () => await (await req("/browser/sync", { method: "POST", headers: auth, body: "{}" })).json();
  assert.equal((await sync()).filter.blockImages, false);
  await req(`/api/browsers/${reg.token.split(".")[0]}/config`, { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ blockImages: true }) });
  assert.equal((await sync()).filter.blockImages, true);
});

test("a Browser connects only with a dashboard code, and every switch reaches it", async () => {
  const refused = await req("/browser/register", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ info: { model: "NoCode" } }) });
  assert.equal(refused.status, 403, "no code, no connection");
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const reg = await (await enrollBrowser(req, cookie, { model: "Switches" })).json();
  const auth = { authorization: `Bearer ${reg.token}`, "content-type": "application/json" };
  const sync = async () => (await req("/browser/sync", { method: "POST", headers: auth, body: "{}" })).json();
  let f = (await sync()).filter;
  assert.deepEqual([f.tier, f.safeSearch, f.adultBlock, f.allowSearch, f.pictureGuard], ["off", true, true, true, "off"], "safe by default");
  const id = reg.token.split(".")[0];
  await req(`/api/browsers/${id}/config`, { method: "PUT", headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ openWeb: true, safeSearchOff: true, adultListOff: true, searchOff: true, pictureGuard: "skin", pictureRemove: "short", browserLook: "chrome", skinWho: "women", coverWhole: true }) });
  f = (await sync()).filter;
  assert.deepEqual([f.tier, f.safeSearch, f.adultBlock, f.allowSearch, f.pictureGuard], ["open", false, false, false, "skin"], "every switch can be turned off, and the picture setting is kept");
  assert.equal(f.look, "chrome", "the look is set on the dashboard");
  assert.equal(f.skinWho, "women", "cover skin of: women only");
  assert.equal(f.coverWhole, true, "the whole person");
  assert.equal(f.pictureRemove, "short", "what goes away reaches our Browser too");
});

test("Browser: sites opened are listed, and pictures can be turned off per site", async () => {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const reg = await (await enrollBrowser(req, cookie, { model: "Sites" })).json();
  const auth = { authorization: `Bearer ${reg.token}`, "content-type": "application/json" };
  const id = reg.token.split(".")[0];
  await req("/browser/sync", { method: "POST", headers: auth, body: JSON.stringify({ visited: [{ host: "www.amazon.com", at: Date.now() }, { host: "news.example.org", at: Date.now(), blocked: true }] }) });
  const b = (await (await req("/api/browsers", { headers: { cookie } })).json()).find((x) => x.id === id);
  const day = Object.keys(b.siteHistory)[0];
  assert.ok(b.siteHistory[day]["amazon.com"], "amazon.com is listed");
  assert.equal(b.siteHistory[day]["example.org"][1], 1, "the blocked one is marked");
  await req(`/api/browsers/${id}/config`, { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ noPictureSites: ["https://www.Amazon.com/", "not a site!"] }) });
  const f = (await (await req("/browser/sync", { method: "POST", headers: auth, body: "{}" })).json()).filter;
  assert.deepEqual(f.noPictureSites, ["amazon.com"], "cleaned up, and nonsense dropped");
});


test("requests keep the child's message; Block ads, the YouTube off message and the YouTube add-on reach the devices", async () => {
  const login = await req("/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD }) });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const reg = await (await enrollBrowser(req, cookie, { model: "Asks" })).json();
  const auth = { authorization: `Bearer ${reg.token}`, "content-type": "application/json" };
  const id = reg.token.split(".")[0];
  await req("/browser/sync", { method: "POST", headers: auth, body: JSON.stringify({ siteRequests: [{ url: "https://www.youtube.com/results?search_query=lego%20videos", note: "For my school project" }] }) });
  const b = (await (await req("/api/browsers", { headers: { cookie } })).json()).find((x) => x.id === id);
  assert.equal(b.siteRequests[0].note, "For my school project");
  await req(`/api/browsers/${id}/config`, { method: "PUT", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ blockAds: true, youtubeOffMessage: "Homework first.", adsCoveredSites: ["https://www.news-site.com/a"], adsAutoCoverOff: true }) });
  const f = (await (await req("/browser/sync", { method: "POST", headers: auth, body: "{}" })).json()).filter;
  assert.equal(f.blockAds, true);
  assert.equal(f.youtubeOffMessage, "Homework first.");
  assert.deepEqual(f.adsCoveredSites, ["news-site.com"], "sites whose ads load, covered");
  assert.equal(f.adsAutoCover, false);
  const p = buildAgentPolicy(normalizeConfig({ youtubeAddon: true, youtubeOffMessage: "Ask Dad." }), []);
  assert.equal(p.youtubeAddon, true, "the phone gets the YouTube add-on switch");
  assert.equal(p.youtubeOffMessage, "Ask Dad.");
});

test("the same page approved twice is kept once, the longer-lasting one", () => {
  const later = Date.now() + 3600_000;
  const c = normalizeConfig({ sites: {
    "exact:fast.com:1": { type: "exact", url: "https://fast.com/", label: "fast.com", until: later },
    "exact:fast.com:2": { type: "exact", url: "https://fast.com/", label: "fast.com" },
    "exact:other.com:3": { type: "exact", url: "https://other.com/", label: "other.com" },
  } });
  const keys = Object.keys(c.sites);
  assert.equal(keys.filter((k) => c.sites[k].url === "https://fast.com/").length, 1, "fast.com only once");
  assert.ok(keys.includes("exact:fast.com:2"), "the one with no end is kept");
  assert.ok(keys.includes("exact:other.com:3"), "other sites untouched");
});

test("the web filter can be turned off completely per phone, and the full-screen accessibility ask too", () => {
  assert.equal(buildAgentPolicy(normalizeConfig({}), []).networkFilterOff, false, "off by default: the filter runs");
  assert.equal(buildAgentPolicy(normalizeConfig({ networkFilterOff: true }), []).networkFilterOff, true);
  assert.equal(buildAgentPolicy(normalizeConfig({}), []).accessGate, true, "the accessibility ask is on by default");
  assert.equal(buildAgentPolicy(normalizeConfig({ accessGate: false }), []).accessGate, false);
});
