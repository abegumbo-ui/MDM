/**
 * Plans: one choice that sets a whole phone, instead of hundreds of switches. A plan closes whole kinds of apps and sets the web filter to match.
 * The parent can change any kind and any single app, and sees every app with the reason before anything changes.
 *
 * Nothing is closed without a reason that can be read: each app on the phone is a basic part of it (never touched), came with it and nobody knows
 * what it is (left open), is of a kind that the plan closes ("It opens websites"), was chosen by the parent, or is unknown: then the parent decides.
 * What the preview shows comes from the same function that makes the phone's rules (buildAgentPolicy), so it is what will happen.
 *
 * A plan is not a second set of rules: it fills in the ordinary settings. The kinds that are closed are always the ones in blockAppGroups, whoever
 * changed them (the plan page, the Apps page, Abe), and what the parent changed since is worked out by comparing the settings with the plan.
 */
import { copyOf } from "./copies.js";
import { APP_GROUPS, BROWSER_PACKAGES, STORE_CATEGORIES, buildAgentPolicy, effectiveYoutubeMode, isProtected, normalizeConfig } from "./policy.js";

/** Every kind of app: [id, name, why one of them is closed]. In the order they are shown. */
export const KINDS = [
  ["browsers", "Browsers", "It opens websites"],
  ["around", "VPNs and clones", "It can get around the filter"],
  ["social", "Social media", "Social media"],
  ["dating", "Dating", "Dating app"],
  ["ai", "AI chats", "AI chat"],
  ["video", "Video and TV", "Video and TV"],
  ["games", "Games", "Game"],
  ["gambling", "Gambling and casino", "Gambling"],
  ["news", "News", "News"],
  ["shopping", "Shopping", "Shopping"],
  ["music", "Music and audio", "Music and audio"],
  ["messaging", "Messaging", "Messaging"],
  ["email", "Email", "Email"],
  ["stores", "App stores", "App store"],
  ["photos", "Photos", "Photos"],
  ["maps", "Maps and travel", "Maps and travel"],
  ["money", "Money", "Money"],
  ["health", "Health", "Health"],
  ["learning", "Learning and books", "Learning and books"],
  ["food", "Food", "Food"],
  ["work", "Work", "Work"],
  ["tools", "Tools and weather", "Tools and weather"],
  ["life", "Home and hobbies", "Home and hobbies"],
];
export const KIND_IDS = KINDS.map((k) => k[0]);
const KIND_NAME = Object.fromEntries(KINDS.map((k) => [k[0], k[1]]));
const KIND_WHY = Object.fromEntries(KINDS.map((k) => [k[0], k[2]]));

/**
 * Google Play's category of an app (the phone looks it up) as one of our kinds. "Entertainment" is not here: it holds streaming apps, but also music
 * apps and TV remotes, so such an app is what it tells Android it is, or what we know it by, or else the parent decides.
 */
const PLAY_KIND = {
  SOCIAL: "social", DATING: "dating", VIDEO_PLAYERS: "video", MUSIC_AND_AUDIO: "music", NEWS_AND_MAGAZINES: "news", SHOPPING: "shopping",
  COMMUNICATION: "messaging", PHOTOGRAPHY: "photos", ART_AND_DESIGN: "photos", MAPS_AND_NAVIGATION: "maps", TRAVEL_AND_LOCAL: "maps", AUTO_AND_VEHICLES: "maps",
  FINANCE: "money", HEALTH_AND_FITNESS: "health", MEDICAL: "health", EDUCATION: "learning", BOOKS_AND_REFERENCE: "learning", COMICS: "learning", FOOD_AND_DRINK: "food",
  PRODUCTIVITY: "work", BUSINESS: "work", TOOLS: "tools", PERSONALIZATION: "tools", LIBRARIES_AND_DEMO: "tools", WEATHER: "tools",
  LIFESTYLE: "life", HOUSE_AND_HOME: "life", SPORTS: "life", BEAUTY: "life", EVENTS: "life", PARENTING: "life",
};
/** Where Google Play files AI apps: there is no category for them. */
const AI_PLAY = new Set(["PRODUCTIVITY", "ENTERTAINMENT", "TOOLS", "LIFESTYLE", "SOCIAL", "EDUCATION", "COMMUNICATION", "HEALTH_AND_FITNESS", "BOOKS_AND_REFERENCE", "BUSINESS"]);
/** What an app tells Android it is. 4 ("social") is left out: messaging and email apps say that too. */
const ANDROID_KIND = { 0: "games", 1: "music", 2: "video", 3: "photos", 5: "news", 6: "maps", 7: "work" };

/** Google's own app: search and the web, but Android Auto and the assistant need it running, so it is only ever locked, never taken away. */
export const GOOGLE_APP = "com.google.android.googlequicksearchbox";
const PLAY_STORE = "com.android.vending", ANDROID_AUTO = "com.google.android.projection.gearhead";
const US = "com.familymdm.agent", OUR_BROWSER = "com.familymdm.browser";

const NAMED = {
  stores: [PLAY_STORE, "com.sec.android.app.samsungapps", "com.samsung.android.themestore", "com.amazon.venezia", "com.aurora.store", "org.fdroid.fdroid", "com.apkpure.aegon", "com.uptodown", "cm.aptoide.pt",
    "com.apkmirror.helper.prod", "app.revanced.manager.flutter", "app.morphe.manager", "dev.imranr.obtainium"],
  ai: ["com.openai.chatgpt", "com.anthropic.claude", "ai.perplexity.app.android", "com.google.android.apps.bard", "com.microsoft.copilot", "com.deepseek.chat", "ai.x.grok",
    "ai.character.app", "com.poe.android", "ai.replika.app", "com.facebook.aura", "com.facebook.stella", "com.microsoft.office.officehubrow", "com.google.android.apps.labs.language.tailwind",
    "com.scaleup.chatai", "ai.chat.gpt.bot", "com.Beauchamp.Messenger.external", "com.weaver.app.prod", "com.flow.mobile", "com.scatterlab.messenger"],
  messaging: ["com.whatsapp", "com.whatsapp.w4b", "org.thoughtcrime.securesms", "com.viber.voip", "jp.naver.line.android", "com.kakao.talk", "com.tencent.mm", "com.imo.android.imoim",
    "com.skype.raider", "com.google.android.apps.dynamite", "com.google.android.apps.tachyon", "com.google.android.apps.googlevoice"],
  email: ["com.google.android.gm", "com.microsoft.office.outlook", "com.yahoo.mobile.client.android.mail", "com.samsung.android.email.provider", "ch.protonmail.android", "com.android.email"],
  music: ["com.google.android.apps.youtube.music", "com.spotify.music", "com.pandora.android", "com.apple.android.music", "com.amazon.mp3", "app.tfs.prod", "com.calltheloop.app", "com.spotdlapp.spotdl"],
  photos: ["com.google.android.apps.photos"],
  // Other VPNs, a second copy of an app outside the rules, and tools that change how the phone works.
  // Browsers that fetch every page through their own servers count too: a filter that goes by the names of sites never hears of one.
  around: ["org.torproject.torbrowser", "org.torproject.torbrowser_alpha", "com.opera.mini.native", "com.opera.mini.native.beta", "com.cloudmosa.puffin", "com.cloudmosa.puffinFree", "com.cloudmosa.puffinIncognito", "com.aloha.browser",
    "com.cloudflare.onedotonedotonedotone", "org.torproject.android", "com.psiphon3", "com.psiphon3.subscription", "com.wireguard.android", "com.tailscale.ipn", "com.oasisfeng.island", "net.typeblog.shelter",
    "com.lbe.parallel.intl", "com.ludashi.dualspace", "com.applisto.appcloner", "moe.shizuku.privileged.api", "com.draco.ladb", "eu.sisik.hackendebug", "com.termux", "com.topjohnwu.magisk", "me.weishu.kernelsu"],
  // Parts of a Samsung or Google phone that Google Play does not file, but that are news, video or games all the same.
  news: ["com.samsung.android.app.spage", "com.google.android.apps.magazines", "flipboard.boxer.app"],
  video: ["com.samsung.android.tvplus", "com.google.android.videos", "com.stremio.one", "com.crunchyroll.crunchyroid", "org.xbmc.kodi", "org.schabi.newpipe", "com.movieboxpro.androidtv", "com.junkfood.seal", "com.deniscerri.ytdl",
    "com.github.libretube", "com.futo.platformplayer", "com.lagradost.cloudstream3"],
  games: ["com.samsung.android.game.gamehome", "com.google.android.play.games"],
};
/** The basic parts of a phone: no plan ever closes them. */
const BASIC = new Set(["com.google.android.dialer", "com.samsung.android.dialer", "com.android.dialer", "com.google.android.contacts", "com.samsung.android.app.contacts", "com.android.contacts",
  "com.google.android.apps.messaging", "com.samsung.android.messaging", "com.android.mms", "com.google.android.deskclock", "com.sec.android.app.clockpackage", "com.android.deskclock",
  "com.google.android.calculator", "com.sec.android.app.popupcalculator", "com.android.calculator2", "com.android.camera", "com.android.camera2", "com.google.android.GoogleCamera",
  "com.sec.android.app.camera", "com.google.android.calendar", "com.samsung.android.calendar", "com.android.calendar", "com.sec.android.gallery3d", "com.sec.android.app.myfiles",
  "com.google.android.apps.nbu.files", "com.google.android.apps.safetyhub", "com.sec.android.app.safetyassistance", "com.android.stk", "com.android.stk2",
  // other texting apps
  "com.verizon.messaging.vzmsgs", "com.textra", "com.p1.chompsms", "com.handcent.app.nextsms", "com.moez.QKSMS", "com.simplemobiletools.smsmessenger", "org.fossify.messages"]);
/** Keyboards, and what a person who cannot see or hear well needs: closing one can make the phone impossible to use. */
const NEEDED = /keyboard|swiftkey|honeyboard|\.ime\b|talkback|\.accessibility\b/i;
/** The same ones from any other phone maker, by the name on the icon (only when they came with the phone). */
const BASIC_NAME = /^(phone|messages|messaging|contacts|clock|calculator|camera|calendar|gallery|settings|files|my files|file manager)$/i;

/** A patched app is the app it was made from: "com.reddit.frontpage.morphe", "app.revanced.android.apps.photos". */
const patchedFrom = (p) => p.replace(/^app\.(?:morphe|revanced|rvx)(?:\.[a-z]+)?\.android\./, "com.google.android.").replace(/\.(?:morphe|revanced|rvx|patched|mod)$/, "");

/**
 * Casino and betting apps: Google Play files casino games on their own (GAME_CASINO), but sports betting and lotteries among sports or entertainment,
 * so those are known by their name.
 */
const BETTING = /draftkings|fanduel|betmgm|caesars.*(?:casino|sportsbook|palace)|bet365|pokerstars|betrivers|prizepicks|underdog ?(?:fantasy|sports)|espn ?bet|hard ?rock ?bet|bovada|1xbet|betway|william ?hill|paddy ?power|betfair|polymarket|kalshi/i;
function isGambling(p, l, play) {
  if (play === "GAME_CASINO" || BETTING.test(p + " " + l)) return true;
  if (play && !/^(?:GAME|SPORTS|ENTERTAINMENT)/.test(play)) return false; // a book about poker, a bank with a lottery page
  return /\b(?:casinos?|sportsbook|blackjack|roulette|poker|betting|lottery|lotto|jackpots?)\b/i.test(l) || (play.startsWith("GAME") && /\bslots?\b/i.test(l));
}

let named = null;
function kindByName(p) {
  if (!named) {
    named = new Map();
    for (const [k, list] of Object.entries(NAMED)) for (const x of list) named.set(x, k);
    for (const [k, g] of Object.entries(APP_GROUPS)) for (const x of g.packages) if (!named.has(x)) named.set(x, k);
    for (const x of BROWSER_PACKAGES) if (!named.has(x)) named.set(x, "browsers");
  }
  return named.get(p) || named.get(patchedFrom(p));
}

/**
 * What kind of app this is: one of KINDS; "basic" (part of every phone: no plan touches it) or "builtin" (came with this one, and nobody knows what
 * it is: open unless the parent closes it); or "" when it was put on the phone and nobody knows what it is.
 * a = what the phone reports: {p: package, l: name, s: came with the phone, c: Android's category, k: Google Play's category, u: 1 when the phone
 * works with it now: its keyboard, phone, texting or home screen app, v: 1 when Android has it down as a VPN, a: 1 when its own page on Google Play
 * says first of all that it is an AI, w: 1 when Android has it down as an app that opens any website: a browser, whatever its name}.
 */
export function kindOf(app) {
  const a = app || {}, p = String(a.p || ""), l = String(a.l || ""), play = String(a.k || "");
  if (a.kd && KIND_WHY[a.kd]) return a.kd; // on this very phone (phoneApps)
  if (p === GOOGLE_APP || p === OUR_BROWSER) return "browsers";
  // "launcher" in a name is a home screen app, unless Play files it somewhere else (a TV remote is called that too).
  const notHome = !a.s && !a.u && /launcher/i.test(p) && !!play && !/^(?:PERSONALIZATION|TOOLS|PRODUCTIVITY)$/.test(play);
  if (p !== PLAY_STORE && (a.u || (isProtected(p) && !notHome) || BASIC.has(p) || p.startsWith("com.familymdm.") || NEEDED.test(p) || (a.s && BASIC_NAME.test(l.trim())))) return "basic";
  if (p === ANDROID_AUTO) return "builtin"; // the car: it only shows apps that are open on the phone anyway
  const known = kindByName(p);
  if (known) return known;
  // A rebuilt copy (Instagram from Piko, under any name) is the kind of app it was made from: by what it is called, and by what is inside it.
  const made = copyOf(a) || null, orig = made ? made.ids[0] : a.o && !a.k && !a.s ? [...named.keys()].find((x) => x === a.o || a.o.startsWith(x + ".")) : "";
  if (orig) return kindByName(orig);
  if (a.w && !a.s && !/youtube/i.test(p)) return "browsers"; // it opens any website: a browser, whatever it calls itself
  if (isGambling(p, l, play)) return "gambling";
  if (/youtube.*music/i.test(p)) return "music"; // patched ones have a name of their own
  if (/youtube/i.test(p)) return "video";
  if (p.startsWith("org.chromium.webapk.")) return "browsers"; // a website put on the home screen: the browser runs it
  if (/browser/i.test(p + " " + l) && !/file/i.test(p + " " + l)) return "browsers";
  if (a.v && !a.s) return "around";
  if (/vpn\b|\bvpn|\bproxy\b|parallel ?space|dual ?space|app ?clone/i.test(l + " " + p)) return "around";
  if (/appstore|\bapp\w* store\b/i.test(l + " " + p)) return "stores";
  if (/\b(chat ?gpt|ai chat|chat ?bot|ai (?:girl|boy)?friend|ai companion)\b/i.test(l)) return "ai";
  if (play.startsWith("GAME")) return "games";
  if (a.a && AI_PLAY.has(play)) return "ai";
  if (play === "COMMUNICATION" && /mail/i.test(p + " " + l)) return "email";
  // Samsung's own extras come from its own store, and small open-source tools from outside Google Play.
  return PLAY_KIND[play] || ANDROID_KIND[a.c] || (a.s || (!play && /^com\.(?:samsung|sec)\./.test(p)) ? "builtin" : /microg|\.android\.gms$|^com\.simplemobiletools\.|^org\.fossify\./i.test(p + " " + l) ? "tools" : "");
}

/* Which of the "around" apps can really do something on this phone. */
const NEEDS_PROFILE = new Set(["com.oasisfeng.island", "net.typeblog.shelter"]);
const NEEDS_ADB = new Set(["moe.shizuku.privileged.api", "com.draco.ladb", "eu.sisik.hackendebug", "com.termux"]);
const NEEDS_ROOT = new Set(["com.topjohnwu.magisk", "me.weishu.kernelsu"]);

/**
 * The apps of a phone, with the ones that can do nothing there taken off the "around" list:
 *  - a work profile (Island) can't be made on a phone that is run by LockGuard;
 *  - Shizuku, Termux and the like need Developer options;
 *  - KernelSU and Magisk need an unlocked bootloader.
 * A VPN always counts, also while LockGuard's own filter keeps it from connecting: a parent who closes the VPNs means every one of them.
 */
export function phoneApps(d) {
  const i = (d && d.info) || {}, c = (d && d.config) || {}, r = c.restrictions || {}, owner = i.deviceOwner === true;
  return ((d && d.packages) || []).map((a) => {
    if (!a || !a.p) return a;
    const nothing = NEEDS_PROFILE.has(a.p) ? owner : NEEDS_ADB.has(a.p) ? r.debuggingDisabled === true : NEEDS_ROOT.has(a.p) ? i.bootloader === "locked" : false;
    return nothing ? { ...a, kd: "tools" } : a;
  });
}

/** What an "around" app could do here. */
function aroundWhy(a) {
  return NEEDS_ADB.has(a.p) ? "Can change the phone while Developer options are open" : NEEDS_ROOT.has(a.p) ? "Controls a phone that was unlocked (rooted)" : NEEDS_PROFILE.has(a.p) ? "Makes a second space outside your rules"
    : /space|clone|parallel/i.test((a.l || "") + " " + a.p) ? "Opens copies of apps, outside your rules" : KIND_WHY.around;
}

/** {package: kind} for the apps a phone reported. */
export function appKinds(packages) {
  return Object.fromEntries((Array.isArray(packages) ? packages : []).filter((a) => a && a.p).map((a) => [a.p, kindOf(a)]));
}

/* ---------------- the plans ---------------- */

const WEB = { safeSearch: true, safeSearchOff: false, blockImageSearch: true, openWeb: false, adultListOff: false, networkFilterOff: false };
const NO_WEB = { ...WEB, browserFilter: "off", inAppBrowsers: "all", youtubeMode: "blocked", browserAddonEnabled: false, mapsNoPictures: true, wazeNoPictures: true };
/** unknown: what happens to an app nobody knows: "ask" (waits for the parent), "open" or "close". only: everything is closed except what the parent picks. */
/**
 * What can't be asked for: such an app or website shows the block page without "Ask to open it". These hold for a phone without a plan too; a plan can
 * say more (what it closes is not up for discussion), and the parent changes any kind (askOff in the settings). sites "*" = no website at all.
 */
const ASK_NEVER = { apps: ["around", "dating"], sites: ["adult", "gambling", "drugs", "scams", "piracy", "dating"] };
export const PLANS = [
  {
    id: "calls", name: "Calls only", text: "Calls and texts. No internet.", unknown: "ask",
    closed: ["browsers", "around", "social", "dating", "ai", "video", "games", "news", "shopping", "music", "messaging", "email", "stores"], noAsk: { sites: ["*"] },
    set: { ...NO_WEB, internetOnlyApps: true, blockUnlisted: false },
  },
  {
    id: "chosen", name: "Chosen apps", text: "Only the apps you pick.", unknown: "close", only: true, closed: KIND_IDS,
    noAsk: { apps: ["browsers", "around", "social", "dating", "ai", "video"], sites: ["*"] }, // everything is closed here: only what does not belong on such a phone
    set: { ...NO_WEB, internetOnlyApps: false, blockUnlisted: true },
  },
  {
    id: "apps", name: "Apps, no browser", text: "Apps you say yes to. No websites.", unknown: "ask",
    closed: ["browsers", "around", "social", "dating", "ai", "video"], noAsk: { sites: ["*"] },
    set: { ...NO_WEB, internetOnlyApps: false, blockUnlisted: false },
  },
  {
    // Between "no browser" and "a filter": the web is there for school and everyday things. What eats the day, strangers and AI are closed, apps and websites alike.
    id: "strict", name: "Strict internet", text: "Everyday websites. No social media, videos, games or AI.", unknown: "ask", closed: ["around", "social", "dating", "ai", "video", "games"],
    set: {
      ...WEB, browserFilter: "custom", filterKinds: ["adult", "gambling", "drugs", "scams", "piracy", "social", "games", "video", "dating", "ai"], inAppBrowsers: "off", youtubeMode: "restricted", youtubeDns: "strict",
      internetOnlyApps: false, blockUnlisted: false, pictureGuard: "nudity",
    },
  },
  {
    id: "filtered", name: "Filtered internet", text: "Everything, with a filter.", unknown: "open", closed: ["around", "dating"],
    set: { ...WEB, browserFilter: "custom", filterKinds: ["adult", "gambling", "drugs", "scams", "piracy", "dating"], inAppBrowsers: "off", youtubeMode: "auto", youtubeDns: "moderate", internetOnlyApps: false, blockUnlisted: false },
  },
  {
    // Everything that makes the internet slower or closes anything else is off. Only the names of websites are looked at (filterFast): what an app loads never
    // passes through LockGuard. What gets around a filter (VPN, Tor, app cloners) stays closed, or it would hold nobody.
    id: "porn", name: "Only adult sites blocked", text: "Everything else open, full speed.", unknown: "open", closed: ["around"],
    set: {
      ...WEB, blockImageSearch: false, browserFilter: "custom", filterKinds: ["adult"], inAppBrowsers: "off", youtubeMode: "auto", youtubeDns: "off", internetOnlyApps: false, blockUnlisted: false, approveNew: false,
      filterFast: true, tlsInspectionOff: true, tlsInspection: false, inspectionV: 2, pictureGuard: "off", fileAppsOpen: true, blockAds: false,
    },
  },
];
/** Back to how a phone is without a plan, when "Only adult sites blocked" is left for a plan that needs the whole filter. */
const NOT_LIGHT = { filterFast: false, tlsInspectionOff: false, tlsInspection: true, fileAppsOpen: false };
/** The kinds that can't be asked for as the plan has it (no plan: the usual ones): {apps, sites}. */
export function planNoAsk(plan) {
  const own = (plan && plan.noAsk) || {};
  return { apps: own.apps || (plan ? KIND_IDS.filter((k) => plan.closed.includes(k) || ASK_NEVER.apps.includes(k)) : ASK_NEVER.apps), sites: own.sites || ASK_NEVER.sites };
}
/** What really can't be asked for on this phone: the parent's own choice, or else the plan's. */
export function noAskOf(cfg) {
  const base = planNoAsk(cfg.phonePlan && planOf(cfg.phonePlan.id)), own = cfg.askOff || {};
  return { apps: own.apps || base.apps, sites: own.sites || base.sites };
}
/** {apps: [kinds], sites: [kinds, or "*" for every website]}, each only when the parent changed it; null: as the plan has it. */
export function normalizeAskOff(v) {
  if (!v || typeof v !== "object") return null;
  const out = {};
  if (Array.isArray(v.apps)) out.apps = KIND_IDS.filter((k) => v.apps.includes(k));
  if (Array.isArray(v.sites)) out.sites = v.sites.includes("*") ? ["*"] : SITE_KINDS.map((k) => k[0]).filter((k) => v.sites.includes(k));
  return Object.keys(out).length ? out : null;
}
export const planOf = (id) => PLANS.find((p) => p.id === id) || null;

/** Kinds of websites the filtered plan can close, as the parent reads them. */
export const SITE_KINDS = [["adult", "Adult"], ["gambling", "Gambling"], ["drugs", "Drugs"], ["scams", "Scams"], ["piracy", "Piracy"], ["social", "Social media"], ["news", "News"], ["shopping", "Shopping"], ["games", "Games"], ["video", "Video"], ["dating", "Dating"], ["ai", "AI"]];

/** Everything a plan sets besides the kinds and single apps. The ones with the same first word are one line for the parent: [line, its value in words]. */
const onOff = (v) => (v ? "on" : "off"), offOn = (v) => (v ? "off" : "on"), shutOpen = (v) => (v ? "closed" : "open");
const SETTING = {
  approveNew: ["New apps", (v) => (v ? "wait for your OK" : "open by themselves")],
  blockUnlisted: ["Apps you did not pick", shutOpen],
  internetOnlyApps: ["Internet", (v) => (v ? "only for apps you open" : "on")],
  browserFilter: ["Websites", (v) => ({ off: "only the ones you approve", moderate: "medium filter", strict: "strict filter", custom: "open, with a filter" })[v]],
  openWeb: ["The web filter", offOn],
  networkFilterOff: ["The web filter", offOn],
  adultListOff: ["The web filter", offOn],
  browserAddonEnabled: ["Our own browser", onOff],
  webBrowser: ["LockGuard Browser", onOff],
  inAppBrowsers: ["Web pages inside apps", (v) => ({ off: "open", tabs: "browser pages closed", all: "closed" })[v]],
  safeSearch: ["SafeSearch", onOff],
  safeSearchOff: ["SafeSearch", offOn],
  blockImageSearch: ["Image search", shutOpen],
  youtubeMode: ["YouTube", (v) => ({ auto: "open", open: "open", restricted: "search only", channels: "only what you allow", blocked: "off" })[v]],
  youtubeDns: ["YouTube Restricted Mode", (v) => (v === "off" ? "off" : v)],
  filterFast: ["Internet speed", (v) => (v ? "full, only website names are checked" : "normal, everything passes the filter")],
  tlsInspectionOff: ["Looking inside websites (Inspection)", offOn],
  pictureGuard: ["Pictures on websites", (v) => ({ off: "all shown", nudity: "nudity removed", skin: "skin covered" })[v]],
  fileAppsOpen: ["Apps from a file", (v) => (v ? "online" : "no internet until you say so")],
  blockAds: ["Ads", (v) => (v ? "blocked" : "shown")],
  mapsNoPictures: ["Pictures in Google Maps", (v) => (v ? "hidden" : "shown")],
  wazeNoPictures: ["Pictures in Waze", (v) => (v ? "hidden" : "shown")],
};
const FILES = "Installing an APK";
const settingLine = (k, cfg) => SETTING[k][0] + ": " + SETTING[k][1](cfg[k]);

const clone = (v) => JSON.parse(JSON.stringify(v));
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const wanted = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
/** Which of these ids are closed: what was asked for, or else what the plan does. */
/** Is this kind closed? Gambling is, too, as long as games are. */
const kindShut = (list, k) => list.includes(k) || (k === "gambling" && list.includes("games"));
const shutOf = (ids, byPlan, want) => ids.filter((k) => (want[k] === "open" || want[k] === "close" ? want[k] === "close" : byPlan.includes(k)));

/** {id, at, look: "hide" (closed apps lose their icon) | "page" (the icon stays and shows our block page)} or null. */
export function normalizePhonePlan(v) {
  const plan = v && typeof v === "object" ? planOf(v.id) : null;
  return plan ? { id: plan.id, at: Number.isFinite(Number(v.at)) ? Math.floor(Number(v.at)) : 0, look: v.look === "page" ? "page" : "hide" } : null;
}
/** Did the phone say what kind of apps it has? One that never looked would have nothing but unknown apps, and all of them would wait. */
export const kindsKnown = (packages) => (packages || []).some((a) => a && a.k);

/** What a plan by itself does with an app: "open", "close" or "ask" (it waits for the parent). shut = the kinds that are closed. */
function byPlan(plan, kind, shut, known) {
  if (kind === "basic" || kind === "builtin") return "open";
  if (kind) return shut.includes(kind) ? "close" : "open";
  return plan.unknown === "ask" && !known ? "open" : plan.unknown;
}

/**
 * The settings of this phone with a plan on it.
 * req = {id, kinds: {kind: "open"|"close"}, apps: {package: "open"|"close"}, sites: {kind of website: "open"|"close"}, look, reset, keep}.
 * What the parent decided before about single apps stays, unless it is decided again here (reset: all of that goes).
 * keep: only what is asked for here changes in the plan that is on; the kinds and the settings the parent changed in it stay as they are.
 */
export function applyPlan(before, packages, req) {
  const plan = planOf(req && req.id);
  if (!plan) return null;
  const list = (packages || []).filter((a) => a && a.p), kinds = appKinds(list), known = kindsKnown(list), had = normalizeConfig(before), next = clone(had);
  const keep = req.keep === true && had.phonePlan && had.phonePlan.id === plan.id ? had : null;
  next.phonePlan = normalizePhonePlan({ id: plan.id, at: keep ? keep.phonePlan.at : Date.now(), look: req.look || (keep ? keep.phonePlan.look : had.keepPlace ? "page" : "hide") });
  const shut = (next.blockAppGroups = shutOf(KIND_IDS, keep ? keep.blockAppGroups : plan.closed, wanted(req.kinds)));
  if (!keep && plan.id !== "porn" && had.phonePlan && had.phonePlan.id === "porn") Object.assign(next, NOT_LIGHT, { restrictions: { ...next.restrictions, installUnknownSourcesDisabled: true } });
  // What only the strict plan sets goes with it, unless the parent had chosen something else since.
  const strict = !keep && plan.id !== "strict" && had.phonePlan && had.phonePlan.id === "strict" ? planOf("strict").set : null;
  if (strict && !("pictureGuard" in plan.set) && had.pictureGuard === strict.pictureGuard) next.pictureGuard = "off";
  if (!keep && plan.id === "porn") next.restrictions = { ...next.restrictions, installUnknownSourcesDisabled: false }; // a grown-up's phone: they install what they like (the phone looks into it: AppCheck)
  if (!keep) Object.assign(next, { approveNew: true }, clone(plan.set));
  // AI apps and AI websites go together, unless something else was asked for: closing the one and leaving the other open closes nothing.
  const sites = wanted(req.sites), aiApps = wanted(req.kinds).ai;
  if (plan.set.filterKinds) next.filterKinds = shutOf(SITE_KINDS.map((s) => s[0]), keep ? keep.filterKinds : plan.set.filterKinds, aiApps && !sites.ai ? { ...sites, ai: aiApps } : sites);
  // The parent's own list of channels and videos: a plan does not open YouTube wider than that, or throw it away. (Calls only has no YouTube at all.)
  if (had.youtubeMode === "channels" && plan.id !== "calls") next.youtubeMode = "channels";
  // YouTube off is for videos: where music stays open, our own Music icon keeps what it had (left on "the same as YouTube" it would go off too).
  if (next.youtubeMode === "blocked" && had.musicMode === "auto" && had.youtubeMode !== "blocked" && !shut.includes("music")) next.musicMode = effectiveYoutubeMode(had);
  if (!keep && plan.id !== "porn") next.chromePolicy = { ...next.chromePolicy, noIncognito: true }; // there incognito gets around nothing
  if (plan.id === "calls" && !keep) next.store = { ...next.store, on: false }; // no internet: nothing to install from
  const planDoes = (p) => byPlan(plan, kinds[p], shut, known);
  if (req.reset) for (const p of Object.keys(next.apps)) if (!(next.apps[p].schedule && next.apps[p].mode === "allow" && planDoes(p) === "open")) delete next.apps[p]; // set hours of an app that stays open are not the plan's business
  for (const a of list) {
    const v = wanted(req.apps)[a.p];
    if ((v !== "open" && v !== "close") || kinds[a.p] === "basic") continue;
    const does = planDoes(a.p), schedule = next.apps[a.p] && next.apps[a.p].schedule ? { schedule: next.apps[a.p].schedule } : null, label = a.l || a.p;
    if (v === "open" && (does !== "open" || schedule)) next.apps[a.p] = { mode: "allow", label, ...schedule };
    else if (v === "close" && does === "open" && next.apps[a.p] && next.apps[a.p].mode === "broken") continue; // locked already, in the way the parent chose
    else if (v === "close" && does === "open") next.apps[a.p] = next.phonePlan.look === "page" || a.p === GOOGLE_APP ? { mode: "broken", onTap: "screen", label } : { mode: "block", label };
    else delete next.apps[a.p]; // the plan does that by itself: no rule of its own
  }
  // No internet at all, except for what the parent opened by hand: single apps, and the apps of a kind this plan closes.
  if (plan.set.internetOnlyApps) next.internetApps = [...new Set([...(keep ? keep.internetApps : []), ...list.filter((a) => (next.apps[a.p] ? next.apps[a.p].mode === "allow" : plan.closed.includes(kinds[a.p]) && !shut.includes(kinds[a.p]))).map((a) => a.p)])]
    .filter((p) => !next.apps[p] || next.apps[p].mode === "allow");
  return normalizeConfig(next);
}

/**
 * Each app of the phone with what happens to it under these settings, and why: {p, l, kind, state: "never"|"open"|"closed"|"decide", why, own}.
 * rules = what buildAgentPolicy made of them; without it, it is asked here (opts: the same as for buildAgentPolicy).
 */
export function planApps(cfg, packages, rules, opts = {}) {
  const list = (packages || []).filter((a) => a && a.p && a.p !== US), kinds = appKinds(list), plan = cfg.phonePlan && planOf(cfg.phonePlan.id);
  const r = rules || buildAgentPolicy(cfg, list.map((a) => a.p), {
    ...opts, known: opts.known || list.map((a) => a.p), kinds, kindsKnown: kindsKnown(list), system: list.filter((a) => a.s).map((a) => a.p),
    categories: Object.fromEntries(list.filter((a) => Number.isInteger(a.c)).map((a) => [a.p, a.c])),
  });
  const hide = new Set(r.hide), wait = new Set(r.pending), locked = new Set(r.crashApps);
  return list.map((a) => {
    const kind = kinds[a.p], own = cfg.apps[a.p] ? cfg.apps[a.p].mode : "", opened = own === "allow" || own === "force";
    let state = "open", why = KIND_NAME[kind] || (kind === "builtin" ? "Came with the phone" : a.k === "ENTERTAINMENT" ? "Entertainment" : "Not on any list");
    if (wait.has(a.p)) [state, why] = ["decide", kind && kind !== "builtin" && kind !== "basic" ? "New: waits for your OK" : why];
    else if (hide.has(a.p) || locked.has(a.p)) {
      state = "closed";
      // In a plan of chosen apps the reason is always the same (it was not picked): what kind of app it is says more.
      if (own && !opened) why = "You closed it";
      else if (!(plan && plan.only)) why = a.p === GOOGLE_APP ? "It searches the web" : KIND_WHY[kind] && cfg.blockAppGroups.includes(kind) ? (kind === "around" ? aroundWhy(a) : KIND_WHY[kind]) : cfg.blockUnlisted ? "You did not pick it" : "Closed on the phone";
    } else if (opened) why = "You opened it";
    else if (kind === "basic") [state, why] = ["never", "Part of every phone"];
    return { p: a.p, l: a.l || a.p, kind, state, why, ...(own ? { own } : {}) };
  }).sort((a, b) => a.l.localeCompare(b.l));
}

/** The other settings that differ between two sets of settings, in words ("SafeSearch: on"): only those a plan sets. */
function settingLines(from, to, keys) {
  const lines = new Map();
  for (const k of keys) if (SETTING[k] && !same(from[k], to[k]) && !lines.has(SETTING[k][0])) lines.set(SETTING[k][0], settingLine(k, to));
  return lines;
}

/** What a plan would do on this phone, before anything changes: every app with its reason, the kinds with how many there are, and the other settings. */
export function planPreview(before, packages, req, opts = {}) {
  const next = applyPlan(before, packages, req);
  if (!next) return null;
  const had = normalizeConfig(before), plan = planOf(next.phonePlan.id), apps = planApps(next, packages, null, had.approveNew ? opts : { ...opts, known: null }), count = {};
  for (const a of apps) if (KIND_NAME[a.kind]) count[a.kind] = (count[a.kind] || 0) + 1;
  const also = [...settingLines(had, next, [...Object.keys(plan.set), "approveNew"]).values()];
  if (had.restrictions.installUnknownSourcesDisabled !== next.restrictions.installUnknownSourcesDisabled) also.push(FILES + ": " + (next.restrictions.installUnknownSourcesDisabled ? "waits for you" : "they do it themselves"));
  if (had.store.on && !next.store.on) also.push("LockGuard's app store: off");
  return {
    id: plan.id, name: plan.name, text: plan.text, only: !!plan.only, noInternet: !!plan.set.internetOnlyApps, look: next.phonePlan.look, kindsKnown: kindsKnown(packages), apps, also,
    own: Object.keys(next.apps).filter((p) => !(p in wanted(req.apps))).length,
    kinds: KINDS.map((k) => ({ id: k[0], name: k[1], n: count[k[0]] || 0, closed: kindShut(next.blockAppGroups, k[0]), byPlan: kindShut(plan.closed, k[0]) })),
    sites: plan.set.filterKinds ? SITE_KINDS.map((s) => ({ id: s[0], name: s[1], closed: next.filterKinds.includes(s[0]), byPlan: plan.set.filterKinds.includes(s[0]) })) : null,
  };
}

/** For a phone that has a plan: its name, how many apps are open and closed, and what the parent changed since ({k, text}; k is what planUndo takes). */
export function planInfo(cfg, packages, rules) {
  const mine = cfg.phonePlan, plan = mine && planOf(mine.id);
  if (!plan) return null;
  const apps = planApps(cfg, packages, rules), known = kindsKnown(packages), n = (s) => apps.filter((a) => a.state === s).length, changes = [];
  for (const k of KIND_IDS) {
    const shut = kindShut(cfg.blockAppGroups, k);
    if (shut !== kindShut(plan.closed, k) && !(k === "gambling" && cfg.blockAppGroups.includes("games") !== plan.closed.includes("games"))) changes.push({ k: "kind:" + k, text: KIND_NAME[k] + ": " + shutOpen(shut) });
  }
  if (plan.set.filterKinds && cfg.browserFilter === plan.set.browserFilter) for (const [k, name] of SITE_KINDS) {
    const shut = cfg.filterKinds.includes(k);
    if (shut !== plan.set.filterKinds.includes(k)) changes.push({ k: "site:" + k, text: name + " websites: " + shutOpen(shut) });
  }
  for (const [name, line] of settingLines({ approveNew: true, ...plan.set }, cfg, [...Object.keys(plan.set), "approveNew"])) changes.push({ k: "set:" + name, text: line });
  if (plan.id === "porn" && cfg.restrictions.installUnknownSourcesDisabled) changes.push({ k: "set:" + FILES, text: FILES + ": " + (cfg.fileNoAsk ? "off" : "waits for you") });
  for (const a of apps) {
    const opened = a.own === "allow" || a.own === "force", does = byPlan(plan, a.kind, cfg.blockAppGroups, known);
    if (!a.own || (opened && (does === "open" || plan.only)) || (!opened && does !== "open")) continue;
    changes.push({ k: "app:" + a.p, text: a.l + ": " + (opened ? "open" : "closed") });
  }
  return { id: plan.id, name: plan.name, text: plan.text, only: !!plan.only, at: mine.at, look: mine.look, open: n("open") + n("never"), closed: n("closed"), decide: n("decide"), more: Math.max(0, changes.length - 60), changes: changes.slice(0, 60) };
}

/** One change of the parent taken back: that part follows the plan again. key = one of planInfo's, or "all". */
export function planUndo(before, packages, key) {
  const had = normalizeConfig(before), plan = had.phonePlan && planOf(had.phonePlan.id), i = String(key || "").indexOf(":"), what = String(key || "").slice(0, i), name = String(key || "").slice(i + 1);
  if (!plan) return null;
  if (key === "all") return applyPlan({ ...had, youtubeMode: "auto" }, packages, { id: plan.id, look: had.phonePlan.look, reset: !plan.only }); // the apps picked under "Chosen apps" are the plan, not a change
  const next = clone(had), all = { approveNew: true, ...plan.set };
  if (what === "kind" && KIND_IDS.includes(name)) next.blockAppGroups = shutOf(KIND_IDS, next.blockAppGroups, { [name]: plan.closed.includes(name) ? "close" : "open" });
  else if (what === "site" && plan.set.filterKinds) next.filterKinds = shutOf(SITE_KINDS.map((s) => s[0]), next.filterKinds, { [name]: plan.set.filterKinds.includes(name) ? "close" : "open" });
  else if (what === "app") delete next.apps[name];
  else if (what === "set" && name === FILES && plan.id === "porn") next.restrictions = { ...next.restrictions, installUnknownSourcesDisabled: false };
  else if (what === "set" && Object.values(SETTING).some((s) => s[0] === name)) for (const [k, v] of Object.entries(all)) { if (SETTING[k] && SETTING[k][0] === name) next[k] = clone(v); }
  else return null;
  return normalizeConfig(next);
}

/**
 * LockGuard's own app store on a phone with a plan: a kind that is closed is not offered there either (its Play categories need the parent's OK, and
 * the apps we know by name cannot be installed), and in a plan of "apps you say yes to" every app is asked for. What the parent opened by hand is free.
 */
export function planStore(cfg) {
  const plan = cfg.phonePlan && planOf(cfg.phonePlan.id), store = cfg.store;
  if (!plan) return store;
  const shut = new Set(cfg.blockAppGroups), yes = new Set([...store.allowApps, ...Object.keys(cfg.apps).filter((p) => cfg.apps[p].mode === "allow" || cfg.apps[p].mode === "force")]);
  // Play files browsers and email under "Communication", with the messaging apps, and streaming apps under "Entertainment".
  const cats = STORE_CATEGORIES.filter((c) => shut.has(c === "GAME" ? "games" : PLAY_KIND[c]) || (c === "COMMUNICATION" && (shut.has("browsers") || shut.has("email"))) || (c === "ENTERTAINMENT" && shut.has("video")));
  kindByName("");
  const names = [...named].filter(([p, k]) => shut.has(k) && !yes.has(p)).map(([p]) => p);
  return {
    ...store, ask: store.ask || plan.unknown !== "open", allowApps: [...yes].slice(0, 300), blockApps: [...new Set([...store.blockApps, ...names])].slice(0, 300),
    cats: store.mode === "chosen" ? store.cats.filter((c) => !cats.includes(c)) : [...new Set([...store.cats, ...cats])],
  };
}
