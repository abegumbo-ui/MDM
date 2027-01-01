import { pushIn, pushPhone } from "./web-push-in.js";
import { abeLookup, abeFetch } from "./abe-web.js";
import { ABE_LEXICON } from "./abe-lexicon.js";
import { groupAtNight, openInPause, groupOf, groupUntil, FILE_ID, rememberBack, timeConflicts, VIDEO_KINDS, closedVideoKinds, applyMergePatch, applySettingPlans, cleanStartConfig, normalizeFrpAccounts, endSitesEarly, MESSAGE_WORD_GROUPS, effectiveFilter, placesAt, messageWordList, matchMessageWord, buildAgentPolicy, isProtected, normalizeConfig, normalizeDnsAllowlist, normalizeDnsBlocklist, normalizeOverrides, normalizePerAppDnsAllowlist, normalizeSites, normalizeWholeAppBlocklist, normalizeBlockedScreens, effectiveYoutubeMode, youtubeChannelHandle, youtubeVideoId, APP_GROUPS, USER_MENU, RESTRICTIONS, RESTRICTION_BY_KEY, summarizeConfigChange } from "./policy.js";
import { handleInternal, serversFor, noteBackupUse, serverInfo, viaOf } from "./replicate.js";
import { loginPage, dashboardPage, dashboardShell, dashboardPiece, dashboardTag } from "./ui.js";
import { answerPush, answerRequest, askOf, pushPerson, quickAnswer } from "./push-answer.js";
import { normalizeShares, shareLimit, withShare } from "./time-shares.js";
import { newTexters } from "./texters.js";
import { addAttempts } from "./attempts.js";
import { clearFailures, clientIp, lockStatus, newTotpSecret, recordFailure, totpUri, totpVerify } from "./security.js";
import { maybeSendDaily, maybeSendWeekly, auditAdd, auditList, checkDevices, describeChange, getAlerts, mergeAlerts, publicAlerts, sendAlert, ALERTS_KEY, alertsOn, validPushEndpoint, vapidKeys, latestForPush, SERVICE_WORKER } from "./alerts.js";
import { ICON_192, ICON_512 } from "./icons.js";
import { freshRequests, askedUntil } from "./requests.js";
import { KINDS, PLANS, appKinds, phoneApps, applyPlan, kindOf, kindsKnown, planInfo, planPreview, planUndo, SITE_KINDS, noAskOf, planNoAsk } from "./plans.js";
import { handleSignupPublic, handleSignupAdmin } from "./signup.js";
import { FAMILIES, copiesIn } from "./copies.js";
import { clashes, forcedRestrictions, misfits, settle } from "./fits.js";
import { ALL_PERMS, KEY_GROUPS, PERM_GROUPS, normalizePerms, permsOfClient, deniedConfigKeys, commandAllowed, codeAllowed, describeDenied } from "./perms.js";
import { youtubeSearch, youtubeChannelVideos, youtubePlaylistVideos } from "./youtube.js";

const SESSION_SECONDS = 60 * 60 * 12;
/** "Stay signed in" on the sign-in page: how long this one browser stays signed in (default 12 hours). */
const STAY_SECONDS = { "1d": 86400, "7d": 7 * 86400, "30d": 30 * 86400, "1y": 365 * 86400, never: 10 * 365 * 86400 };
const STAY_WORDS = { "1d": "1 day", "7d": "7 days", "30d": "30 days", "1y": "1 year", never: "until signed out" };
// How often an online phone checks in on its own. A command queued from the dashboard only
// reaches the phone at its NEXT check-in -- there's no push channel to wake it sooner -- so this
// is also the real upper bound on "how long until a dashboard action takes effect" (the UI says so
// honestly rather than a shorter number that isn't true). 5 minutes, not something much shorter,
// to stay well under the KV free tier's write/read caps across many devices.
const POLL_SECONDS = 300; // nobody on the dashboard: every 5 minutes (keeps the free plan's daily limits safe)
// Workers KV's free tier allows ~1000 writes/day, so a device record is only
// rewritten when something changed or the stored "last seen" is this stale.
const LAST_SEEN_WRITE_MS = 10 * 60 * 1000;
// The newest check-in time of each phone, kept in memory only. The saved record is written at most every 10 minutes (to spare Workers KV's
// free write limit), so on its own it can look up to 10 minutes old; this makes the dashboard show the real time without any extra writes.
const liveSeen = new Map();
// Minutes used today by each phone, {day, total}: newer than the saved record, for a limit that several phones share.
const liveUse = new Map();
// Same idea for reads: the free tier's ~100,000/day cap is mostly spent on this one value, read
// on every single agent sync (every POLL_SECONDS, per device) even though the logo itself changes rarely.
// Cached per Worker isolate instead of re-read from KV every time; an isolate can live for many
// requests in a row, so this cuts real KV reads by roughly this cache's lifetime in practice, even
// though it isn't a guaranteed shared cache across every edge location.
const LOGO_REV_CACHE_MS = 2 * 60 * 1000;
let logoRevCache = null;
let logoRevCacheAt = 0;
async function cachedLogoRev(env) {
  const now = Date.now();
  if (logoRevCache !== null && now - logoRevCacheAt < LOGO_REV_CACHE_MS) return logoRevCache;
  logoRevCache = Number(await env.STATE.get("logoRev")) || 0;
  logoRevCacheAt = now;
  return logoRevCache;
}
const COMMANDS = new Set(["letIn", "addTime", "endTime", "download", "openStore", "closeStore", "lock", "reboot", "wipe", "release", "install", "uninstall", "sync", "setPin", "clearPin", "setAppLockPin", "clearAppLockPin", "clearOverrides", "unlock", "addWifi", "resetAppCode", "updateAgent", "listSystemApps", "locate", "checkUpdates", "updateApp", "installApp", "screenshot", "live", "control", "grantAll", "deleteDownloads", "findScreen", "askPinControl", "installHeld", "dropHeld", "message", "ring"]);
const MAX_APK_BYTES = 24 * 1024 * 1024; // Workers KV allows 25 MiB per value
const DEFAULT_REPO = "abegumbo-ui/MDM";
const MAX_IMAGE_BYTES = 200 * 1024;
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47];

const isPng = (buf) => {
  const b = new Uint8Array(buf.slice(0, 4));
  return PNG_MAGIC.every((x, i) => b[i] === x);
};
const toBase64 = (buf) => {
  let bin = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const fromBase64 = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const imageResponse = (b64) =>
  new Response(fromBase64(b64), { headers: { "content-type": "image/png", "cache-control": "private, max-age=86400" } });
const MAX_LOCK_MINUTES = 480; // 8 hours: emergency calls stay possible but this is a safety cap
const MASTER_ITERATIONS = 10000; // 10k, not 100k: cheap flip-phone CPUs took ~5s to check a code at 100k
const MAX_EVENTS = 60;
const MAX_TRAFFIC_LOG = 150;
const MAX_LOCATIONS = 200;
/** "3:30 PM: at School": where the phone was at a time the parent chose (a map link when it is not at a saved place). */
export function locationAtText(f, places) {
  const [h, m] = f.why.slice(3).split(":"), at = placesAt(places, f)[0];
  return (h % 12 || 12) + ":" + m + (h < 12 ? " AM" : " PM") + ": " + (at ? "at " + at.name : "https://maps.google.com/?q=" + f.lat + "," + f.lon) + (f.old ? " (last known, " + f.old + " minutes before)" : "");
}
const MAX_CALLS = 300;
// Faster check-ins while someone is using the dashboard (see adminActive): every 30 s for 10 minutes.
const FAST_POLL_SECONDS = 30;
const FAST_WINDOW_MS = 10 * 60 * 1000;
// Right after the dashboard changes something: every 15 s for 3 minutes, so a change shows up on the phone fast.
const BURST_POLL_SECONDS = 15;
const BURST_WINDOW_MS = 3 * 60 * 1000;
// Instant wake-up (Raspberry Pi only): a phone holds one request open (/agent/wait); it is answered the moment a dashboard is opened after a
// quiet time, or an administrator changes something or queues a command. Phones then check in at once instead of at their next timer.
// On Cloudflare there are never any waiting phones (it answers "unsupported"), so this costs nothing there.
const wakers = new Set();
// A change that came while a phone was between two waits would be missed: when it asked last, and when something last changed.
const lastAsked = new Map();
let lastChange = 0;
/** How many phones are waiting to be woken right now (shown on the Pi's health line). */
export const waitingPhones = () => wakers.size;
/** Only these phones: the time they share has just run out. */
function wakeOnly(ids) {
  for (const f of [...wakers]) if (ids.includes(f.phone)) f();
}
function wakePhones() {
  if (wakers.size && typeof console !== "undefined") console.log(`waking ${wakers.size} waiting phone(s)`);
  for (const f of [...wakers]) f();
}
function waitForWake(ms, phone) {
  return new Promise((resolve) => {
    const done = (v) => {
      clearTimeout(timer);
      wakers.delete(wake);
      resolve(v);
    };
    const wake = () => done(true);
    wake.phone = phone;
    const timer = setTimeout(() => done(false), ms);
    wakers.add(wake);
  });
}
const WAIT_MS = 40 * 1000;

/** Limits shared by several phones. Kept in memory for a minute: asked for at every check-in. */
let sharesKept = { at: 0, env: null, list: [] };
async function timeShares(env, now = Date.now()) {
  if (sharesKept.env !== env.STATE || now - sharesKept.at > 60 * 1000) sharesKept = { at: now, env: env.STATE, list: await getJSON(env, "timeShares", []) };
  return sharesKept.list;
}
const sharesRunOut = new Map();
/** The settings for this check-in with the shared limit in them, when this phone has one. */
async function shareInto(env, d, cfg, now) {
  const share = (await timeShares(env, now)).find((s) => s.phones.includes(d.id));
  if (!share) return cfg;
  const tz = d.info && Number.isFinite(Number(d.info.tz)) ? Number(d.info.tz) : 0, day = new Date(now + tz * 60000).toISOString().slice(0, 10), dow = new Date(day + "T00:00:00Z").getUTCDay();
  let others = 0;
  for (const id of share.phones) {
    if (id === d.id) continue;
    const live = liveUse.get(id);
    if (live && live.day === day) { others += live.total; continue; }
    const o = await getJSON(env, `device:${id}`, null);
    others += ((o && o.usage && o.usage[day]) || {}).total || 0;
  }
  // Used up on this phone: the others hear it now, not at their next check-in.
  const mine = ((d.usage || {})[day] || {}).total || 0, all = shareLimit(share, dow);
  if (all && mine + others >= all && sharesRunOut.get(share.id) !== day) { sharesRunOut.set(share.id, day); wakeOnly(share.phones.filter((id) => id !== d.id)); }
  return { ...cfg, screenTime: withShare(cfg.screenTime, share, others, dow) };
}

let adminActionMarked = 0;
async function markAdminAction(env, now = Date.now()) {
  lastChange = Date.now();
  wakePhones(); // every change wakes the waiting phones, whatever the write limit below says
  if (now - adminActionMarked < 20 * 1000) return; // at most one write per 20 s
  adminActionMarked = now;
  await env.STATE.put("adminAction", String(now));
}
let adminActiveMarked = 0; // this worker already noted it in the last minute: no storage read at all
async function markAdminActive(env, now = Date.now()) {
  if (now - adminActiveMarked < 60 * 1000) return;
  adminActiveMarked = now;
  const last = Number(await env.STATE.get("adminActive")) || 0;
  if (now - last > 60 * 1000) await env.STATE.put("adminActive", String(now)); // at most one write a minute
  if (now - last >= FAST_WINDOW_MS) wakePhones(); // the dashboard was just opened after a quiet time
}
// The three speeds can be set per server (POLL_SECONDS, FAST_POLL_SECONDS, BURST_POLL_SECONDS): Cloudflare's free plan needs
// the slow numbers above, the Raspberry Pi has no limit and runs at 3 seconds while the dashboard is open.
const secondsFrom = (v, fallback) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 3 && n <= 3600 ? n : fallback;
};
async function pollFor(env, now = Date.now()) {
  const base = secondsFrom(env.POLL_SECONDS, POLL_SECONDS);
  const last = Number(await env.STATE.get("adminActive")) || 0;
  if (now - last >= FAST_WINDOW_MS) return base; // one read only when nobody is on the dashboard
  const act = Number(await env.STATE.get("adminAction")) || 0;
  return now - act < BURST_WINDOW_MS ? secondsFrom(env.BURST_POLL_SECONDS, BURST_POLL_SECONDS) : secondsFrom(env.FAST_POLL_SECONDS, FAST_POLL_SECONDS);
}

// Sites visited: the site a hostname belongs to ("m.youtube.com" -> "youtube.com", "www.ynet.co.il" -> "ynet.co.il").
const TWO_PART_TLDS = /\.(co|com|org|net|ac|gov|edu|k12|muni)\.[a-z]{2}$/;
export function siteOf(host) {
  const h = String(host || "").toLowerCase().replace(/\.$/, "");
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h)) return null; // not a name (an address, or junk)
  const parts = h.split(".");
  return parts.slice(TWO_PART_TLDS.test(h) ? -3 : -2).join(".");
}
// Background services every phone talks to all day; hidden so the list shows what was actually opened.
const SITE_NOISE = new Set(["googleapis.com", "gstatic.com", "googleusercontent.com", "gvt1.com", "gvt2.com", "gvt3.com", "doubleclick.net",
  "google-analytics.com", "googlesyndication.com", "googletagmanager.com", "googleadservices.com", "app-measurement.com", "crashlytics.com",
  "firebaseio.com", "firebaseinstallations.com", "ggpht.com", "ytimg.com", "googlevideo.com", "android.com", "akamaihd.net", "akamaized.net",
  "akamaiedge.net", "cloudfront.net", "fastly.net", "amazonaws.com", "cloudflare.com", "cloudflare-dns.com", "workers.dev", "github.com",
  "githubusercontent.com", "samsungcloud.com", "samsungapps.com", "samsungosp.com", "msftconnecttest.com", "gvt0.com", "fbcdn.net",
  "whatsapp.net", "cdninstagram.com", "tiktokcdn.com", "scorecardresearch.com", "adnxs.com", "criteo.com", "appsflyer.com", "adjust.com",
  "branch.io", "onesignal.com", "sentry.io", "newrelic.com", "nr-data.net", "mozilla.com", "mozilla.net", "xiaomi.com", "miui.com",
  "qualcomm.com", "e2ro.com", "edgekey.net", "edgesuite.net", "azureedge.net", "trafficmanager.net", "windows.net", "jsdelivr.net",
  "unity3d.com", "applovin.com", "inmobi.com", "ironsrc.mobi", "mopub.com", "facebook.net", "pki.goog", "digicert.com", "letsencrypt.org"]);
const MAX_SITES_PER_DAY = 400;
export function addSiteHistory(hist, entries, now = Date.now()) {
  const out = hist && typeof hist === "object" ? hist : {};
  for (const e of entries) {
    if (!e || e.kind === "net") continue;
    const site = siteOf(e.host);
    if (!site || SITE_NOISE.has(site)) continue;
    const day = new Date(Number(e.time) || now).toISOString().slice(0, 10);
    const dd = out[day] || (out[day] = {});
    const r = dd[site] || (dd[site] = [0, 0, "", 0]);
    // Closed by the filter of the Wi-Fi the phone was on, not by LockGuard: the exact name, to be allowed there.
    if (e.wifi === true) r[4] = String(e.host || "").toLowerCase().slice(0, 120);
    // One visit, not every lookup: a browser asks for a site's name many times per page (and keeps retrying a blocked
    // one), so tries of the same site within a minute of the last counted one count once.
    const t = Number(e.time) || now;
    if (r[3] && Math.abs(t - r[3]) < 60000) {
      if (!r[2] && e.app) r[2] = String(e.app).slice(0, 40);
      continue;
    }
    r[3] = t;
    r[0]++;
    if (e.blocked) r[1]++;
    if (!r[2] && e.app) r[2] = String(e.app).slice(0, 40);
  }
  for (const day of Object.keys(out).sort().slice(0, -14)) delete out[day]; // two weeks
  for (const day of Object.keys(out)) {
    const sites = Object.entries(out[day]);
    if (sites.length > MAX_SITES_PER_DAY) out[day] = Object.fromEntries(sites.sort((a, b) => b[1][0] - a[1][0]).slice(0, MAX_SITES_PER_DAY));
  }
  return out;
}
function siteHistoryView(hist) {
  const out = {};
  for (const day of Object.keys(hist || {}).sort().slice(-7)) {
    out[day] = Object.fromEntries(Object.entries(hist[day]).sort((a, b) => b[1][0] - a[1][0]).slice(0, 200));
  }
  return out;
}
const MAX_TEXTS = 300;
// No code removes LockGuard from a phone: only the dashboard's own Release does.
const CODE_TYPES = new Set(["enroll", "install", "browser", "freebrowse", "playstore"]);
const MAX_STORE_MINUTES = 24 * 60;
const MAX_FREEBROWSE_MINUTES = 1440;
/** Live view: the newest picture of each phone's screen (Raspberry Pi only, never saved). */
const liveFrames = new Map();
const liveWaiters = new Map(); // dashboard pages waiting for the next live picture, per phone
const liveWaitersOf = (id) => {
  let s = liveWaiters.get(id);
  if (!s) liveWaiters.set(id, (s = new Set()));
  return s;
};
/**
 * Remote control (Raspberry Pi only, in memory, never saved): per phone, what the parent did on the picture and has not been
 * done yet, the newest picture, and when a dashboard page last asked for one. The phone keeps sending pictures (/agent/control)
 * and gets the parent's taps back at once; when no page has asked for 25 seconds it is told to stop.
 */
const controls = new Map();
const CONTROL_IDLE_MS = 25_000;
// Shown in place of a screenshot whose picture is gone (expired, or kept on the other server).
const MISSING_SHOT_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640" viewBox="0 0 360 640"><rect width="360" height="640" rx="24" fill="#2b2d31"/>' +
  '<text x="180" y="300" fill="#e3e3e3" font-family="sans-serif" font-size="22" text-anchor="middle">Picture not available</text>' +
  '<text x="180" y="336" fill="#a8abb3" font-family="sans-serif" font-size="15" text-anchor="middle">It expired, or was taken while</text>' +
  '<text x="180" y="358" fill="#a8abb3" font-family="sans-serif" font-size="15" text-anchor="middle">the phone used the backup server.</text></svg>';
function controlOf(id) {
  let c = controls.get(id);
  if (!c) controls.set(id, (c = { actions: [], seen: 0, frame: null, phoneAt: 0, actionWaiters: new Set(), frameWaiters: new Set() }));
  return c;
}
const wakeAll = (set) => { for (const f of [...set]) f(); };
function waitOn(set, ms) {
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); set.delete(done); resolve(); };
    const timer = setTimeout(done, ms);
    set.add(done);
  });
}
const CONTROL_KEYS = new Set(["back", "home", "recents", "notifications", "quicksettings", "power", "lock", "wake"]);
const SETTINGS_SCREENS = new Set(["settings", "accessibility", "apps", "wifi"]);
const frac = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1 ? Math.round(v * 10000) / 10000 : null);
/** One thing the parent did on the picture, checked; null when it makes no sense. */
export function cleanControlAction(a) {
  if (!a || typeof a !== "object") return null;
  const x = frac(a.x), y = frac(a.y);
  switch (a.t) {
    case "tap":
    case "long":
    case "pick": // "Pick a part to block": the phone says what is at that spot (nothing is tapped)
      return x === null || y === null ? null : { t: a.t, x, y };
    case "blackout": // the child's screen black (and their touches blocked) or back to normal
      return { t: "blackout", on: a.on === true };
    case "swipe": {
      const x2 = frac(a.x2), y2 = frac(a.y2);
      if ([x, y, x2, y2].includes(null)) return null;
      const ms = Number.isInteger(a.ms) ? Math.min(Math.max(a.ms, 50), 3000) : 300;
      return { t: "swipe", x, y, x2, y2, ms };
    }
    case "key":
      return CONTROL_KEYS.has(a.k) ? { t: "key", k: a.k } : null;
    case "text":
      return typeof a.s === "string" && a.s.length > 0 && a.s.length <= 1000 ? { t: "text", s: a.s } : null;
    case "enter":
    case "backspace":
      return { t: a.t };
    case "open": {
      const p = String(a.p || "");
      if (SETTINGS_SCREENS.has(p) || PKG_RE.test(p) || (p.startsWith("appinfo:") && PKG_RE.test(p.slice(8)))) return { t: "open", p };
      return null;
    }
    default:
      return null;
  }
}
const PKG_RE = /^[A-Za-z0-9_.]{1,200}$/;
const B64_RE = /^[A-Za-z0-9+/=]+$/;
// Settings the phone's own Administrator screen may change (sent up as configPatch).
const PHONE_EDITABLE = ["browserFilter", "safeSearch", "youtubeDns", "blockImages", "blockImageSearch", "blockedWords", "pauseUntil", "recordSites", "inAppBrowsers", "internetOnlyApps", "screenTime", "callsIn", "callsOut", "callLog", "textLog", "textContent", "reportContacts", "syncContacts", "locationEvery", "blockAppGroups", "approveNew", "blockUnlisted", "blockWaStatus", "blockWaChannels", "blockChatAi", "blockGboardSearch", "storeControl", "safesearch", "messageAlerts", "messageGroups", "messageWords", "freezeUpdates", "disableBiometricUnlock", "autoUpdate", "reportWifi", "chromePolicy", "youtubeMode", "blockedParts", "internetOffUntil", "recordSearches", "blockAds", "waTextOnly", "sites", "callNumbers", "places", "filterSchedule", "internetApps", "recordVideos", "nudityAlerts", "pictureGuard", "pictureRemove", "browserLook", "noPictureSites", "skinWho", "coverWhole", "youtubeAddon", "youtubeMusicAddon", "youtubeOffMessage", "adsCoveredSites", "adsAutoCoverOff", "youtubeSearchOff", "youtubeSearchPictures", "youtubeSignIn", "blockedScreens", "filterKinds", "blockedComponents", "restrictionsOffUntil", "restrictionsOffSince", "musicPictures"];
// Friendly names for the chat apps message alerts look at.
const CHAT_APPS = { 'com.android.chrome': 'Chrome', 'org.mozilla.firefox': 'Firefox', 'com.sec.android.app.sbrowser': 'Samsung Internet', 'com.brave.browser': 'Brave', 'com.microsoft.emmx': 'Edge', 'com.google.android.youtube': 'YouTube', 'com.google.android.googlequicksearchbox': 'the Google app', 'com.familymdm.browser': 'our Browser', 'com.pinterest': 'Pinterest', 'com.whatsapp': 'WhatsApp', 'com.whatsapp.w4b': 'WhatsApp Business', 'org.telegram.messenger': 'Telegram', 'com.instagram.android': 'Instagram', 'com.facebook.orca': 'Messenger', 'com.facebook.mlite': 'Messenger Lite', 'com.snapchat.android': 'Snapchat', 'org.thoughtcrime.securesms': 'Signal', 'com.discord': 'Discord', 'com.zhiliaoapp.musically': 'TikTok', 'com.google.android.apps.messaging': 'Messages', 'com.samsung.android.messaging': 'Samsung Messages', 'kik.android': 'Kik', 'com.facebook.talk': 'Messenger Kids', 'com.groupme.android': 'GroupMe', 'com.justalk.kids.android': 'JusTalk Kids', 'com.textmeinc.textme': 'Text Me', 'com.enflick.android.TextNow': 'TextNow', 'com.google.android.apps.googlevoice': 'Google Voice', 'com.google.android.apps.tachyon': 'Google Meet', 'com.microsoft.teams': 'Teams', 'com.Slack': 'Slack', 'com.tencent.mm': 'WeChat', 'com.imo.android.imoim': 'imo', 'info.wizzapp': 'Wizz', 'co.yellw.yellowapp': 'Yubo', 'com.exutech.chacha': 'HOLLA', 'com.twitter.android': 'X', 'com.reddit.frontpage': 'Reddit', 'com.roblox.client': 'Roblox', 'com.tumblr': 'Tumblr', 'com.viber.voip': 'Viber', 'com.google.android.apps.dynamite': 'Google Chat', 'com.openai.chatgpt': 'ChatGPT', 'com.google.android.apps.bard': 'Gemini', 'com.anthropic.claude': 'Claude', 'ai.character.app': 'Character.AI', 'com.microsoft.copilot': 'Copilot', 'com.deepseek.chat': 'DeepSeek', 'ai.x.grok': 'Grok', 'ai.perplexity.app.android': 'Perplexity', 'com.poe.android': 'Poe', 'ai.replika.app': 'Replika', texts: 'a text message' };
export const appName = (pkg) => /^site:/.test(pkg || '') ? pkg.slice(5) : CHAT_APPS[pkg] || (pkg ? 'a chat app (' + pkg + ')' : 'a chat app');
const MAX_ICON_B64 = 30000;
const MAX_ICONS_PER_SYNC = 12;

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
const html = (body, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/html;charset=utf-8" } });

// ---- crypto helpers ----
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const randomHex = (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode(msg)));
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
async function pbkdf2(password, saltHex, iterations) {
  const salt = Uint8Array.from(saltHex.match(/.{2}/g).map((b) => parseInt(b, 16)));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256));
}
// A Worker checking this, not a cheap phone CPU, so full-strength iterations (unlike the phone's own
// master-code check, which has to stay cheap enough for a flip-phone-class chip -- see Master.java).
const CLIENT_PW_ITERATIONS = 100000;
async function hashClientPassword(password) {
  const salt = randomHex(16);
  return { salt, hash: await pbkdf2(password, salt, CLIENT_PW_ITERATIONS), iterations: CLIENT_PW_ITERATIONS };
}
async function verifyClientPassword(password, rec) {
  if (!rec || !rec.salt || !rec.hash) return false;
  return safeEqual(await pbkdf2(password, rec.salt, rec.iterations || CLIENT_PW_ITERATIONS), rec.hash);
}
const LOGIN_NAME_RE = /^[a-z0-9][a-z0-9_-]{2,31}$/;

// ---- auth: the admin password (Worker secret) signs every session cookie, admin or client, so
// a per-client password never has to double as a signing key -- only who's logged in (and as
// what) changes between sessions. isAdmin() and isClient() below are the two shapes of "logged
// in" everything else branches on; getSession() itself never needs to be called twice.
async function sessionCookieFor(env, tag, seconds = SESSION_SECONDS) {
  const exp = Math.floor(Date.now() / 1000) + seconds;
  return `sess=${exp}.${encodeURIComponent(tag)}.${await hmac(env.ADMIN_PASSWORD, `sess:${tag}:${exp}`)}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${seconds}`;
}
/** The phone app's Administrator screen is signed in for this long (it signs out when the screen closes anyway). */
const PHONE_SESSION_SECONDS = 30 * 60;
/** The secret the phone app's Administrator screen puts in its user agent ("LGPanel/<key>"); null from anything else. */
async function panelKeyHash(request) {
  const m = /\bLGPanel\/([0-9a-f]{32})\b/.exec(request.headers.get("user-agent") || "");
  if (!m) return null;
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(m[1]));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function getSession(request, env) {
  // The built-in copy inside the phone app (android/app/src/main/web): it only ever serves that phone's own screen.
  if (env.LOCAL_DEVICE) {
    const d = await getJSON(env, `device:${env.LOCAL_DEVICE}`, null);
    return d ? { role: "client", id: `phone:${d.id}`, phoneDevice: d.id, name: d.name, perms: PERM_GROUPS.map((g) => g.key) } : null;
  }
  const m =/(?:^|;\s*)sess=(\d+)\.([^.;]+)\.([0-9a-f]+)/.exec(request.headers.get("cookie") || "");
  if (!m) return null;
  const exp = Number(m[1]);
  if (!exp || exp < Date.now() / 1000) return null;
  const tag = decodeURIComponent(m[2]);
  if (!safeEqual(m[3], await hmac(env.ADMIN_PASSWORD, `sess:${tag}:${exp}`))) return null;
  if (tag === "admin") return { role: "admin" };
  // The phone app's Administrator screen: this one phone, every control, and only from that screen (its secret).
  const pm = /^phone:([0-9a-f]+):([0-9a-f]{64})$/.exec(tag);
  if (pm) {
    if ((await panelKeyHash(request)) !== pm[2]) return null;
    const d = await getJSON(env, `device:${pm[1]}`, null);
    if (!d) return null;
    return { role: "client", id: `phone:${pm[1]}`, phoneDevice: pm[1], name: d.name, perms: PERM_GROUPS.map((g) => g.key) };
  }
  const hm = /^helper:(.+)$/.exec(tag);
  if (hm) {
    // Another parent's login: sees exactly what its owner (the administrator, or one client) sees.
    const hp = await getJSON(env, `helper:${hm[1]}`, null);
    if (!hp) return null; // removed since this cookie was issued
    const extra = { helper: hp.id, helperName: hp.name, viewOnly: !!hp.viewOnly, ...(hp.answerOnly ? { answerOnly: true } : {}) };
    if (hp.owner === "admin") return { role: "admin", ...extra };
    const oc = await getJSON(env, `client:${hp.owner}`, null);
    if (!oc) return null;
    return { role: "client", id: hp.owner, name: oc.name, perms: permsOfClient(oc), ...extra };
  }
  const cm = /^client:(.+)$/.exec(tag);
  if (!cm) return null;
  const c = await getJSON(env, `client:${cm[1]}`, null);
  if (!c) return null; // the client account was deleted since this cookie was issued
  return { role: "client", id: cm[1], name: c.name, perms: permsOfClient(c) };
}
const isAdmin = (session) => !!session && session.role === "admin";
/** For the Raspberry Pi's own pages (pi/admin.mjs): the signed-in administrator of this request, or null. */
export async function adminSessionOf(request, env) {
  const s = await getSession(request, env);
  return isAdmin(s) ? s : null;
}
const isClient = (session) => !!session && session.role === "client";
/** What this session may change: null for the administrator (everything), otherwise the set of control groups the account was given. See perms.js. */
const limitsOf = (session) => (isAdmin(session) ? null : new Set(session && session.perms ? session.perms : []));

// ---- KV state ----
const getJSON = async (env, key, dflt) => (await env.STATE.get(key, "json")) ?? dflt;
/** A short fingerprint of a phone's settings (not for security: only to notice that they changed). */
const configSig = (cfg) => {
  const s = JSON.stringify(cfg || null);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + s.length.toString(36);
};
/**
 * When a phone's settings were last changed (cfgAt), sent with every check-in. While the Raspberry Pi restarts, a phone asks Cloudflare, whose copy
 * can be a few minutes old: the phone then keeps what it has instead of going back to the older settings (seen 2026-12-21: an app's lock style
 * "changed by itself"). On the backup only a change made there counts (setChanged), never its own tidying of old settings.
 */
export function stampConfig(env, d, setChanged = false) {
  if (!d || !d.config) return d;
  const sig = configSig(d.config);
  if (d.cfgSig !== sig) {
    if (setChanged || env.ROLE !== "backup") d.cfgAt = Math.max(Date.now(), (d.cfgAt || 0) + 1);
    d.cfgSig = sig;
  }
  return d;
}
const putJSON = (env, key, val, opts) => {
  if (key.startsWith("device:")) stampConfig(env, val);
  invalidateListCache(key);
  return env.STATE.put(key, JSON.stringify(val), opts);
};
// Every device (and every standalone Browser) carries its own independent config -- apps, sites,
// and every Settings toggle. A brand-new device starts from a clean, empty config, never from
// another device's rules -- app rules set for one phone (e.g. because of something only relevant
// there, like a sideloaded tool) must never show up as a starting default on an unrelated phone.
/** What misfits/settle (fits.js) need to know about a phone besides its settings. */
const fitsOf = (d, applied) => ({ master: !!d.master, unlock: !!d.unlockCode, apps: (d.packages || []).map((p) => ({ p: p.p, l: p.l })), applied });
/** A code that cannot be typed anywhere is no code: making one also shows the place for it on the phone. Answers the line to say, or "". */
async function openCodeDoor(env, d, session, patch, said, closed) {
  const { cfg } = await configOf(env, d), next = normalizeConfig(applyMergePatch(cfg, patch)), lim = limitsOf(session);
  if (JSON.stringify(next) === JSON.stringify(normalizeConfig(cfg))) return "";
  if (lim && deniedConfigKeys(cfg, next, lim).length) return closed;
  d.config = next;
  stampConfig(env, d, true);
  d.pushLog = [...(d.pushLog || []), { at: Date.now(), changes: summarizeConfigChange(cfg, next) }].slice(-30);
  return said;
}
/** " (a rebuilt Instagram)", for an app that is a copy of one we know. */
const madeFrom = (p) => { const f = FAMILIES.find((x) => x.id === copiesIn([p])[p.p]); return f ? ` (a rebuilt ${f.name})` : ""; };
async function configOf(env, d) {
  if (d.config) return { cfg: normalizeConfig(d.config), seeded: false };
  // A phone enrolled since 2026-11-15 (seedAutoUpdate is only ever set on those) starts with the clean start (cleanStartConfig); older records keep the old defaults.
  const cfg = normalizeConfig(d.seedAutoUpdate ? cleanStartConfig() : {});
  d.config = cfg;
  return { cfg, seeded: true };
}

// Listing any of the three device kinds below reads every single record from KV, one get() per
// device -- that's the normal, correct way to do it, but it means the dashboard's own 60-second
// auto-refresh (ui.js) burns through Workers KV's free-tier ~100,000 reads/day cap far faster than
// a handful of phones checking in every few minutes ever would, especially with more than one
// admin tab/session open at once. A short, per-isolate cache doesn't make that correct (a change
// can take up to CACHE_MS to show up through the auto-refresh alone), but every action in ui.js
// already reloads right after making it, so that's the only path that actually needs to be instant
// -- and it is, since it's a fresh, uncached call either way.
const CACHE_MS = 20 * 1000;
const listCaches = { device: { at: 0, value: null }, browserDevice: { at: 0, value: null }, winDevice: { at: 0, value: null }, client: { at: 0, value: null } };
// Called on every write/delete to a device:/browserDevice:/winDevice: key (see putJSON below, and
// the three explicit deletes) so a just-made change is never masked by a stale cached list -- the
// cache only ever saves a read when nothing relevant changed, never when something did.
function invalidateListCache(key) {
  const prefix = key.split(":")[0];
  if (listCaches[prefix]) listCaches[prefix].at = 0;
}
async function listByPrefix(env, prefix) {
  const cache = listCaches[prefix];
  const now = Date.now();
  if (cache.value && now - cache.at < CACHE_MS) return cache.value;
  const out = [];
  let cursor;
  do {
    const page = await env.STATE.list({ prefix: `${prefix}:`, ...(cursor && { cursor }) });
    for (const k of page.keys) {
      const d = await getJSON(env, k.name, null);
      if (d) out.push(d);
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  cache.value = out;
  cache.at = now;
  return out;
}

async function listDevices(env) {
  return listByPrefix(env, "device");
}

// ---- client accounts: each owns a slice of devices/browsers, created by the admin only (see
// adminApi's /api/clients routes) -- never self-signup. A device's ownerId is null until a
// client's own enrollment code stamps it (see /agent/enroll and /browser/enroll below); null
// means admin-only, exactly today's behavior, so nothing already enrolled changes hands.
async function listClients(env) {
  return listByPrefix(env, "client");
}
const publicClient = (c) => ({ id: c.id, name: c.name, createdAt: c.createdAt, email: c.email || "", via: c.via || "", perms: permsOfClient(c) });
// True if a client session may see this record at all; always true for the admin.
// The phone app's own screen sees only its phone (by id); a client sees the phones it owns; the administrator, all.
const canSee = (session, ownerId, deviceId) =>
  session.role === "admin" || (session.phoneDevice ? deviceId === session.phoneDevice : ownerId === session.id);

/** When this phone was let go (it says so as its very last word), or 0. A check-in after that, or a reconnect code, means it is managed again. */
export function releasedAt(d) {
  const r = (d.results || []).filter((x) => x.type === "release" && x.ok).pop();
  return r && r.at >= Math.max(d.lastSeen || 0, liveSeen.get(d.id) || 0) ? r.at : 0;
}

const publicDevice = (d) => ({
  id: d.id,
  released: releasedAt(d),
  name: d.name,
  lastSeen: Math.max(d.lastSeen || 0, liveSeen.get(d.id) || 0),
  via: d.via || "",
  info: d.info || {},
  packages: d.packages || [],
  pending: (d.queue || []).length,
  // The install queue: apps sent from a Play link that the phone hasn't picked up yet (the rest comes from info.installQueue).
  queuedInstalls: (d.queue || []).filter((c) => c.type === "installApp").map((c) => ({ id: c.id, link: (c.args && (c.args.link || c.args.packageName)) || "", approve: !!(c.args && c.args.approve), at: c.at || 0 })),
  inflight: d.inflight || [],
  results: (d.results || []).slice(-15),
  events: (d.events || []).slice(-40),
  trafficLog: (d.trafficLog || []).slice(-150),
  locations: (d.locations || []).slice(-100),
  attempts: (d.attempts || addAttempts([], d.events)).slice(-100),
  calls: (d.calls || []).slice(-200),
  contacts: d.contacts || [],
  contactsAt: d.contactsAt || 0,
  downloads: d.downloads || [],
  downloadsAt: d.downloadsAt || 0,
  siteHistory: siteHistoryView(d.siteHistory),
  texts: (d.texts || []).slice(-200),
  overrides: d.overrides || {},
  wifiNetworks: d.wifiNetworks || [],
  appCode: d.appCode || null,
  fallbackCode: d.fallbackCode || null,
  syncPaused: !!d.syncPaused,
  adminPin: d.adminPin ? { pin: d.adminPin.pin, ok: !!d.adminPin.ok } : null,
  siteRequests: freshRequests(d.siteRequests),
  abeApproved: (d.abeApproved || []).filter((a) => Date.now() - a.at < 7 * 86400e3),
  appRequests: freshRequests(d.appRequests, Date.now(), d.info && d.info.tz),
  usage: d.usage || {},
  messages: d.messages || [],
  msgAlerts: (d.msgAlerts || []).slice(-100),
  searches: (d.searches || []).slice(-300),
  videos: (d.videos || []).slice(-300),
  nudityAlerts: (d.nudityAlerts || []).slice(-100),
  shots: d.shots || [],
  pushLog: (d.pushLog || []).slice(-30),
  ownerId: d.ownerId || null,
  look: d.look || null,
  away: !!d.away && Math.max(d.lastSeen || 0, liveSeen.get(d.id) || 0) <= d.away,
});

// Browser devices: a standalone Browser app connected straight to this dashboard, with no agent/MDM
// at all. Each has its own "sites" allowlist, same as any agent-managed device, but no app policy,
// restrictions, or device-owner features of their own.
async function listBrowserDevices(env) {
  return listByPrefix(env, "browserDevice");
}

const publicBrowserDevice = (d) => ({
  id: d.id,
  name: d.name,
  lastSeen: d.lastSeen,
  info: d.info || {},
  siteRequests: freshRequests(d.siteRequests),
  siteHistory: siteHistoryView(d.siteHistory),
  ownerId: d.ownerId || null,
});

/** namePrefix: null names it from device info (code-based /browser/enroll); a string (e.g. "New
 * Browser") names it that plus a short id suffix, so several self-registrations stay tellable apart. */
async function createBrowserDevice(env, info, namePrefix, ownerId) {
  const id = randomHex(8);
  const secret = randomHex(24);
  info = info || {};
  await putJSON(env, `browserDevice:${id}`, {
    id,
    name: namePrefix ? `${namePrefix} (${id.slice(0, 4)})` : [info.manufacturer, info.model].filter(Boolean).join(" ") || id,
    tokenHash: await sha256(secret),
    lastSeen: Date.now(),
    info,
    siteRequests: [],
    ownerId: ownerId || null,
  });
  return { id, secret };
}

/** Finds the browser device a bearer token belongs to, or null. */
async function authBrowserDevice(request, env) {
  const m = /^Bearer ([0-9a-f]+)\.([0-9a-f]+)$/.exec(request.headers.get("authorization") || "");
  if (!m) return null;
  const key = `browserDevice:${m[1]}`;
  const d = await getJSON(env, key, null);
  if (!d || !safeEqual(d.tokenHash, await sha256(m[2]))) return null;
  return { key, d };
}

// Windows LockGuard devices: self-registers the moment it installs (no code to type, the same way
// a standalone Browser can with /browser/register), and shows up immediately as "New LockGuard
// Device" for the admin to rename and manage -- enable/disable lockdown, the allowed-programs
// list, and remote removal, all from here instead of only locally on the machine's own Setup app.
async function listWinDevices(env) {
  return listByPrefix(env, "winDevice");
}

// The PC filter's own switches (the rest of a PC's settings use the phones' config shape).
const normalizeWin = (w) => {
  const o = w && typeof w === "object" ? w : {};
  return {
    blockOtherBrowsers: o.blockOtherBrowsers !== false,
    blockVpnApps: o.blockVpnApps !== false,
    blockExtensions: o.blockExtensions === true,
    // LockGuard refuses to be stopped or removed by an administrator (code or dashboard only).
    protectFromAdmins: o.protectFromAdmins !== false,
    blockedPrograms: [...new Set((Array.isArray(o.blockedPrograms) ? o.blockedPrograms : []).map((p) => String(p).trim().toLowerCase()).filter((p) => /^[a-z0-9 ._()+-]{1,80}$/.test(p)))].slice(0, 200),
    // Per installed program (its full path, lower case), picked from the list the computer reports:
    // "noInternet" (opens, but cannot go online) or "blocked" (closed the moment it starts).
    programRules: Object.fromEntries(Object.entries(o.programRules && typeof o.programRules === "object" ? o.programRules : {})
      .filter(([p, m]) => /^[a-z]:\\[^<>"|?*\n]{1,300}\.exe$/i.test(p) && (m === "noInternet" || m === "blocked"))
      .map(([p, m]) => [p.toLowerCase(), m]).slice(0, 300)),
    // The unlock file: while a file with this name, holding this text, is in a user's Downloads
    // folder, every restriction on the computer is off. Both empty = no unlock file.
    unlockName: typeof o.unlockName === "string" && /^[A-Za-z0-9 ._-]{3,60}$/.test(o.unlockName.trim()) ? o.unlockName.trim() : "",
    unlockText: typeof o.unlockText === "string" ? o.unlockText.trim().slice(0, 100) : "",
    // Screen time for the child's (standard) Windows accounts: minutes a day (0 = none), bedtime, extra minutes today.
    screenLimit: Math.max(0, Math.min(1440, Math.round(Number(o.screenLimit) || 0))),
    bedFrom: /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(o.bedFrom || "")) ? String(o.bedFrom) : "",
    bedTo: /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(o.bedTo || "")) ? String(o.bedTo) : "",
    extraMinutes: Math.max(0, Math.min(600, Math.round(Number(o.extraMinutes) || 0))),
    extraAt: Math.max(0, Number(o.extraAt) || 0),
  };
};
/** What the computer gets for screen time, or null when none is set. */
const winScreenTime = (w) => (w.screenLimit > 0 || (w.bedFrom && w.bedTo && w.bedFrom !== w.bedTo))
  ? { limit: w.screenLimit, bedFrom: w.bedFrom, bedTo: w.bedTo, extraMinutes: w.extraMinutes, extraAt: w.extraAt }
  : null;
/** The filter's program lists, from the per-program choices: file names to close, full paths with no internet. */
const winProgramLists = (w) => {
  const rules = Object.entries(w.programRules || {});
  return {
    blockedPrograms: [...new Set([...w.blockedPrograms, ...rules.filter(([, m]) => m === "blocked").map(([p]) => p.split("\\").pop())])],
    noInternetPrograms: rules.filter(([, m]) => m === "noInternet").map(([p]) => p),
  };
};
// "Email only" (approved sites only, with these): what each email service needs to load and sign in.
export const EMAIL_SERVICES = {
  gmail: { label: "Gmail", open: "mail.google.com", hosts: ["mail.google.com", "accounts.google.com", "apis.google.com", "ogs.google.com", "contacts.google.com", "gstatic.com", "googleusercontent.com", "googleapis.com"] },
  outlook: { label: "Outlook / Hotmail", open: "outlook.live.com", hosts: ["outlook.live.com", "outlook.office.com", "outlook.office365.com", "login.live.com", "account.live.com", "login.microsoftonline.com", "office.net", "msauth.net", "msftauth.net", "live.net"] },
  yahoo: { label: "Yahoo Mail", open: "mail.yahoo.com", hosts: ["mail.yahoo.com", "login.yahoo.com", "yimg.com"] },
};
const EMAIL_HELPERS = new Set(Object.values(EMAIL_SERVICES).flatMap((e) => e.hosts.filter((h) => h !== e.open)));
const EMAIL_NAMES = Object.fromEntries(Object.values(EMAIL_SERVICES).map((e) => [e.open, e.label]));

/** The start page's buttons: the allowed sites someone would open (not the sign-in and picture servers). */
function startSites(allow) {
  return allow.filter((h) => !EMAIL_HELPERS.has(h)).slice(0, 24);
}

/** The newest published LockGuard (GitHub release "lockguard-vN" with LockGuard-Setup.exe), cached 10 minutes. */
let lockguardCache = { at: 0, value: null };
async function latestLockguard(env) {
  if (Date.now() - lockguardCache.at < 10 * 60 * 1000) return lockguardCache.value;
  lockguardCache.at = Date.now();
  // First the fixed pointer file CI publishes (no rate limit); GitHub's API only as a fallback.
  try {
    const repo = env.GITHUB_REPO || DEFAULT_REPO;
    const r = await fetch(`https://github.com/${repo}/releases/download/lockguard-latest/lockguard.json`, { cf: { cacheTtlByStatus: { "200-299": 300, "300-599": 0 } } });
    if (r.ok) {
      const v = await r.json();
      if (Number.isInteger(v.build) && typeof v.url === "string" && v.url.startsWith(`https://github.com/${repo}/releases/download/`)) {
        lockguardCache.value = { build: v.build, url: v.url, sha256: /^[0-9a-f]{64}$/i.test(v.sha256 || "") ? v.sha256 : "" };
        return lockguardCache.value;
      }
    }
  } catch {
    // fall through to the API
  }
  try {
    const repo = env.GITHUB_REPO || DEFAULT_REPO;
    const r = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=30`, { headers: { "user-agent": "family-mdm-dashboard", accept: "application/vnd.github+json" } });
    if (!r.ok) return lockguardCache.value;
    for (const rel of await r.json()) {
      const m = /^lockguard-v(\d+)$/.exec(rel.tag_name || "");
      const asset = (rel.assets || []).find((a) => a.name === "LockGuard-Setup.exe");
      if (!m || !asset || rel.draft || rel.prerelease) continue;
      const digest = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest || "");
      lockguardCache.value = { build: Number(m[1]), url: asset.browser_download_url, sha256: digest ? digest[1] : "" };
      break;
    }
  } catch {
    // keep whatever was known before
  }
  return lockguardCache.value;
}

/** The browsers' start page on a PC with "approved sites only": big buttons to the allowed sites. */
function startPageHtml(sites) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const buttons = sites.map((h) => `<a class="b" href="https://${esc(h)}/">${esc(EMAIL_NAMES[h] || h)}<span>${esc(h)}</span></a>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Start · LockGuard</title>
<style>body{margin:0;font-family:system-ui,Segoe UI,sans-serif;background:#0b0d12;color:#f2f4f7;display:flex;min-height:100vh;align-items:center;justify-content:center}
main{width:min(720px,92vw);text-align:center}h1{font-weight:600;font-size:28px;margin:0 0 6px}p{color:#98a2b3;margin:0 0 28px}
.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px}.b{display:block;padding:26px 16px;border-radius:16px;background:#12151c;border:1px solid #232833;color:#f2f4f7;text-decoration:none;font-size:20px;font-weight:600}
.b:hover{border-color:#6366f1;background:#161a24}.b span{display:block;font-size:13px;font-weight:400;color:#98a2b3;margin-top:6px}</style></head>
<body><main><h1>What would you like to open?</h1><p>Only these sites are available on this computer.</p><div class="g">${buttons || "<p>No sites are allowed yet.</p>"}</div></main></body></html>`;
}

const WIN_DEFAULT_CONFIG = { browserFilter: "moderate", safeSearch: true, youtubeDns: "moderate", chromePolicy: { noIncognito: true } };

/** What the PC's filter applies right now (see windows/LockGuard.Common/FilterPolicy.cs). null = no web filter. */
function winFilter(env, d, now, dashboardHost) {
  if (!d.filterOn) return null;
  const c = normalizeConfig(d.config || WIN_DEFAULT_CONFIG);
  const level = effectiveFilter(c, now, d.info && d.info.tz);
  const w = normalizeWin(d.win);
  return {
    on: true,
    level: level === "off" ? "approved" : level, // on a PC, "off" (as on the phones' browser) means approved sites only
    base: filterFor(env, c).base,
    allow: [...new Set([...c.dnsAllowlist, ...c.dnsAllowTimed.map((t) => t.host)])], // with the ones allowed for a while
    block: c.dnsBlocklist,
    ads: !!c.blockAds, // "Block ads": the ad list on top of the level's lists (LockGuard 2026-11-13 and later)
    essential: [dashboardHost, "github.com", "githubusercontent.com", "msftconnecttest.com", "msftncsi.com"].filter(Boolean),
    words: c.blockedWords,
    safeSearch: c.safeSearch,
    youtube: c.youtubeDns,
    pauseUntil: c.pauseUntil,
    internetOffUntil: c.internetOffUntil,
    recordSites: c.recordSites,
    blockImages: c.blockImages,
    imagesAllow: c.imagesAllow,
    noIncognito: !!c.chromePolicy.noIncognito,
    startPage: level === "off" && dashboardHost ? `https://${dashboardHost}/start?sites=${encodeURIComponent(startSites([...c.dnsAllowlist, ...c.dnsAllowTimed.map((t) => t.host)]).join(","))}` : "",
    ...w,
    ...winProgramLists(w),
  };
}

const publicWinDevice = (d) => ({
  id: d.id,
  name: d.name,
  lastSeen: d.lastSeen,
  info: d.info || {},
  filterOn: !!d.filterOn,
  config: normalizeConfig(d.config || WIN_DEFAULT_CONFIG),
  win: normalizeWin(d.win),
  siteHistory: siteHistoryView(d.siteHistory),
  events: (d.events || []).slice(-40),
  enabled: !!d.enabled,
  allowedPrograms: d.allowedPrograms || [],
  reportedEnabled: !!d.reportedEnabled,
  reportedAllowedPrograms: d.reportedAllowedPrograms || [],
  programs: d.programs || [],
  programsAt: d.programsAt || 0,
  siteRequests: freshRequests(d.siteRequests),
  shots: d.shots || [],
  pending: (d.queue || []).length,
});

async function createWinDevice(env, info) {
  const id = randomHex(8);
  const secret = randomHex(24);
  info = info || {};
  await putJSON(env, `winDevice:${id}`, {
    id,
    name: `New LockGuard Device (${id.slice(0, 4)})`,
    tokenHash: await sha256(secret),
    lastSeen: Date.now(),
    info,
    enabled: false,
    // New computers start with the web filter on (Moderate, SafeSearch, YouTube Restricted Mode).
    filterOn: true,
    config: normalizeConfig(WIN_DEFAULT_CONFIG),
    win: normalizeWin({}),
    allowedPrograms: [],
    reportedEnabled: false,
    reportedAllowedPrograms: [],
    queue: [],
  });
  return { id, secret };
}

/** Finds the LockGuard device a bearer token belongs to, or null. */
async function authWinDevice(request, env) {
  const m = /^Bearer ([0-9a-f]+)\.([0-9a-f]+)$/.exec(request.headers.get("authorization") || "");
  if (!m) return null;
  const key = `winDevice:${m[1]}`;
  const d = await getJSON(env, key, null);
  if (!d || !safeEqual(d.tokenHash, await sha256(m[2]))) return null;
  return { key, d };
}

// Latest agent build, published by GitHub Actions next to the APK. Cached at the edge for 5 minutes.
async function latestAgent(env) {
  const repo = env.GITHUB_REPO || DEFAULT_REPO;
  const base = `https://github.com/${repo}/releases/download/latest`;
  try {
    // Cache a real answer for a while, but never a failure -- a brief 404 mid-release (or any other
    // hiccup) used to get cached for the full 5 minutes right along with a real one, turning a
    // few-second gap into "could not find the latest build" for anyone who asked during it.
    const r = await fetch(`${base}/version.json`, { cf: { cacheTtlByStatus: { "200-299": 300, "300-599": 0 } } });
    if (!r.ok) return null;
    const v = await r.json();
    if (!Number.isInteger(v.versionCode)) return null;
    return {
      versionCode: v.versionCode,
      apkUrl: `${base}/mdm-agent.apk`,
      sha256: v.sha256 || null,
      // The "enroll" build (fewer permissions, see android/app/build.gradle): only for a brand-new
      // phone's first install. It self-updates to the full build above right after enrolling.
      enrollApkUrl: `${base}/mdm-agent-enroll.apk`,
      enrollSha256: v.enrollSha256 || null,
    };
  } catch {
    return null;
  }
}

// The newest build, remembered for 10 minutes so that many phones checking in never mean many requests to GitHub (a failure is remembered for 2).
let latestSeen = { at: 0, value: null };
async function latestAgentCached(env, now = Date.now()) {
  if (now - latestSeen.at < 10 * 60 * 1000) return latestSeen.value;
  const value = await latestAgent(env);
  latestSeen = { at: value ? now : now - 8 * 60 * 1000, value };
  return value;
}
const AUTO_UPDATE_EVERY_MS = 3 * 3600 * 1000; // a phone that is behind is told about the same build again at most this often

// {package: revision} of the custom icons, so phones in home-screen mode know which to download.
async function setIconRev(env, pkg, rev) {
  const index = (await env.STATE.get("iconIndex", "json")) || {};
  if (rev === null) delete index[pkg];
  else index[pkg] = rev;
  await env.STATE.put("iconIndex", JSON.stringify(index));
}

/**
 * Mints a short-lived (~50 minute) Google Play Store auth token from the long-lived master token
 * for one dedicated Google account, set up once via tools/get-play-token.py and stored only as
 * Cloudflare secrets (PLAY_EMAIL, PLAY_ANDROID_ID, PLAY_MASTER_TOKEN) -- never on a phone. Lets the
 * agent keep a small allow-listed set of apps (Waze, Google Maps, Android Auto, Play services --
 * whatever it actually takes to run them) self-updating through the real Play Store protocol,
 * while every other install/update stays blocked. Same token-refresh exchange gpsoauth/gplayapi/
 * Aurora Store's own "dispenser" all use against Google's own endpoint -- this just runs it from
 * the Worker instead of trusting someone else's dispenser server.
 */
async function playToken(env) {
  if (!env.PLAY_EMAIL || !env.PLAY_ANDROID_ID || !env.PLAY_MASTER_TOKEN) {
    return { error: "Play Store updates are not set up on this dashboard -- see tools/get-play-token.py" };
  }
  const body = new URLSearchParams({
    accountType: "HOSTED_OR_GOOGLE",
    Email: env.PLAY_EMAIL,
    has_permission: "1",
    EncryptedPasswd: env.PLAY_MASTER_TOKEN,
    service: "androidmarket",
    source: "android",
    androidId: env.PLAY_ANDROID_ID,
    app: "com.android.vending",
    client_sig: "61ed377e85d386a8dfee6b864bd85b0bcfcfb67e",
    device_country: "us",
    operatorCountry: "us",
    lang: "en",
    sdk_version: "30",
  });
  const res = await fetch("https://android.clients.google.com/auth", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "GoogleAuth/1.4" },
    body: body.toString(),
  });
  const text = await res.text();
  const fields = Object.fromEntries(
    text.split("\n").filter((l) => l.includes("=")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1)]; })
  );
  if (!fields.Auth) return { error: "Google did not return a token (" + (fields.Error || res.status) + ")" };
  return { auth: fields.Auth, email: env.PLAY_EMAIL, androidId: env.PLAY_ANDROID_ID };
}

/** Finds the device a bearer token belongs to, or null. */
async function authDevice(request, env) {
  const m = /^Bearer ([0-9a-f]+)\.([0-9a-f]+)$/.exec(request.headers.get("authorization") || "");
  if (!m) return null;
  const key = `device:${m[1]}`;
  const d = await getJSON(env, key, null);
  if (!d || !safeEqual(d.tokenHash, await sha256(m[2]))) return null;
  return { key, d };
}

// ---- admin API (cookie auth) ----
// Wraps every dashboard action so that anything that CHANGES something is written to the change
// history (who, what, which device) -- never the contents, so no PIN or code ever lands there.
/** The dashboard's own door, used from inside: the same checks and the same history as a press on the page. */
const innerApi = (env, url) => (method, path, body, person) => {
  const u = new URL(path, url);
  return adminApi(new Request(u, { method, ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) }), env, u, person);
};

async function adminApi(request, env, url, session) {
  const method = request.method;
  let body = null;
  if (method !== "GET" && method !== "HEAD" && (request.headers.get("content-type") || "").includes("json")) {
    body = await request.clone().json().catch(() => null);
  }
  // The phone app's own screen reaches its one phone and the few things that phone's pages use, nothing else.
  if (session.phoneDevice) {
    const own = session.phoneDevice, p = url.pathname;
    const devM = /^\/api\/devices\/([0-9a-f]+)(\/.*)?$/.exec(p);
    const ok =
      (["/api/state", "/api/devices", "/api/browsers", "/api/windevices", "/api/latest-agent", "/api/youtube-info", "/api/abe/lookup", "/api/abe/fetch"].includes(p) && method === "GET") ||
      p.startsWith("/api/youtube/") ||
      (p.startsWith("/api/icon/") && method === "GET") ||
      (p === "/api/codes" && method === "POST" && body && ["install", "freebrowse", "playstore"].includes(body.type) && body.deviceId === own) ||
      (devM && devM[1] === own && !(method === "DELETE" && !devM[2]));
    if (!ok) return json({ error: "Not from the phone's own screen. Use the dashboard for that." }, 403);
  }
  const res = await adminApiInner(request, env, url, session);
  // A tap during remote control is not a change: it wakes no phones and is not written to the audit log (starting it is).
  if (method !== "GET" && method !== "HEAD" && res.ok && !/^\/api\/devices\/[0-9a-f]+\/control$/.test(url.pathname)) {
    await markAdminAction(env); // phones check in every 15 s for 3 minutes after a change
    const change = describeChange(method, url.pathname, body);
    if (change) {
      await auditAdd(env, {
        who: session.phoneDevice ? `On the phone ${session.name} (master code)` : session.helper ? `Parent "${session.helperName}"` : session.role === "admin" ? "Administrator" : `Client "${session.name}"`,
        text: change.text,
        ...(change.target && { target: change.target }),
      });
    }
  }
  return res;
}

/** Remembers how a phone's settings stood before a change (the last 20 changes). Never stops the change itself. */
async function keepConfigHistory(env, id, session, before, changes) {
  try {
    const k = `cfghist:${id}`;
    const list = await getJSON(env, k, []);
    const who = session.phoneDevice ? "On the phone" : session.helper ? session.helperName : session.role === "admin" ? "Administrator" : session.name;
    const at = Math.max(Date.now(), list.length ? list[0].at + 1 : 0);
    await putJSON(env, k, [{ at, who, changes: changes.slice(0, 12), cfg: before }, ...list].slice(0, 20));
  } catch (e) {
    console.error("settings history: " + e.message);
  }
}

async function adminApiInner(request, env, url, session) {
  const path = url.pathname;
  const method = request.method;

  // Abe looking something up on the internet (read-only; the Raspberry Pi does it).
  if (path === "/api/abe/lookup" && method === "GET") return json(await abeLookup(env, url.searchParams.get("q")));
  if (path === "/api/abe/fetch" && method === "GET") return json(await abeFetch(env, url.searchParams.get("url")));

  // ---- other parents' logins ----
  // A login that only answers requests: what waits for an answer, and the answers. Nothing else can be seen or changed with it.
  if (session.answerOnly) {
    const ok = method === "GET" ? /^\/api\/(state|devices|browsers|windevices|latest-agent|youtube-info|push\/key|icon\/[^/]+|devices\/[0-9a-f]+\/photo)$/.test(path)
      : method === "POST" && /^\/api\/(push\/(un)?subscribe|devices\/[0-9a-f]+\/answer)$/.test(path);
    if (!ok) return json({ error: "This login can only answer requests." }, 403);
    if (path === "/api/browsers" || path === "/api/windevices") return json([]);
    if (path === "/api/devices") {
      const now = Date.now(), mine = (await listDevices(env)).filter((d) => canSee(session, d.ownerId, d.id));
      const withYes = (kind, list) => list.map((r) => { const q = quickAnswer(kind, r, true); return { ...r, ...(q ? { quick: { yes: q.yes, timed: !!q.timed } } : {}) }; });
      return json(mine.map((d) => ({ id: d.id, name: d.name, look: d.look || null, lastSeen: Math.max(d.lastSeen || 0, liveSeen.get(d.id) || 0), info: { model: (d.info || {}).model, manufacturer: (d.info || {}).manufacturer }, packages: [], config: {}, events: [], messages: [],
        siteRequests: withYes("site", freshRequests(d.siteRequests, now)), appRequests: withYes("app", freshRequests(d.appRequests, now, d.info && d.info.tz)) })));
    }
  }
  const answerM = /^\/api\/devices\/([0-9a-f]+)\/answer$/.exec(path);
  if (answerM && method === "POST" && !session.viewOnly) {
    const d = await getJSON(env, `device:${answerM[1]}`, null), b = await request.json().catch(() => null);
    if (!d || !canSee(session, d.ownerId, d.id)) return json({ error: "Unknown device" }, 404);
    if (!b || !["yes", "no"].includes(b.answer) || !["site", "app"].includes(b.kind)) return json({ error: "Bad answer" }, 400);
    const { answerOnly, ...person } = session; // the one request was checked; the answer to it goes the usual way
    const r = await answerRequest(env, { dev: d.id, kind: b.kind, key: String(b.key || ""), answer: b.answer, minutes: b.minutes, full: true }, innerApi(env, url), person);
    return json(r.status === 200 ? { said: r.said } : { error: r.said }, r.status);
  }
  if (session.viewOnly && method !== "GET" && method !== "HEAD") return json({ error: "This login can only look, not change anything." }, 403);
  if (session.helper && (path.startsWith("/api/2fa") || path.startsWith("/api/helpers") || (path.startsWith("/api/clients") && method !== "GET"))) {
    return json({ error: "Only the main login can do this." }, 403);
  }
  const hpm = /^\/api\/helpers(?:\/([a-z0-9_-]{3,32}))?$/.exec(path);
  if (hpm) {
    const owner = session.role === "admin" ? "admin" : session.id;
    if (!hpm[1] && method === "GET") {
      const out = [];
      for (const k of (await env.STATE.list({ prefix: "helper:" })).keys) {
        const hp = await getJSON(env, k.name, null);
        if (hp && hp.owner === owner) out.push({ id: hp.id, name: hp.name, viewOnly: !!hp.viewOnly, answerOnly: !!hp.answerOnly, createdAt: hp.createdAt });
      }
      return json(out.sort((a, b) => a.createdAt - b.createdAt));
    }
    if (!hpm[1] && method === "POST") {
      const hb = await request.json().catch(() => ({}));
      const loginName = String(hb.loginName || "").trim().toLowerCase();
      const password = String(hb.password || "");
      if (!LOGIN_NAME_RE.test(loginName)) return json({ error: "Login name must be 3-32 lowercase letters, numbers, - or _, starting with a letter or number" }, 400);
      if (password.length < 8) return json({ error: "Password must be at least 8 characters" }, 400);
      if ((await getJSON(env, `helper:${loginName}`, null)) || (await getJSON(env, `client:${loginName}`, null))) return json({ error: "That login name is already taken" }, 400);
      const rec = { id: loginName, name: String(hb.name || loginName).trim().slice(0, 60) || loginName, owner, viewOnly: hb.viewOnly === true, ...(hb.answerOnly === true && hb.viewOnly !== true ? { answerOnly: true } : {}), createdAt: Date.now(), ...(await hashClientPassword(password)) };
      await putJSON(env, `helper:${loginName}`, rec);
      return json({ id: rec.id, name: rec.name, viewOnly: rec.viewOnly, answerOnly: !!rec.answerOnly, createdAt: rec.createdAt });
    }
    if (hpm[1] && method === "DELETE") {
      const hp = await getJSON(env, `helper:${hpm[1]}`, null);
      if (!hp || hp.owner !== owner) return json({ error: "Not found" }, 404);
      await env.STATE.delete(`helper:${hpm[1]}`);
      const al = await getAlerts(env); // their phone gets no more notifications either
      if ((al.push || []).some((x) => x.login === hpm[1])) await putJSON(env, ALERTS_KEY, { ...al, push: al.push.filter((x) => x.login !== hpm[1]) });
      return json({ ok: true });
    }
    return json({ error: "Not found" }, 404);
  }

  // ---- templates: a phone's settings saved under a name, to apply to other phones ----
  const tpl = /^\/api\/templates(?:\/([0-9a-f]{12})(\/apply)?)?$/.exec(path);
  if (tpl) {
    // Read here: this block runs before the request body is parsed for the rest of the API.
    const tb = method === "POST" ? await request.json().catch(() => ({})) : {};
    const mine = (t) => t && canSee(session, t.ownerId, t.id);
    if (!tpl[1] && method === "GET") {
      const out = [];
      let cursor;
      do {
        const page = await env.STATE.list({ prefix: "template:", ...(cursor && { cursor }) });
        for (const k of page.keys) {
          const t = await getJSON(env, k.name, null);
          if (mine(t)) out.push({ id: t.id, name: t.name, from: t.from, createdAt: t.createdAt, summary: summarizeConfigChange(normalizeConfig({}), normalizeConfig(t.config)) });
        }
        cursor = page.list_complete ? null : page.cursor;
      } while (cursor);
      return json(out.sort((a, b) => b.createdAt - a.createdAt));
    }
    if (!tpl[1] && method === "POST") {
      const name = String(tb.name || "").trim().slice(0, 60);
      if (!name) return json({ error: "Give the template a name" }, 400);
      const src = /^[0-9a-f]{1,32}$/.test(tb.deviceId || "") ? await getJSON(env, `device:${tb.deviceId}`, null) : null;
      if (!src || !canSee(session, src.ownerId, src.id)) return json({ error: "Unknown device" }, 404);
      const { cfg } = await configOf(env, src);
      const { frpAccounts, pauseUntil, restrictionsOffUntil, restrictionsOffSince, ...config } = cfg; // reset-protection accounts belong to one phone, never copied; nor does a pause
      const id = randomHex(6);
      await putJSON(env, `template:${id}`, { id, name, from: src.name, config, createdAt: Date.now(), ownerId: isClient(session) ? session.id : null });
      return json({ id, name });
    }
    const key = `template:${tpl[1]}`;
    const t = tpl[1] ? await getJSON(env, key, null) : null;
    if (!mine(t)) return json({ error: "Unknown template" }, 404);
    if (!tpl[2] && method === "DELETE") {
      await env.STATE.delete(key);
      return json({ ok: true });
    }
    if (tpl[2] && method === "POST") {
      const ids = (Array.isArray(tb.deviceIds) ? tb.deviceIds : []).filter((x) => /^[0-9a-f]{1,32}$/.test(x)).slice(0, 200);
      let applied = 0;
      let refused = 0;
      for (const id of ids) {
        const dk = `device:${id}`;
        const d = await getJSON(env, dk, null);
        if (!d || !canSee(session, d.ownerId, d.id)) continue;
        const { cfg: before } = await configOf(env, d);
        const next = normalizeConfig({ ...t.config, frpAccounts: before.frpAccounts }); // keep this phone's own reset-protection accounts
        const limT = limitsOf(session);
        if (limT && deniedConfigKeys(before, next, limT).length) { refused++; continue; } // this account may not change everything the template changes
        settleAppRequests(d, before, next, Date.now());
      if (next.approveNew && !before.approveNew) d.known = (d.packages || []).map((p) => p.p);
        d.config = next;
        const changes = summarizeConfigChange(before, next);
        d.pushLog = [...(d.pushLog || []), { at: Date.now(), changes: [`Template "${t.name}" applied`, ...changes] }].slice(-30);
        await putJSON(env, dk, d);
        applied++;
      }
      return json({ applied, ...(refused ? { refused } : {}) });
    }
    return json({ error: "Not found" }, 404);
  }

  // A YouTube video's title and channel, so a request can be approved by name instead of as a bare address.
  if (path === "/api/youtube-info" && method === "GET") {
    const id = youtubeVideoId(url.searchParams.get("url") || "");
    if (!id) return json({ error: "That is not a YouTube video link" }, 400);
    try {
      const r = await fetch("https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + id), { signal: AbortSignal.timeout(6000) });
      if (!r.ok) return json({ videoId: id, error: "YouTube gave no details for it (private, removed or not shareable)" });
      const j = await r.json();
      return json({ videoId: id, title: String(j.title || "").slice(0, 120), author: String(j.author_name || "").slice(0, 80), handle: youtubeChannelHandle(String(j.author_url || "")) });
    } catch {
      return json({ videoId: id, error: "Could not reach YouTube just now" });
    }
  }

  // ---- notifications on a parent's own phone (any parent login) ----
  if (path === "/api/push/key" && method === "GET") return json({ publicKey: (await vapidKeys(env)).publicKey });
  if ((path === "/api/push/subscribe" || path === "/api/push/unsubscribe") && method === "POST") {
    // Alerts cover every phone on this dashboard, so only the administrator (and their other parents) can sign up.
    if (session.role !== "admin") return json({ error: "Administrator only" }, 403);
    const b = await request.json().catch(() => ({}));
    const endpoint = b && b.endpoint;
    if (!validPushEndpoint(endpoint)) return json({ error: "This browser's notification address was not recognised." }, 400);
    const a = await getAlerts(env);
    const others = (a.push || []).filter((x) => x.endpoint !== endpoint);
    a.pushOrigin = url.origin; // the push services want a real contact: this dashboard's own address
    a.push = path.endsWith("/subscribe") ? [...others, { endpoint, at: Date.now(), who: session.helper ? String(session.helperName || "Parent") : "Administrator", ...(session.helper ? { login: session.helper } : {}) }].slice(-20) : others;
    await putJSON(env, ALERTS_KEY, a);
    return json({ ok: true, pushCount: a.push.length });
  }

  // ---- admin-only security pages: change history, two-step login, alerts ----
  if (path === "/api/audit" || path.startsWith("/api/2fa") || path.startsWith("/api/alerts")) {
    if (!isAdmin(session)) return json({ error: "Administrator only" }, 403);
    if (path === "/api/audit" && method === "GET") return json({ entries: await auditList(env) });
    if (path === "/api/2fa" && method === "GET") return json({ enabled: !!(await getJSON(env, "admin:totp", null)) });
    if (path === "/api/2fa/start" && method === "POST") {
      if (await getJSON(env, "admin:totp", null)) return json({ error: "Two-step login is already on. Turn it off first to set it up again." }, 409);
      const secret = newTotpSecret();
      await putJSON(env, "admin:totp:pending", { secret, at: Date.now() }, { expirationTtl: 15 * 60 });
      return json({ secret, uri: totpUri(secret, "Administrator", "LockGuard") });
    }
    if (path === "/api/2fa/enable" && method === "POST") {
      const b = await request.json().catch(() => ({}));
      const pending = await getJSON(env, "admin:totp:pending", null);
      if (!pending) return json({ error: "That set-up expired. Start again." }, 400);
      const step = await totpVerify(pending.secret, b.code, 0);
      if (!step) return json({ error: "That code is not right. Check the code in your authenticator app and try again." }, 400);
      await putJSON(env, "admin:totp", { secret: pending.secret, step, at: Date.now() });
      await env.STATE.delete("admin:totp:pending");
      return json({ ok: true });
    }
    if (path === "/api/2fa/disable" && method === "POST") {
      const b = await request.json().catch(() => ({}));
      const cur = await getJSON(env, "admin:totp", null);
      if (!cur) return json({ ok: true });
      const step = await totpVerify(cur.secret, b.code, cur.step || 0);
      if (!step) return json({ error: "That code is not right." }, 400);
      await env.STATE.delete("admin:totp");
      return json({ ok: true });
    }
    if (path === "/api/alerts" && method === "GET") return json(publicAlerts(await getAlerts(env)));
    if (path === "/api/alerts" && method === "PUT") {
      const b = await request.json().catch(() => ({}));
      let next;
      try {
        next = mergeAlerts(await getAlerts(env), b || {});
      } catch (e) {
        return json({ error: e.message }, 400);
      }
      await putJSON(env, ALERTS_KEY, next);
      return json(publicAlerts(next));
    }
    if (path === "/api/alerts/test" && method === "POST") {
      const r = await sendAlert(env, "LockGuard test alert", "If you can read this, alerts are working.", undefined, { urgent: true });
      return r.ok ? json({ ok: true }) : json({ error: r.error }, 400);
    }
    return json({ error: "Not found" }, 404);
  }

  // Downloads straight from the dashboard: the phone app, the Windows phone-setup installer, LockGuard for Windows.
  // Raspberry Pi only: the newest copy is fetched from GitHub and passed through as it arrives (pi/server.mjs streams it,
  // nothing is stored). Cloudflare never carries these files (its free plan has a traffic limit).
  const dlMatch = /^\/api\/downloads\/(phone-app|phone-setup|windows-setup|lockguard-windows)$/.exec(path);
  if (dlMatch && method === "GET") {
    if (env.RUNTIME !== "pi") return json({ error: "Downloads come from the Raspberry Pi dashboard (Cloudflare's free plan has a traffic limit)." }, 409);
    const repo = env.GITHUB_REPO || DEFAULT_REPO;
    const base = `https://github.com/${repo}/releases/download/latest`;
    let src, name, type = "application/octet-stream";
    if (dlMatch[1] === "phone-app") {
      const v = await latestAgent(env);
      src = `${base}/mdm-agent.apk`;
      name = `LockGuard-phone${v ? "-" + v.versionCode : ""}.apk`;
      type = "application/vnd.android.package-archive";
    } else if (dlMatch[1] === "phone-setup") {
      src = `${base}/mdm-otg-setup.apk`;
      name = "LockGuard-setup-another-phone.apk";
      type = "application/vnd.android.package-archive";
    } else if (dlMatch[1] === "windows-setup") {
      src = `${base}/FamilyMdmSetup.exe`;
      name = "FamilyMdmSetup.exe";
    } else {
      const lg = await latestLockguard(env);
      if (!lg) return json({ error: "No LockGuard for Windows is published yet." }, 404);
      src = lg.url;
      name = `LockGuard-Setup-${lg.build}.exe`;
    }
    let up;
    try {
      up = await fetch(src, { redirect: "follow" });
    } catch (e) {
      return json({ error: "The Pi could not reach GitHub: " + String(e && e.message || e) }, 502);
    }
    if (!up.ok || !up.body) return json({ error: `GitHub did not give the file (HTTP ${up.status}). Try again in a minute.` }, 502);
    const headers = { "content-type": type, "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store", "x-pi-stream": "1" };
    const len = up.headers.get("content-length");
    if (len && !up.headers.get("content-encoding")) headers["content-length"] = len; // lets the browser show how far along it is
    return new Response(up.body, { headers });
  }
  // How big an app the Pi can take right now (its free space), so the dashboard can say so before uploading.
  if (path === "/api/apk/room" && method === "GET") {
    if (!isAdmin(session)) return json({ error: "Admin only" }, 403);
    return json({ free: env.PI_APKS && env.PI_APKS.room ? env.PI_APKS.room() : null });
  }
  if (path === "/api/apk" && method === "PUT") {
    // The shared app store is the administrator's: a client must not be able to fill it (it counts against the plan's storage) or put files in it.
    if (!isAdmin(session)) return json({ error: "Admin only" }, 403);
    const name = String(url.searchParams.get("name") || "app.apk").replace(/[^\w. -]/g, "").slice(0, 60);
    // Uploading is the Pi's job: it takes a whole app (up to 300 MB), which it has already written to its SD card and checked
    // (pi/server.mjs). Here it is only kept under an id, for a week. Cloudflare's free plan has no room for apps.
    if (env.RUNTIME === "pi" && env.PI_APKS) {
      const id = randomHex(6);
      const size = Number(request.headers.get("x-pi-apk-size")) || 0;
      if (!env.PI_APKS.keep(request.headers.get("x-pi-apk-file"), id)) return json({ error: "The upload did not arrive. Try again." }, 400);
      await env.STATE.put(`apk:${id}`, "pi-file", { expirationTtl: 7 * 86400, metadata: { name, size, pi: 1 } });
      return json({ id, name, size });
    }
    if (env.RUNTIME !== "pi" && serversFor(env)) {
      return json({ error: "Uploading an app works on the Raspberry Pi dashboard only. Open the Pi's dashboard, or use Install from link." }, 400);
    }
    // A single-server setup (no Pi): raw APK bytes kept in storage for a week, fetched once by the phone.
    const buf = await request.arrayBuffer();
    const head = new Uint8Array(buf.slice(0, 2));
    if (buf.byteLength < 1000 || buf.byteLength > MAX_APK_BYTES) {
      return json({ error: `APK must be between 1 KB and ${MAX_APK_BYTES / 1048576} MB` }, 400);
    }
    if (head[0] !== 0x50 || head[1] !== 0x4b) return json({ error: "That does not look like an APK file" }, 400);
    const id = randomHex(6);
    await env.STATE.put(`apk:${id}`, buf, { expirationTtl: 7 * 86400, metadata: { name, size: buf.byteLength } });
    return json({ id, name, size: buf.byteLength });
  }
  if (path === "/api/latest-agent" && method === "GET") return json({ latest: await latestAgent(env) });

  // Custom app icons (shown on the dashboard) and the logo (shown on the phones).
  // One daily limit for several phones (see time-shares.js): the whole list of this account at once.
  if (path === "/api/time-shares" && method === "PUT") {
    const lim = limitsOf(session), b = await request.json().catch(() => null);
    if (lim && !lim.has("time")) return json({ error: "This account may not change screen time." }, 403);
    if (!b || !Array.isArray(b.list)) return json({ error: "Bad list" }, 400);
    const owner = session.role === "admin" ? "admin" : session.id, seen = new Set((await listDevices(env)).filter((d) => canSee(session, d.ownerId, d.id)).map((d) => d.id));
    const others = (await getJSON(env, "timeShares", [])).filter((s) => s.owner !== owner), taken = new Set(others.flatMap((s) => s.phones));
    if (b.list.some((s) => ((s && s.phones) || []).some((p) => taken.has(p)))) return json({ error: "One of these phones already shares its time in another account." }, 409);
    const list = normalizeShares(b.list, owner, (p) => seen.has(p));
    await putJSON(env, "timeShares", [...others, ...list]);
    sharesKept.at = 0;
    for (const s of list) sharesRunOut.delete(s.id);
    return json({ ok: true, shares: list });
  }
  // The Google account every newly set up phone gets for reset protection. Kept here, never in the code: the code is public.
  if (path === "/api/reset-account") {
    if (!isAdmin(session)) return json({ error: "Administrator only" }, 403);
    if (method === "GET") return json({ accounts: await getJSON(env, "resetAccounts", []) });
    if (method === "PUT") {
      const b = await request.json().catch(() => null), given = b && Array.isArray(b.accounts) ? b.accounts : null, accounts = normalizeFrpAccounts(given);
      if (!given || accounts.length !== given.length) return json({ error: "That is not a Google account ID. It is a number of about 21 digits." }, 400);
      await putJSON(env, "resetAccounts", accounts);
      return json({ ok: true, accounts });
    }
  }
  // The picture that goes with a phone's name: kept apart from the phone, so the list of phones stays small.
  const facePic = /^\/api\/devices\/([0-9a-f]+)\/photo$/.exec(path);
  if (facePic) {
    const key = `device:${facePic[1]}`, pkey = `devphoto:${facePic[1]}`, d = await getJSON(env, key, null);
    if (!d || !canSee(session, d.ownerId, d.id)) return json({ error: "Unknown device" }, 404);
    if (method === "GET") {
      const b64 = await env.STATE.get(pkey);
      return b64 ? new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" } }) : new Response(null, { status: 404 });
    }
    if (method === "DELETE") {
      await env.STATE.delete(pkey);
      d.look = { color: (d.look || {}).color || "" };
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (method !== "PUT") return json({ error: "Method not allowed" }, 405);
    const buf = await request.arrayBuffer(), top = new Uint8Array(buf.slice(0, 3));
    if (buf.byteLength < 50 || buf.byteLength > 60000 || top[0] !== 0xff || top[1] !== 0xd8 || top[2] !== 0xff) return json({ error: "Use a small JPEG picture" }, 400);
    await env.STATE.put(pkey, toBase64(buf));
    d.look = { ...(d.look || {}), photo: Date.now() };
    await putJSON(env, key, d);
    return json({ ok: true });
  }
  const iconPut = /^\/api\/icon\/([A-Za-z0-9_.]{1,200})$/.exec(path);
  if (iconPut && (method === "PUT" || method === "DELETE")) {
    // App icons are shared by every device and every person (the dashboard and the phones' home screens): only the administrator may change them.
    if (!isAdmin(session)) return json({ error: "Admin only" }, 403);
    if (method === "DELETE") {
      await env.STATE.delete(`iconc:${iconPut[1]}`);
      await setIconRev(env, iconPut[1], null);
      return json({ ok: true });
    }
    const buf = await request.arrayBuffer();
    if (buf.byteLength < 50 || buf.byteLength > MAX_IMAGE_BYTES || !isPng(buf)) return json({ error: "Use a PNG image under 200 KB" }, 400);
    await env.STATE.put(`iconc:${iconPut[1]}`, toBase64(buf));
    await setIconRev(env, iconPut[1], Date.now());
    return json({ ok: true });
  }
  if (path === "/api/logo") {
    if (method === "GET") {
      const b64 = await env.STATE.get("logo");
      return b64 ? imageResponse(b64) : new Response(null, { status: 404 });
    }
    if (method === "DELETE") {
      if (!isAdmin(session)) return json({ error: "Admin only" }, 403);
      await env.STATE.delete("logo");
      await env.STATE.delete("logoRev");
      logoRevCache = 0;
      logoRevCacheAt = Date.now();
      return json({ ok: true });
    }
    if (method === "PUT") {
      if (!isAdmin(session)) return json({ error: "Admin only" }, 403);
      const buf = await request.arrayBuffer();
      if (buf.byteLength < 50 || buf.byteLength > MAX_IMAGE_BYTES || !isPng(buf)) return json({ error: "Use a PNG image under 200 KB" }, 400);
      await env.STATE.put("logo", toBase64(buf));
      const rev = Date.now();
      await env.STATE.put("logoRev", String(rev));
      logoRevCache = rev;
      logoRevCacheAt = Date.now();
      return json({ ok: true });
    }
  }
  const body = method === "GET" || method === "DELETE" ? null : await request.json().catch(() => ({}));

  const signupAdmin = await handleSignupAdmin(path, method, body, env, session, { json, getJSON, putJSON, auditAdd, invalidateClients: invalidateListCache, isMainAdmin: (x) => isAdmin(x) && !x.helper });
  if (signupAdmin) return signupAdmin;
  if (path === "/api/clients" && method === "GET") {
    if (!isAdmin(session)) return json({ error: "Admin only" }, 403);
    return json((await listClients(env)).map(publicClient));
  }
  if (path === "/api/clients" && method === "POST") {
    if (!isAdmin(session)) return json({ error: "Admin only" }, 403);
    const loginName = String(body.loginName || "").trim().toLowerCase();
    const name = String(body.name || loginName).slice(0, 80);
    const password = String(body.password || "");
    if (!LOGIN_NAME_RE.test(loginName)) return json({ error: "Login name must be 3-32 lowercase letters, numbers, - or _, starting with a letter or number" }, 400);
    if (password.length < 6) return json({ error: "Password must be at least 6 characters" }, 400);
    if ((await getJSON(env, `client:${loginName}`, null)) || (await getJSON(env, `helper:${loginName}`, null))) return json({ error: "That login name is already taken" }, 400);
    const rec = { id: loginName, name, createdAt: Date.now(), ...(await hashClientPassword(password)) };
    await putJSON(env, `client:${loginName}`, rec);
    return json(publicClient(rec));
  }
  const clientPerms = /^\/api\/clients\/([a-z0-9_-]{3,32})\/perms$/.exec(path);
  if (clientPerms && method === "PUT") {
    // Only the main administrator decides what a client may do (never a client, never another parent's login).
    if (!isAdmin(session) || session.helper) return json({ error: "Only the main administrator can do this." }, 403);
    const c = await getJSON(env, `client:${clientPerms[1]}`, null);
    if (!c) return json({ error: "Not found" }, 404);
    c.perms = normalizePerms(body.perms);
    await putJSON(env, `client:${clientPerms[1]}`, c);
    invalidateListCache(`client:${clientPerms[1]}`);
    await auditAdd(env, { who: "Administrator", text: `Changed what ${c.name} may control: ${c.perms.length ? c.perms.join(", ") : "nothing"}` });
    return json(publicClient(c));
  }
  const clientMatch = /^\/api\/clients\/([a-z0-9_-]{3,32})$/.exec(path);
  if (clientMatch && method === "DELETE") {
    if (!isAdmin(session)) return json({ error: "Admin only" }, 403);
    // Devices this client owned aren't deleted or reassigned -- they just become invisible to
    // every client (their ownerId now points at an account that can't log in any more) until the
    // admin, who can always see everything, hands them to a new or recreated client account.
    await env.STATE.delete(`client:${clientMatch[1]}`);
    invalidateListCache(`client:${clientMatch[1]}`);
    return json({ ok: true });
  }
  if (path === "/api/state" && method === "GET") {
    return json({
      restrictions: RESTRICTIONS,
      appGroups: APP_GROUPS,
        appKinds: KINDS,
        siteKinds: SITE_KINDS,
        videoKinds: VIDEO_KINDS.map((k) => [k[0], k[1]]),
        plans: PLANS.map((p) => ({ id: p.id, name: p.name, text: p.text })),
      messageWordGroups: Object.fromEntries(Object.entries(MESSAGE_WORD_GROUPS).map(([k, v]) => [k, { label: v.label, words: v.words }])),
      userMenu: USER_MENU,
      origin: url.origin,
      masterIterations: MASTER_ITERATIONS,
      permGroups: PERM_GROUPS,
      // Which server is showing this page (the Raspberry Pi, or Cloudflare), for the badge at the top of the dashboard.
      server: await serverInfo(env),
      shares: session.phoneDevice || session.answerOnly ? [] : (await getJSON(env, "timeShares", [])).filter((s) => s.owner === (session.role === "admin" ? "admin" : session.id)),
      // The assistant is on the Raspberry Pi and in the phone app's own copy only, never on Cloudflare (the parent's choice).
      assistant: env.RUNTIME === "pi" || env.RUNTIME === "phone",
      // How fast a phone picks up a change, so the dashboard can say so truthfully: on the Raspberry Pi a waiting phone is woken at once.
      polling: {
        instant: env.RUNTIME === "pi",
        idle: secondsFrom(env.POLL_SECONDS, POLL_SECONDS),
        open: secondsFrom(env.FAST_POLL_SECONDS, FAST_POLL_SECONDS),
        burst: secondsFrom(env.BURST_POLL_SECONDS, BURST_POLL_SECONDS),
      },
      session: {
        ...(session.role === "admin" ? { role: "admin" } : { role: "client", id: session.id, name: session.name, perms: session.perms || [] }),
        ...(session.helper ? { helper: session.helperName, viewOnly: !!session.viewOnly, ...(session.answerOnly ? { answerOnly: true } : {}) } : {}),
        ...(session.phoneDevice ? { phone: session.phoneDevice } : {}), // the page is the phone app's own screen: just this phone
      },
    });
  }
  const devConfig = /^\/api\/devices\/([0-9a-f]+)\/(config|config-history|plan|master|unlock-code|clone-from|owner|name|look|away|assistant|system-apps)$/.exec(path);
  if (devConfig) {
    const d = await getJSON(env, `device:${devConfig[1]}`, null);
    if (!d || !canSee(session, d.ownerId, d.id)) return json({ error: "Unknown device" }, 404);
    const key = `device:${devConfig[1]}`;
    // The phone's own parts without an icon, as it last listed them: the app search shows them too. Not in the list of phones: it is long.
    if (devConfig[2] === "system-apps") return method === "GET" ? json(await getJSON(env, `systemApps:${devConfig[1]}`, { at: 0, list: [] })) : json({ error: "Method not allowed" }, 405);
    // The assistant's memory for this phone: what was asked and what it did (the last 120 lines), so it can
    // answer "what did I want for WhatsApp?" another day. Kept apart from the settings: never sent to the phone.
    if (devConfig[2] === "assistant") {
      const akey = `assistant:${devConfig[1]}`;
      if (method === "GET") return json({ log: await getJSON(env, akey, []) });
      if (method !== "PUT") return json({ error: "Method not allowed" }, 405);
      const log = (Array.isArray(body.log) ? body.log : []).slice(-120)
        .filter((x) => x && typeof x.text === "string" && x.text.trim())
        .map((x) => ({ at: Number.isFinite(Number(x.at)) ? Math.floor(Number(x.at)) : Date.now(), me: x.me === true, text: String(x.text).slice(0, 600) }));
      await putJSON(env, akey, log);
      return json({ ok: true });
    }
    // A name you give a phone ("Dovid's phone"), so you can tell whose it is. Shown everywhere the phone's name is.
    if (devConfig[2] === "name") {
      if (method !== "PUT") return json({ error: "Method not allowed" }, 405);
      const nm = String(body.name || "").trim().slice(0, 60);
      if (!nm) return json({ error: "Name can't be empty" }, 400);
      d.name = nm;
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    // The color that goes with the name.
    if (devConfig[2] === "look" && method === "PUT") {
      const color = String((body && body.color) || "");
      if (color && !/^#[0-9a-f]{6}$/i.test(color)) return json({ error: "Unknown color" }, 400);
      d.look = { ...(d.look || {}), color };
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    // An old phone put away: off the front page and the Requests page until the moment it checks in again.
    if (devConfig[2] === "away" && method === "PUT") {
      if (body && body.on) d.away = Math.max(Date.now(), d.lastSeen || 0);
      else delete d.away;
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (devConfig[2] === "owner" && method === "PUT") {
      // Admin-only reassignment: hand an existing (or ownerless) device to a client account, or
      // take it back to admin-only. Separate from enrollment-time ownership (see /agent/enroll) --
      // this is for a device that's already here and needs to move, same as a deleted client's
      // devices sitting there until someone gives them to a new or recreated account.
      if (!isAdmin(session)) return json({ error: "Admin only" }, 403);
      const ownerId = body.ownerId == null ? null : String(body.ownerId);
      if (ownerId !== null) {
        const client = await getJSON(env, `client:${ownerId}`, null);
        if (!client) return json({ error: "Unknown client" }, 404);
      }
      d.ownerId = ownerId;
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    // Settings history: how every setting stood before each of the last changes, to go back to. Kept on this server only.
    if (devConfig[2] === "config-history") {
      const hist = await getJSON(env, `cfghist:${devConfig[1]}`, []);
      if (method === "GET") return json({ history: hist.map((x) => ({ at: x.at, who: x.who, changes: x.changes })) });
      if (method !== "PUT") return json({ error: "Method not allowed" }, 405);
      const entry = hist.find((x) => x.at === Number(body.at));
      if (!entry) return json({ error: "That point is no longer kept." }, 404);
      await markAdminActive(env);
      const { cfg: before } = await configOf(env, d);
      // Two things are of the moment, not settings to return to: a pause that has since ended stays ended.
      const next = normalizeConfig({ ...entry.cfg, pauseUntil: before.pauseUntil, restrictionsOffUntil: before.restrictionsOffUntil, restrictionsOffSince: before.restrictionsOffSince });
      const lim = limitsOf(session);
      if (lim) {
        const denied = deniedConfigKeys(before, next, lim);
        if (denied.length) return json({ error: `This account may not change: ${describeDenied(denied)}.`, denied }, 403);
      }
      const changes = summarizeConfigChange(before, next);
      await keepConfigHistory(env, devConfig[1], session, before, ["Went back to the settings of an earlier time", ...changes]);
      d.config = next;
      stampConfig(env, d, true);
      d.pushLog = [...(d.pushLog || []), { at: Date.now(), changes: ["Went back to earlier settings", ...changes] }].slice(-30);
      await putJSON(env, key, d);
      return json({ ok: true, changes });
    }
    // A plan (plans.js). {id, kinds, apps, sites, look, reset, dry: true}: what it would do, nothing changes. Without dry it is put on the phone.
    // {undo: "app:com.game"}: one change of the parent goes back to the plan. {stop: true}: no plan any more, every setting stays as it is.
    if (devConfig[2] === "plan" && method === "POST") {
      const { cfg: before } = await configOf(env, d);
      if (body.dry === true) {
        const seen = planPreview(before, phoneApps(d), body, rulesOpts(d));
        return seen ? json(seen) : json({ error: "Unknown plan" }, 400);
      }
      await markAdminActive(env);
      const next = body.stop === true ? normalizeConfig({ ...before, phonePlan: null }) : body.undo ? planUndo(before, phoneApps(d), body.undo) : applyPlan(before, phoneApps(d), body);
      if (!next) return json({ error: "Unknown plan" }, 400);
      const lim = limitsOf(session);
      if (lim) {
        const denied = deniedConfigKeys(before, next, lim);
        if (denied.length) return json({ error: `This account may not change: ${describeDenied(denied)}.`, denied }, 403);
      }
      settleAppRequests(d, before, next, Date.now());
      if (next.approveNew && !before.approveNew) d.known = (d.packages || []).map((p) => p.p);
      const changes = summarizeConfigChange(before, next);
      const title = body.stop === true ? "Stopped using a plan" : body.undo === "all" ? "Back to the plan as it was" : body.undo ? "Back to the plan: one change" : "Plan: " + PLANS.find((p) => p.id === next.phonePlan.id).name;
      await keepConfigHistory(env, devConfig[1], session, before, [title, ...changes]);
      d.config = next;
      stampConfig(env, d, true);
      d.pushLog = [...(d.pushLog || []), { at: Date.now(), changes: [title, ...changes] }].slice(-30);
      await putJSON(env, key, d);
      return json({ ok: true, plan: planInfo(next, phoneApps({ ...d, config: next })) });
    }
    if (devConfig[2] === "config" && method === "PUT") {
      await markAdminActive(env); // phones check in every 30 s for a while
      const { cfg: before } = await configOf(env, d);
      // Only what was changed on the dashboard's page, applied on top of the newest settings (see applyMergePatch).
      let next = rememberBack(before, normalizeConfig(body && body.__mergePatch && typeof body.__mergePatch === "object" ? applyMergePatch(before, body.__mergePatch) : body));
      openInPause(before, next);
      const lim = limitsOf(session);
      if (lim) {
        const denied = deniedConfigKeys(before, next, lim);
        if (denied.length) return json({ error: `This account may not change: ${describeDenied(denied)}.`, denied }, 403);
      }
      // Two time rules that contradict each other are not saved; one that was there before does not stop other changes.
      const old = new Set(timeConflicts(before).map((x) => x.id)), clash = timeConflicts(next).filter((x) => !old.has(x.id)).concat(clashes(before, next));
      if (clash.length) {
        const nameOf = (text) => text.replace(/^[A-Za-z0-9_]+(\.[A-Za-z0-9_]+)+/, (p) => ((d.packages || []).find((x) => x.p === p) || {}).l || p);
        return json({ error: "Not saved. " + clash.slice(0, 3).map((x) => nameOf(x.text)).join(" "), conflict: true }, 409);
      }
      // What this change needs, or what it now works against, changes along with it (fits.js): never a switch that is on and does nothing.
      let { patch: along, also } = settle(before, next);
      if (also.length) {
        const both = normalizeConfig(applyMergePatch(next, along));
        if (lim && deniedConfigKeys(next, both, lim).length) { along = {}; also = []; } // not theirs to change: the page says what is missing
        else next = both;
      }
      settleAppRequests(d, before, next, Date.now());
      if (next.approveNew && !before.approveNew) d.known = (d.packages || []).map((p) => p.p); // everything installed now counts as already approved
      d.config = next;
      stampConfig(env, d, true);
      const changes = summarizeConfigChange(before, next);
      if (changes.length) {
        d.pushLog = [...(d.pushLog || []), { at: Date.now(), changes }].slice(-30);
        await keepConfigHistory(env, devConfig[1], session, before, changes);
      }
      await putJSON(env, key, d);
      // Echoed back so the dashboard can tell whether every pasted line actually survived
      // normalization -- a hostname-looking regex silently drops anything that doesn't match
      // (a stray "*", a "https://" prefix, AdBlock-style "||...^" syntax), with no error, which
      // looked exactly like a save doing nothing at all when an entire pasted list was rejected.
      return json({ ok: true, changes, also, patch: along, misfits: misfits(next, fitsOf(d, buildAgentPolicy(next, (d.packages || []).map((p) => p.p), rulesOpts(d)))), dnsBlocklist: next.dnsBlocklist, dnsAllowlist: next.dnsAllowlist });
    }
    if (devConfig[2] === "master" && method === "PUT") {
      // The browser derives the hash (PBKDF2), so the code itself never reaches the server.
      if (!/^[0-9a-f]{32}$/.test(body.salt || "") || !/^[0-9a-f]{64}$/.test(body.hash || "")) return json({ error: "Invalid master code data" }, 400);
      d.master = { salt: body.salt, hash: body.hash, iterations: MASTER_ITERATIONS };
      // Kept so the dashboard can show it (asked for by the parent). Only the dashboard sees it; the phone still gets just the hash.
      d.masterCode = shownCode(body.code);
      // Newer than whatever the phone itself might have set, same reasoning as every other
      // phone-settable value below: the most recent change, from either side, wins.
      d.masterRev = Date.now();
      const also = await openCodeDoor(env, d, session, { phoneDashboard: true }, "The Parent tab is on the phone now: that is where you type it.", "The Parent tab is off on this phone, so there is nowhere to type it yet. Your login can’t switch that on.");
      await putJSON(env, key, d);
      return json({ ok: true, also });
    }
    if (devConfig[2] === "unlock-code" && method === "PUT") {
      // The user's code (not the administrator's): opens only what the parent allows (Settings: unlockCodeRules). Hashed in the browser too.
      if (!/^[0-9a-f]{32}$/.test(body.salt || "") || !/^[0-9a-f]{64}$/.test(body.hash || "")) return json({ error: "Invalid code data" }, 400);
      d.unlockCode = { salt: body.salt, hash: body.hash, iterations: MASTER_ITERATIONS };
      d.unlockCodeShown = shownCode(body.code);
      const also = await openCodeDoor(env, d, session, { userMenu: { codes: true } }, "The “I have a code” buttons are on the phone now.", "The “I have a code” buttons are off on this phone. Your login can’t switch them on.");
      await putJSON(env, key, d);
      return json({ ok: true, also });
    }
    if (devConfig[2] === "unlock-code" && method === "DELETE") {
      d.unlockCode = null;
      d.unlockCodeShown = null;
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (devConfig[2] === "master" && method === "DELETE") {
      d.master = null;
      d.masterCode = null;
      d.masterRev = Date.now();
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (devConfig[2] === "clone-from" && method === "POST") {
      const src = body.browser
        ? await getJSON(env, `browserDevice:${body.sourceId}`, null)
        : await getJSON(env, `device:${body.sourceId}`, null);
      if (!src || !canSee(session, src.ownerId, src.id)) return json({ error: "Unknown source" }, 404);
      const { cfg: srcCfg } = await configOf(env, src);
      const { cfg: had } = await configOf(env, d);
      let give = body.browser ? { sites: srcCfg.sites } : srcCfg;
      // Only the chosen parts: everything else on this phone stays. What runs right now (a mode, a pause) is never copied.
      const parts = Array.isArray(body.parts) ? body.parts.filter((p) => ALL_PERMS.includes(p)) : null;
      if (parts && !body.browser) {
        if (!parts.length) return json({ error: "Choose at least one part to copy." }, 400);
        give = { ...had };
        for (const [k, g] of Object.entries(KEY_GROUPS)) if (k in srcCfg && (Array.isArray(g) ? g : [g]).some((x) => parts.includes(x))) give[k] = srcCfg[k];
        for (const k of ["modeNow", "pauseUntil", "internetOffUntil", "restrictionsOffUntil", "restrictionsOffSince", "frpAccounts"]) give[k] = had[k];
      }
      const nextCfg = normalizeConfig(give);
      const lim = limitsOf(session);
      if (lim) {
        const { cfg: cur } = await configOf(env, d);
        const denied = deniedConfigKeys(cur, nextCfg, lim);
        if (denied.length) return json({ error: `This account may not change: ${describeDenied(denied)}.`, denied }, 403);
      }
      const copied = summarizeConfigChange(had, nextCfg);
      if (copied.length) {
        await keepConfigHistory(env, devConfig[1], session, had, ["Settings copied from " + src.name, ...copied]);
        d.pushLog = [...(d.pushLog || []), { at: Date.now(), changes: ["Settings copied from " + src.name, ...copied] }].slice(-30);
      }
      d.config = nextCfg;
      stampConfig(env, d, true);
      await putJSON(env, key, d);
      return json({ ok: true, changes: copied });
    }
  }
  const brConfig = /^\/api\/browsers\/([0-9a-f]+)\/(config|clone-from|owner)$/.exec(path);
  if (brConfig) {
    const key = `browserDevice:${brConfig[1]}`;
    const d = await getJSON(env, key, null);
    if (!d || !canSee(session, d.ownerId, d.id)) return json({ error: "Unknown browser" }, 404);
    if (brConfig[2] === "owner" && method === "PUT") {
      if (!isAdmin(session)) return json({ error: "Admin only" }, 403);
      const ownerId = body.ownerId == null ? null : String(body.ownerId);
      if (ownerId !== null) {
        const client = await getJSON(env, `client:${ownerId}`, null);
        if (!client) return json({ error: "Unknown client" }, 404);
      }
      d.ownerId = ownerId;
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (brConfig[2] === "config" && method === "PUT") {
      // An omitted browserFilter becomes "off" (allowlist-only), the stricter setting, so a stale
      // dashboard tab can never accidentally open the web.
      const bsrc = body && body.__mergePatch && typeof body.__mergePatch === "object" ? applyMergePatch(normalizeConfig(d.config || {}), body.__mergePatch) : body; // only what was changed (see applyMergePatch)
      const nextB = normalizeConfig({ sites: bsrc.sites, restrictBrowsing: bsrc.restrictBrowsing, browserFilter: bsrc.browserFilter, youtubeMode: bsrc.youtubeMode, blockImages: bsrc.blockImages, blockedWords: bsrc.blockedWords, blockImageSearch: bsrc.blockImageSearch,
        pictureGuard: bsrc.pictureGuard, pictureRemove: bsrc.pictureRemove, pictureChipOff: bsrc.pictureChipOff, coverWhole: bsrc.coverWhole, openWeb: bsrc.openWeb, safeSearchOff: bsrc.safeSearchOff, adultListOff: bsrc.adultListOff, searchOff: bsrc.searchOff, browserLook: bsrc.browserLook, noPictureSites: bsrc.noPictureSites, skinWho: bsrc.skinWho, blockAds: bsrc.blockAds, youtubeOffMessage: bsrc.youtubeOffMessage, adsCoveredSites: bsrc.adsCoveredSites, adsAutoCoverOff: bsrc.adsAutoCoverOff, youtubeSearchOff: bsrc.youtubeSearchOff, youtubeSearchPictures: bsrc.youtubeSearchPictures, youtubeSignIn: bsrc.youtubeSignIn });
      const limB = limitsOf(session);
      if (limB) {
        const denied = deniedConfigKeys(normalizeConfig(d.config || {}), nextB, limB);
        if (denied.length) return json({ error: `This account may not change: ${describeDenied(denied)}.`, denied }, 403);
      }
      d.config = nextB;
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (brConfig[2] === "clone-from" && method === "POST") {
      const src = body.browser
        ? await getJSON(env, `browserDevice:${body.sourceId}`, null)
        : await getJSON(env, `device:${body.sourceId}`, null);
      if (!src || !canSee(session, src.ownerId, src.id)) return json({ error: "Unknown source" }, 404);
      const { cfg: srcCfg } = await configOf(env, src);
      const nextC = normalizeConfig({ sites: srcCfg.sites });
      const limC = limitsOf(session);
      if (limC) {
        const denied = deniedConfigKeys(normalizeConfig(d.config || {}), nextC, limC);
        if (denied.length) return json({ error: `This account may not change: ${describeDenied(denied)}.`, denied }, 403);
      }
      d.config = nextC;
      await putJSON(env, key, d);
      return json({ ok: true });
    }
  }
  if (path === "/api/codes" && method === "POST") {
    if (!CODE_TYPES.has(body.type)) return json({ error: "Unknown code type" }, 400);
    const limK = limitsOf(session);
    if (limK && !codeAllowed(body.type, limK)) return json({ error: "This account may not make that kind of code." }, 403);
    const code = randomHex(4).toUpperCase();
    const value = { created: Date.now() };
    let also = "";
    if (body.type === "freebrowse" || body.type === "playstore") {
      const minutes = Number.isInteger(body.minutes) ? Math.min(Math.max(body.minutes, 5), MAX_FREEBROWSE_MINUTES) : 60;
      value.minutes = minutes;
    }
    // Generated from inside one device's own page: only that device can redeem it, so handing the
    // code to a different device (or a sibling's phone) does nothing. Enroll codes can't work this
    // way -- a device has no identity yet before it enrolls -- so those stay usable by whoever is first.
    if ((["install", "freebrowse", "playstore"].includes(body.type) || (body.type === "enroll" && body.reconnect === true)) && /^[0-9a-f]{1,32}$/.test(body.deviceId || "")) {
      const owner = await getJSON(env, `device:${body.deviceId}`, null);
      if (!owner || !canSee(session, owner.ownerId, owner.id)) return json({ error: "Unknown device" }, 404);
      value.deviceId = body.deviceId;
      if (body.type !== "enroll") {
        also = await openCodeDoor(env, owner, session, { userMenu: { codes: true } }, "The “I have a code” buttons were off on the phone. They are on now.", "The “I have a code” buttons are off on this phone, so it can’t be typed yet. Your login can’t switch them on.");
        if (also) await putJSON(env, `device:${owner.id}`, owner);
      }
    }
    // Stamped onto an enroll/browser code so the device it creates is this client's from the
    // moment it exists -- see /agent/enroll and /browser/enroll. Admin-generated codes stay
    // ownerless, same as every device enrolled before client accounts existed.
    if (isClient(session)) value.ownerId = session.id;
    await putJSON(env, `code:${body.type}:${code}`, value, { expirationTtl: 3600 });
    const reply = { code, type: body.type, server: url.origin, expiresInSeconds: 3600, minutes: value.minutes, also };
    if (body.type === "enroll") {
      const latest = await latestAgent(env);
      // The "enroll" build (fewer permissions -- see android/app/build.gradle) is what a brand-new
      // phone should install; it self-updates to the full build right after becoming device owner.
      // Fall back to the full build if an enroll checksum isn't published yet (e.g. right after this
      // feature first ships, before a build has run), so enrollment never just breaks.
      if (latest && latest.enrollSha256) {
        reply.apkUrl = latest.enrollApkUrl;
        reply.sha256 = latest.enrollSha256;
      } else if (latest && latest.sha256) {
        reply.apkUrl = latest.apkUrl;
        reply.sha256 = latest.sha256;
      }
    }
    return json(reply);
  }
  const iconMatch = /^\/api\/icon\/([A-Za-z0-9_.]+)$/.exec(path);
  if (iconMatch && method === "GET") {
    const b64 = (await env.STATE.get(`iconc:${iconMatch[1]}`)) || (await env.STATE.get(`icon:${iconMatch[1]}`));
    return b64 ? imageResponse(b64) : new Response(null, { status: 404 });
  }
  if (path === "/api/devices" && method === "GET") {
    await markAdminActive(env); // phones check in every 30 s for a while (see pollFor)
    const devices = (await listDevices(env)).filter((d) => canSee(session, d.ownerId, d.id)); const showCodes = !session.helper && !session.phoneDevice; // the codes themselves: only the account holder, not helpers or the phone
    return json(
      await Promise.all(devices.map(async (d) => {
        const { cfg } = await configOf(env, d);
        const applied = buildAgentPolicy(cfg, (d.packages || []).map((p) => p.p), rulesOpts(d));
        return {
          ...publicDevice(d),
          genuine: env.APP_DASH ? await getJSON(env, `genuine:${d.id}`, null) : null, // only the Pi checks this; Cloudflare counts every read
          config: cfg,
          masterSet: !!d.master,
          masterCode: showCodes && d.master ? d.masterCode || null : null,
          unlockCodeSet: !!d.unlockCode,
          unlockCodeShown: showCodes && d.unlockCode ? d.unlockCodeShown || null : null,
          packages: phoneApps({ ...d, config: cfg }).map(({ kd, ...p }) => ({ ...p, protected: isProtected(p.p), kind: kindOf({ ...p, kd }) })),
          copies: copiesIn(d.packages), misfits: misfits(cfg, fitsOf(d, applied)), forced: forcedRestrictions(cfg),
          applied, plan: planInfo(cfg, phoneApps({ ...d, config: cfg }), applied), noAskByPlan: planNoAsk(cfg.phonePlan && PLANS.find((p) => p.id === cfg.phonePlan.id)),
        };
      })),
    );
  }
  if (path === "/api/browsers" && method === "GET") {
    const browsers = (await listBrowserDevices(env)).filter((d) => canSee(session, d.ownerId, d.id));
    return json(
      await Promise.all(browsers.map(async (d) => {
        const { cfg } = await configOf(env, d);
        return { ...publicBrowserDevice(d), config: cfg };
      })),
    );
  }
  const bdev = /^\/api\/browsers\/([0-9a-f]+)(?:\/(site-requests))?$/.exec(path);
  if (bdev) {
    const key = `browserDevice:${bdev[1]}`;
    const d = await getJSON(env, key, null);
    if (!d || !canSee(session, d.ownerId, d.id)) return json({ error: "Unknown browser" }, 404);
    if (method === "DELETE" && !bdev[2]) {
      // The app keeps no local fallback of its own, so this is the only way to disconnect it
      // short of uninstalling: without a token it goes right back to "nothing is allowed" and
      // needs a fresh code.
      invalidateListCache(key);
      await env.STATE.delete(key);
      return json({ ok: true });
    }
    if (method === "DELETE" && bdev[2] === "site-requests") {
      const requestUrl = url.searchParams.get("url");
      d.siteRequests = (d.siteRequests || []).filter((r) => r.url !== requestUrl);
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (method === "PUT" && !bdev[2]) {
      const name = String(body.name || "").trim().slice(0, 60);
      if (!name) return json({ error: "Name can't be empty" }, 400);
      d.name = name;
      await putJSON(env, key, d);
      return json({ ok: true });
    }
  }
  const shotM = /^\/api\/devices\/([0-9a-f]+)\/shots\/([0-9a-f]{12})$/.exec(path);
  if (shotM && method === "GET") {
    const sd = await getJSON(env, `device:${shotM[1]}`, null);
    if (!sd || !canSee(session, sd.ownerId, sd.id)) return json({ error: "Unknown device" }, 404);
    const b64 = await env.STATE.get(`shot:${shotM[1]}:${shotM[2]}`);
    if (!b64) {
      // Gone (expired, or taken while the phone used the other server: pictures are not copied between them). It leaves the
      // list, and a plain picture saying so shows instead of raw error text.
      if ((sd.shots || []).some((s) => s.id === shotM[2])) {
        sd.shots = sd.shots.filter((s) => s.id !== shotM[2]);
        await putJSON(env, `device:${sd.id}`, sd);
      }
      return new Response(MISSING_SHOT_SVG, { status: 404, headers: { "content-type": "image/svg+xml", "cache-control": "no-store" } });
    }
    return new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" } });
  }
  const liveMatch = /^\/api\/devices\/([0-9a-f]+)\/live$/.exec(path);
  if (liveMatch && method === "GET") {
    const d = await getJSON(env, `device:${liveMatch[1]}`, null);
    if (!d || !canSee(session, d.ownerId, d.id)) return json({ error: "Unknown device" }, 404);
    // ?after= the picture the page already has: waits up to 2 s for a newer one, so each arrives on the page the moment it comes.
    const after = Number(url.searchParams.get("after")) || 0;
    const cur = liveFrames.get(d.id);
    if (after && (!cur || cur.at <= after)) await waitOn(liveWaitersOf(d.id), 2000);
    const f = liveFrames.get(d.id);
    if (!f || Date.now() - f.at > 60_000 || f.at <= after) return json({ waiting: true });
    return json({ at: f.at, app: f.app, jpeg: f.jpeg });
  }
  // Remote control: GET = the newest picture (waits up to 2 s for one newer than ?after=), POST = what the parent did, or stop.
  const ctlMatch = /^\/api\/devices\/([0-9a-f]+)\/control$/.exec(path);
  if (ctlMatch) {
    const d = await getJSON(env, `device:${ctlMatch[1]}`, null);
    if (!d || !canSee(session, d.ownerId, d.id)) return json({ error: "Unknown device" }, 404);
    const lim = limitsOf(session);
    if (lim && !commandAllowed("control", lim)) return json({ error: "This account may not do that." }, 403);
    if (env.RUNTIME !== "pi") return json({ error: "Remote control works on the Raspberry Pi dashboard." }, 409);
    const c = controlOf(d.id);
    if (method === "GET") {
      c.seen = Date.now();
      const after = Number(url.searchParams.get("after")) || 0;
      if (!c.frame || c.frame.at <= after) await waitOn(c.frameWaiters, 2000);
      c.seen = Date.now();
      const f = c.frame;
      const phoneHere = Date.now() - c.phoneAt < 10_000;
      if (!f || f.at <= after) return json({ waiting: true, phoneHere });
      return json({ at: f.at, app: f.app, appLabel: f.appLabel || "", screen: f.screen || "", host: f.host || "", blackout: !!f.blackout, w: f.w, h: f.h, held: f.held, problem: f.problem, phoneHere, ...(c.pick && c.pick.at > after ? { pick: c.pick } : {}), ...(f.jpeg ? { jpeg: f.jpeg } : {}) });
    }
    if (method === "POST") {
      if (body.stop === true) {
        c.seen = 0;
        c.actions = [];
        wakeAll(c.actionWaiters);
        return json({ ok: true });
      }
      const list = (Array.isArray(body.actions) ? body.actions : []).map(cleanControlAction).filter(Boolean);
      if (!list.length) return json({ error: "Nothing to do" }, 400);
      c.seen = Date.now();
      c.actions = [...c.actions, ...list].slice(-50);
      wakeAll(c.actionWaiters);
      return json({ ok: true });
    }
  }
  if (path === "/api/deleted-devices" && method === "GET") {
    const out = [];
    let cursor;
    do {
      const page = await env.STATE.list({ prefix: "deleted:device:", ...(cursor && { cursor }) });
      for (const k of page.keys) {
        const d = await getJSON(env, k.name, null);
        if (d && canSee(session, d.ownerId, d.id)) out.push({ id: d.id, name: d.name, deletedAt: d.deletedAt || 0, lastSeen: d.lastSeen || 0 });
      }
      cursor = page.list_complete ? undefined : page.cursor;
    } while (cursor);
    return json(out.sort((a, b) => b.deletedAt - a.deletedAt));
  }
  const restoreMatch = /^\/api\/deleted-devices\/([0-9a-f]+)\/restore$/.exec(path);
  if (restoreMatch && method === "POST") {
    const dkey = `deleted:device:${restoreMatch[1]}`;
    const d = await getJSON(env, dkey, null);
    if (!d || !canSee(session, d.ownerId, d.id)) return json({ error: "Not found (it may be more than 30 days old)" }, 404);
    if (await getJSON(env, `device:${d.id}`, null)) return json({ error: "That device is already on the list" }, 409);
    delete d.deletedAt;
    await putJSON(env, `device:${d.id}`, d);
    await env.STATE.delete(dkey);
    const pic = d.look && d.look.photo ? await env.STATE.get(`devphoto:${d.id}`) : null;
    if (pic) await env.STATE.put(`devphoto:${d.id}`, pic);
    invalidateListCache(`device:${d.id}`);
    await auditAdd(env, { who: session.role === "admin" ? "Administrator" : session.id, text: `Restored ${d.name} from Recently deleted` });
    return json({ ok: true });
  }
  const dev = /^\/api\/devices\/([0-9a-f]+)(?:\/(command|site-requests|app-requests|messages|msg-alerts))?$/.exec(path);
  if (dev) {
    const key = `device:${dev[1]}`;
    const d = await getJSON(env, key, null);
    if (!d || !canSee(session, d.ownerId, d.id)) return json({ error: "Unknown device" }, 404);
    if (method === "DELETE" && !dev[2]) {
      // Deleting never lets a phone go: it would stay locked with nobody to unlock it. So it is released first; "lost" is for a phone that is gone.
      if (!releasedAt(d) && url.searchParams.get("lost") !== "1") return json({ error: "Release this phone first. After that it can be deleted." }, 409);
      invalidateListCache(key);
      // Kept for 30 days under deleted:device:<id> so a mistake can be undone (Devices -> Recently deleted -> Restore).
      await putJSON(env, `deleted:device:${dev[1]}`, { ...d, deletedAt: Date.now() }, { expirationTtl: 30 * 86400 });
      const pic = d.look && d.look.photo ? await env.STATE.get(`devphoto:${dev[1]}`) : null;
      if (pic) await env.STATE.put(`devphoto:${dev[1]}`, pic, { expirationTtl: 30 * 86400 }); // its picture goes when it does
      await env.STATE.delete(key);
      return json({ ok: true });
    }
    if (method === "DELETE" && dev[2] === "site-requests") {
      const requestUrl = url.searchParams.get("url");
      const answer = url.searchParams.get("answer");
      if ((answer === "yes" || answer === "no") && (d.siteRequests || []).some((r) => r.url === requestUrl)) noteAnswer(d, requestUrl, answer === "yes", Date.now(), siteSpan(d.config, requestUrl));
      d.siteRequests = (d.siteRequests || []).filter((r) => r.url !== requestUrl);
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (method === "DELETE" && dev[2] === "app-requests") {
      const reqKey = url.searchParams.get("key");
      const answer = url.searchParams.get("answer");
      const req = (d.appRequests || []).find((r) => r.key === reqKey);
      if (req && (answer === "yes" || answer === "no")) noteAnswer(d, req.kind === "store" && !req.pkg ? "the Play Store" : req.kind === "store" && req.update ? "updating " + (req.label || req.pkg) : req.kind === "store" ? "the Play Store" : req.kind === "time" ? "more screen time" : req.label || req.pkg, answer === "yes", Date.now(), appSpan(d.config, req, Number(url.searchParams.get("minutes"))));
      // Yes with no time to an app that is only paused: the pause is over.
      const held = answer === "yes" && req && req.kind === "app" && !req.group && ((d.config || {}).appPauses || {})[req.pkg];
      if (held && held.until > Date.now() && !(held.open > Date.now())) { const { [req.pkg]: gone, ...left } = d.config.appPauses; d.config = { ...d.config, appPauses: left }; stampConfig(env, d, true); }
      d.appRequests = (d.appRequests || []).filter((r) => r.key !== reqKey);
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (method === "DELETE" && dev[2] === "msg-alerts") {
      d.msgAlerts = [];
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (method === "DELETE" && dev[2] === "messages") {
      const msgId = url.searchParams.get("id");
      d.messages = (d.messages || []).filter((m) => m.id !== msgId);
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (method === "POST" && dev[2]) {
      if (!COMMANDS.has(body.type)) return json({ error: "Unknown command" }, 400);
      if (releasedAt(d)) return json({ error: "This phone was released. Reconnect it first." }, 409);
      const limCmd = limitsOf(session);
      if (limCmd && !commandAllowed(body.type, limCmd)) return json({ error: "This account may not do that." }, 403);
      const args = {};
      const given = body.args || {};
      if (body.type === "install") {
        if (given.apkId !== undefined) {
          if (!/^[0-9a-f]{12}$/.test(given.apkId) || !(await env.STATE.get(`apk:${given.apkId}`, "arrayBuffer"))) {
            return json({ error: "That uploaded APK has expired. Upload it again." }, 400);
          }
          args.apkId = given.apkId;
        } else {
          if (typeof given.url !== "string" || !given.url.startsWith("https://")) return json({ error: "APK link must start with https://" }, 400);
          args.url = given.url;
        }
        if (given.grantAll === true) args.grantAll = true; // give the new app every permission it asks for
      }
      // "Install from Google Play": the link goes to the phone as pasted; the phone finds the app in it.
      if (body.type === "installApp" && typeof given.link === "string" && given.link.trim()) {
        args.link = given.link.trim().slice(0, 500);
        args.approve = given.approve === true;
      } else if (body.type === "installApp" && typeof given.name === "string" && given.name.trim()) {
        // By name (Abe: "install chess"): the phone searches Google Play itself.
        args.name = given.name.trim().slice(0, 80);
        args.approve = given.approve === true;
      } else if (body.type === "uninstall" || body.type === "grantAll" || body.type === "updateApp" || body.type === "installApp") {
        if (!(body.type === "updateApp" && given.packageName === "*") && !PKG_RE.test(given.packageName || "")) return json({ error: "Invalid package name" }, 400);
        args.packageName = given.packageName;
        if (body.type === "installApp" && typeof given.label === "string") args.label = given.label.replace(/\s+/g, " ").trim().slice(0, 80);
        if (body.type === "installApp") args.approve = given.approve === true;
      }
      // Words from the parent, shown on the phone at once.
      if (body.type === "message") {
        args.text = String(given.text || "").replace(/\s+/g, " ").trim().slice(0, 300);
        if (!args.text) return json({ error: "Write a message first." }, 400);
      }
      if (body.type === "release") args.uninstall = given.uninstall === true;
      // Deletes downloaded songs / videos from the phone: chosen ones, all of one kind, or everything.
      // Download one YouTube video on the phone (the phone checks it's a YouTube video and downloads are allowed).
      if (body.type === "download") {
        if (typeof given.url !== "string" || !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(given.url)) return json({ error: "Only a YouTube video link can be downloaded." }, 400);
        args.url = given.url.slice(0, 300);
      }
      if (body.type === "deleteDownloads") {
        if (given.all === true) args.all = true;
        else if (given.kind === "music" || given.kind === "video") args.kind = given.kind;
        else args.ids = (Array.isArray(given.ids) ? given.ids : []).filter((x) => typeof x === "string" && /^[A-Za-z0-9_-]{11}$/.test(x)).slice(0, 300);
      }
      // "Block a screen by its name": the phone looks the name up in its apps and screens and answers in the command's result.
      if (body.type === "findScreen") {
        const name = String(given.name || "").replace(/\s+/g, " ").trim().slice(0, 60);
        if (name.length < 2) return json({ error: "Type the name of the screen first." }, 400);
        args.name = name;
      }
      // Remote control: the phone starts sending pictures to the Pi (see controls above). Cloudflare cannot carry it.
      if (body.type === "control") {
        if (env.RUNTIME !== "pi") return json({ error: "Remote control works on the Raspberry Pi dashboard." }, 409);
        const c = controlOf(d.id);
        c.seen = Date.now();
        c.actions = [];
        c.frame = null;
        args.blackout = given.blackout === true; // the child's screen is black while the parent controls it
      }
      // A held app file: only its id goes to the phone.
      if (body.type === "installHeld" || body.type === "dropHeld") {
        if (!/^[a-z0-9]{6,20}$/.test(String(given.id || ""))) return json({ error: "Unknown app file" }, 400);
        args.id = given.id;
      }
      // An app file that another app installs on the phone: this app may come in (no name: the phone could not tell which it is, so it waits again under its own).
      if (body.type === "letIn") {
        args.app = PKG_RE.test(String(given.app || "")) ? given.app : "";
        args.name = String(given.name || "").slice(0, 80);
      }
      // Extra screen time: lifts bedtime and the limits for this many minutes from when the phone gets it.
      if (body.type === "addTime") args.minutes = Number.isInteger(given.minutes) ? Math.min(Math.max(given.minutes, 1), 240) : 15;
      // Opens the Play Store on the phone for a while (0 = until it is closed again from here).
      if (body.type === "openStore") args.minutes = Number.isInteger(given.minutes) ? Math.min(Math.max(given.minutes, 0), MAX_STORE_MINUTES) : 60;
      if (body.type === "lock") {
        const minutes = Number.isInteger(given.minutes) ? Math.min(Math.max(given.minutes, 0), MAX_LOCK_MINUTES) : 0;
        args.minutes = minutes;
        args.message = String(given.message || "").slice(0, 140);
      }
      if (body.type === "addWifi") {
        const ssid = String(given.ssid || "");
        const pass = String(given.password || "");
        if (ssid.length < 1 || ssid.length > 32) return json({ error: "Network name must be 1 to 32 characters" }, 400);
        if (pass && (pass.length < 8 || pass.length > 63)) return json({ error: "Wi-Fi password must be 8 to 63 characters (or empty for an open network)" }, 400);
        args.ssid = ssid;
        args.password = pass;
        // The dashboard remembers networks you add, so you can look the password up later.
        d.wifiNetworks = [...(d.wifiNetworks || []).filter((n) => n.ssid !== ssid), { ssid, password: pass, at: Date.now() }].slice(-20);
      }
      if (body.type === "setPin") {
        const lockText = String(given.pin || "");
        // Digits only make a PIN, letters or symbols make a password; Android decides which. A pattern cannot be set by anyone but the phone itself.
        if (!/^[ -~]{4,64}$/.test(lockText) || lockText !== lockText.trim()) return json({ error: "The lock must be 4 to 64 characters, with no space at either end: digits only make a PIN, letters or symbols make a password" }, 400);
        args.pin = given.pin; // delivered once, then dropped from the queue; never written to the activity log
        // Kept (admin-only) so the dashboard can show a PIN the administrator set. Confirmed when the phone reports success.
        d.adminPin = { pin: given.pin, ok: false, at: Date.now() };
      }
      if (body.type === "clearOverrides") {
        // Handled here: the next sync hands the phone the cleared list.
        d.overrides = {};
        d.overridesRev = Date.now();
        await putJSON(env, key, d);
        return json({ ok: true });
      }
      const cmdId = randomHex(6);
      d.queue = [...(d.queue || []), { id: cmdId, type: body.type, args, ...(body.type === "installApp" ? { at: Date.now() } : {}) }];
      await putJSON(env, key, d);
      // A command whose answer the dashboard waits for gets its id back, to find the result by.
      return json(body.type === "findScreen" ? { ok: true, id: cmdId } : { ok: true });
    }
  }
  // LockGuard (Windows) devices self-register with no enrollment code at all -- there's no client-
  // scoped flow for them, so for now they stay admin-only, same as before client accounts existed.
  if (path === "/api/windevices" && method === "GET") {
    if (!isAdmin(session)) return json([]);
    const wins = await listWinDevices(env);
    return json(wins.map(publicWinDevice));
  }
  if (path === "/api/youtube/search" && method === "GET") {
    // Find a YouTube channel or video to allow (any signed-in parent).
    const results = await youtubeSearch(url.searchParams.get("q"), url.searchParams.get("type")).catch(() => []);
    return json({ results });
  }
  if (path === "/api/youtube/videos" && method === "GET") {
    // The songs of one artist (?channel=@name or UC...) or one album / playlist (?playlist=PL...), to approve them in one go.
    const ch = url.searchParams.get("channel");
    const found = await (ch ? youtubeChannelVideos(ch) : youtubePlaylistVideos(url.searchParams.get("playlist"))).catch(() => ({ title: "", videos: [], albums: [] }));
    return json(found);
  }
  const wshot = /^\/api\/windevices\/([0-9a-f]+)\/shots\/([0-9a-f]{12})$/.exec(path);
  if (wshot && method === "GET") {
    if (!isAdmin(session)) return json({ error: "Unknown device" }, 404);
    const b64 = await env.STATE.get(`winshot:${wshot[1]}:${wshot[2]}`);
    if (!b64) return new Response(MISSING_SHOT_SVG, { status: 404, headers: { "content-type": "image/svg+xml", "cache-control": "no-store" } });
    return new Response(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), { headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=86400" } });
  }
  const wdev = /^\/api\/windevices\/([0-9a-f]+)(?:\/(config|command|removal-code|site-requests))?$/.exec(path);
  if (wdev) {
    if (!isAdmin(session)) return json({ error: "Unknown device" }, 404);
    const key = `winDevice:${wdev[1]}`;
    const d = await getJSON(env, key, null);
    if (!d) return json({ error: "Unknown device" }, 404);
    if (method === "DELETE" && !wdev[2]) {
      // Same as disconnecting a Browser: without a token it goes right back to doing nothing
      // locally until re-registered. If the device is still alive, use the "uninstall" command
      // below first so it actually removes itself, rather than just losing contact with it.
      invalidateListCache(key);
      await env.STATE.delete(key);
      return json({ ok: true });
    }
    if (method === "PUT" && !wdev[2]) {
      const name = String(body.name || "").trim().slice(0, 60);
      if (!name) return json({ error: "Name can't be empty" }, 400);
      d.name = name;
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (method === "PUT" && wdev[2] === "config") {
      // Each part is optional, so the dashboard can save just the filter or just the programs.
      const limWc = limitsOf(session);
      if (limWc) {
        if (!limWc.has("browser")) return json({ error: "This account may not change the web filter." }, 403);
        if (body.config && typeof body.config === "object") {
          const denied = deniedConfigKeys(normalizeConfig(d.config || {}), normalizeConfig(body.config), limWc);
          if (denied.length) return json({ error: `This account may not change: ${describeDenied(denied)}.`, denied }, 403);
        }
      }
      if (typeof body.enabled === "boolean") d.enabled = body.enabled;
      if (Array.isArray(body.allowedPrograms)) d.allowedPrograms = body.allowedPrograms.map((p) => String(p).slice(0, 300)).filter(Boolean).slice(0, 200);
      if (typeof body.filterOn === "boolean") d.filterOn = body.filterOn;
      if (body.config && typeof body.config === "object") d.config = normalizeConfig(body.config);
      if (body.win && typeof body.win === "object") d.win = normalizeWin(body.win);
      await putJSON(env, key, d);
      await markAdminActive(env);
      return json({ ok: true });
    }
    if (method === "DELETE" && wdev[2] === "site-requests") {
      const u = url.searchParams.get("url");
      d.siteRequests = (d.siteRequests || []).filter((r) => r.url !== u);
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (method === "POST" && wdev[2] === "removal-code") {
      // A code for removing LockGuard on the computer itself (Settings → Apps → LockGuard → Uninstall,
      // which opens LockGuard and asks for it). Works for 48 hours; only its fingerprint is kept.
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 100000000).padStart(8, "0");
      d.removal = { hash: await sha256(code), until: Date.now() + 48 * 3600 * 1000 };
      await putJSON(env, key, d);
      await auditAdd(env, { who: "Administrator", text: `Made a removal code for the computer "${d.name}"` });
      return json({ code, until: d.removal.until });
    }
    if (method === "POST" && wdev[2] === "command") {
      if (body.type !== "uninstall" && body.type !== "screenshot") return json({ error: "Unknown command" }, 400);
      const limW = limitsOf(session);
      if (limW && !(limW.has("device") && (body.type !== "uninstall" || limW.has("security")))) return json({ error: "This account may not do that." }, 403);
      d.queue = [...(d.queue || []), { id: randomHex(6), type: body.type }];
      await putJSON(env, key, d);
      return json({ ok: true });
    }
  }
  return json({ error: "Not found" }, 404);
}

/** {package: category} for the apps a phone reported, for the app groups that go by category. */
const categoriesOf = (d) => Object.fromEntries((d.packages || []).filter((p) => Number.isInteger(p.c)).map((p) => [p.p, p.c]));

// ---- agent API (per-device bearer token) ----
// Where the Browser downloads its category blocklists from (the fixed "blocklists" release the weekly job publishes).
const filterFor = (env, config) => ({ youtubeKinds: closedVideoKinds(config), askOff: config.blockAppeal === false ? "-" : noAskOf(config).sites.join(), tier: config.openWeb ? "open" : config.browserFilter || "off", safeSearch: !config.safeSearchOff, adultBlock: !config.adultListOff, allowSearch: !config.searchOff, look: config.browserLook || "classic", noPictureSites: config.noPictureSites || [], skinWho: config.skinWho || "all", pictureRemove: config.pictureRemove || "nudity", pictureChipOff: !!config.pictureChipOff, coverWhole: !!config.coverWhole, blockAds: !!config.blockAds, youtubeOffMessage: config.youtubeOffMessage || "", adsCoveredSites: config.adsCoveredSites || [], adsAutoCover: !config.adsAutoCoverOff, youtubeSearch: !config.youtubeSearchOff, youtubeSearchPictures: config.youtubeSearchPictures || "hide", youtubeSignIn: config.youtubeSignIn === true, youtube: effectiveYoutubeMode(config), blockImages: !!config.blockImages, pictureGuard: config.pictureGuard || "off", imageSearch: !!config.blockImageSearch, words: config.blockedWords || [], base: `https://github.com/${env.GITHUB_REPO || DEFAULT_REPO}/releases/download/blocklists` });
/** What the phone said about itself that decides about its apps, for buildAgentPolicy. */
const rulesOpts = (d) => ({
  labels: Object.fromEntries((d.packages || []).filter((p) => p && p.p && p.l).map((p) => [p.p, p.l])), tz: d.info ? d.info.tz : undefined, known: d.known, overrides: d.overrides, categories: categoriesOf(d), kinds: appKinds(phoneApps(d)), copies: copiesIn(d.packages), kindsKnown: kindsKnown(d.packages), system: (d.packages || []).filter((p) => p.s).map((p) => p.p),
  heldNew: d.info && Array.isArray(d.info.heldNew) ? d.info.heldNew : [], storeApps: d.info && Array.isArray(d.info.storeApps) ? d.info.storeApps : [],
});

async function agentApi(request, env, url, ctx) {
  const apk = /^\/agent\/apk\/([0-9a-f]{12})$/.exec(url.pathname);
  if (apk && request.method === "GET") {
    if (!(await authDevice(request, env))) return json({ error: "Unauthorized" }, 401);
    // On the Pi the app is on the SD card: pi/server.mjs sends it from there when it sees this header.
    if (env.PI_APKS && env.PI_APKS.has(apk[1]) && (await env.STATE.get(`apk:${apk[1]}`)) !== null) {
      return new Response(null, { headers: { "content-type": "application/vnd.android.package-archive", "x-pi-send-apk": apk[1] } });
    }
    const buf = await env.STATE.get(`apk:${apk[1]}`, "arrayBuffer");
    if (!buf) return json({ error: "Not found" }, 404);
    return new Response(buf, { headers: { "content-type": "application/vnd.android.package-archive" } });
  }
  const agentIcon = /^\/agent\/icon\/([A-Za-z0-9_.]{1,200})$/.exec(url.pathname);
  if (agentIcon && request.method === "GET") {
    if (!(await authDevice(request, env))) return json({ error: "Unauthorized" }, 401);
    const b64 = await env.STATE.get(`iconc:${agentIcon[1]}`);
    return b64 ? imageResponse(b64) : new Response(null, { status: 404 });
  }
  if (url.pathname === "/agent/logo" && request.method === "GET") {
    if (!(await authDevice(request, env))) return json({ error: "Unauthorized" }, 401);
    const b64 = await env.STATE.get("logo");
    return b64 ? imageResponse(b64) : new Response(null, { status: 404 });
  }
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const body = await request.json().catch(() => ({}));

  // The Windows phone-setup program asks this before it touches a phone (it refuses to start without a real code), and again
  // afterwards to see the phone join. Only looks: the code is used up by /agent/enroll, never here.
  if (url.pathname === "/agent/enroll-check") {
    const code = String(body.code || "").toUpperCase();
    if (!/^[0-9A-F]{8}$/.test(code)) return json({ error: "Not an enrollment code" }, 404);
    const used = await getJSON(env, `code:enrolled:${code}`, null);
    if (used) return json({ used: true, name: used.name || "" });
    const rec = await getJSON(env, `code:enroll:${code}`, null);
    if (!rec) return json({ error: "Invalid or expired enrollment code" }, 404);
    const left = rec.created ? Math.max(0, Math.round((rec.created + 3600 * 1000 - Date.now()) / 1000)) : 3600;
    return json({ ok: true, expiresInSeconds: left });
  }

  if (url.pathname === "/agent/enroll") {
    const code = String(body.code || "").toUpperCase();
    const codeRec = /^[0-9A-F]{8}$/.test(code) ? await getJSON(env, `code:enroll:${code}`, null) : null;
    if (!codeRec) return json({ error: "Invalid or expired enrollment code" }, 403);
    // A phone that is set up already only takes a reconnect code made for itself: a child cannot move it to another record.
    if (body.reconnect && codeRec.deviceId !== body.reconnect) return json({ error: "This phone needs its own reconnect code (its page on the dashboard, Reconnect this phone)." }, 403);
    await env.STATE.delete(`code:enroll:${code}`);
    const info = body.info || {};
    // "Reconnect this phone": the phone lost its sign-in; it goes back to its own record (settings, history kept) with a new one.
    if (codeRec.deviceId) {
      const old = await getJSON(env, `device:${codeRec.deviceId}`, null);
      if (!old) return json({ error: "That phone is no longer on the dashboard. Make a new enrollment code." }, 404);
      const sec = randomHex(24);
      old.tokenHash = await sha256(sec);
      old.lastSeen = Date.now();
      old.info = { ...(old.info || {}), ...info };
      old.events = [...(old.events || []), { at: Date.now(), k: "security", m: "Reconnected to the dashboard with a reconnect code" }].slice(-500);
      await putJSON(env, `device:${old.id}`, old);
      await putJSON(env, `code:enrolled:${code}`, { name: old.name }, { expirationTtl: 3600 });
      return json({ token: `${old.id}.${sec}`, pollSeconds: POLL_SECONDS, reconnected: true });
    }
    // The administrator's Google account for reset protection, for a phone that brings none of its own (see /api/reset-account).
    const brought = body.config && typeof body.config === "object" && !Array.isArray(body.config) ? normalizeConfig(body.config) : null;
    const usual = await getJSON(env, "resetAccounts", []);
    const startConfig = usual.length && !(brought && brought.frpAccounts.length) ? normalizeConfig({ ...(brought || cleanStartConfig()), frpAccounts: usual }) : brought;
    const id = randomHex(8);
    const secret = randomHex(24);
    // So the setup program on the PC can tell the phone joined (see /agent/enroll-check).
    await putJSON(env, `code:enrolled:${code}`, { name: [info.manufacturer, info.model].filter(Boolean).join(" ") || id }, { expirationTtl: 3600 });
    await putJSON(env, `device:${id}`, {
      id,
      name: [info.manufacturer, info.model].filter(Boolean).join(" ") || id,
      // A phone enrolled from now on starts with automatic updates on. Phones enrolled before keep exactly what they have (this flag is never set on them).
      seedAutoUpdate: true,      tokenHash: await sha256(secret),
      lastSeen: Date.now(),
      info,
      packages: [],
      queue: [],
      inflight: [],
      results: [],
      ownerId: codeRec.ownerId || null,
      // A phone that was used offline brings its own settings (cleaned like any dashboard save).
      ...(startConfig ? { config: startConfig } : {}),
      ...(Array.isArray(body.known) ? { known: body.known.filter((p) => typeof p === "string" && /^[A-Za-z0-9_.]{1,200}$/.test(p)).slice(0, 2000) } : {}),
    });
    return json({ token: `${id}.${secret}`, pollSeconds: POLL_SECONDS });
  }

  // The phone app's Administrator screen (after the master code on the phone): a one-time ticket, good for 2 minutes, that
  // /phone-admin turns into a sign-in for this phone only. keyHash = the screen's own secret, needed with every request after.
  if (url.pathname === "/agent/admin-ticket") {
    const auth = await authDevice(request, env);
    if (!auth) return json({ error: "Unauthorized" }, 401);
    const keyHash = String(body.keyHash || "");
    if (!/^[0-9a-f]{64}$/.test(keyHash)) return json({ error: "No key" }, 400);
    const t = randomHex(16);
    await env.STATE.put(`phoneticket:${t}`, JSON.stringify({ deviceId: auth.d.id, keyHash }), { expirationTtl: 120 });
    return json({ url: `${url.origin}/phone-admin?t=${t}` });
  }
  // A phone waiting to be told "something is waiting for you" (Raspberry Pi only; see wakePhones).
  if (url.pathname === "/agent/wait") {
    if (env.RUNTIME !== "pi") return json({ wake: false, unsupported: true });
    const waiter = await authDevice(request, env);
    if (!waiter) return json({ error: "Unauthorized" }, 401);
    const asked = lastAsked.get(waiter.d.id);
    if (asked && asked < lastChange) return json({ wake: true }); // changed since it last checked in
    return json({ wake: await waitForWake(WAIT_MS, waiter.d.id) });
  }
  // Website notifications for LockGuard Browser.
  if (url.pathname === "/agent/webpush") {
    const phone = await authDevice(request, env);
    if (!phone) return json({ error: "Unauthorized" }, 401);
    return json(await pushPhone(env, url.origin, phone.d.id, body));
  }

  if (
    url.pathname === "/agent/sync" ||
    url.pathname === "/agent/redeem" ||
    url.pathname === "/agent/update" ||
    url.pathname === "/agent/play-token" ||
    url.pathname === "/agent/dashboard-challenge" ||
    url.pathname === "/agent/dashboard" ||
    url.pathname === "/agent/screenshot" ||
    url.pathname === "/agent/live" ||
    url.pathname === "/agent/control"
  ) {
    const auth = await authDevice(request, env);
    if (!auth) return json({ error: "Unauthorized" }, 401);
    const { key, d } = auth;
    // A phone that could not reach the Raspberry Pi says so: from now on this server is the one saving changes.
    if (url.pathname === "/agent/sync") { lastAsked.set(d.id, Date.now()); await noteBackupUse(env, body); }

    if (url.pathname === "/agent/update") return json({ latest: await latestAgent(env) });
    // The dashboard for the phone app's own Administrator screen, only for a phone whose security chip vouches for our app (pi/attest.mjs). Answered
    // normally when refused: an error here would make the phone think the Pi is down and ask the backup.
    if (url.pathname === "/agent/dashboard-challenge") {
      if (!env.APP_DASH) return json({ unsupported: true });
      const challenge = randomHex(32);
      await env.STATE.put(`proof:${d.id}`, challenge, { expirationTtl: 300 });
      return json({ challenge });
    }
    if (url.pathname === "/agent/dashboard") {
      if (!env.APP_DASH) return json({ unsupported: true });
      const challenge = await env.STATE.get(`proof:${d.id}`);
      if (!challenge) return json({ error: "Ask for a challenge first" });
      await env.STATE.delete(`proof:${d.id}`); // good for one try
      const r = await env.APP_DASH.check(body.chain, challenge);
      // Kept beside the phone's record, not in it: a check-in at the same moment would write over it.
      await putJSON(env, `genuine:${d.id}`, { kind: r.kind, why: r.why, at: Date.now() });
      return json(r.ok ? { version: env.APP_DASH.version, files: env.APP_DASH.files } : { refused: r.why });
    }
    if (url.pathname === "/agent/live") {
      // Live view: only the newest picture is kept, in memory, on the Raspberry Pi (Cloudflare has no room for it).
      if (env.RUNTIME !== "pi") return json({ error: "Live view needs the Raspberry Pi" }, 409);
      const jpeg = typeof body.jpeg === "string" ? body.jpeg : "";
      if (jpeg.length < 100 || jpeg.length > 3_000_000 || !B64_RE.test(jpeg)) return json({ error: "No picture" }, 400);
      liveFrames.set(d.id, { jpeg, at: Date.now(), app: String(body.app || "").slice(0, 100) });
      wakeAll(liveWaitersOf(d.id));
      return json({ ok: true });
    }
    if (url.pathname === "/agent/control") {
      // Remote control: the phone's newest picture in, the parent's taps out (at once, or within 0.7 s if there are none yet).
      if (env.RUNTIME !== "pi") return json({ error: "Remote control needs the Raspberry Pi" }, 409);
      const c = controlOf(d.id);
      c.phoneAt = Date.now();
      if (Date.now() - c.seen > CONTROL_IDLE_MS) {
        controls.delete(d.id);
        return json({ stop: true });
      }
      const jpeg = typeof body.jpeg === "string" && body.jpeg.length >= 100 && body.jpeg.length <= 3_000_000 && B64_RE.test(body.jpeg) ? body.jpeg : "";
      const num = (v) => (Number.isInteger(v) && v > 0 && v < 20000 ? v : 0);
      // screen: the fingerprint of the screen shown (package + the words at its top, as the phone's own picker makes it), so
      // the dashboard can offer "Block this screen" while controlling. Checked the same way as the saved list.
      const screen = typeof body.screen === "string" ? normalizeBlockedScreens([body.screen])[0] || "" : "";
      // pick: what is under the spot the parent pointed at ("Pick a part to block"), smallest first; host: the site a browser shows.
      const s200 = (x) => (typeof x === "string" ? x.slice(0, 200) : "");
      const frac = (x) => (Number.isFinite(Number(x)) ? Math.min(1, Math.max(0, Number(x))) : 0);
      const pick = Array.isArray(body.pick)
        ? { pkg: s200(body.pickPkg), parts: body.pick.slice(0, 8).filter((p) => p && typeof p === "object").map((p) => ({ viewId: s200(p.viewId), desc: s200(p.desc), text: s200(p.text), cls: s200(p.cls), l: frac(p.l), t: frac(p.t), r: frac(p.r), b: frac(p.b) })) }
        : null;
      const host = typeof body.host === "string" && /^[a-z0-9.-]{3,100}$/.test(body.host) ? body.host : "";
      c.frame = { at: Date.now(), jpeg, w: num(body.w), h: num(body.h), app: String(body.app || "").slice(0, 100), appLabel: String(body.appLabel || "").slice(0, 80), screen, host, blackout: body.blackout === true, held: body.held === true, problem: String(body.problem || "").slice(0, 200) };
      if (pick) c.pick = { ...pick, at: c.frame.at };
      wakeAll(c.frameWaiters);
      // A short wait only: taps wake it at once anyway, and a long one would slow the pictures down.
      if (!c.actions.length) await waitOn(c.actionWaiters, 150);
      if (Date.now() - c.seen > CONTROL_IDLE_MS) return json({ stop: true });
      const actions = c.actions;
      c.actions = [];
      return json({ actions });
    }
    if (url.pathname === "/agent/screenshot") {
      // One picture of the phone's screen, asked for from the dashboard. Kept for 7 days, last 10 per phone.
      const b = body;
      const jpeg = typeof b.jpeg === "string" ? b.jpeg : "";
      if (jpeg.length < 100 || jpeg.length > 3_000_000 || !B64_RE.test(jpeg)) return json({ error: "No picture" }, 400);
      const id = randomHex(6);
      await env.STATE.put(`shot:${d.id}:${id}`, jpeg, { expirationTtl: 7 * 86400 });
      const keep = [...(d.shots || []), { id, at: Date.now(), app: String(b.app || "").slice(0, 100) }];
      const KEEP_SHOTS = env.RUNTIME === "pi" ? 100 : 10; // the Pi has the room; Cloudflare's free plan does not
      for (const old of keep.slice(0, -KEEP_SHOTS)) await env.STATE.delete(`shot:${d.id}:${old.id}`);
      d.shots = keep.slice(-KEEP_SHOTS).filter((s) => Date.now() - s.at < 7 * 86400 * 1000);
      await putJSON(env, key, d);
      return json({ ok: true });
    }
    if (url.pathname === "/agent/play-token") {
      const result = await playToken(env);
      // Errors are answered normally (with "error"): a 5xx here made phones think the Pi was down and switch to the backup.
      return json(result, 200);
    }

    if (url.pathname === "/agent/redeem") {
      // One-time codes unlock features inside the phone app (install an APK, browse freely for a while).
      const type = body.type;
      const code = String(body.code || "").toUpperCase();
      const stored = ["install", "freebrowse", "playstore"].includes(type) && /^[0-9A-F]{8}$/.test(code)
        ? await getJSON(env, `code:${type}:${code}`, null)
        : null;
      if (!stored || (stored.deviceId && stored.deviceId !== d.id)) return json({ error: "Invalid or expired code" }, 403);
      await env.STATE.delete(`code:${type}:${code}`);
      d.results = [...(d.results || []), { id: randomHex(6), type: `code:${type}`, ok: true, msg: "one-time code used on the phone", at: Date.now() }].slice(-30);
      await putJSON(env, key, d);
      return json(type === "freebrowse" || type === "playstore" ? { ok: true, minutes: stored.minutes || 60 } : { ok: true });
    }

    let dirty = false;
    // What the record looked like when this check-in read it: anything the dashboard saves while it runs is kept (see below).
    const atStart = { config: JSON.stringify(d.config || null), masterRev: d.masterRev || 0, queue: new Set((d.queue || []).map((c) => c.id)) };
    const toAlert = []; // things worth telling the administrator about, sent once the record is saved
    const now = Date.now();
    if (now - (d.lastSeen || 0) > LAST_SEEN_WRITE_MS) dirty = true;
    d.lastSeen = now;
    liveSeen.set(d.id, now);
    // Which server the phone used this time (shown as "via Raspberry Pi / Cloudflare"); saved only when it changes.
    const viaNow = viaOf(env, body);
    if (d.via !== viaNow) { d.via = viaNow; dirty = true; }

    if (Array.isArray(body.packages)) {
      const pk = body.packages
        .filter((p) => p && typeof p.p === "string")
        .map((p) => ({ p: p.p, l: String(p.l || p.p).slice(0, 80), s: !!p.s, h: !!p.h, ...(Number.isInteger(p.c) && p.c >= 0 && p.c <= 20 && { c: p.c }), ...(typeof p.k === "string" && /^[A-Z_]{2,40}$/.test(p.k) && { k: p.k }), ...(Number.isInteger(p.i) && p.i > 10000 && p.i < 40000 && { i: p.i }), ...(p.u === 1 && { u: 1 }), ...(p.v === 1 && { v: 1 }), ...(p.w === 1 && { w: 1 }), ...(p.a === 1 && { a: 1 }), ...(typeof p.o === "string" && /^[A-Za-z0-9_.]{3,120}$/.test(p.o) && { o: p.o }) }))
        .sort((a, b) => a.p.localeCompare(b.p));
      if (JSON.stringify(pk) !== JSON.stringify(d.packages)) {
        // A new app on a phone that already reported its apps: tell the parent.
        if (Array.isArray(d.packages) && d.packages.length) {
          const had = new Set(d.packages.map((p) => p.p));
          for (const p of pk.filter((x) => !had.has(x.p) && !x.s).slice(0, 5)) toAlert.push({ kind: "apps", text: `New app installed: ${p.l}` + madeFrom(p) });
        }
        d.packages = pk;
        dirty = true;
      }
    }
    if (body.info && typeof body.info === "object") {
      // Battery % and signal strength change constantly; they ride along with the next real write
      // instead of using up Workers KV's free write allowance.
      const stable = (i) => JSON.stringify({ ...i, battery: undefined, wifi: i.wifi ? { ssid: i.wifi.ssid, transport: i.wifi.transport } : undefined });
      if (stable(body.info) !== stable(d.info || {})) dirty = true;
      d.info = body.info;
    }
    // Its last word: it is being let go. What still waited for it is dropped, or a reconnect weeks later would run it (a wipe, say).
    const letGo = Array.isArray(body.results) && body.results.some((r) => r && r.type === "release" && r.ok);
    if (letGo) d.queue = [];
    if (Array.isArray(body.results) && body.results.length) {
      const done = new Set(body.results.map((r) => r.id));
    const scan = body.results.filter((r) => r && r.type === "listSystemApps" && r.ok).pop();
    if (scan) {
      let list = [];
      try { list = JSON.parse(scan.msg); } catch { /* not a list */ }
      if (Array.isArray(list) && list.length) await putJSON(env, `systemApps:${d.id}`, { at: now, list: list.filter((x) => x && /^[A-Za-z0-9_.]{1,200}$/.test(x.p || "")).slice(0, 1500).map((x) => ({ p: x.p, l: String(x.l || x.p).slice(0, 80), ...(x.h ? { h: 1 } : {}) })) });
    }
      d.inflight = (d.inflight || []).filter((c) => !done.has(c.id));
      for (const r of body.results) {
        if (r.type === "setPin") d.adminPin = r.ok && d.adminPin ? { ...d.adminPin, ok: true } : null;
        if (r.type === "clearPin" && r.ok) d.adminPin = null;
      }
      d.results = [...(d.results || []), ...body.results.slice(0, 20).map((r) => ({ ...r, at: now }))];
      // LockGuard's own updates may not push out what happened to an app the parent sent: only the last two of them are kept.
      const own = d.results.filter((r) => r.type === "updateAgent" || (r.type === "install-result" && /^com\.familymdm\.agent: done$/.test(String(r.msg || "")))).slice(0, -4);
      d.results = d.results.filter((r) => !own.includes(r)).slice(-30);
      dirty = true;
    }
    const hoursNow = {}; // more time a group of apps got by itself during this check-in (kept the same way)
    const abeApprovedNow = []; // pages Abe approved during this check-in (kept even if the dashboard saved meanwhile)
    let { cfg: config, seeded } = await configOf(env, d);
    if (seeded) dirty = true;
    // An app installed through LockGuard (sent from the dashboard, or a held app file that was approved) is allowed: "new apps
    // wait for you" must not hide what the parent installed (seen on the A16: an app installed from a link stayed hidden).
    // Only apps with no rule yet; LockGuard's own updates are left out. Only when the install came from the dashboard (an
    // "install" or "installHeld" command in the last 15 minutes): an app the child installed with a code still waits for you.
    const fromDashboard = (d.results || []).some((r) => (r.type === "install" || r.type === "installHeld") && now - (r.at || 0) < 15 * 60 * 1000);
    const installedNow = (fromDashboard && Array.isArray(body.results) ? body.results : [])
      .map((r) => (r && r.type === "install-result" && r.ok !== false ? /^([A-Za-z0-9_.]{1,200}): done$/.exec(String(r.msg || "")) : null))
      .filter(Boolean).map((m) => m[1]).filter((p) => p !== "com.familymdm.agent");
    const newlyAllowed = installedNow.filter((p) => !(config.apps || {})[p]);
    if (newlyAllowed.length) {
      const apps = { ...(config.apps || {}) };
      for (const p of newlyAllowed) {
        const known = (d.packages || []).find((x) => x.p === p);
        apps[p] = { mode: "allow", label: (known && known.l) || p };
      }
      config = normalizeConfig({ ...config, apps });
      d.config = config;
      d.known = [...new Set([...(d.known || []), ...newlyAllowed])];
      d.pushLog = [...(d.pushLog || []), { at: now, changes: [`Allowed (installed by you): ${newlyAllowed.join(", ")}`] }].slice(-30);
      dirty = true;
    }
    // Settings changed on the phone's own Administrator screen (same settings as the dashboard).
    // Each change has a number; a change is taken once, and only while the dashboard allows the
    // phone to be managed from itself ("The dashboard inside the phone" on).
    const cp = body.configPatch;
    if (cp && typeof cp === "object" && cp.values && typeof cp.values === "object" && Number(cp.rev) > (d.configPatchRev || 0)) {
      d.configPatchRev = Number(cp.rev);
      dirty = true;
      if (config.phoneDashboard || env.RUNTIME === "phone") { // "phone": the server inside a phone, whose own screen is the dashboard
        const patch = {};
        // "full": changes made on the phone's Administrator screen (the dashboard page itself, behind the master code)
        // while it was offline -- any setting. Otherwise only the settings the old Rules screen has.
        const keys = cp.full === true ? Object.keys(cp.values).filter((k) => k !== "phoneDashboard") : PHONE_EDITABLE;
        for (const k of keys) if (Object.prototype.hasOwnProperty.call(cp.values, k)) patch[k] = cp.values[k] === null ? undefined : cp.values[k];
    // SafeSearch is on unless switched off: the phone's switch maps onto that.
    if (Object.prototype.hasOwnProperty.call(patch, "safeSearch")) patch.safeSearchOff = patch.safeSearch !== true;
        const next = normalizeConfig({ ...config, ...patch });
        if (next.approveNew && !config.approveNew) d.known = (d.packages || []).map((p) => p.p);
        const changes = summarizeConfigChange(config, next);
        d.config = next;
        config = next;
        if (changes.length) {
          d.pushLog = [...(d.pushLog || []), { at: now, changes: changes.map((c) => "On the phone: " + c) }].slice(-30);
          await auditAdd(env, { who: `Phone "${d.name}"`, text: "Changed on the phone: " + changes.join("; ") });
        }
      }
    }
    const reported = (d.packages || []).map((p) => p.p);
    if (!Array.isArray(d.known)) {
      if (reported.length) {
        d.known = reported; // first report: whatever is already installed is the approved baseline
        dirty = true;
      }
    } else if (!config.approveNew && reported.some((p) => !d.known.includes(p))) {
      d.known = [...new Set([...d.known, ...reported])];
      dirty = true;
    }
    if (body.overrides && typeof body.overrides === "object" && Object.keys(body.overrides).length && Number(body.overridesRev) > 0 && Number(body.overridesRev) > (d.overridesPhoneRev || 0)) {
      d.overridesPhoneRev = Number(body.overridesRev); // compared with this phone's own last change, never with our clock (a phone's clock may be behind)
      // A change made on the phone itself becomes the real setting here, instead of a second,
      // parallel state that would otherwise keep silently winning over the dashboard forever --
      // the two are meant to mirror each other, not permanently disagree until someone remembers
      // "Clear phone-side changes" in Controls. Folding it into config now means a later dashboard
      // change isn't fighting a stale phone-side override it has no way to see.
      const changes = normalizeOverrides(body.overrides);
      for (const [pkg, mode] of Object.entries(changes)) {
        config.apps[pkg] = { mode, label: config.apps[pkg]?.label };
      }
      d.config = config;
      // A strictly newer revision than what the phone just sent is what makes its own
      // adoptOverrides() actually replace its local copy with this empty one below, instead of
      // ignoring it as an "older" echo of what it already has.
      d.overrides = {};
      d.overridesRev = Date.now();
      dirty = true;
    }
    if (body.restrictionOverrides && typeof body.restrictionOverrides === "object" && Object.keys(body.restrictionOverrides).length && Number(body.restrictionOverridesRev) > 0 && Number(body.restrictionOverridesRev) > (d.restrictionOverridesPhoneRev || 0)) {
      d.restrictionOverridesPhoneRev = Number(body.restrictionOverridesRev); // not compared with our clock
      // Same mirroring as app overrides above: a restriction flipped on the phone's own
      // Administrator screen becomes the real dashboard setting, not a second state that would
      // otherwise silently disagree with the dashboard forever.
      const restrictions = { ...config.restrictions };
      for (const [key, on] of Object.entries(body.restrictionOverrides)) {
        const cfgKey = RESTRICTION_BY_KEY[key];
        if (cfgKey) restrictions[cfgKey] = !!on;
      }
      config.restrictions = restrictions;
      d.config = config;
      // Strictly newer than what the phone just sent, so its own adoptRestrictionOverrides()
      // replaces its local copy with this empty one instead of ignoring it as an older echo.
      d.restrictionOverrides = {};
      d.restrictionOverridesRev = Date.now();
      dirty = true;
    }
    if (Number(body.homeScreenRev) > (d.homeScreenRev || 0)) {
      // Turned on (or off) from the phone's own Admin screen, same mirroring as app overrides
      // above: it becomes the real dashboard setting, not a value that gets silently stomped by
      // whatever this device's next ordinary sync would otherwise have sent back down.
      config.homeScreen = !!body.homeScreenValue;
      d.config = config;
      d.homeScreenRev = Number(body.homeScreenRev);
      dirty = true;
    }
    if (Number(body.hideAppIconRev) > (d.hideAppIconRev || 0)) {
      // Same mirroring again, for the app icon's own hide/show toggle.
      config.hideAppIcon = !!body.hideAppIconValue;
      d.config = config;
      d.hideAppIconRev = Number(body.hideAppIconRev);
      dirty = true;
    }
    if (Number(body.dnsFilterNotifTitleRev) > (d.dnsFilterNotifTitleRev || 0)) {
      // Same mirroring again, for the DNS filter notification's title.
      config.dnsFilterNotifTitle = String(body.dnsFilterNotifTitleValue || "").slice(0, 100);
      d.config = config;
      d.dnsFilterNotifTitleRev = Number(body.dnsFilterNotifTitleRev);
      dirty = true;
    }
    if (Number(body.dnsFilterNotifTextRev) > (d.dnsFilterNotifTextRev || 0)) {
      // Same mirroring again, for the DNS filter notification's own text.
      config.dnsFilterNotifText = String(body.dnsFilterNotifTextValue || "").slice(0, 100);
      d.config = config;
      d.dnsFilterNotifTextRev = Number(body.dnsFilterNotifTextRev);
      dirty = true;
    }
    if (Number(body.hideKioskAdminRev) > (d.hideKioskAdminRev || 0)) {
      // Same mirroring again, for home screen mode's own Administrator-button hide/show toggle.
      config.hideKioskAdmin = !!body.hideKioskAdminValue;
      d.config = config;
      d.hideKioskAdminRev = Number(body.hideKioskAdminRev);
      dirty = true;
    }
    if (Number(body.browserAddonRev) > (d.browserAddonRev || 0)) {
      // Same mirroring again, for the Browser add-on's own on/off toggle.
      config.browserAddonEnabled = !!body.browserAddonValue;
      d.config = config;
      d.browserAddonRev = Number(body.browserAddonRev);
      dirty = true;
    }
    if (Number(body.wholeAppBlocklistRev) > (d.wholeAppBlocklistRev || 0)) {
      // Same mirroring again, for the whole-app blocklist (Blocking > Block Whole Apps).
      config.wholeAppBlocklist = normalizeWholeAppBlocklist(body.wholeAppBlocklistValue);
      d.config = config;
      d.wholeAppBlocklistRev = Number(body.wholeAppBlocklistRev);
      dirty = true;
    }
    if (Number(body.dnsBlocklistRev) > (d.dnsBlocklistRev || 0)) {
      // Same mirroring again, for the DNS Hostname Block list -- edited either on the dashboard
      // or directly on the phone's own Administrator panel.
      // The phone's list also holds what closed along with something else (a blocked app's servers). Only what the parent put there is kept.
      const own = new Set(config.dnsBlocklist || []), along = new Set((buildAgentPolicy(config, (d.packages || []).map((p) => p.p), rulesOpts(d)).dnsBlocklist || []).filter((x) => !own.has(x)));
      config.dnsBlocklist = normalizeDnsBlocklist(body.dnsBlocklistValue).filter((x) => !along.has(x));
      d.config = config;
      d.dnsBlocklistRev = Number(body.dnsBlocklistRev);
      dirty = true;
    }
    if (Number(body.dnsAllowlistRev) > (d.dnsAllowlistRev || 0)) {
      // Same mirroring again, for the DNS Hostname Allow list (overrides DNS Hostname Block).
      config.dnsAllowlist = normalizeDnsAllowlist(body.dnsAllowlistValue);
      d.config = config;
      d.dnsAllowlistRev = Number(body.dnsAllowlistRev);
      dirty = true;
    }
    if (Number(body.networkBlocklistRev) > (d.networkBlocklistRev || 0)) {
      // Same mirroring again, for Block Whole Network (cuts an app's network off entirely,
      // unlike wholeAppBlocklist which stops it running at all). No dashboard editor for this
      // yet -- phone-only -- but the sync plumbing is here now so adding one later is pure UI.
      config.networkBlocklist = normalizeWholeAppBlocklist(body.networkBlocklistValue);
      d.config = config;
      d.networkBlocklistRev = Number(body.networkBlocklistRev);
      dirty = true;
    }
    if (Number(body.perAppDnsAllowlistRev) > (d.perAppDnsAllowlistRev || 0)) {
      // The only exception to networkBlocklist, per package. Same no-dashboard-editor-yet note
      // as above.
      config.perAppDnsAllowlist = normalizePerAppDnsAllowlist(body.perAppDnsAllowlistValue);
      d.config = config;
      d.perAppDnsAllowlistRev = Number(body.perAppDnsAllowlistRev);
      dirty = true;
    }
    if (body.masterValue && Number(body.masterRev) > (d.masterRev || 0)
        && /^[0-9a-f]{32}$/.test(body.masterValue.salt || "") && /^[0-9a-f]{64}$/.test(body.masterValue.hash || "")) {
      // Changed on the phone itself (Administrator -> Device): becomes the real master code here
      // too, same mirroring as everything else above -- not a value the dashboard's own Settings
      // card would otherwise silently overwrite back to whatever it last had.
      d.master = { salt: body.masterValue.salt, hash: body.masterValue.hash, iterations: Number(body.masterValue.iterations) || MASTER_ITERATIONS };
      d.masterRev = Number(body.masterRev);
      // The code itself, when the phone knows it (chosen on the phone), so the dashboard can show it; otherwise unknown.
      d.masterCode = shownCode(body.masterValue.code);
      dirty = true;
    }
    if (typeof body.appCode === "string") {
      // The code the person chose to open the phone app; the administrator can see it on the dashboard.
      const code = body.appCode.slice(0, 32) || null;
      if (code !== (d.appCode || null)) {
        d.appCode = code;
        dirty = true;
      }
    }
    if (/^[0-9]{6,12}$/.test(body.fallbackCode || "") && body.fallbackCode !== d.fallbackCode) {
      // This phone's own always-on recovery code, generated once on the phone itself.
      d.fallbackCode = body.fallbackCode;
      dirty = true;
    }
    if (typeof body.syncPaused === "boolean" && body.syncPaused !== !!d.syncPaused) {
      // The phone itself decided to stop checking in (to save battery) or start again -- this is
      // its one chance to tell the dashboard that before it goes quiet.
      d.syncPaused = body.syncPaused;
      dirty = true;
    }
    if (Array.isArray(body.events) && body.events.length) {
      for (const e of body.events.slice(0, 40)) {
        if (e && (e.k === "security" || e.k === "watchdog")) toAlert.push({ kind: "tamper", text: String(e.m || "").slice(0, 200) });
        if (e && e.k === "sos") toAlert.push({ kind: "sos", text: "SOS: " + String(e.m || "").slice(0, 200) });
        if (e && (e.k === "checkin" || e.k === "place" || e.k === "speed")) toAlert.push({ kind: "places", text: String(e.m || "").slice(0, 200) });
      }
      // Before the list existed: start it with what the phone's log still has.
      d.attempts = addAttempts(d.attempts || addAttempts([], d.events), body.events.slice(0, 40));
      d.events = [...(d.events || []), ...body.events.slice(0, 40).map((e) => ({ k: String(e.k || "info").slice(0, 20), m: String(e.m || "").slice(0, 200), at: Number(e.at) || now }))].slice(-MAX_EVENTS);
      dirty = true;
    }
    // The phone's call log and texts log (each switched on per phone).
    const logRow = (x, types) => ({
      number: String((x && x.number) || "").slice(0, 40),
      ...(x && x.name ? { name: String(x.name).slice(0, 80) } : {}),
      type: types.includes(x && x.type) ? x.type : "other",
      at: Number(x && x.at) || now,
      ...(x && Number.isFinite(Number(x.secs)) ? { secs: Math.max(0, Math.round(Number(x.secs))) } : {}),
      ...(x && typeof x.text === "string" ? { text: x.text.slice(0, 310) } : {}),
    });
    if (Array.isArray(body.downloads)) {
      // What is downloaded on the phone (songs and videos), so the dashboard can list it and delete from the phone.
      d.downloads = body.downloads.slice(0, 300).filter((x) => x && typeof x === "object" && /^[A-Za-z0-9_-]{11}$/.test(String(x.id || "")))
        .map((x) => ({ id: String(x.id), t: String(x.t || "").slice(0, 120), k: x.k === "music" ? "music" : "video", at: Number(x.at) || 0, bytes: Math.max(0, Math.floor(Number(x.bytes) || 0)) }));
      d.downloadsAt = now;
      dirty = true;
    }
    if (Array.isArray(body.contacts)) {
      d.contacts = body.contacts.slice(0, 1000).filter((x) => x && typeof x === "object")
        .map((x) => ({ name: String(x.name || "").slice(0, 80), number: String(x.number || "").slice(0, 40) }));
      d.contactsAt = now;
      dirty = true;
    }
    if (Array.isArray(body.calls) && body.calls.length) {
      d.calls = [...(d.calls || []), ...body.calls.slice(0, 150).map((x) => logRow(x, ["in", "out", "missed", "voicemail", "rejected", "blocked"]))].slice(-MAX_CALLS);
      dirty = true;
    }
    if (config.textStrangers && (config.textLog || config.strictComms)) {
      if (!d.strangersFrom) { d.strangersFrom = now; dirty = true; } // the past week that arrives first is not news
      for (const x of newTexters(body.texts, d.texts, config.callNumbers, d.contacts, d.strangersFrom))
        toAlert.push({ kind: "messages", text: "A number that is not in the contacts texted for the first time: " + x.number + (x.text ? ": " + x.text.slice(0, 160) : "") });
    } else if (d.strangersFrom) { delete d.strangersFrom; dirty = true; }
    if (Array.isArray(body.texts) && body.texts.length) {
      d.texts = [...(d.texts || []), ...body.texts.slice(0, 150).map((x) => { const r = logRow(x, ["in", "out"]); delete r.secs; return r; })].slice(-MAX_TEXTS);
      dirty = true;
    }
    // Searches typed on the phone (with "Keep a list of searches" on).
    if (config.recordSearches && Array.isArray(body.searches) && body.searches.length) {
      const add = body.searches.slice(0, 50).filter((x) => x && typeof x.q === "string" && x.q.trim())
        .map((x) => ({ app: String(x.app || "").slice(0, 100), q: x.q.trim().slice(0, 200), at: Number(x.at) || now }));
      d.searches = [...(d.searches || []), ...add].slice(-300);
      dirty = true;
    }
    // Photo alerts: a new photo on the phone may show nudity (checked on the phone; the photo never comes here).
    if (config.noteImages && Array.isArray(body.nudity)) {
      const notes = body.nudity.slice(0, 50).filter((x) => x && x.note).map((x) => ({ folder: String(x.folder || "").slice(0, 80), score: Math.max(0, Math.min(100, Math.round(Number(x.score) || 0))), at: Number(x.at) || now, note: true }));
      if (notes.length) {
        d.nudityAlerts = [...(d.nudityAlerts || []), ...notes].slice(-100);
        toAlert.push({ kind: "messages", text: "A picture in a notification from " + (notes[0].folder || "an app") + " may show nudity. The notification was taken away" + (notes.length > 1 ? " (" + notes.length + " of them)." : ".") });
        dirty = true;
      }
    }
    if (config.nudityAlerts && Array.isArray(body.nudity) && body.nudity.length) {
      const add = body.nudity.slice(0, 50).filter((x) => x && typeof x === "object" && !x.note)
        .map((x) => ({ folder: String(x.folder || "").slice(0, 80), score: Math.max(0, Math.min(100, Math.round(Number(x.score) || 0))), at: Number(x.at) || now, ...(x.video ? { video: true } : {}) }));
      if (add.length) {
        const kind = add.every((x) => x.video) ? "video" : add.some((x) => x.video) ? "photo or video" : "photo";
        d.nudityAlerts = [...(d.nudityAlerts || []), ...add].slice(-100);
        toAlert.push({ kind: "messages", text: (add.length === 1 ? "A new " + kind : add.length + (kind === "video" ? " new videos" : kind === "photo" ? " new photos" : " new photos and videos")) + " on the phone may show nudity" + (add[0].folder ? " (" + add[0].folder + ")" : "") + (add.length === 1 ? ". It stays on the phone." : ". They stay on the phone.") });
        dirty = true;
      }
    }
    // YouTube videos watched (with "Keep a list of YouTube videos" on).
    if (config.recordVideos && Array.isArray(body.videos) && body.videos.length) {
      const add = body.videos.slice(0, 50).filter((x) => x && typeof x.title === "string" && x.title.trim())
        .map((x) => ({ title: x.title.trim().slice(0, 200), at: Number(x.at) || now, ...(x.app === "tiktok" ? { app: "tiktok" } : {}), ...(x.by ? { by: String(x.by).slice(0, 80) } : {}) }));
      d.videos = [...(d.videos || []), ...add].slice(-300);
      dirty = true;
    }
    // Message alerts: worrying words found on the phone (in a chat on the screen), and in texts sent here.
    const newMsgAlerts = [];
    if ((config.messageAlerts || config.privateAlerts) && Array.isArray(body.msgAlerts)) {
      for (const x of body.msgAlerts.slice(0, 40)) {
        if (!x || typeof x !== "object") continue;
        newMsgAlerts.push({ app: String(x.app || "").slice(0, 100), word: String(x.word || "").slice(0, 60), text: String(x.text || "").slice(0, 320), at: Number(x.at) || now,
          ...(typeof x.by === "string" && x.by ? { by: x.by.slice(0, 80) } : {}), ...(typeof x.chat === "string" && x.chat ? { chat: x.chat.slice(0, 80) } : {}), ...(x.secret ? { secret: true, text: "" } : {}) });
      }
    }
    if (config.messageAlerts && Array.isArray(body.texts)) {
      const words = messageWordList(config);
      for (const x of body.texts.slice(0, 150)) {
        const word = x && typeof x.text === "string" ? matchMessageWord(x.text, words) : null;
        if (word) newMsgAlerts.push({ app: "texts", word, text: x.text.slice(0, 320), who: String(x.name || x.number || "").slice(0, 80), ...(x.type === "out" ? { by: "me" } : x.type === "in" ? { by: "them" } : {}), at: Number(x.at) || now });
      }
    }
    if (newMsgAlerts.length) {
      d.msgAlerts = [...(d.msgAlerts || []), ...newMsgAlerts].slice(-100);
      for (const m of newMsgAlerts) toAlert.push({ kind: "messages", text: m.secret ? `Private details: ${m.word} was written in ${appName(m.app)}${m.chat ? `, chat "${m.chat}"` : ""}` : `Worrying words ("${m.word}") in ${appName(m.app)}${m.chat ? `, chat "${m.chat}"` : ""}${m.by === "me" ? ", written on this phone" : m.by === "them" ? ", written to this phone" : m.by ? `, written by ${m.by}` : ""}: ${m.text.slice(0, 200)}` });
      dirty = true;
    }
    if (Array.isArray(body.locations) && body.locations.length) {
      // Location history (switched on per phone), and "arrived at / left" a saved place.
      const fixes = body.locations.slice(-30)
        .map((f) => ({ lat: Number(f && f.lat), lon: Number(f && f.lon), acc: Number(f && f.accuracy) || 0, at: Number(f && f.at) || now, ...(f && (f.why === "sos" || /^at:\d\d:\d\d$/.test(f.why || "")) ? { why: f.why } : {}), ...(f && Number(f.old) > 0 ? { old: Math.round(Number(f.old)) } : {}) }))
        .filter((f) => Number.isFinite(f.lat) && Number.isFinite(f.lon) && Math.abs(f.lat) <= 90 && Math.abs(f.lon) <= 180);
      if (fixes.length) {
        d.locations = [...(d.locations || []), ...fixes].slice(-MAX_LOCATIONS);
        for (const f of fixes) if (String(f.why || "").startsWith("at:")) toAlert.push({ kind: "places", text: locationAtText(f, (d.config || {}).places) });
        const latest = fixes[fixes.length - 1];
        if (latest.acc <= 500) { // a rough fix would make up arrivals and departures
          const inside = placesAt((d.config || {}).places, latest).map((p) => p.name);
          const before = Array.isArray(d.inPlaces) ? d.inPlaces : inside; // the first fix only sets the starting point
          const moves = [...inside.filter((n) => !before.includes(n)).map((n) => "Arrived at " + n), ...before.filter((n) => !inside.includes(n)).map((n) => "Left " + n)];
          for (const m of moves) toAlert.push({ kind: "places", text: m });
          if (moves.length) d.events = [...(d.events || []), ...moves.map((m) => ({ k: "place", m, at: latest.at }))].slice(-MAX_EVENTS);
          d.inPlaces = inside;
        }
        dirty = true;
      }
    }
    if (Array.isArray(body.trafficLog) && body.trafficLog.length) {
      // Every DNS query and TLS SNI hostname DnsFilterVpnService saw, mirrored up from the
      // phone's own Traffic Log (Blocking > Traffic Log) so it's visible from the dashboard too,
      // not just on the phone itself.
      d.trafficLog = [
        ...(d.trafficLog || []),
        ...body.trafficLog.slice(0, 60).map((e) => ({
          time: Number(e.time) || now,
          kind: String(e.kind || "").slice(0, 10),
          host: String(e.host || "").slice(0, 255),
          uid: Number.isFinite(Number(e.uid)) ? Number(e.uid) : -1,
          app: String(e.app || "").slice(0, 200),
          blocked: !!e.blocked,
          ...(e.wifi === true ? { wifi: true } : {}),
        })),
      ].slice(-MAX_TRAFFIC_LOG);
      d.siteHistory = addSiteHistory(d.siteHistory, body.trafficLog.slice(0, 60), now);
      dirty = true;
    }
    // Taken back on the phone: "time", "app:com.game", "site:https://...". Neither shown any more nor sent to the parent as something new.
    const cancelled = new Set((Array.isArray(body.cancelRequests) ? body.cancelRequests : []).slice(0, 40).map((k) => String(k).slice(0, 505)));
    if (cancelled.size) {
      const had = (d.appRequests || []).length + (d.siteRequests || []).length;
      d.appRequests = (d.appRequests || []).filter((r) => !cancelled.has(r.key));
      d.siteRequests = (d.siteRequests || []).filter((r) => !cancelled.has("site:" + r.url));
      if (d.appRequests.length + d.siteRequests.length !== had) dirty = true;
    }
    for (const k of ["appRequests", "siteRequests"]) if (Array.isArray(body[k])) body[k] = body[k].filter((r) => r && r.cancelled !== true); // taken back before it was sent
    if (Array.isArray(body.siteRequests) && body.siteRequests.length) {
      // Pages the person tried to open that weren't on the allowlist (with the child's own message,
      // if any); shown on the dashboard to approve or deny.
      const existing = freshRequests(d.siteRequests);
      const urls = new Set(existing.map((r) => r.url));
      const added = siteRequestsFrom(body.siteRequests, urls, now);
      if (added.length) {
        // Pages Abe read on the phone and found clearly harmless open by themselves, if the parent turned that on.
        const auto = abeApproves(d, added, now);
        const rest = added.filter((r) => !auto.some((a) => a.url === r.url));
        d.siteRequests = [...existing, ...rest].slice(-30);
        for (const r of rest) toAlert.push({ kind: "requests", ask: askOf(d.id, "site", r), text: `Asked to open ${r.url}${r.minutes ? " for " + minutesWords(r.minutes) : ""}${r.note ? " — \"" + r.note + "\"" : ""}${r.abe ? " (Abe: " + r.abe.w + ")" : ""}` });
        for (const a of auto) toAlert.push({ kind: "requests", text: `Abe approved ${a.url} by himself: ${a.why}` });
        if (auto.length) abeApprovedNow.push(...auto);
        dirty = true;
      }
    }
    if (body.usage && typeof body.usage === "object" && /^\d{4}-\d{2}-\d{2}$/.test(body.usage.day || "")) {
      // Today's screen time so far. It changes at every check-in, so it does not force a write by
      // itself (that would use up the free storage allowance): it rides along with the next real
      // write, which happens at least every ten minutes. A new day is always written.
      const u = body.usage;
      const entry = {
        total: Number.isInteger(u.total) ? Math.min(Math.max(u.total, 0), 1440) : 0,
        ok: u.ok !== false,
        // The day's allowance used per site (YouTube icons and the Browser): [{h, m, l}].
        sites: (Array.isArray(u.sites) ? u.sites : []).slice(0, 40)
          .filter((s) => s && typeof s.h === "string" && /^[a-z0-9.-]{3,100}$/.test(s.h))
          .map((s) => ({ h: s.h, m: Number.isInteger(s.m) ? Math.min(Math.max(s.m, 0), 1440) : 0, l: Number.isInteger(s.l) ? Math.min(Math.max(s.l, 0), 1440) : 0 })),
        apps: (Array.isArray(u.apps) ? u.apps : []).slice(0, 15)
          .filter((a) => a && PKG_RE.test(a.p || ""))
          .map((a) => {
            // w: when it was used, [[minute of the day it began, minutes], ...].
            const w = (Array.isArray(a.w) ? a.w : []).slice(0, 40).filter((x) => Array.isArray(x) && Number.isInteger(x[0]) && x[0] >= 0 && x[0] < 1440 && Number.isInteger(x[1]) && x[1] > 0 && x[1] <= 1440).map((x) => [x[0], x[1]]);
            return { p: a.p, l: String(a.l || a.p).slice(0, 60), m: Number.isInteger(a.m) ? Math.min(Math.max(a.m, 0), 1440) : 0, ...(w.length && { w }) };
          }),
        ...(Number(u.extraUntil) > now && { extraUntil: Number(u.extraUntil) }),
      };
      liveUse.set(d.id, { day: u.day, total: entry.total });
      const all = { ...(d.usage || {}) };
      if (!all[u.day]) dirty = true;
      all[u.day] = entry;
      // The exact times only for the last three days: the record is written often and should stay small.
      d.usage = Object.fromEntries(Object.entries(all).sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(0, 14)
        .map(([k, x], i) => [k, i > 2 && (x.apps || []).some((a) => a.w) ? { ...x, apps: x.apps.map(({ w, ...a }) => a) } : x]));
    }
    // An app that did not come from an app store has no internet until the parent says so. Asked once for each file; the question goes away when it was
    // answered, or the app is gone. (The full list is always under Apps, Rules.)
    {
      const shut = config.fileAppsOpen || !d.info || !Array.isArray(d.info.fileApps) ? [] : d.info.fileApps
        .filter((a) => a && a.st === "closed" && PKG_RE.test(a.p || "") && FILE_ID.test(a.f || "") && !(config.fileAppsLet || {})[a.p]).slice(0, 20);
      const now1 = new Set(shut.map((a) => a.p)), kept = (d.appRequests || []).filter((r) => r.kind !== "fileapp" || now1.has(r.pkg));
      const asked = new Set(d.fileAsked || []), fresh = shut.filter((a) => !asked.has(a.p + " " + a.f));
      if (kept.length !== (d.appRequests || []).length || fresh.length) {
        const names = new Set(fresh.map((a) => a.p));
        d.appRequests = [...kept.filter((r) => r.kind !== "fileapp" || !names.has(r.pkg)), ...fresh.map((a) => ({
          key: "fileapp:" + a.p, kind: "fileapp", pkg: a.p, label: String(a.l || a.p).slice(0, 80), at: now, f: a.f, ...(FILE_ID.test(a.s || "") ? { s: a.s } : {}), by: String(a.by || "file").slice(0, 40),
        }))].slice(-30);
        d.fileAsked = [...asked, ...fresh.map((a) => a.p + " " + a.f)].slice(-100);
        for (const a of fresh) toAlert.push({ kind: "requests", text: `${String(a.l || a.p).slice(0, 80)} isn't from an app store: it has no internet until you say so` });
        dirty = true;
      }
    }
    if (Array.isArray(body.appRequests) && body.appRequests.length) {
      // Asked for from the phone's own User screen: "open the Play Store", or one particular blocked app.
      const existing = freshRequests(d.appRequests, now, d.info && d.info.tz);
      const keys = new Set(existing.map((r) => r.key));
      const added = [];
      for (const r of body.appRequests.slice(0, 20)) {
        const end = askedUntil(r, now);
        if (!end) continue; // what it was about is over already (the phone was offline)
        const add = (x) => added.push({ ...x, ...end });
        const kind = r && (r.kind === "store" || r.kind === "time") ? r.kind : r && r.kind === "app" && PKG_RE.test(r.pkg || "") ? "app" : null;
        // "I did a chore": only a chore on the administrator's own list counts, and its minutes come from that list, never from the phone.
        const chore = r && r.kind === "chore" ? ((d.config && d.config.chores) || []).find((ch) => ch.id === r.pkg) : null;
        // An app that tried to install by itself through Android's installer directly (refused): pkg = that app.
        if (r && r.kind === "selfinstall" && PKG_RE.test(r.pkg || "")) {
          const reqKey = "selfinstall:" + r.pkg;
          if (keys.has(reqKey)) continue;
          keys.add(reqKey);
          add({ key: reqKey, kind: "selfinstall", pkg: r.pkg, label: String(r.label || r.pkg).slice(0, 80), at: now });
          continue;
        }
        // An app file that another app (Files, a browser) tried to install: pkg = the app in the file, or the one that opened it when Android did not say.
        if (r && r.kind === "filein" && PKG_RE.test(r.pkg || "")) {
          const reqKey = "filein:" + r.pkg;
          if (keys.has(reqKey)) continue;
          keys.add(reqKey);
          add({ key: reqKey, kind: "filein", pkg: r.pkg, label: String(r.label || r.pkg).slice(0, 80), by: String(r.by || "").slice(0, 60), named: r.named === true, at: now });
          continue;
        }
        // An app asked for in LockGuard's own store (outside the open categories, or the parent checks each one).
        if (r && r.kind === "storeapp" && PKG_RE.test(r.pkg || "")) {
          const reqKey = "storeapp:" + r.pkg;
          if (keys.has(reqKey)) continue;
          keys.add(reqKey);
          add({ key: reqKey, kind: "storeapp", pkg: r.pkg, label: String(r.label || r.pkg).slice(0, 80), at: now, ...(askedNote(r) ? { note: askedNote(r) } : {}) });
          continue;
        }
        // An app file another app tried to install, held on the phone until approved (pkg = the held file's id).
        if (r && r.kind === "install" && /^[a-z0-9]{6,20}$/.test(r.pkg || "")) {
          const reqKey = "install:" + r.pkg;
          if (keys.has(reqKey)) continue;
          keys.add(reqKey);
          add({ key: reqKey, kind: "install", pkg: r.pkg, label: String(r.label || "An app").slice(0, 160), at: now });
          continue;
        }
        if (chore) {
          const reqKey = "chore:" + chore.id;
          if (keys.has(reqKey)) continue;
          keys.add(reqKey);
          add({ key: reqKey, kind: "chore", pkg: chore.id, label: chore.name, minutes: chore.minutes, at: now });
          continue;
        }
        if (!kind) continue;
        const reqKey = kind === "app" ? "app:" + r.pkg : kind === "store" && PKG_RE.test(r.pkg || "") ? "store:" + r.pkg : kind;
        const own = kind === "app" ? ((config || {}).appPauses || {})[r.pkg] : null, held = own && own.until > now && !(own.open > now) ? own : null;
        if (held && held.given) continue; // they had their minutes in this pause
        const mins = held && held.ask ? Math.min(askedMinutes(r) || held.ask, held.ask) : askedMinutes(r), note = askedNote(r), why = note ? { note } : {};
        if (keys.has(reqKey)) {
          // Asked again: for another length of time, or with a reason. It takes the place of the first one (the same one sent twice changes nothing).
          const at = existing.findIndex((x) => x.key === reqKey);
          if (at < 0 || ((existing[at].minutes || 0) === (mins || 0) && (existing[at].note || "") === note)) continue;
          existing.splice(at, 1);
        }
        // Closed by the hours of its group: what they get is the minutes of that group, for the whole group.
        const grp = kind === "app" ? groupOf(config, r.pkg, now, d.info && d.info.tz, r.label, appKinds(phoneApps(d))[r.pkg]) : null;
        if (grp) {
          if (!grp.ask) continue;
          const label = String(r.label || r.pkg).slice(0, 80);
          if (grp.askEnd && now >= grp.askEnd) { // asked just too late: the time to ask is over for tonight
            noteAnswer(d, label, false, now);
            dirty = true;
            continue;
          }
          if (grp.auto && !grp.given && !hoursNow[grp.id]) {
            const until = groupUntil(config, grp.id, grp.ask, now, d.info && d.info.tz);
            hoursNow[grp.id] = until;
            d.config = { ...d.config, appHoursMore: { ...(d.config.appHoursMore || {}), [grp.id]: until } };
            noteAnswer(d, label, true, now, { until });
            toAlert.push({ kind: "requests", text: `${grp.name}: ${grp.askTo ? "open a little longer" : grp.ask + " more minutes"} ${groupAtNight(grp) ? "tonight" : "today"}, given by itself (asked for ${label})` });
            dirty = true;
            continue;
          }
          if (hoursNow[grp.id]) continue; // the same check-in: the group is open already
          keys.add(reqKey);
          added.push({ key: reqKey, kind, pkg: r.pkg, label, at: now, minutes: grp.ask, group: grp.id, groupName: grp.name, ...why, ...end, ...(grp.askEnd ? { askTo: grp.askTo, until: grp.askEnd } : {}) });
          continue;
        }
        keys.add(reqKey);
        add(kind === "store" && PKG_RE.test(r.pkg || "") ? { key: reqKey, kind, pkg: r.pkg, label: String(r.label || r.pkg).slice(0, 80), at: now, ...(mins ? { minutes: mins } : {}), ...(r.update === true ? { update: true } : {}), ...why } : kind !== "app" ? { key: reqKey, kind, at: now, ...(mins ? { minutes: mins } : {}), ...why } : { key: reqKey, kind, pkg: r.pkg, label: String(r.label || r.pkg).slice(0, 80), at: now, ...(mins ? { minutes: mins } : {}), ...why });
      }
      if (added.length) {
        d.appRequests = [...existing, ...added].slice(-30);
        for (const r of added) toAlert.push({ kind: "requests", ask: askOf(d.id, "app", r), text: (r.kind === "filein" ? `Wants to install ${r.label}${r.named && r.label !== r.pkg ? " (" + r.pkg + ")" : ""}, a file opened in ${r.by}` : r.kind === "store" ? (r.update ? `Asked to update ${r.label || r.pkg}` : r.label ? `Asked for the Play Store to update ${r.label}` : "Asked to open the Play Store") : r.kind === "time" ? "Asked for more screen time" + (r.minutes ? ": " + minutesWords(r.minutes) : "") : r.kind === "chore" ? `Did a chore: ${r.label} (+${r.minutes} min)` : r.kind === "install" ? `Wants to install: ${r.label}` : r.kind === "storeapp" ? `Wants an app from the store: ${r.label}` : r.kind === "selfinstall" ? `${r.label} tried to install by itself` : `Asked for the app ${r.label}${r.minutes ? " for " + minutesWords(r.minutes) : ""}`) + (r.note ? `: "${r.note}"` : "") });
        dirty = true;
      }
    }
    if (Array.isArray(body.messages) && body.messages.length) {
      // Free-text messages from the phone (bug reports, questions, anything) for the administrator to read.
      const added = body.messages
        .slice(0, 10)
        .map((m) => String((m && m.msg) || "").trim().slice(0, 1000))
        .filter(Boolean)
        .map((msg) => ({ id: randomHex(6), msg, at: now }));
      if (added.length) {
        d.messages = [...(d.messages || []), ...added].slice(-20);
        for (const m of added) toAlert.push({ kind: "requests", text: `Message: ${m.msg.slice(0, 300)}` });
        dirty = true;
      }
    }
    // A command the phone never confirmed (an app update replaces the very app that would report back) stops showing as "waiting" after an hour.
    if ((d.inflight || []).some((c) => now - (c.at || 0) > 3600 * 1000)) {
      d.inflight = d.inflight.filter((c) => now - (c.at || 0) <= 3600 * 1000);
      dirty = true;
    }
    // Automatic updates, for the phones that have them switched on (new phones do; older ones keep what they have): a phone that is behind
    // the newest build is told to update, so a fix reaches it even when nobody presses Update and its own timer has not fired.
    if (!letGo && config.autoUpdate === true && d.info && Number.isInteger(d.info.versionCode) && !(d.queue || []).some((c) => c.type === "updateAgent")) {
      const lv = await latestAgentCached(env, now);
      // A build it was not told about yet: at once. The same one again: only after a while.
      if (lv && d.info.versionCode < lv.versionCode && (d.autoUpdateBuild !== lv.versionCode || now - (d.autoUpdateAt || 0) > AUTO_UPDATE_EVERY_MS)) {
        d.queue = [...(d.queue || []), { id: randomHex(6), type: "updateAgent", args: {}, auto: true }];
        d.autoUpdateAt = now;
        d.autoUpdateBuild = lv.versionCode;
        dirty = true;
      }
    }
    const commands = d.queue || [];
    if (commands.length) {
      d.queue = [];
      d.inflight = [...(d.inflight || []), ...commands.map((c) => ({ id: c.id, type: c.type, at: now }))].slice(-10);
      dirty = true;
    }
    if (body.icons && typeof body.icons === "object") {
      // App icons are shared by every device; store each package's icon once.
      for (const [pkg, b64] of Object.entries(body.icons).slice(0, MAX_ICONS_PER_SYNC)) {
        if (PKG_RE.test(pkg) && typeof b64 === "string" && b64.length <= MAX_ICON_B64 && B64_RE.test(b64) && !(await env.STATE.get(`icon:${pkg}`))) {
          await env.STATE.put(`icon:${pkg}`, b64);
        }
      }
    }
    if (dirty) {
      // The phone checks in every few seconds while the dashboard is open. A code, setting or command the parent saved
      // after this check-in read the record must not be written over by it (codes vanished from the dashboard this way).
      const latest = await getJSON(env, key, null);
      if (latest) mergeDashboardChanges(d, latest, atStart);
      for (const a of abeApprovedNow) { d.config.sites = d.config.sites || {}; if (!d.config.sites[a.key]) d.config.sites[a.key] = a.entry; }
      if (Object.keys(hoursNow).length) d.config = { ...d.config, appHoursMore: { ...(d.config.appHoursMore || {}), ...hoursNow } };
      await putJSON(env, key, d);
    }
    if (abeApprovedNow.length || Object.keys(hoursNow).length) config = normalizeConfig(d.config);
    if (toAlert.length) {
      const a = await getAlerts(env);
      const told = toAlert.filter((x) => x.kind === "sos" || a[x.kind]), lines = told.map((x) => x.text); // a call for help always goes out
      if (alertsOn(a) && lines.length) {
        const p = sendAlert(env, d.name, lines.join("\n"), a, { urgent: toAlert.some((x) => x.kind === "sos"), ask: told.length === 1 ? told[0].ask || null : null });
        if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
        else await p;
      }
    }

    // A filter schedule swaps the level during its hours, in the phone's own time.
    // Scheduled settings ("block YouTube on weekdays 3-6 PM", "no internet every night") are on during their time, in the
    // phone's own time; resyncAt tells the phone when that next changes, so it asks again right then.
    const planned = applySettingPlans(config, now, d.info && d.info.tz);
    const level = effectiveFilter(planned.config, now, d.info && d.info.tz);
    const effective = level === planned.config.browserFilter ? planned.config : { ...planned.config, browserFilter: level };
    const policy = buildAgentPolicy(await shareInto(env, d, effective, now), reported, rulesOpts(d));
    policy.browserFilterBase = filterFor(env, effective).base;
    if (planned.next) policy.resyncAt = planned.next;
    if (config.homeScreen) policy.customIcons = (await env.STATE.get("iconIndex", "json")) || {};
    const master = d.master || null;
    const logoRev = await cachedLogoRev(env);
    return json({ policy, config, cfgAt: d.cfgAt || 0, deviceName: d.name, configPatchRev: d.configPatchRev || 0, requestAnswers: d.requestAnswers || [], askNotes: true, unlockCode: d.unlockCode || null, commands, pollSeconds: await pollFor(env, now), overrides: d.overrides || {}, overridesRev: d.overridesRev || 0, restrictionOverrides: d.restrictionOverrides || {}, restrictionOverridesRev: d.restrictionOverridesRev || 0, master, logoRev, servers: serversFor(env), ...(env.APP_DASH ? { dash: env.APP_DASH.version } : {}) });
  }
  return json({ error: "Not found" }, 404);
}

// ---- standalone Browser API (per-device bearer token, no agent/MDM involved) ----
/** Requests sent from a phone or a Browser: the address and the child's own message (if any). */
/**
 * A check-in read the record at its start (atStart); latest is what is stored now. Takes over what only the
 * dashboard changes (the codes, a newer administrator code, settings the check-in itself left alone, commands
 * queued meanwhile), so a check-in never undoes a dashboard save. Exported for the tests.
 */
export function mergeDashboardChanges(d, latest, atStart) {
  d.unlockCode = latest.unlockCode ?? null;
  d.unlockCodeShown = latest.unlockCodeShown ?? null;
  if ((latest.masterRev || 0) > atStart.masterRev && (d.masterRev || 0) <= atStart.masterRev) {
    d.master = latest.master ?? null;
    d.masterCode = latest.masterCode ?? null;
    d.masterRev = latest.masterRev;
  } else if ((d.masterRev || 0) === (latest.masterRev || 0) && latest.masterCode && !d.masterCode) {
    d.masterCode = latest.masterCode;
  }
  if (JSON.stringify(d.config || null) === atStart.config && JSON.stringify(latest.config || null) !== atStart.config) d.config = latest.config;
  const added = (latest.queue || []).filter((c) => !atStart.queue.has(c.id));
  if (added.length) {
    const have = new Set((d.queue || []).map((c) => c.id));
    d.queue = [...(d.queue || []), ...added.filter((c) => !have.has(c.id))];
  }
}

/** What kind of site Abe's word lists know a host as ("education", "chat", "gambling"...), or "". */
export function abeSiteKind(host) {
  host = String(host || "").toLowerCase().replace(/^www\./, "");
  for (const [kind, list] of Object.entries(ABE_LEXICON.domains)) if (list.some((x) => (x[0] === "." ? host.endsWith(x) : host === x || host.endsWith("." + x)))) return kind;
  return "";
}

/**
 * The parent's "Abe approves safe pages by himself": a page the child's phone read and judged clearly harmless
 * (r.abe.v "safe") is allowed right away, the same as the dashboard's "Allow just this page" (a known learning or
 * government site: all of it). Never a site Abe's lists know as risky. Returns what was approved. Exported for the tests.
 */
export function abeApproves(d, added, now) {
  if (!d.config || d.config.abeAutoApprove !== true) return [];
  const RISKY = new Set(Object.keys(ABE_LEXICON.risk));
  const done = [];
  for (const r of added) {
    if (!r.abe || r.abe.v !== "safe") continue;
    let host = "";
    try { host = new URL(r.url).hostname.toLowerCase().replace(/^www\./, ""); } catch { continue; }
    const kind = abeSiteKind(host);
    if (!host || RISKY.has(kind)) continue;
    // A site the parent blocked by name stays the parent's call.
    if ((d.config.dnsBlocklist || []).some((x) => { const b = String((x && x.host) || x || "").toLowerCase().replace(/^www\./, ""); return b && (host === b || host.endsWith("." + b)); })) continue;
    const whole = kind === "education" || kind === "government";
    const key = whole ? "domain:" + host : "exact:" + host + ":" + (now + done.length);
    const entry = whole ? { type: "domain", url: host, label: host, blockImages: false, installable: true } : { type: "exact", url: r.url, label: r.abe.t || host, blockImages: false, installable: true };
    if (r.minutes) entry.until = now + r.minutes * 60000;
    d.config.sites = { ...(d.config.sites || {}), [key]: entry };
    noteAnswer(d, r.url, true, now, siteSpan(d.config, r.url));
    done.push({ url: r.url, host, key, entry, at: now, kind: r.abe.k || kind, why: r.abe.w, title: r.abe.t || "", whole });
  }
  if (done.length) d.abeApproved = [...(d.abeApproved || []), ...done.map(({ entry, ...a }) => a)].slice(-30);
  return done;
}

function siteRequestsFrom(list, seen, now) {
  return list
    .slice(0, 20)
    .map((r) => ({ url: String((r && r.url) || "").slice(0, 500), note: String((r && r.note) || "").trim().slice(0, 300), minutes: askedMinutes(r), abe: abeVerdict(r && r.abe), end: askedUntil(r, now) }))
    .filter((r) => r.url && r.end && !seen.has(r.url) && (seen.add(r.url), true))
    .map((r) => ({ url: r.url, at: now, ...(r.note ? { note: r.note } : {}), ...(r.minutes ? { minutes: r.minutes } : {}), ...(r.abe ? { abe: r.abe } : {}), ...r.end }));
}

/** What Abe on the phone made of a requested page: {v: "safe" | "unsure" | "unsafe", k: kind, w: why, t: title}, or null. */
function abeVerdict(a) {
  if (!a || typeof a !== "object" || !["safe", "unsure", "unsafe"].includes(a.v)) return null;
  return { v: a.v, k: String(a.k || "").slice(0, 20), w: String(a.w || "").slice(0, 240), t: String(a.t || "").slice(0, 120) };
}

/** 90 -> "1 h 30 min", 1440 -> "1 day". */
function minutesWords(m) {
  if (m >= 1440 && m % 1440 === 0) return m / 1440 + (m === 1440 ? " day" : " days");
  const h = Math.floor(m / 60), r = m % 60;
  return h ? h + " h" + (r ? " " + r + " min" : "") : r + " min";
}

/** A code typed on the dashboard (or chosen on the phone), kept to show it there: printable, 4 to 64 characters, else null. */
function shownCode(v) {
  return typeof v === "string" && /^[\x20-\x7e]{4,64}$/.test(v) ? v : null;
}

/** How long the child asked to have it for, in minutes (0 = no end asked, at most 30 days). */
/** Why they ask, in their own words: one line, at most 300 letters. */
function askedNote(r) {
  return String((r && r.note) || "").replace(/\s+/g, " ").trim().slice(0, 300);
}

function askedMinutes(r) {
  const m = Math.floor(Number(r && r.minutes));
  return Number.isFinite(m) && m > 0 ? Math.min(m, 43200) : 0;
}

/**
 * The parent's answer to a request, kept for the phone so the child sees "Approved" or "Not approved" (the last 10, for 2 days).
 * what = the site or app in plain words.
 */
function noteAnswer(d, what, ok, now, span) {
  const keep = (d.requestAnswers || []).filter((a) => a && now - a.at < 2 * 86400e3);
  const at = Math.max(now, ...keep.map((a) => a.at + 1));
  // span: for how long ({until}, {minutes}), or {always}; left out when it is not known.
  d.requestAnswers = [...keep, { what: String(what || "").slice(0, 200), ok: !!ok, at, ...(ok && span ? span : {}) }].slice(-10);
}

/** Does this app open right now by these settings? (Time used up is something else: only the phone knows that.) */
function appOpenNow(p, pkg, now, tz) {
  if (p.hide.includes(pkg) || p.crashApps.includes(pkg) || (p.pending || []).includes(pkg) || (((p.appPauses || {})[pkg] || {}).until || 0) > now) return false;
  const s = p.schedules[pkg];
  if (!s) return true;
  const t = new Date(now + (Number(tz) || 0) * 60000), m = t.getUTCHours() * 60 + t.getUTCMinutes(), at = (x) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3, 5)), f = at(s.from), e = at(s.to), on = (d) => !(s.days || []).length || s.days.includes((d + 7) % 7);
  return f < e ? on(t.getUTCDay()) && m >= f && m < e : (on(t.getUTCDay()) && m >= f) || (on(t.getUTCDay() - 1) && m < e);
}

/**
 * The parent opened an app that was asked for, not with the button on the request but in the settings: that is the answer, and the request is gone here
 * and on the phone. It used to stay, and was still there when the app was closed again later. Closed again before the phone heard of it: then the answer is no.
 */
function settleAppRequests(d, before, after, now) {
  const asked = (d.appRequests || []).filter((r) => r.kind === "app" && r.pkg), told = (d.requestAnswers || []).filter((a) => a && a.pkg && a.ok && a.at > (d.lastSeen || 0));
  if ((!asked.length && !told.length) || (after.pauseUntil || 0) > now) return;
  const all = (d.packages || []).map((p) => p.p), tz = d.info && d.info.tz, was = buildAgentPolicy(before, all, rulesOpts(d)), is = buildAgentPolicy(after, all, rulesOpts(d));
  for (const r of asked) {
    if (appOpenNow(was, r.pkg, now, tz) || !appOpenNow(is, r.pkg, now, tz)) continue;
    const more = r.group ? (after.appHoursMore || {})[r.group] || 0 : 0;
    noteAnswer(d, r.label || r.pkg, true, now, more > now ? { until: more } : appSpan(after, r));
    d.requestAnswers[d.requestAnswers.length - 1].pkg = r.pkg;
    d.appRequests = d.appRequests.filter((x) => x !== r);
  }
  for (const a of told) if (!appOpenNow(is, a.pkg, now, tz)) { a.ok = false; delete a.until; delete a.minutes; delete a.always; }
}

/** For how long a page or site that was just allowed is open. */
function siteSpan(config, address) {
  let host = "";
  try { host = new URL(address).hostname.toLowerCase().replace(/^(www|m)\./, ""); } catch { return null; }
  const c = config || {}, under = (h) => { h = String(h || "").toLowerCase().replace(/^www\./, ""); return !!h && (host === h || host.endsWith("." + h)); };
  const video = youtubeVideoId(address), handle = youtubeChannelHandle(address);
  const hits = Object.values(c.sites || {}).filter((s) => s && (video ? youtubeVideoId(s.url || "") === video : s.type === "youtube" ? !!handle && String(s.id || "").toLowerCase() === String(handle).toLowerCase()
    : s.type === "domain" ? under(s.host || s.url) : String(s.url || "").replace(/\/$/, "") === address.replace(/\/$/, "")))
    .concat((c.dnsAllowTimed || []).filter((x) => x && under(x.host)), (c.dnsAllowlist || []).filter((x) => under((x && x.host) || x)).map(() => ({})));
  if (!hits.length) return null;
  return hits.some((s) => !s.until) ? { always: true } : { until: Math.max(...hits.map((s) => s.until)) };
}

/** The same for an app, the Play Store or more screen time (their minutes come with the answer). */
function appSpan(config, req, minutes) {
  if (minutes > 0 && minutes <= 60 * 24 * 366) return { minutes: Math.round(minutes) };
  const a = req.kind === "app" && ((config || {}).apps || {})[req.pkg], pause = req.kind === "app" && ((config || {}).appPauses || {})[req.pkg];
  if (pause && pause.open > Date.now()) return { until: pause.open };
  if (pause && pause.until > Date.now()) return { always: true }; // the pause is taken off
  if (req.kind === "app" && !a) return null;
  return a && a.mode === "allow" ? (a.until ? { until: a.until } : { always: true }) : null;
}

async function browserApi(request, env, url, ctx) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const body = await request.json().catch(() => ({}));

  if (url.pathname === "/browser/enroll") {
    const code = String(body.code || "").toUpperCase();
    const codeRec = /^[0-9A-F]{8}$/.test(code) ? await getJSON(env, `code:browser:${code}`, null) : null;
    if (!codeRec) return json({ error: "Invalid or expired code" }, 403);
    await env.STATE.delete(`code:browser:${code}`);
    const { id, secret } = await createBrowserDevice(env, body.info, "New Browser", codeRec.ownerId);
    return json({ token: `${id}.${secret}`, pollSeconds: POLL_SECONDS });
  }

  if (url.pathname === "/browser/register") {
    // No code: Browser connects itself the moment someone taps "yes" to whitelist mode, with
    // nothing typed on either end. It shows up on the dashboard immediately as "New Browser"
    // (plus a short id so more than one is tellable apart) for the admin to rename and manage.
    // There is deliberately no gate here beyond knowing the dashboard's own address: a rogue
    // registration starts with its own, separate sites list (empty, or whatever the admin clones
    // into it), reaches nothing until something is added, and is always visible and removable
    // from the Devices list.
    // No longer allowed: connecting needs a code made on the dashboard, so only the parent can connect a Browser.
    return json({ error: "Ask for a code on the dashboard (Add device → Browser)" }, 403);
  }

  if (url.pathname === "/browser/sync") {
    const auth = await authBrowserDevice(request, env);
    if (!auth) return json({ error: "Unauthorized" }, 401);
    const { key, d } = auth;
    const now = Date.now();
    let dirty = false;
    if (now - (d.lastSeen || 0) > LAST_SEEN_WRITE_MS) dirty = true;
    d.lastSeen = now;
    if (body.info && typeof body.info === "object") {
      if (JSON.stringify(body.info) !== JSON.stringify(d.info || {})) dirty = true;
      d.info = body.info;
    }
    if (Array.isArray(body.siteRequests) && body.siteRequests.length) {
      const existing = freshRequests(d.siteRequests);
      const urls = new Set(existing.map((r) => r.url));
      const added = siteRequestsFrom(body.siteRequests, urls, now);
      if (added.length) {
        d.siteRequests = [...existing, ...added].slice(-30);
        dirty = true;
        const a = await getAlerts(env);
        if (alertsOn(a) && a.requests) {
          const p = sendAlert(env, d.name, added.map((r) => "Asked to open " + r.url + (r.note ? " — \"" + r.note + "\"" : "")).join("\n"), a);
          if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
          else await p;
        }
      }
    }
    if (Array.isArray(body.visited) && body.visited.length) {
      // Sites opened in the Browser, for its "Sites opened" list on the dashboard.
      const entries = body.visited.slice(0, 300).map((v) => ({ kind: "dns", host: String((v && v.host) || "").slice(0, 200), time: Number(v && v.at) || now, blocked: !!(v && v.blocked) }));
      d.siteHistory = addSiteHistory(d.siteHistory, entries, now);
      dirty = true;
    }
    const { cfg: config, seeded } = await configOf(env, d);
    if (seeded) dirty = true;
    // Ended early in the Browser's "Allow list": ended here too.
    if (Array.isArray(body.endedEarly) && body.endedEarly.length && endSitesEarly(config, body.endedEarly, now)) {
      d.config = config;
      dirty = true;
    }
    if (dirty) await putJSON(env, key, d);
    return json({ sites: normalizeSites(config.sites), restrictBrowsing: config.restrictBrowsing, filter: filterFor(env, config), pollSeconds: POLL_SECONDS });
  }
  return json({ error: "Not found" }, 404);
}

// ---- Windows LockGuard API (per-device bearer token, no agent/MDM involved) ----
async function windowsApi(request, env, url, ctx) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const body = await request.json().catch(() => ({}));

  if (url.pathname === "/windows/register") {
    // No code, same reasoning as /browser/register: it shows up immediately on the dashboard,
    // disabled and with nothing allowed, for the admin to configure and name.
    const { id, secret } = await createWinDevice(env, body.info);
    return json({ token: `${id}.${secret}`, pollSeconds: POLL_SECONDS });
  }

  if (url.pathname === "/windows/screenshot") {
    // One picture of the computer's screen, asked for from the dashboard. Kept 7 days, last 10.
    const auth = await authWinDevice(request, env);
    if (!auth) return json({ error: "Unauthorized" }, 401);
    const { key, d } = auth;
    const wid = key.slice("winDevice:".length);
    const jpeg = typeof body.jpeg === "string" ? body.jpeg : "";
    if (jpeg.length < 100 || jpeg.length > 3_000_000 || !B64_RE.test(jpeg)) return json({ error: "No picture" }, 400);
    const id = randomHex(6);
    await env.STATE.put(`winshot:${wid}:${id}`, jpeg, { expirationTtl: 7 * 86400 });
    const keep = [...(d.shots || []), { id, at: Date.now() }];
    for (const old of keep.slice(0, -10)) await env.STATE.delete(`winshot:${wid}:${old.id}`);
    d.shots = keep.slice(-10).filter((s) => Date.now() - s.at < 7 * 86400 * 1000);
    await putJSON(env, key, d);
    return json({ ok: true });
  }
  if (url.pathname === "/windows/sync") {
    const auth = await authWinDevice(request, env);
    if (!auth) return json({ error: "Unauthorized" }, 401);
    const { key, d } = auth;
    const now = Date.now();
    let dirty = false;
    if (now - (d.lastSeen || 0) > LAST_SEEN_WRITE_MS) dirty = true;
    d.lastSeen = now;
    if (body.info && typeof body.info === "object" && JSON.stringify(body.info) !== JSON.stringify(d.info || {})) {
      d.info = body.info;
      dirty = true;
    }
    if (typeof body.enabled === "boolean" && body.enabled !== d.reportedEnabled) {
      d.reportedEnabled = body.enabled;
      dirty = true;
    }
    const reportedPrograms = Array.isArray(body.allowedPrograms)
      ? body.allowedPrograms.map((p) => String(p).slice(0, 300)).slice(0, 200)
      : [];
    if (JSON.stringify(reportedPrograms) !== JSON.stringify(d.reportedAllowedPrograms || [])) {
      d.reportedAllowedPrograms = reportedPrograms;
      dirty = true;
    }
    if (Array.isArray(body.trafficLog) && body.trafficLog.length) {
      d.siteHistory = addSiteHistory(d.siteHistory, body.trafficLog.slice(0, 300), now);
      dirty = true;
    }
    if (Array.isArray(body.siteRequests) && body.siteRequests.length) {
      // Websites asked for in the LockGuard window on the computer.
      const have = new Set(freshRequests(d.siteRequests).map((r) => r.url));
      const add = [...new Set(body.siteRequests.slice(0, 20).map((r) => String((r && r.url) || "").trim().slice(0, 300)))].filter((u) => u && !have.has(u));
      if (add.length) {
        d.siteRequests = [...freshRequests(d.siteRequests), ...add.map((url) => ({ url, at: now }))].slice(-30);
        dirty = true;
        const a = await getAlerts(env);
        if (alertsOn(a) && a.requests) {
          const p = sendAlert(env, d.name, add.map((u) => "Asked for the site " + u).join("\n"), a);
          if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
          else await p;
        }
      }
    }
    if (Array.isArray(body.programs)) {
      // The computer's installed programs (from its Start menu), for the dashboard's program list.
      d.programs = body.programs.slice(0, 500).filter((p) => p && typeof p.path === "string" && /\.exe$/i.test(p.path))
        .map((p) => ({ name: String(p.name || "").slice(0, 100), path: String(p.path).slice(0, 300) }));
      d.programsAt = now;
      dirty = true;
    }
    if (Array.isArray(body.events) && body.events.length) {
      const evs = body.events.slice(0, 40).map((e) => ({ k: String((e && e.k) || "info").slice(0, 20), m: String((e && e.m) || "").slice(0, 200), at: Number(e && e.at) || now }));
      d.events = [...(d.events || []), ...evs].slice(-MAX_EVENTS);
      dirty = true;
      const a = await getAlerts(env);
      if (alertsOn(a) && a.tamper) {
        const p = sendAlert(env, d.name, evs.map((e) => e.m).join("\n"), a);
        if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
        else await p;
      }
    }
    // Delivered at most once: the service applies a queued "uninstall" and tears itself down, so
    // there's no later sync to retry a lost command on anyway.
    const commands = d.queue || [];
    if (commands.length) {
      d.queue = [];
      dirty = true;
    }
    if (dirty) await putJSON(env, key, d);
    return json({
      enabled: !!d.enabled,
      allowedPrograms: d.allowedPrograms || [],
      commands,
      filter: winFilter(env, d, now, url.hostname),
      protect: normalizeWin(d.win).protectFromAdmins,
      screenTime: winScreenTime(normalizeWin(d.win)),
      removalCode: d.removal && d.removal.until > now ? d.removal : null,
      unlock: (() => { const w = normalizeWin(d.win); return w.unlockName && w.unlockText ? { name: w.unlockName, text: w.unlockText } : null; })(),
      // Only computers that can update themselves report a build number.
      ...(Number(body.info && body.info.build) > 0 ? await (async () => { const u = await latestLockguard(env); return u && u.build > Number(body.info.build) ? { update: u } : {}; })() : {}),
      pollSeconds: POLL_SECONDS,
    });
  }
  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!env.ADMIN_PASSWORD) {
      // Names only, never values: helps diagnose a missing binding.
      return html(`ADMIN_PASSWORD secret is not set. See SETUP.md.<br>Settings this app can see: ${Object.keys(env).join(", ") || "(none)"}`, 500);
    }

    try {
      // The Raspberry Pi and Cloudflare keep each other up to date here (only when REPLICA_SECRET is set; see pi/README.md).
      if (url.pathname.startsWith("/internal/")) return await handleInternal(request, env, url);
      if (url.pathname.startsWith("/webpush/")) return await pushIn(request, env, url, (phone) => wakeOnly([phone]));
      if (url.pathname.startsWith("/agent/")) return await agentApi(request, env, url, ctx);
      if (url.pathname.startsWith("/browser/")) return await browserApi(request, env, url, ctx);
      if (url.pathname.startsWith("/windows/")) return await windowsApi(request, env, url, ctx);

      // Public, harmless files that let the dashboard be installed to a phone's home screen.
      if (url.pathname === "/manifest.webmanifest") {
        return new Response(
          JSON.stringify({
            name: "LockGuard",
            short_name: "LockGuard",
            start_url: "/",
            scope: "/",
            display: "standalone",
            background_color: "#F6F7F9",
            theme_color: "#4F46E5",
            icons: [
              { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
              { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
            ],
          }),
          { headers: { "content-type": "application/manifest+json", "cache-control": "public, max-age=3600" } }
        );
      }
      if (url.pathname === "/sw.js") return new Response(SERVICE_WORKER, { headers: { "content-type": "text/javascript", "cache-control": "no-cache" } });
      if (url.pathname.startsWith("/app/") && request.method === "GET") {
        // The dashboard's own script and style, the same for everybody and as public as the project itself. The Pi's page takes them from Cloudflare too.
        if (url.pathname === "/app/now") return new Response(await dashboardTag(), { headers: { "content-type": "text/plain;charset=utf-8", "cache-control": "no-store" } });
        const piece = await dashboardPiece(url.pathname);
        const head = { "access-control-allow-origin": "*" };
        return piece ? new Response(piece.text, { headers: { ...head, "content-type": piece.type, "cache-control": "public, max-age=31536000, immutable" } }) : new Response("Not found", { status: 404, headers: { ...head, "cache-control": "no-store" } });
      }
      if (url.pathname === "/push/answer" && request.method === "POST") {
        const b = await request.json().catch(() => null);
        const r = await answerPush(env, b, (await getAlerts(env)).push, innerApi(env, url));
        return json({ said: r.said }, r.status);
      }
      if (url.pathname === "/push/latest" && request.method === "POST") {
        // Asked by the service worker after a poke; answers only an address that is signed up.
        const b = await request.json().catch(() => ({}));
        const item = validPushEndpoint(b && b.endpoint) ? await latestForPush(env, b.endpoint) : null;
        if (item && item.ask && !(await pushPerson(env, ((await getAlerts(env)).push || []).find((x) => x.endpoint === b.endpoint)))) delete item.ask; // may look, not answer
        return json(item || {});
      }
      const iconM = /^\/icon-(192|512)\.png$/.exec(url.pathname);
      if (iconM) {
        const bin = Uint8Array.from(atob(iconM[1] === "192" ? ICON_192 : ICON_512), (c) => c.charCodeAt(0));
        return new Response(bin, { headers: { "content-type": "image/png", "cache-control": "public, max-age=86400" } });
      }

      if (url.pathname === "/start" && request.method === "GET") {
        const sites = String(url.searchParams.get("sites") || "").split(",").map((x) => x.trim().toLowerCase()).filter((x) => /^[a-z0-9.-]{3,100}$/.test(x)).slice(0, 24);
        return html(startPageHtml(sites));
      }
      // Self sign-up for people who want their own portal: off until the main administrator opens it (see signup.js).
      const signupRes = await handleSignupPublic(request, env, url, {
        html, getJSON, putJSON, hashClientPassword, LOGIN_NAME_RE, lockStatus, recordFailure, auditAdd,
        notify: async (title, message) => {
          const a = await getAlerts(env);
          if (!alertsOn(a)) return;
          const p = sendAlert(env, title, message, a);
          if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
          else await p;
        },
      });
      if (signupRes) return signupRes;
      if (url.pathname === "/login" && request.method === "POST") {
        const form = await request.formData();
        const password = String(form.get("password") || "");
        let loginName = String(form.get("loginName") || "").trim().toLowerCase();
        // "admin" typed as a name is the main account, unless somebody really has that login. Settled before the wrong tries are counted.
        if (/^(admin|administrator)$/.test(loginName) && !(await getJSON(env, `client:${loginName}`, null)) && !(await getJSON(env, `helper:${loginName}`, null))) loginName = "";
        const code = String(form.get("code") || "");
        const who = loginName || "administrator";
        const plural = (n) => `${n} minute${n === 1 ? "" : "s"}`;
        // Five wrong tries from the same address locks that address out of this login for 15 minutes.
        const lock = await lockStatus(env, request, loginName);
        if (lock.locked) return html(loginPage(`Too many wrong tries. Try again in ${plural(lock.minutes)}.`), 429);
        const failed = async (message, needCode = false) => {
          const r = await recordFailure(env, request, loginName);
          if (r.justLocked) await auditAdd(env, { who: "Sign-in", text: `Locked sign-in for ${who} after repeated wrong tries (from ${clientIp(request)})` });
          return r.locked ? html(loginPage(`Too many wrong tries. Try again in ${plural(r.minutes)}.`), 429) : html(loginPage(message, needCode), 401);
        };
        const stayKey = String(form.get("stay") || "");
        const stay = STAY_SECONDS[stayKey] || SESSION_SECONDS;
        const succeeded = async (tag, label) => {
          await clearFailures(env, request, loginName);
          await auditAdd(env, { who: label, text: "Signed in" + (STAY_SECONDS[stayKey] ? " (stays signed in " + STAY_WORDS[stayKey] + ")" : "") });
          return new Response(null, { status: 303, headers: { location: "/", "set-cookie": await sessionCookieFor(env, tag, stay) } });
        };
        if (!loginName) {
          if (!safeEqual(password, env.ADMIN_PASSWORD)) return failed("Wrong password. If you have a name to sign in with, type it too.");
          const totp = await getJSON(env, "admin:totp", null);
          if (totp) {
            // Password was right but two-step is on: a missing code is just a prompt, a wrong one counts as a try.
            if (!code.trim()) return html(loginPage("Now the 6-digit code from your authenticator app.", true), 401);
            const step = await totpVerify(totp.secret, code, totp.step || 0);
            if (!step) return failed("Wrong code.", true);
            await putJSON(env, "admin:totp", { ...totp, step }); // that code can never be used again
          }
          return succeeded("admin", "Administrator");
        }
        // A client login name is public-ish (shared with them to log in at all), so this path
        // can't use safeEqual's constant-time comparison to hide "no such account" -- the KV
        // lookup itself already takes a different amount of time depending on whether the key
        // exists. That's fine: it's no worse than any login form ever is about that.
        const c = await getJSON(env, `client:${loginName}`, null);
        if (c) {
          if (!(await verifyClientPassword(password, c))) return failed("Wrong name or password. If you only have a password, leave the name empty.");
          return succeeded(`client:${loginName}`, `Client "${c.name}"`);
        }
        // Another parent's login (Settings → Other parents).
        const hp = await getJSON(env, `helper:${loginName}`, null);
        if (!hp || !(await verifyClientPassword(password, hp))) return failed("Wrong name or password. If you only have a password, leave the name empty.");
        return succeeded(`helper:${loginName}`, `Parent "${hp.name}"`);
      }
      if (url.pathname === "/logout") {
        return new Response(null, { status: 303, headers: { location: "/", "set-cookie": "sess=; Max-Age=0; Path=/" } });
      }
      // The phone app's Administrator screen (PanelActivity): a one-time ticket the app got with its own phone login
      // (/agent/admin-ticket) becomes a sign-in for that one phone, for 30 minutes, usable only from that screen.
      if (url.pathname === "/phone-admin" && request.method === "GET") {
        const t = String(url.searchParams.get("t") || "");
        const ticket = /^[0-9a-f]{32}$/.test(t) ? await getJSON(env, `phoneticket:${t}`, null) : null;
        if (!ticket) return html(loginPage("That link has expired. Close this screen and open it again."), 401);
        await env.STATE.delete(`phoneticket:${t}`); // once
        const cookie = await sessionCookieFor(env, `phone:${ticket.deviceId}:${ticket.keyHash}`, PHONE_SESSION_SECONDS);
        return new Response(null, { status: 303, headers: { location: `/#device/${ticket.deviceId}`, "set-cookie": cookie } });
      }
      const session = await getSession(request, env);
      if (!session) {
        return url.pathname.startsWith("/api/") ? json({ error: "Unauthorized" }, 401) : html(loginPage());
      }
      if (url.pathname.startsWith("/api/")) return await adminApi(request, env, url, session);
      // The copy inside the phone app has it all at hand; over a line it comes in pieces (see dashboardShell).
      if (url.pathname === "/") return html(env.RUNTIME === "phone" ? dashboardPage() : await dashboardShell(env.RUNTIME === "pi" ? (serversFor(env) || {}).backup || "" : ""));
      return html("Not found", 404);
    } catch (e) {
      const msg = e.message || String(e);
      return url.pathname.startsWith("/api/") || url.pathname.startsWith("/agent/") || url.pathname.startsWith("/browser/") || url.pathname.startsWith("/windows/")
        ? json({ error: msg }, 500)
        : html(`Error: ${msg}`, 500);
    }
  },

  // Runs every 15 minutes (see wrangler.toml). Looks for phones that have gone quiet or whose
  // battery is nearly flat -- things nothing arrives to announce.
  async scheduled(event, env, ctx) {
    const work = (async () => {
      try {
        const devices = await listDevices(env);
        await checkDevices(env, devices);
        await maybeSendWeekly(env, devices);
        await maybeSendDaily(env, devices);
        await followMusicArtists(env, devices);
      } catch {
        // A failed check just means no alert this round; the next one tries again.
      }
    })();
    ctx.waitUntil(work);
  },
};

/**
 * YouTube Music, "also allow their new songs": about once a day each followed artist's songs are read again and the new
 * ones are allowed, filed under the artist like the ones allowed by hand. Only the main server does it (the Pi, or
 * Cloudflare when there is no Pi), so the two never both add the same songs. Exported for the tests.
 */
export async function followMusicArtists(env, devices, now = Date.now(), lookUp = youtubeChannelVideos) {
  if (env.ROLE === "backup" || env.RUNTIME === "phone") return 0;
  let total = 0;
  for (const listed of devices) {
    if (!((listed.config && listed.config.musicArtists) || []).length || now - (listed.musicFollowAt || 0) < 20 * 3600 * 1000) continue;
    const key = `device:${listed.id}`;
    const d = await getJSON(env, key, null); // the newest copy, so nothing changed meanwhile is lost
    if (!d || !d.config) continue;
    const sites = { ...(d.config.sites || {}) };
    const have = new Set(Object.values(sites).map((s) => youtubeVideoId((s && s.url) || "")).filter(Boolean));
    const added = [];
    for (const a of d.config.musicArtists || []) {
      const found = await lookUp(a.id).catch(() => null);
      for (const v of (found && found.videos) || []) {
        if (!v || !v.id || have.has(v.id)) continue;
        have.add(v.id);
        sites[`exact:music.youtube.com:${now}-${added.length}`] = { type: "exact", url: "https://music.youtube.com/watch?v=" + v.id, label: v.title || "YouTube Music song", blockImages: false, installable: true, thumb: v.thumb, group: a.title };
        added.push(`${a.title}: ${v.title || v.id}`);
      }
    }
    d.musicFollowAt = now;
    if (added.length) {
      d.config = normalizeConfig({ ...d.config, sites });
      d.pushLog = [...(d.pushLog || []), { at: now, changes: [`New songs allowed by themselves (artists you follow): ${added.slice(0, 5).join(", ")}${added.length > 5 ? ` and ${added.length - 5} more` : ""}`] }].slice(-30);
      total += added.length;
    }
    await putJSON(env, key, d);
    invalidateListCache(key);
  }
  return total;
}
