// Pure functions: turn the dashboard's config + a device's reported apps into
// the instructions the on-device agent applies (which apps to hide, which restrictions to set).
import { FAMILIES } from "./copies.js";
import { GOOGLE_APP, KINDS, KIND_IDS, SITE_KINDS, noAskOf, normalizeAskOff, normalizePhonePlan, planOf, planStore } from "./plans.js"; // the two know each other: used inside functions only

// Packages that are never auto-hidden, so a lockdown can't brick the phone.
// You can still block any of them explicitly from the dashboard.
export const PROTECTED_EXACT = new Set([
  "android",
  "com.android.systemui",
  "com.android.settings",
  "com.android.vending",
  "com.android.phone",
  "com.android.server.telecom",
  "com.android.packageinstaller",
  "com.google.android.packageinstaller",
  "com.google.android.permissioncontroller",
  "com.android.permissioncontroller",
  "com.google.android.gms",
  "com.google.android.gsf",
  "com.google.android.webview",
  "com.android.webview",
  "com.android.documentsui",
  "com.google.android.documentsui",
  "com.familymdm.agent",
  "com.familymdm.browser",
]);
const PROTECTED_PATTERNS = [
  /^com\.android\.providers\./,
  /^com\.android\.inputmethod\./,
  /inputmethod/,
  /launcher/i,
  /^com\.android\.(bluetooth|nfc|networkstack|captiveportal|certinstaller|keychain|se|shell|emergency)/,
  /^com\.google\.android\.(networkstack|ext\.|modulemetadata|captiveportal)/,
  /^com\.qualcomm\./,
  /^com\.mediatek\./,
];

export function isProtected(pkg) {
  return PROTECTED_EXACT.has(pkg) || PROTECTED_PATTERNS.some((re) => re.test(pkg));
}

// Dashboard toggle -> Android UserManager restriction key.
export const RESTRICTIONS = {
  factoryResetDisabled: { key: "no_factory_reset", label: "Block factory reset from Settings", on: true },
  safeBootDisabled: { key: "no_safe_boot", label: "Block Safe Mode", on: true },
  uninstallAppsDisabled: { key: "no_uninstall_apps", label: "Block uninstalling apps", on: true },
  appsControlDisabled: { key: "no_control_apps", label: "Block changing apps in Settings", on: true },
  modifyAccountsDisabled: { key: "no_modify_accounts", label: "Block adding accounts", on: true },
  addUserDisabled: { key: "no_add_user", label: "Block adding users", on: true },
  installUnknownSourcesDisabled: { key: "no_install_unknown_sources", label: "Block installing from unknown sources (apps you send from the dashboard still install)", on: true },
  installAppsDisabled: { key: "no_install_apps", label: "Block ALL app installs, Play Store too (apps you send from the dashboard still install)", on: false },
  configCredentialsDisabled: { key: "no_config_credentials", label: "Only the administrator can set the screen lock (the person can't set their own PIN or pattern)", on: false },
  // Also hides Developer options. USB debugging (adb) stops working while this is on;
  // use "Release device" in the dashboard (or recovery mode) to get back in.
  debuggingDisabled: { key: "no_debugging_features", label: "Block Developer options and USB debugging", on: true },
  locationConfigDisabled: { key: "no_config_location", label: "Block changing Location settings", on: false },
  airplaneModeDisabled: { key: "no_airplane_mode", label: "Block turning on Airplane mode", on: false },
  mobileNetworksDisabled: { key: "no_config_mobile_networks", label: "Block changing mobile network settings", on: false },
  cameraDisabled: { key: "no_camera", label: "Disable the camera entirely", on: false },
  tetheringDisabled: { key: "no_config_tethering", label: "Block Wi-Fi hotspot and tethering", on: false },
  vpnConfigDisabled: { key: "no_config_vpn", label: "Block adding or changing a VPN", on: false },
  // Unlike the rest of this list, Android's own constant for this one is spelled out in full --
  // "disallow_config_private_dns", not the usual "no_..." shorthand -- so it doesn't follow the
  // pattern the other keys do.
  privateDnsDisabled: { key: "disallow_config_private_dns", label: "Block changing Private DNS", on: false },

  // Everything below is every other android.os.UserManager.DISALLOW_* restriction that exists,
  // verified directly against current AOSP source (not guessed from the naming pattern -- that's
  // exactly how the Private DNS key above ended up wrong once already). All default off: being
  // listed here doesn't mean it does anything until it's explicitly turned on. Several of these
  // (the "profile"/"user switch" ones) only matter on a device with secondary users or a work
  // profile, which this setup doesn't use -- they're included anyway so there's one place to see
  // (and turn on, if it's ever relevant) everything Android itself offers.
  wifiConfigDisabled: { key: "no_config_wifi", label: "Block changing Wi-Fi settings", on: false },
  wifiStateDisabled: { key: "no_change_wifi_state", label: "Block turning Wi-Fi on or off", on: false },
  wifiTetheringDisabled: { key: "no_wifi_tethering", label: "Block Wi-Fi tethering", on: false },
  sharingAdminWifiDisabled: { key: "no_sharing_admin_configured_wifi", label: "Block sharing admin-configured Wi-Fi (QR code, password)", on: false },
  wifiDirectDisabled: { key: "no_wifi_direct", label: "Block Wi-Fi Direct", on: false },
  addWifiConfigDisabled: { key: "no_add_wifi_config", label: "Block adding new Wi-Fi networks", on: false },
  localeDisabled: { key: "no_config_locale", label: "Block changing language and region", on: false },
  shareLocationDisabled: { key: "no_share_location", label: "Block sharing location", on: false },
  brightnessDisabled: { key: "no_config_brightness", label: "Block changing screen brightness", on: false },
  ambientDisplayDisabled: { key: "no_ambient_display", label: "Block ambient display (always-on display)", on: false },
  screenTimeoutDisabled: { key: "no_config_screen_timeout", label: "Block changing screen timeout", on: false },
  configBluetoothDisabled: { key: "no_config_bluetooth", label: "Block changing Bluetooth settings", on: false },
  bluetoothDisabled: { key: "no_bluetooth", label: "Turn off Bluetooth entirely", on: false },
  bluetoothSharingDisabled: { key: "no_bluetooth_sharing", label: "Block sharing files over Bluetooth", on: false },
  usbFileTransferDisabled: { key: "no_usb_file_transfer", label: "Block USB file transfer", on: false },
  removeUserDisabled: { key: "no_remove_user", label: "Block removing users (not relevant without secondary users)", on: false },
  removeManagedProfileDisabled: { key: "no_remove_managed_profile", label: "Block removing a work profile (not relevant without one)", on: false },
  dateTimeDisabled: { key: "no_config_date_time", label: "Block changing date and time", on: false },
  networkResetDisabled: { key: "no_network_reset", label: "Block \"Reset network settings\"", on: false },
  addManagedProfileDisabled: { key: "no_add_managed_profile", label: "Block adding a work profile", on: false },
  addCloneProfileDisabled: { key: "no_add_clone_profile", label: "Block adding a cloned app profile", on: false },
  addPrivateProfileDisabled: { key: "no_add_private_profile", label: "Block adding a private space profile", on: false },
  cellBroadcastsDisabled: { key: "no_config_cell_broadcasts", label: "Block changing emergency cell broadcast settings", on: false },
  physicalMediaDisabled: { key: "no_physical_media", label: "Block mounting SD cards or USB storage", on: false },
  unmuteMicDisabled: { key: "no_unmute_microphone", label: "Keep the microphone forced muted", on: false },
  adjustVolumeDisabled: { key: "no_adjust_volume", label: "Block changing volume", on: false },
  outgoingCallsDisabled: { key: "no_outgoing_calls", label: "Block making calls (emergency calls still work)", on: false },
  smsDisabled: { key: "no_sms", label: "Block sending and receiving SMS", on: false },
  funDisabled: { key: "no_fun", label: "Disable the \"Easter egg\" (build-number tap tricks)", on: false },
  createWindowsDisabled: { key: "no_create_windows", label: "Block apps from drawing over other apps", on: false },
  systemErrorDialogsDisabled: { key: "no_system_error_dialogs", label: "Suppress crash and \"app not responding\" dialogs", on: false },
  crossProfileCopyPasteDisabled: { key: "no_cross_profile_copy_paste", label: "Block copy/paste between profiles", on: false },
  outgoingBeamDisabled: { key: "no_outgoing_beam", label: "Block Android Beam (old NFC sharing)", on: false },
  wallpaperDisabled: { key: "no_wallpaper", label: "Block viewing or changing wallpaper at all", on: false },
  setWallpaperDisabled: { key: "no_set_wallpaper", label: "Block changing wallpaper (can still view it)", on: false },
  recordAudioDisabled: { key: "no_record_audio", label: "Block every app from recording audio", on: false },
  runInBackgroundDisabled: { key: "no_run_in_background", label: "Stop apps from running in the background", on: false },
  unmuteDeviceDisabled: { key: "disallow_unmute_device", label: "Keep the ringer forced silent", on: false },
  dataRoamingDisabled: { key: "no_data_roaming", label: "Block enabling data roaming", on: false },
  setUserIconDisabled: { key: "no_set_user_icon", label: "Block changing the profile icon", on: false },
  oemUnlockDisabled: { key: "no_oem_unlock", label: "Block unlocking the bootloader", on: false },
  unifiedPasswordDisabled: { key: "no_unified_password", label: "Force a separate work-profile password (not relevant without one)", on: false },
  autofillDisabled: { key: "no_autofill", label: "Block the autofill service", on: false },
  contentCaptureDisabled: { key: "no_content_capture", label: "Block content capture (used by some assistants)", on: false },
  contentSuggestionsDisabled: { key: "no_content_suggestions", label: "Block content suggestions", on: false },
  userSwitchDisabled: { key: "no_user_switch", label: "Block switching between users (not relevant without secondary users)", on: false },
  shareIntoProfileDisabled: { key: "no_sharing_into_profile", label: "Block sharing content into a work profile", on: false },
  printingDisabled: { key: "no_printing", label: "Block printing", on: false },
  micToggleDisabled: { key: "disallow_microphone_toggle", label: "Block the quick-settings microphone privacy toggle", on: false },
  cameraToggleDisabled: { key: "disallow_camera_toggle", label: "Block the quick-settings camera privacy toggle", on: false },
  biometricDisabled: { key: "disallow_biometric", label: "Block enrolling fingerprint or face unlock", on: false },
  defaultAppsDisabled: { key: "disallow_config_default_apps", label: "Block changing default apps (browser, etc.)", on: false },
  cellular2gDisabled: { key: "no_cellular_2g", label: "Block allowing 2G cellular connections", on: false },
  uwbDisabled: { key: "no_ultra_wideband_radio", label: "Block Ultra-wideband radio", on: false },
  nfcDisabled: { key: "no_near_field_communication_radio", label: "Turn off NFC entirely", on: false },
  changeNfcDisabled: { key: "no_change_near_field_communication_radio", label: "Block changing NFC on/off", on: false },
  threadNetworkDisabled: { key: "no_thread_network", label: "Block Thread network radio (smart-home)", on: false },
  simGloballyDisabled: { key: "no_sim_globally", label: "Disable the SIM entirely", on: false },
  assistContentDisabled: { key: "no_assist_content", label: "Block sharing screen content with the assistant", on: false },
  unknownSourcesGloballyDisabled: { key: "no_install_unknown_sources_globally", label: "Block installing from unknown sources, for every user", on: false },
};

export const DEFAULT_RESTRICTIONS = Object.fromEntries(Object.entries(RESTRICTIONS).map(([k, v]) => [k, v.on]));

// The agent only knows the raw android.os.UserManager.DISALLOW_* key (what it actually passes to
// dpm.addUserRestriction); this maps back to the friendly config key above, so a restriction
// flipped on the phone itself can be folded into the same cfg.restrictions the dashboard edits.
export const RESTRICTION_BY_KEY = Object.fromEntries(Object.entries(RESTRICTIONS).map(([k, v]) => [v.key, k]));

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

// ---- browser allowlist ----

function hostOf(u) {
  try {
    return new URL(u.includes("://") ? u : "https://" + u).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

const YOUTUBE_HOSTS = new Set(["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "youtu.be"]);

/** The 11-character id of the video this address plays (watch, youtu.be, shorts, embed, live), or null. Mirrors SitePolicy.youtubeVideoId. */
export function youtubeVideoId(u) {
  try {
    const url = new URL(u.includes("://") ? u : "https://" + u);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (!YOUTUBE_HOSTS.has(host)) return null;
    let id = null;
    if (host === "youtu.be") id = url.pathname.split("/")[1] || null;
    else if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = /^\/(?:shorts|embed|live|v)\/([^/?#]+)/.exec(url.pathname);
      if (m) id = m[1];
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

/** The "@handle" (lower case) of the channel page this address is, or null. Mirrors SitePolicy.youtubeChannelHandle. */
export function youtubeChannelHandle(u) {
  try {
    const url = new URL(u.includes("://") ? u : "https://" + u);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "youtube.com" && host !== "m.youtube.com") return null;
    const m = /^\/(@[A-Za-z0-9._-]{3,30})(?:\/|$)/.exec(url.pathname);
    return m ? m[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

function pathKeyOf(u) {
  // Every YouTube video shares the address "youtube.com/watch": only ?v= tells them apart. Without
  // this, allowing one video "page" would quietly allow every video.
  const video = youtubeVideoId(u);
  if (video) {
    // A song on YouTube Music and a video on YouTube are different things even when they share an id: separate keys.
    let host = "";
    try {
      host = new URL(u.includes("://") ? u : "https://" + u).hostname.toLowerCase().replace(/^www\./, "");
    } catch {}
    return (host === "music.youtube.com" ? "music.youtube.com" : "youtube.com") + "/watch?v=" + video;
  }
  try {
    const url = new URL(u.includes("://") ? u : "https://" + u);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    return url.hostname.toLowerCase().replace(/^www\./, "") + path;
  } catch {
    return null;
  }
}

// A short, hardcoded list of some of the best-known adult sites. No allowlist entry for one of
// these (or a subdomain of one) is ever accepted, from any source — the dashboard, the agent's
// offline mode, or a master-code approval. This is a safety net for a mistake, not the actual
// filter: the real protection is that the allowlist opens nothing unless it was explicitly
// approved. Keep this in step with SitePolicy.java's BLOCKED_ADULT_DOMAINS.
const BLOCKED_ADULT_DOMAINS = new Set([
  "pornhub.com", "xvideos.com", "xnxx.com", "xhamster.com", "redtube.com", "youporn.com",
  "tube8.com", "spankbang.com", "beeg.com", "txxx.com", "porn.com", "pornone.com",
  "chaturbate.com", "livejasmin.com", "onlyfans.com", "brazzers.com", "motherless.com",
  "rule34.xxx", "e-hentai.org", "hentaihaven.xxx", "nhentai.net", "fapello.com",
  "thumbzilla.com", "eporner.com", "sex.com", "porntrex.com", "porndig.com", "4chan.org",
]);
export function isBlockedAdultHost(host) {
  return !!host && [...BLOCKED_ADULT_DOMAINS].some((d) => host === d || host.endsWith("." + d));
}

/** One allowlist entry: a whole domain (with subpages/subdomains) or one exact page. */
/** A YouTube picture (channel avatar or video thumbnail), only from YouTube's own picture servers. */
const ytThumb = (u) => (typeof u === "string" && /^https:\/\/(i\.ytimg\.com|yt3\.ggpht\.com|yt3\.googleusercontent\.com)\/[^\s"'<>]{1,400}$/.test(u) ? u : undefined);

/** Allowed only until this time (ms), when the parent chose "1 hour", "Rest of today"...; none = always. */
const untilOf = (raw) => {
  const u = Number(raw.until);
  return Number.isFinite(u) && u > 0 ? { until: Math.floor(u) } : {};
};
const expired = (s, now = Date.now()) => !!(s && s.until && s.until <= now);

export function normalizeSite(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.type === "youtube") {
    // A whole YouTube channel, given as its "@handle" page address (or the handle itself). Everything
    // else on YouTube (home, search, other channels' videos) stays blocked.
    const handle = youtubeChannelHandle(String(raw.url || "")) || (/^@[A-Za-z0-9._-]{3,30}$/.test(String(raw.id || "")) ? String(raw.id).toLowerCase() : null);
    if (!handle) return null;
    return {
      type: "youtube",
      kind: "channel",
      id: handle,
      url: "https://www.youtube.com/" + handle,
      host: "youtube.com",
      label: String(raw.label || "YouTube " + handle).slice(0, 80),
      blockImages: false,
      installable: false,
      ...(ytThumb(raw.thumb) ? { thumb: ytThumb(raw.thumb) } : {}),
      ...untilOf(raw),
    };
  }
  const type = raw.type === "exact" ? "exact" : raw.type === "domain" ? "domain" : null;
  const url = String(raw.url || "").trim();
  if (!type || !url) return null;
  const host = hostOf(url);
  if (!host || isBlockedAdultHost(host)) return null;
  return {
    type,
    url: url.includes("://") ? url : "https://" + url,
    host,
    label: String(raw.label || host).slice(0, 80),
    blockImages: raw.blockImages === true || raw.pictures === "block",
    // Per site, pictures and videos each have their own choice: "allow" (shown even when they are blocked everywhere), "filter" (checked on the
    // phone first, skin covered) or "block" (nothing shown on this site). Nothing = follow the phone's general settings.
    ...(["allow", "filter", "nudity", "block"].includes(raw.pictures) ? { pictures: raw.pictures } : {}),
    ...(["allow", "filter", "nudity", "block"].includes(raw.videos) ? { videos: raw.videos } : {}),
    installable: raw.installable !== false,
    ...(ytThumb(raw.thumb) ? { thumb: ytThumb(raw.thumb) } : {}),
    // Songs allowed together (an artist or an album) are filed under its name on the dashboard.
    ...(typeof raw.group === "string" && raw.group.trim() ? { group: raw.group.trim().slice(0, 60) } : {}),
    ...untilOf(raw),
  };
}

/**
 * The child ended something allowed for a while early (the Browser's "Allow list"): its end time
 * becomes now, so it ends on the dashboard too. Only entries that match exactly (same address and
 * same end time) and are still running. True if one changed.
 */
export function endSitesEarly(cfg, items, now = Date.now()) {
  let changed = false;
  for (const it of (Array.isArray(items) ? items : []).slice(0, 50)) {
    if (!it || typeof it !== "object") continue;
    const until = Number(it.until);
    if (!(until > now)) continue;
    for (const s of Object.values((cfg && cfg.sites) || {})) {
      if (!s || s.until !== until) continue;
      const same = s.type === "youtube" ? it.type === "youtube" && String(it.id || "").toLowerCase() === s.id : s.type === it.type && s.url === it.url;
      if (same) {
        s.until = now;
        changed = true;
      }
    }
  }
  return changed;
}

/** {key: site} -> sorted array of valid, de-duplicated entries, for sending to the phone. */
export function normalizeSites(raw) {
  const out = [];
  const seen = new Set();
  for (const v of Object.values(raw && typeof raw === "object" ? raw : {})) {
    const s = normalizeSite(v);
    if (!s || expired(s)) continue; // allowed for a while, and the time is up
    const key = s.type + ":" + (s.type === "domain" ? s.host : s.type === "youtube" ? s.id : pathKeyOf(s.url));
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(s);
  }
  return out;
}

/** True if `url` is covered by one of the allowed sites (domain+subdomains, or the exact page). */
export function siteAllowed(url, sites) {
  const host = hostOf(url);
  const path = pathKeyOf(url);
  if (!host) return false;
  return sites.some(
    (s) => s.type !== "youtube" && (s.type === "domain" && (host === s.host || host.endsWith("." + s.host))) || (s.type === "exact" && path === pathKeyOf(s.url)),
  );
}

/** A schedule is {days:[0-6, Sunday=0], from:"HH:MM", to:"HH:MM"}, or null if invalid. */
export function normalizeSchedule(s) {
  if (!s || typeof s !== "object" || !Array.isArray(s.days)) return null;
  const days = [...new Set(s.days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  if (!days.length || !HHMM.test(s.from) || !HHMM.test(s.to) || s.from === s.to) return null;
  return { days, from: s.from, to: s.to };
}

/** Bedtime: a schedule, and in "more" the nights that have hours of their own. Every night is in one of them at most. */
export function normalizeBedtime(b) {
  if (!b || typeof b !== "object") return null;
  const taken = new Set(), out = [];
  for (const w of [b, ...(Array.isArray(b.more) ? b.more.slice(0, 6) : [])]) {
    const s = w && Array.isArray(w.days) ? normalizeSchedule({ ...w, days: w.days.filter((d) => !taken.has(d)) }) : null;
    if (!s) continue;
    s.days.forEach((d) => taken.add(d));
    out.push(s);
  }
  return out.length > 1 ? { ...out[0], more: out.slice(1) } : out[0] || null;
}

const PKG_NAME = /^[A-Za-z0-9_.]{1,200}$/;
/** {user: 'all'|'chosen'|'off', userApps: [pkg], never: [pkg], auto: 'off'|'night'}; defaults keep today's behaviour. */
/** Play's app categories the store knows (GAME = every kind of game). */
export const STORE_CATEGORIES = ["COMMUNICATION", "EDUCATION", "BOOKS_AND_REFERENCE", "PRODUCTIVITY", "TOOLS", "MAPS_AND_NAVIGATION", "TRAVEL_AND_LOCAL", "WEATHER", "FINANCE", "BUSINESS", "HEALTH_AND_FITNESS", "MEDICAL", "FOOD_AND_DRINK", "SHOPPING", "MUSIC_AND_AUDIO", "PHOTOGRAPHY", "NEWS_AND_MAGAZINES", "SPORTS", "LIFESTYLE", "HOUSE_AND_HOME", "PARENTING", "AUTO_AND_VEHICLES", "ART_AND_DESIGN", "BEAUTY", "EVENTS", "PERSONALIZATION", "LIBRARIES_AND_DEMO", "SOCIAL", "ENTERTAINMENT", "VIDEO_PLAYERS", "COMICS", "DATING", "GAME"];

/**
 * {on, mode: 'all'|'chosen', cats, maxAge, allowApps, blockApps, ask}; off until the parent switches it on. Then: everything but dating, rated Teen at most.
 * v 2: "on" was chosen by the parent. Before that (2026-12-24) the store was simply on everywhere, so an "on" from then only counts where the
 * parent also set something in the store.
 */
export function normalizeStore(v) {
  const o = v && typeof v === "object" ? v : {};
  const ages = [0, 3, 7, 10, 12, 13, 16, 17, 18];
  const setUp = o.mode === "chosen" || o.ask === true || o.anyHeld === true || o.details === true || (Array.isArray(o.allowApps) && o.allowApps.length > 0) || (Array.isArray(o.blockApps) && o.blockApps.length > 0)
    || (ages.includes(o.maxAge) && o.maxAge !== 13) || (Array.isArray(o.cats) && o.cats.join() !== "DATING");
  return {
    v: 2,
    on: o.on === true && (o.v === 2 || setUp),
    mode: o.mode === "chosen" ? "chosen" : "all",
    cats: Array.isArray(o.cats) ? [...new Set(o.cats.filter((x) => STORE_CATEGORIES.includes(x)))] : ["DATING"],
    maxAge: ages.includes(o.maxAge) ? o.maxAge : 13,
    allowApps: pkgList(o.allowApps, 300),
    blockApps: pkgList(o.blockApps, 300),
    ask: o.ask === true,
    // Any app can be installed (searched, or from a pasted Play link); each one waits for the parent's OK before it opens.
    anyHeld: o.anyHeld === true,
    // App pages (description, ratings) in the phone's store; off: only the app's name, icon and the Install/Update/Open button.
    details: o.details === true,
  };
}

export function normalizeAppUpdates(v) {
  const o = v && typeof v === "object" ? v : {};
  return {
    user: ["all", "chosen", "off"].includes(o.user) ? o.user : "all",
    userApps: pkgList(o.userApps, 300),
    never: pkgList(o.never, 300),
    // Apps whose updates need the parent's OK (they show with Ask), while other apps update as the mode says.
    ask: pkgList(o.ask, 300),
    auto: o.auto === "night" ? "night" : "off",
    // Apps they may not update: "ask" shows them on the phone with an Ask button (a request to the parent), "hide" leaves them out.
    others: o.others === "hide" ? "hide" : "ask",
    // Abe answers those requests by himself when it's safe (the same app, a newer version, not on the Never list).
    abeApproves: o.abeApproves === true,
  };
}

const pkgList = (v, max) => [...new Set((Array.isArray(v) ? v : []).filter((p) => typeof p === "string" && PKG_NAME.test(p)))].slice(0, max);

/**
 * Internet per app beyond Filtered / Not filtered / No internet (those live in filterSkipApps and networkBlocklist):
 * {pkg: {mode: "wifi"}} = only on Wi-Fi, never mobile data; {pkg: {mode: "hours", days, from, to}} = only in those hours.
 * Either way the app itself always opens and works offline; only its connection is cut, by the phone's own clock.
 */
export function normalizeAppInternet(v) {
  const out = {};
  for (const [pkg, r] of Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {})) {
    if (!PKG_NAME.test(pkg) || !r || typeof r !== "object") continue;
    if (r.mode === "wifi") out[pkg] = { mode: "wifi" };
    else if (r.mode === "hours") {
      const s = normalizeSchedule(r);
      if (s) out[pkg] = { mode: "hours", ...s };
    }
    if (Object.keys(out).length >= 300) break;
  }
  return out;
}

/** Black-and-white screen: "always", or "hours" (a schedule, for example at night so the phone is less tempting). */
export function normalizeGrayscale(v) {
  if (!v || typeof v !== "object") return { mode: "off" };
  if (v.mode === "always") return { mode: "always" };
  if (v.mode === "hours") {
    const s = normalizeSchedule(v);
    return s ? { mode: "hours", ...s } : { mode: "off" };
  }
  return { mode: "off" };
}

/**
 * Shabbos mode: from before sunset on Friday to after nightfall on Saturday (worked out on the phone from where it is,
 * by its own clock), or between set times, only calls and the apps chosen here open. How: "sunset" or "times".
 * beforeMin = minutes before Friday's sunset it starts (candle lighting, 18 by default); afterMin = minutes after
 * Saturday's sunset it ends (50 by default). from/to = set times, also used when the phone does not know where it is.
 */
/**
 * Focus times (like Family Link's School time): named weekly times when only calls and the chosen apps open
 * (everything else goes back to the home screen), optionally with no internet. A time may run past midnight.
 * [{name, on, days:[0-6, Sunday=0], from:"HH:MM", to:"HH:MM", allowApps:[package], noInternet}], at most 10.
 */
/** One-tap modes (Home, "Modes"): while one runs only calls and its apps open, optionally with no internet. The parent can change them. */
export const DEFAULT_MODES = [
  { name: "School", allowApps: [], noInternet: false },
  { name: "Bedtime", allowApps: [], noInternet: true },
  { name: "Travel", allowApps: ["com.google.android.apps.maps", "com.waze", "com.spotify.music"], noInternet: false },
];
const modeName = (v) => String(v || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40);
export function normalizeModes(v) {
  if (!Array.isArray(v)) return DEFAULT_MODES.map((m) => ({ ...m, allowApps: [...m.allowApps] }));
  const out = [];
  for (const m of v) {
    if (!m || typeof m !== "object" || !modeName(m.name) || out.some((x) => x.name === modeName(m.name))) continue;
    out.push({ name: modeName(m.name), allowApps: pkgList(m.allowApps, 50), noInternet: m.noInternet === true });
    if (out.length >= 8) break;
  }
  return out;
}
/** The mode running now: {name, until, allowApps, noInternet}, or null once its time is up (at most 31 days). */
export function normalizeModeNow(v, now = Date.now()) {
  if (!v || typeof v !== "object" || !modeName(v.name)) return null;
  const until = Math.floor(Number(v.until));
  if (!Number.isFinite(until) || until <= now) return null;
  return { name: modeName(v.name), until: Math.min(until, now + 31 * 86400000), allowApps: pkgList(v.allowApps, 50), noInternet: v.noInternet === true };
}
/** What can be chosen for the way LockGuard itself looks on a phone (the same names as Look.java); the first of ready is the usual one. */
export const LOOK = {
  base: ["auto", "light", "tint", "dark", "black"],
  top: ["full", "quiet"],
  chart: ["bars", "clock", "none"],
  icons: ["one", "colored"],
  corners: ["soft", "round", "square"],
  letters: ["app", "phone", "serif", "typewriter", "hand"],
  parts: ["most", "next", "ask", "asked"],
  colors: ["#0A6847", "#0F766E", "#0C7C9C", "#1A4796", "#2563EB", "#5B37BF", "#8A2BA8", "#A8174F", "#C2263A", "#B3401F", "#FF7F61", "#F5A524", "#FFC233", "#C6F24E", "#7FDDB4", "#9CD2FF", "#17181B", "#5B6472"],
  // id, name, page, color, top, icons
  ready: [
    ["carbon", "Carbon", "black", "#F5A524", "quiet", "one"], // the usual one: the colors of the logo
    ["forest", "Forest", "auto", "#0A6847", "full", "one"], ["ocean", "Ocean", "auto", "#1A4796", "full", "one"],
    ["sunny", "Sunny", "light", "#FFC233", "full", "colored"], ["berry", "Berry", "auto", "#A8174F", "full", "one"], ["sky", "Sky", "tint", "#9CD2FF", "full", "colored"],
    ["grape", "Grape", "dark", "#5B37BF", "full", "one"], ["coral", "Coral", "tint", "#FF7F61", "full", "one"], ["ink", "Ink", "light", "#17181B", "full", "one"],
    ["lime", "Lime", "black", "#C6F24E", "full", "one"], ["paper", "Paper", "light", "#1F4FD8", "quiet", "one"], ["brick", "Brick", "dark", "#B3401F", "full", "one"],
  ],
};
export const isHexColor = (v) => /^#[0-9a-f]{6}$/i.test(String(v || ""));
const emojiOnly = (v, n) => { const s = String(v || "").trim(); return s && [...s].length <= n && !/[A-Za-z0-9<>&"'\\]/.test(s) ? s : ""; };

/** The look the parent chose for LockGuard on this phone, or null: then it looks the way it was chosen on the phone. lock = it cannot be changed there. */
export function normalizeAppLook(v) {
  if (!v || typeof v !== "object" || Array.isArray(v) || v.on === false) return null;
  const usual = { base: LOOK.ready[0][2], top: LOOK.ready[0][4] };
  const one = (k) => (LOOK[k].includes(v[k]) ? v[k] : usual[k] || LOOK[k][0]);
  return {
    id: LOOK.ready.some((r) => r[0] === v.id) ? v.id : "own",
    base: one("base"),
    color: isHexColor(v.color) ? String(v.color).toUpperCase() : LOOK.ready[0][3],
    top: one("top"), chart: one("chart"), icons: one("icons"), corners: one("corners"), letters: one("letters"),
    text: Math.min(130, Math.max(85, Math.round(Number(v.text)) || 100)),
    name: [...String(v.name || "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim()].slice(0, 24).join("").trim(),
    sign: emojiOnly(v.sign, 8),
    home: Array.isArray(v.home) ? [...new Set(v.home.filter((p) => LOOK.parts.includes(p)))] : [...LOOK.parts],
    lock: v.lock === true,
  };
}

/** How an app's block page looks: {"*" or package: {title, color, icon, noAsk, noCode}}. Its words are in blockMessages. */
export function normalizeBlockLooks(v) {
  const out = {};
  for (const [k, raw] of Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {})) {
    if ((k !== "*" && !/^[A-Za-z0-9_.]{1,200}$/.test(k)) || !raw || typeof raw !== "object") continue;
    const e = {};
    const title = String(raw.title || "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
    if (title) e.title = title;
    if (isHexColor(raw.color)) e.color = raw.color.toUpperCase();
    const icon = String(raw.icon || "").trim();
    if (icon === "none" || (icon && [...icon].length <= 4 && !/[A-Za-z0-9<>&"']/.test(icon))) e.icon = icon;
    if (raw.noAsk === true) e.noAsk = true;
    if (raw.noCode === true) e.noCode = true;
    if (Object.keys(e).length) out[k] = e;
    if (Object.keys(out).length >= 100) break;
  }
  return out;
}

export function normalizeFocusTimes(v) {
  const out = [];
  for (const f of Array.isArray(v) ? v : []) {
    if (!f || typeof f !== "object") continue;
    const days = [...new Set((Array.isArray(f.days) ? f.days : []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    if (!days.length || !HHMM.test(f.from) || !HHMM.test(f.to) || f.from === f.to) continue;
    const name = String(f.name || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40) || "Focus time";
    // A place ("School", one of the saved places): the Focus time counts only while the phone is there.
    const place = String(f.place || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40);
    out.push({ name, on: f.on !== false, days, from: f.from, to: f.to, allowApps: pkgList(f.allowApps, 50), noInternet: f.noInternet === true, ...(place ? { place } : {}) });
    if (out.length >= 10) break;
  }
  return out;
}

/**
 * Things planned ahead (mostly typed to the assistant): "open the Play Store every Thursday at 2 PM for an hour".
 * The phone runs them itself on time (Plans.java). [{id, on, days:[0-6] | date:"YYYY-MM-DD", at:"HH:MM", type,
 * seconds, minutes, pkg, label, message}], at most 40.
 */
export const PLAN_TYPES = ["openStore", "closeStore", "addTime", "lock", "unlock", "allowApp", "setting"];

/**
 * What a scheduled "setting" plan may change during its time, and nothing else: apps (allowed, blocked, looks broken,
 * "not allowed" screen), an app's internet, the whole internet off, a filter level other than off, YouTube's mode,
 * black-and-white, pictures, SafeSearch. Turning the filter off or pausing it, all restrictions off, removing or wiping
 * the phone can never be scheduled (the parent's rule): there is simply no way to say it here.
 */
export function normalizePlanSet(v) {
  if (!v || typeof v !== "object") return null;
  const out = {};
  if (v.apps && typeof v.apps === "object") {
    const apps = {};
    for (const [pkg, a] of Object.entries(v.apps)) {
      if (!/^[A-Za-z0-9_.]{1,200}$/.test(pkg) || !a || !["allow", "block", "broken", "soft"].includes(a.mode)) continue;
      apps[pkg] = { mode: a.mode, ...(typeof a.label === "string" && a.label ? { label: a.label.slice(0, 80) } : {}) };
      if (Object.keys(apps).length >= 50) break;
    }
    if (Object.keys(apps).length) out.apps = apps;
  }
  if (Array.isArray(v.noInternetApps)) {
    const l = [...new Set(v.noInternetApps.filter((p) => typeof p === "string" && /^[A-Za-z0-9_.]{1,200}$/.test(p)))].slice(0, 50);
    if (l.length) out.noInternetApps = l;
  }
  if (v.internetOff === true) out.internetOff = true;
  if (BROWSER_FILTERS.includes(v.browserFilter) && v.browserFilter !== "off") out.browserFilter = v.browserFilter;
  if (YOUTUBE_MODES.includes(v.youtubeMode)) out.youtubeMode = v.youtubeMode;
  if (v.grayscale === true) out.grayscale = true;
  if (v.blockImages === true) out.blockImages = true;
  if (v.safeSearch === true) out.safeSearch = true;
  if (v.storeOn === true) out.storeOn = true; // our App store open during the plan
  // The parent's own words on the blocked screen while this plan is on ("I'm sorry, it's after 7").
  const bm = ((x) => String(x || "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200))(v.blockMessage);
  if (bm && out.apps) out.blockMessage = bm;
  return Object.keys(out).length ? out : null;
}

/**
 * The settings as they are right now with the scheduled "setting" plans that are on at this moment (in the phone's
 * own time: tz = its offset from UTC in minutes), and when that next changes (UTC ms, 0 = never) so the phone asks
 * again right then. Used where the phone's rules are made, on the Pi, Cloudflare and in the app's own copy alike.
 */
export function applySettingPlans(cfg, now = Date.now(), tz = 0) {
  const plans = ((cfg && cfg.plans) || []).filter((p) => p && p.on !== false && p.type === "setting" && p.set);
  if (!plans.length) return { config: cfg, next: 0, active: [] };
  const off = (Number.isFinite(Number(tz)) ? Number(tz) : 0) * 60000;
  const L = now + off;
  const day0 = Math.floor(L / 86400000) * 86400000;
  let next = Infinity;
  const active = [];
  for (const p of plans) {
    const len = Math.max(60, Number(p.seconds) || 0) * 1000;
    const span = Math.min(8, Math.ceil(len / 86400000) + 1);
    for (let k = -span; k <= 8; k++) {
      const ds = day0 + k * 86400000;
      const dt = new Date(ds);
      const ymd = dt.toISOString().slice(0, 10);
      if (p.date ? p.date !== ymd : !(p.days || []).includes(dt.getUTCDay())) continue;
      if ((p.from && ymd < p.from) || (p.to && ymd > p.to)) continue;
      const [h, m] = String(p.at).split(":").map(Number);
      let end = ds + 86400000 - 1;
      if (p.every) {
        const [uh, um] = String(p.until || "23:59").split(":").map(Number);
        end = ds + (uh * 60 + um) * 60000;
      }
      for (let s = ds + (h * 60 + m) * 60000; s <= end; s += p.every ? p.every * 60000 : Infinity) {
        if (s <= L && L < s + len) {
          active.push({ p, start: s, end: s + len - off });
          next = Math.min(next, s + len);
        } else if (s > L) next = Math.min(next, s);
        if (!p.every) break;
      }
    }
  }
  if (!active.length) return { config: cfg, next: next === Infinity ? 0 : next - off, active: [] };
  active.sort((a, b) => a.start - b.start); // a later one wins where two change the same thing
  const c = { ...cfg, apps: { ...(cfg.apps || {}) }, networkBlocklist: { ...(cfg.networkBlocklist || {}) } };
  for (const { p, end } of active) {
    const s = p.set;
    for (const [pkg, a] of Object.entries(s.apps || {})) c.apps[pkg] = { label: (cfg.apps && cfg.apps[pkg] && cfg.apps[pkg].label) || a.label || pkg, mode: a.mode };
    for (const pkg of s.noInternetApps || []) c.networkBlocklist[pkg] = { paused: false };
    if (s.internetOff) c.internetOffUntil = Math.max(Number(c.internetOffUntil) || 0, end);
    if (s.browserFilter) c.browserFilter = s.browserFilter;
    if (s.youtubeMode) c.youtubeMode = s.youtubeMode;
    if (s.grayscale) c.grayscale = { mode: "always" };
    if (s.blockImages) c.blockImages = true;
    if (s.safeSearch) c.safeSearch = true;
    if (s.storeOn) c.store = { ...normalizeStore(c.store), on: true };
    if (s.blockMessage) { c.blockMessages = { ...(c.blockMessages || {}) }; for (const pkg of Object.keys(s.apps || {})) c.blockMessages[pkg] = s.blockMessage; }
  }
  return { config: c, next: next === Infinity ? 0 : next - off, active: active.map((a) => a.p.id) };
}
export function normalizePlans(v) {
  const out = [];
  const ids = new Set();
  for (const p of Array.isArray(v) ? v : []) {
    if (!p || typeof p !== "object" || !PLAN_TYPES.includes(p.type) || !HHMM.test(p.at)) continue;
    const date = typeof p.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(p.date) ? p.date : "";
    const days = [...new Set((Array.isArray(p.days) ? p.days : []).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    if (!date && !days.length) continue;
    let id = String(p.id || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 24) || Math.random().toString(36).slice(2, 10);
    while (ids.has(id)) id += "x";
    ids.add(id);
    const seconds = Math.max(0, Math.min(7 * 86400, Math.floor(Number(p.seconds) || 0)));
    const minutes = Math.max(0, Math.min(24 * 60, Math.floor(Number(p.minutes) || 0)));
    const pkg = typeof p.pkg === "string" && /^[A-Za-z0-9_.]{1,200}$/.test(p.pkg) ? p.pkg : "";
    if (p.type === "allowApp" && !pkg) continue;
    const set = p.type === "setting" ? normalizePlanSet(p.set) : null;
    if (p.type === "setting" && !set) continue;
    const label = String(p.label || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 120);
    const message = String(p.message || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 140);
    // Repeating within the day ("every 60 minutes from 9:00 until 21:00") and limited to dates ("for the next week").
    const every = Math.max(0, Math.min(1440, Math.floor(Number(p.every) || 0)));
    const until = every && HHMM.test(p.until) ? p.until : "";
    const isDate = (x) => typeof x === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x);
    const from = isDate(p.from) ? p.from : "", to = isDate(p.to) ? p.to : "";
    out.push({ id, on: p.on !== false, ...(date ? { date } : { days }), at: p.at, type: p.type, seconds, minutes, ...(every >= 5 ? { every } : {}), ...(until && every >= 5 ? { until } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), ...(pkg ? { pkg } : {}), ...(set ? { set } : {}), label, ...(message ? { message } : {}) });
    if (out.length >= 40) break;
  }
  return out;
}

/**
 * Website hours: [{host, mode, days, from, to}], at most 40. mode "only" = the site opens only in these hours (several
 * "only" entries for one site add up); "never" = the site is closed in these hours. Checked on the phone by its own clock,
 * in every browser (the phone's filter) and in our Browser and YouTube. A time may run past midnight.
 */
/**
 * Earn screen time: chores the child can say they did, each worth some minutes ([{id, name, minutes}], at most 30). The
 * phone sends the chore's id; the dashboard gives the minutes from this list when the administrator approves.
 */
export function normalizeChores(v) {
  const out = [], ids = new Set();
  for (const ch of Array.isArray(v) ? v : []) {
    if (!ch || typeof ch !== "object") continue;
    const name = String(ch.name || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40);
    const minutes = Number.isInteger(ch.minutes) && ch.minutes >= 1 && ch.minutes <= 240 ? ch.minutes : 0;
    if (!name || !minutes) continue;
    let id = /^[a-z0-9]{1,12}$/.test(ch.id) ? ch.id : "c" + (out.length + 1);
    while (ids.has(id)) id = "c" + Math.floor(Math.random() * 1e9).toString(36);
    ids.add(id);
    out.push({ id, name, minutes });
    if (out.length >= 30) break;
  }
  return out;
}

/**
 * YouTube Music artists whose new songs are allowed by themselves ([{id, title}], at most 20): id is the artist's channel
 * (@name or UC...). Used only by the server (followMusicArtists); the phone just gets the songs.
 */
export function normalizeMusicArtists(v) {
  const out = [], seen = new Set();
  for (const a of Array.isArray(v) ? v : []) {
    if (!a || typeof a !== "object") continue;
    const id = String(a.id || "").trim();
    if (!/^(@[A-Za-z0-9._-]{1,100}|UC[A-Za-z0-9_-]{22})$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, title: String(a.title || id).replace(/[\u0000-\u001f]/g, "").trim().slice(0, 80) || id });
    if (out.length >= 20) break;
  }
  return out;
}

/**
 * Applies a JSON merge patch (RFC 7386) to settings: objects are merged key by key, null removes a key, anything else
 * replaces. The dashboard sends only what was changed on its page, so a page opened before somebody else's change (an
 * other tab, the phone's own panel, the server allowing an app) can never undo that change. Seen 2026-12-04: a save from
 * an older page set an app back to "no rule" and dropped "May update itself".
 */
export function applyMergePatch(target, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return patch;
  const out = target && typeof target === "object" && !Array.isArray(target) ? { ...target } : {};
  for (const [k, v] of Object.entries(patch)) {
    if (k === "__proto__" || k === "constructor" || k === "prototype") continue;
    if (v === null) delete out[k];
    else if (typeof v === "object" && !Array.isArray(v)) out[k] = applyMergePatch(out[k], v);
    else out[k] = v;
  }
  return out;
}

/** Web browsers: they stay filtered when other apps are "not filtered" by default. */
export const BROWSER_PACKAGES = new Set(["com.android.chrome", "com.chrome.beta", "com.chrome.dev", "com.chrome.canary", "com.sec.android.app.sbrowser", "com.sec.android.app.sbrowser.beta",
  "org.mozilla.firefox", "org.mozilla.firefox_beta", "org.mozilla.fenix", "org.mozilla.focus", "com.microsoft.emmx", "com.brave.browser", "com.opera.browser", "com.opera.mini.native",
  "com.opera.gx", "com.duckduckgo.mobile.android", "com.vivaldi.browser", "com.kiwibrowser.browser", "com.mi.globalbrowser", "com.UCMobile.intl", "com.yandex.browser",
  "org.torproject.torbrowser", "com.familymdm.browser", "com.android.browser", "com.google.android.googlequicksearchbox"]);
export const ANDROID_AUTO = "com.google.android.projection.gearhead";
export function isBrowserPackage(p) {
  return BROWSER_PACKAGES.has(p) || /browser/i.test(p);
}

/** A site name from whatever was typed or pasted ("https://www.YouTube.com/watch?v=1" -> "youtube.com"), or null. */
export function cleanSiteHost(raw) {
  const host = String(raw || "").trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").replace(/[/?#:].*$/, "");
  return host.length <= 100 && /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host) ? host : null;
}

/**
 * Websites blocked inside single apps: {pkg: [site, ...]} (youtube.com closed in Instagram's built-in browser). The same
 * list is shown on the app's own page and on the Websites page. At most 100 apps with 100 sites each.
 */
export function normalizeAppSiteBlocks(v) {
  const out = {};
  for (const [pkg, list] of Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {})) {
    if (!PKG_NAME.test(pkg) || !Array.isArray(list)) continue;
    const hosts = [...new Set(list.map(cleanSiteHost).filter(Boolean))].slice(0, 100);
    if (hosts.length) out[pkg] = hosts;
    if (Object.keys(out).length >= 100) break;
  }
  return out;
}

export function normalizeSiteApps(v) {
  const out = [], had = new Set();
  for (const x of Array.isArray(v) ? v : []) {
    if (!x || !/^[a-z0-9]{4,20}$/.test(x.id) || had.has(x.id)) continue;
    let u;
    try { u = new URL(String(x.url)); } catch { continue; }
    if (u.protocol !== "https:" || !u.hostname.includes(".") || u.username || u.password || u.href.length > 500) continue;
    const name = String(x.name || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 30) || u.hostname.replace(/^www\./, "");
    had.add(x.id);
    out.push({ id: x.id, url: u.href, name, at: Number.isFinite(x.at) ? Math.floor(x.at) : 0 });
    if (out.length >= 20) break;
  }
  return out;
}

export function normalizeSiteSchedules(v) {
  const out = [];
  for (const s of Array.isArray(v) ? v : []) {
    if (!s || typeof s !== "object") continue;
    const host = cleanSiteHost(s.host);
    if (!host) continue;
    const when = normalizeSchedule(s);
    if (!when) continue;
    out.push({ host, mode: s.mode === "never" ? "never" : "only", ...when });
    if (out.length >= 40) break;
  }
  return out;
}

/** How strict the picture check is: "strict" hides more (and more by mistake), "light" only what is clearly nudity. */
export const PICTURE_LEVELS = ["strict", "normal", "light"];
/** Which pictures go away completely (the phone decides, PictureKind.java): each one also removes what the ones before it do. */
export const PICTURE_REMOVE = { nudity: "nudity", swim: "nudity and swimwear", short: "nudity, swimwear and short clothing", women: "swimwear, and any picture with a woman", people: "any picture with a person" };

/** A different picture level for single apps: {pkg: level}. Our own Browser is "com.familymdm.browser". */
export function normalizePictureLevelApps(v) {
  const out = {};
  for (const [pkg, lvl] of Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {})) {
    if (PKG_NAME.test(pkg) && PICTURE_LEVELS.includes(lvl)) out[pkg] = lvl;
    if (Object.keys(out).length >= 50) break;
  }
  return out;
}

/** Daily data limit per app, in MB: {pkg: MB}. Past it, the app has no internet until midnight (it still opens). */
export function normalizeDataLimits(v) {
  const out = {};
  for (const [pkg, mb] of Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {})) {
    if (PKG_NAME.test(pkg) && Number.isInteger(mb) && mb >= 10 && mb <= 100000) out[pkg] = mb;
    if (Object.keys(out).length >= 200) break;
  }
  return out;
}

/** The colours the "not allowed" page may have (the dashboard offers these). */
export const BLOCK_PAGE_COLORS = ["#4F46E5", "#2563EB", "#0F766E", "#15803D", "#B45309", "#B91C1C", "#BE185D", "#7C3AED", "#334155"];

/** Google account IDs (21-digit numbers) allowed to set the phone up again after a reset from recovery mode. */
export function normalizeFrpAccounts(list) {
  const ids = (Array.isArray(list) ? list : []).map((x) => String(x).replace(/^people\//, "").trim()).filter((x) => /^\d{15,25}$/.test(x));
  return [...new Set(ids)].slice(0, 3);
}

// "custom" = Open: the whole web is open and only the kinds in `filterKinds` are closed (default: adult sites).
export const BROWSER_FILTERS = ["off", "moderate", "strict", "custom"];

/**
 * Screen time: dailyLimit is minutes a day for the whole phone (0 = no limit); bedtime is a
 * {days, from, to} window when the phone is locked; appLimits is minutes a day per app; siteLimits is minutes a day per
 * site ("youtube.com": 120 = two hours EVERY day, the budget starts again each morning); exempt is
 * apps that do not count toward the daily limit (Phone, Maps...).
 */
export function normalizeSiteLimits(v) {
  const out = {};
  for (const [raw, m] of Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {})) {
    const host = String(raw).trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").replace(/[/?#:].*$/, "");
    const minutes = Number.isInteger(m) ? Math.min(Math.max(m, 0), 24 * 60) : 0;
    if (minutes > 0 && host.length <= 100 && /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(host)) out[host] = minutes;
    if (Object.keys(out).length >= 40) break;
  }
  return out;
}

/**
 * Minutes for each day of the week, Sunday first: [Sun, Mon, ..., Sat]. Each is a number of minutes for that day
 * (0 = no limit that day) or null = the usual limit. null when every day is the usual one.
 */
export function normalizeDayMinutes(v) {
  if (!Array.isArray(v) || v.length !== 7) return null;
  const out = v.map((m) => (Number.isInteger(m) && m >= 0 && m <= 24 * 60 ? m : null));
  return out.some((m) => m !== null) ? out : null;
}

/**
 * Time shared by a group of apps: "all games together 1 hour a day". [{name, apps:[package], minutes, days:[7] or null}],
 * at most 20 groups of at most 100 apps. When the apps together have used the day's minutes, every app in the group is
 * put away until midnight. days = a different number on some days (see normalizeDayMinutes).
 */
export function normalizeAppGroups(v) {
  const out = [];
  for (const g of Array.isArray(v) ? v : []) {
    if (!g || typeof g !== "object") continue;
    const apps = pkgList(g.apps, 100);
    const minutes = Number.isInteger(g.minutes) && g.minutes >= 0 && g.minutes <= 24 * 60 ? g.minutes : 0;
    const days = normalizeDayMinutes(g.days);
    if (!apps.length || (!minutes && !days)) continue;
    const name = String(g.name || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40) || "Group " + (out.length + 1);
    out.push({ name, apps, minutes, days });
    if (out.length >= 20) break;
  }
  return out;
}

/** Kinds of apps closed every night between two times: {kinds, from, to, stay} (closed from, open again at, single apps that stay open), or null. */
export function normalizeKindHours(v) {
  if (!v || typeof v !== "object" || !HHMM.test(v.from) || !HHMM.test(v.to) || v.from === v.to) return null;
  const kinds = KIND_IDS.filter((k) => Array.isArray(v.kinds) && v.kinds.includes(k));
  const stay = pkgList(v.stay, 100);
  return kinds.length ? { kinds, from: v.from, to: v.to, ...(stay.length ? { stay } : {}) } : null;
}

export function normalizeScreenTime(raw) {
  const c = raw && typeof raw === "object" ? raw : {};
  const clamp = (v) => (Number.isInteger(v) ? Math.min(Math.max(v, 0), 24 * 60) : 0);
  const appLimits = {};
  for (const [pkg, m] of Object.entries(c.appLimits && typeof c.appLimits === "object" ? c.appLimits : {})) {
    if (/^[A-Za-z0-9_.]{1,200}$/.test(pkg) && clamp(m) > 0) appLimits[pkg] = clamp(m);
  }
  // A different limit for an app on some days: {pkg: [Sun..Sat]} (see normalizeDayMinutes).
  const appDayLimits = {};
  for (const [pkg, d] of Object.entries(c.appDayLimits && typeof c.appDayLimits === "object" && !Array.isArray(c.appDayLimits) ? c.appDayLimits : {})) {
    const days = PKG_NAME.test(pkg) ? normalizeDayMinutes(d) : null;
    if (days) appDayLimits[pkg] = days;
    if (Object.keys(appDayLimits).length >= 200) break;
  }
  const exempt = [...new Set((Array.isArray(c.exempt) ? c.exempt : []).filter((p) => typeof p === "string" && /^[A-Za-z0-9_.]{1,200}$/.test(p)))].slice(0, 100);
  // A different limit on chosen days (0 = Sunday ... 6 = Saturday); 0 = the same as every day.
  const weekendDays = [...new Set((Array.isArray(c.weekendDays) ? c.weekendDays : [0, 6]).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  // School time: during these hours only always-allowed apps (exempt) and the phone's basics open.
  // A break inside school time (lunch): the phone works normally then.
  const hm = /^([01]\d|2[0-3]):[0-5]\d$/;
  const schoolBreak = c.schoolBreak && hm.test(c.schoolBreak.from) && hm.test(c.schoolBreak.to) && c.schoolBreak.from < c.schoolBreak.to ? { from: c.schoolBreak.from, to: c.schoolBreak.to } : null;
  // The hours as they were when bedtime or school time was switched off: switching it on again brings them back.
  const kindHours = normalizeKindHours(c.kindHours), kindHoursLast = normalizeKindHours(c.kindHoursLast);
  const bedtimeLast = normalizeBedtime(c.bedtimeLast), schoolTimeLast = normalizeBedtime(c.schoolTimeLast);
  // The apps that open in school time next to the basics; not set: the ones that never count (exempt), as before.
  const schoolApps = Array.isArray(c.schoolApps) ? [...new Set(c.schoolApps.filter((p) => typeof p === "string" && PKG_NAME.test(p)))].slice(0, 40) : null;
  const today = normalizeToday(c.today);
  return { ...(today ? { today } : {}), ...(kindHours ? { kindHours } : {}), ...(kindHoursLast ? { kindHoursLast } : {}), ...(bedtimeLast ? { bedtimeLast } : {}), ...(schoolTimeLast ? { schoolTimeLast } : {}), ...(schoolApps ? { schoolApps } : {}), dailyLimit: clamp(c.dailyLimit), weekendLimit: clamp(c.weekendLimit), weekendDays, dayLimits: normalizeDayMinutes(c.dayLimits), bedtime: normalizeBedtime(c.bedtime), schoolTime: normalizeBedtime(c.schoolTime), schoolBreak, appLimits, appDayLimits, groups: normalizeAppGroups(c.groups), siteLimits: normalizeSiteLimits(c.siteLimits), exempt };
}

const MIN_OF = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const SAY_TIME = (s) => (Number(s.slice(0, 2)) % 12 || 12) + ":" + s.slice(3, 5) + (Number(s.slice(0, 2)) < 12 ? " AM" : " PM");
const SAY_SPAN = (m) => (m < 60 ? m + " minutes" : m % 60 ? Math.floor(m / 60) + " h " + (m % 60) + " min" : m / 60 === 1 ? "1 hour" : m / 60 + " hours");
const FULL_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Every stretch of these hours in a week: {day, from, to, w}, in minutes since Sunday 0:00 (to may run into the next day). */
function stretches(s, night) {
  const out = [];
  for (const w of s ? [s, ...(s.more || [])] : []) {
    const from = MIN_OF(w.from), to = MIN_OF(w.to), shift = night && from < 300 && from < to ? 1 : 0; // after midnight: still the night of the day before
    for (const day of w.days) out.push({ day, w, from: ((day + shift) % 7) * 1440 + from, to: ((day + shift) % 7) * 1440 + to + (to <= from ? 1440 : 0) });
  }
  return out;
}
const WEEK = 7 * 1440;
const around = (list) => list.flatMap((x) => [x, { ...x, from: x.from - WEEK, to: x.to - WEEK }, { ...x, from: x.from + WEEK, to: x.to + WEEK }]);

/**
 * Time rules that cannot both be right: [{id, text}]. An app that opens only while the phone is locked for the night, school time inside bedtime,
 * an app with more time than the whole phone. The dashboard does not save a new one (see the config PUT in index.js).
 */
export function timeConflicts(cfg) {
  const st = (cfg && cfg.screenTime) || {}, out = [], bed = around(stretches(st.bedtime, true)), school = around(stretches(st.schoolTime));
  const hours = (w) => SAY_TIME(w.from) + " to " + SAY_TIME(w.to);
  for (const s of stretches(st.schoolTime)) {
    const b = bed.find((x) => x.from < s.to && s.from < x.to);
    if (b) { out.push({ id: "bed-school", text: `School time on ${FULL_DAYS[s.day]} (${hours(s.w)}) and Bedtime (${hours(b.w)}) overlap.` }); break; }
  }
  if (st.schoolTime && st.schoolBreak && ![st.schoolTime, ...(st.schoolTime.more || [])].some((w) => MIN_OF(st.schoolBreak.from) >= MIN_OF(w.from) && MIN_OF(st.schoolBreak.to) <= MIN_OF(w.to)))
    out.push({ id: "break", text: `The break (${hours(st.schoolBreak)}) is not inside School time (${hours(st.schoolTime)}).` });
  const night = cfg.lockApps || ["phone"], lessons = st.schoolApps || st.exempt || [];
  const most = Math.max(st.dailyLimit || 0, st.dailyLimit ? st.weekendLimit || 0 : 0, ...(st.dailyLimit ? (st.dayLimits || []).map((m) => (m === 0 ? 1440 : m || 0)) : [0]));
  for (const [p, a] of Object.entries((cfg && cfg.apps) || {})) {
    if (!a || !a.schedule || a.mode === "block" || a.mode === "broken") continue;
    for (const [rules, stay, name, id] of [[bed, night, "Bedtime", "bed"], [school, lessons, "School time", "school"]]) {
      if (stay.includes(p)) continue;
      const hit = stretches(a.schedule).map((s) => [s, rules.find((x) => x.from <= s.from && s.to <= x.to)]).find((x) => x[1]);
      if (hit) out.push({ id: id + ":" + p, text: `${a.label || p} is set to open ${hours(a.schedule)}, but on ${FULL_DAYS[hit[0].day]} ${name} (${hours(hit[1].w)}) keeps it closed the whole time.` });
    }
  }
  if (most) for (const [p, m] of Object.entries(st.appLimits || {})) if (m > most) out.push({ id: "limit:" + p, text: `${((cfg.apps || {})[p] || {}).label || p} would get ${SAY_SPAN(m)} a day, but the whole phone only gets ${SAY_SPAN(most)}.` });
  return out;
}

/** Is anything on this phone decided by the time of day or by minutes used? Then its clock must not be changeable (see buildAgentPolicy). */
export function hasTimeRules(cfg) {
  const s = (cfg && cfg.screenTime) || {};
  return !!((s.today && s.today.limit) || s.dailyLimit || s.weekendLimit || s.dayLimits || s.bedtime || s.schoolTime || s.kindHours || Object.keys(s.appLimits || {}).length || Object.keys(s.appDayLimits || {}).length ||
    (s.groups || []).length || ((cfg && cfg.appHours) || []).length || Object.keys(s.siteLimits || {}).length || (cfg && cfg.modeNow) || Object.values((cfg && cfg.apps) || {}).some((a) => a && a.schedule));
}

// Whole groups of apps that can be blocked with one switch, like other parental-control apps offer.
// An app you explicitly set to Allow is never blocked by its group, so you can block "all messaging"
// and still leave one in. SMS (the phone's own Messages) is never in a group.
export const APP_GROUPS = {
  social: {
    label: "Social media apps",
    packages: [
      "com.facebook.katana", "com.facebook.lite", "com.facebook.mlite",
      "com.instagram.android", "com.instagram.lite", "com.instagram.barcelona",
      "com.zhiliaoapp.musically", "com.ss.android.ugc.trill", "com.zhiliaoapp.musically.go",
      "com.twitter.android", "com.twitter.android.lite",
      "com.reddit.frontpage", "com.pinterest", "com.tumblr",
      "tv.twitch.android.app", "com.bereal.ft",
      "kik.android", "info.wizzapp", "co.yellw.yellowapp", "com.exutech.chacha",
    ],
  },
  messaging: {
    label: "Messaging apps",
    packages: [
      "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "org.telegram.messenger.web",
      "com.snapchat.android", "com.discord", "com.facebook.orca",
      "org.thoughtcrime.securesms", "com.viber.voip", "com.imo.android.imoim",
    ],
  },
  // categories: what the app itself tells Android it is (ApplicationInfo.category; 0 = game,
  // 2 = video). That catches games and video apps nobody listed by name. Apps that do not say,
  // are caught by the names below.
  games: {
    label: "Games",
    categories: [0],
    packages: [
      "com.roblox.client", "com.mojang.minecraftpe", "com.supercell.clashofclans", "com.supercell.clashroyale",
      "com.supercell.brawlstars", "com.epicgames.fortnite", "com.king.candycrushsaga", "com.activision.callofduty.shooter",
      "com.tencent.ig", "com.dts.freefireth", "com.innersloth.spacemafia", "com.kiloo.subwaysurf", "com.miniclip.eightballpool",
      "com.outfit7.mytalkingtomfree", "com.ea.gp.fifamobile", "com.nianticlabs.pokemongo", "com.chess", "com.playrix.homescapes",
    ],
  },
  video: {
    label: "Video and streaming apps",
    categories: [2],
    packages: [
      "com.google.android.youtube", "com.google.android.apps.youtube.kids", "com.netflix.mediaclient", "com.amazon.avod.thirdpartyclient",
      "com.disney.disneyplus", "com.hulu.plus", "com.wbd.stream", "com.peacocktv.peacockandroid", "com.cbs.app", "com.plexapp.android",
      "com.vimeo.android.videoapp", "tv.pluto.android", "com.tubitv", "com.dailymotion.dailymotion",
    ],
  },
  dating: {
    label: "Dating apps",
    packages: [
      "com.tinder", "co.hinge.app", "com.bumble.app", "com.okcupid.okcupid", "com.match.android.matchmobile", "com.grindrapp.android",
      "com.pof.android", "com.badoo.mobile", "com.coffeemeetsbagel", "ru.mamba.client", "com.taimi.android", "com.jdate.android",
    ],
  },
  shopping: {
    label: "Shopping apps",
    packages: [
      "com.amazon.mShop.android.shopping", "com.ebay.mobile", "com.einnovation.temu", "com.zzkko", "com.alibaba.aliexpresshd",
      "com.contextlogic.wish", "com.walmart.android", "com.target.ui", "com.etsy.android", "com.shopify.arrive",
    ],
  },
};

/**
 * An app the parent blocked, rebuilt under another name (Instagram from Piko), is another app to the phone. But it needs the same servers: those close
 * together with the app. In the browsers and every other filtered app, in the copies we know, and in apps nobody knows, which could be one.
 * An app the parent allowed by hand keeps working, and so does one that is only closed for some hours (the phone could be offline when they end).
 */
function closeNetworks(out, cfg, { reportedPackages, kinds, chosen, pending, hide, crash, opts, inside }) {
  if (cfg.blockNetworks === false || cfg.networkFilterOff) return;
  const copies = opts.copies || {}, system = new Set(opts.system || []), mode = (p) => ((cfg.apps || {})[p] || {}).mode, shut = (p) => (hide.has(p) || crash.has(p)) && !pending.includes(p);
  const skipped = new Set(cfg.filterFast ? chosen : out.filterSkipApps), names = [];
  for (const f of FAMILIES) {
    const here = f.ids.filter((p) => reportedPackages.includes(p));
    if (f.ids.some((p) => ["allow", "force", "soft"].includes(mode(p))) || here.some((p) => !shut(p))) continue;
    // Not on the phone: blocked ahead, or its whole kind is closed. A copy of it may come.
    if (!here.length && !f.ids.some((p) => mode(p) === "block" || mode(p) === "broken") && !cfg.blockAppGroups.some((g) => f.ids.some((p) => inGroup(g, p)))) continue;
    names.push(f.name);
    const shared = f.with.some((p) => reportedPackages.includes(p) && !shut(p) && !skipped.has(p));
    if (!shared) out.dnsBlocklist = [...new Set([...(out.dnsBlocklist || []), ...f.hosts])];
    for (const p of reportedPackages) {
      if (["allow", "force"].includes(mode(p)) || system.has(p) && !isBrowserPackage(p) || isProtected(p) || hide.has(p) || f.ids.includes(p)) continue;
      if (copies[p] === f.id || (kinds[p] === "" && !copies[p] && !chosen.includes(p)) || (shared && isBrowserPackage(p) && !chosen.includes(p))) inside(p, f.hosts);
    }
  }
  if (names.length) out.netOff = names;
}

/** The packages of these reported apps that a group covers, by name or by the category the app declares. */
export function inGroup(group, pkg, category) {
  const g = APP_GROUPS[group];
  return !!g && (g.packages.includes(pkg) || (Number.isInteger(category) && (g.categories || []).includes(category)));
}

/** Blocked words: lower-case, 1-60 characters, letters/digits (Hebrew included) and single spaces; at most 200. Mirrors WordFilter.clean. */
export function normalizeBlockedWords(list) {
  const out = [];
  for (const raw of Array.isArray(list) ? list : []) {
    if (typeof raw !== "string") continue;
    const w = raw.toLowerCase().split(/[^a-z0-9\u0590-\u05ff]+/).filter(Boolean).join(" ");
    if (w && w.length <= 60 && !out.includes(w)) out.push(w);
    if (out.length >= 200) break;
  }
  return out;
}

/** Chrome's own settings the dashboard can lock (see PolicyApplier.pushChromeConfig). */
function normalizeChromePolicy(c) {
  const o = c && typeof c === "object" ? c : {};
  return { noIncognito: o.noIncognito === true, adultFilter: o.adultFilter === true, noSignin: o.noSignin === true };
}

// The buttons on the phone's own "User" screen. Each can be hidden per phone from the dashboard.
export const USER_MENU = {
  site: "Request a site",
  app: "Request a blocked app",
  store: "Open Google Play Store",
  message: "Message the administrator",
  install: "Install an app from a file (with a code)",
  updates: "Check for app updates",
  help: "I need help (sends the phone's location; off unless you switch it on)",
  checkin: "Check in (tells you where they are, not an emergency)",
  codes: "Codes: the \"I have a code\" buttons (they come on by themselves when you make a code)",
};

/** {on, level, days: [0..6] (0 = Sunday), from: "HH:MM", to: "HH:MM"}; "to" before "from" runs past midnight. */
export function normalizeFilterSchedule(s) {
  const o = s && typeof s === "object" ? s : {};
  const hm = (v, d) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v || "") ? v : d);
  return {
    on: o.on === true,
    level: BROWSER_FILTERS.includes(o.level) ? o.level : "strict",
    days: [...new Set((Array.isArray(o.days) ? o.days : [0, 1, 2, 3, 4]).map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort(),
    from: hm(o.from, "08:00"),
    to: hm(o.to, "15:00"),
  };
}

/** The filter level right now: the schedule's level inside its hours, else the normal one. tz = the phone's offset from UTC in minutes. */
/** The kinds of site that can be closed on top of Strict or Medium, in every browser (the same ids the phones' lists use). */
export const FILTER_EXTRAS = ["social", "news", "shopping", "games", "video", "dating", "ai"];
/** What "Open: close only what I choose" can close: the five kinds Medium closes together, one by one, then the extras. */
export const FILTER_BASE_KINDS = ["adult", "gambling", "drugs", "scams", "piracy"];
export const FILTER_KINDS = [...FILTER_BASE_KINDS, ...FILTER_EXTRAS];
export function normalizeFilterKinds(v) {
  const out = [];
  for (const x of Array.isArray(v) ? v : []) if (FILTER_KINDS.includes(x) && !out.includes(x)) out.push(x);
  return out;
}
export function normalizeFilterExtras(v) {
  const out = [];
  for (const x of Array.isArray(v) ? v : []) if (FILTER_EXTRAS.includes(x) && !out.includes(x)) out.push(x);
  return out;
}

export function effectiveFilter(cfg, now = Date.now(), tz = 0) {
  const s = normalizeFilterSchedule(cfg && cfg.filterSchedule);
  const normal = BROWSER_FILTERS.includes(cfg && cfg.browserFilter) ? cfg.browserFilter : "off";
  if (!s.on || !s.days.length) return normal;
  const local = new Date(now + (Number.isFinite(Number(tz)) ? Number(tz) : 0) * 60000);
  const day = local.getUTCDay(), mins = local.getUTCHours() * 60 + local.getUTCMinutes();
  const toMin = (v) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
  const from = toMin(s.from), to = toMin(s.to);
  let inside;
  if (from === to) inside = s.days.includes(day); // the whole day
  else if (from < to) inside = s.days.includes(day) && mins >= from && mins < to;
  else inside = (s.days.includes(day) && mins >= from) || (s.days.includes((day + 6) % 7) && mins < to); // past midnight
  return inside ? s.level : normal;
}

export const CALL_MODES = ["all", "contacts", "list"];
const CALL_MODE_WORDS = { all: "anyone", contacts: "contacts and the list", list: "only the list" };

/** The dashboard's allowed-numbers list: {name, number}; a number keeps its digits (and a leading + or *), 3 to 16 digits; at most 300. */
export function normalizeCallNumbers(list) {
  const seen = new Set(), out = [];
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || typeof x !== "object") continue;
    const raw = String(x.number || "").trim();
    const digits = raw.replace(/\D/g, "");
    const key = digits.length >= 7 ? digits.slice(-9) : digits; // the same number written two ways counts once (see CallRules.same)
    if (digits.length < 3 || digits.length > 16 || seen.has(key)) continue;
    seen.add(key);
    out.push({ name: String(x.name || "").trim().slice(0, 40), number: (/^[+*]/.test(raw) ? raw[0] : "") + digits });
    if (out.length >= 300) break;
  }
  return out;
}

/** Who gets a text from the phone itself when "I need help" is pressed: {name, number}, a real phone number; at most 5. */
export function normalizeHelpTexts(list) {
  return normalizeCallNumbers(list).filter((x) => !x.number.startsWith("*") && x.number.replace(/\D/g, "").length >= 7).slice(0, 5);
}

/** A limit for one single day, {day: "2026-12-27", limit: minutes}; 0 = no limit that day. Gone by itself once the day has passed everywhere. */
export function normalizeToday(t, now = Date.now()) {
  if (!t || typeof t !== "object" || !/^\d{4}-\d{2}-\d{2}$/.test(t.day || "") || !Number.isInteger(t.limit) || t.limit < 0 || t.limit > 1440) return null;
  const at = Date.parse(t.day + "T00:00:00Z");
  return Number.isFinite(at) && at > now - 2 * 86400000 && at < now + 2 * 86400000 ? { day: t.day, limit: t.limit } : null;
}

/** Times at which the phone says where it is, {time: "15:30", days: [1,2,3,4,5]} (0 = Sunday), in the phone's own time; each time once, at most 6. */
export function normalizeLocationTimes(list) {
  const out = [];
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || !/^([01]\d|2[0-3]):[0-5]\d$/.test(x.time || "") || out.some((y) => y.time === x.time)) continue;
    const days = [...new Set((Array.isArray(x.days) ? x.days : []).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
    if (days.length) out.push({ time: x.time, days });
  }
  return out.slice(0, 6);
}

/** Saved places for arrive/leave alerts: a name, a point and a radius in metres (50 to 5000); at most 20. */
export function normalizePlaces(list) {
  return (Array.isArray(list) ? list : [])
    .map((p) => (p && typeof p === "object" ? { name: String(p.name || "").trim().slice(0, 40), lat: Number(p.lat), lon: Number(p.lon), r: Math.min(5000, Math.max(50, Math.round(Number(p.r) || 200))) } : null))
    .filter((p) => p && p.name && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180)
    .slice(0, 20);
}

/** Distance in metres between two points (haversine). */
export function distanceMeters(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180, a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a)));
}

/** The saved places a location is inside. */
export function placesAt(places, fix) {
  return normalizePlaces(places).filter((p) => distanceMeters(p.lat, p.lon, fix.lat, fix.lon) <= p.r);
}
/** Phone-menu buttons that are hidden until the parent switches them on. */
const MENU_OFF_BY_DEFAULT = new Set(["help", "codes"]);
function normalizeUserMenu(m) {
  const out = {};
  const mm = m && typeof m === "object" ? m : {};
  for (const k of Object.keys(USER_MENU)) out[k] = MENU_OFF_BY_DEFAULT.has(k) ? mm[k] === true : mm[k] !== false; // shown unless switched off ("help": hidden unless switched on)
  return out;
}
// YouTube in the browsers: "channels" = only allowed channels and videos open; "restricted" = YouTube
// opens with search but no recommendations (home, feeds and Shorts are blocked); "auto" (the default)
// = follow the browser filter level: Moderate -> restricted, Strict or Off -> channels.
export const YOUTUBE_MODES = ["auto", "open", "restricted", "channels", "blocked"];

/** YouTube's own kinds of videos: [id, the parent's word, YouTube's name for it]. The name stands in every video's data, in English in every language. */
export const VIDEO_KINDS = [
  ["music", "Music", "Music"], ["sports", "Sports", "Sports"], ["gaming", "Gaming", "Gaming"], ["entertainment", "Entertainment", "Entertainment"], ["comedy", "Comedy", "Comedy"],
  ["film", "Film and animation", "Film & Animation"], ["people", "People and blogs", "People & Blogs"], ["news", "News and politics", "News & Politics"], ["howto", "How-to and style", "Howto & Style"],
  ["education", "Education", "Education"], ["science", "Science and technology", "Science & Technology"], ["autos", "Cars", "Autos & Vehicles"], ["pets", "Pets and animals", "Pets & Animals"],
  ["travel", "Travel and events", "Travel & Events"], ["causes", "Good causes", "Nonprofits & Activism"],
];

/** The apps that may reach YouTube (null: all of them): the parent's list, and a YouTube app that is allowed for a while, for just as long. Without that it opened and nothing played. */
function ytOnlyNow(cfg, now) {
  const o = cfg.youtubeOnlyApps;
  if (!o || !o.on) return null;
  const awhile = Object.keys(cfg.apps || {}).filter((p) => { const a = cfg.apps[p]; return a && a.mode === "allow" && a.until > now && /youtube/i.test(p + " " + (a.label || "")); });
  return [...new Set([...(o.allow || []), ...awhile])];
}

/** The YouTube mode actually applied: "channels" or "restricted", whatever the setting is. */
export function effectiveYoutubeMode(cfg) {
  const m = cfg && cfg.youtubeMode;
  if (m === "channels" || m === "restricted" || m === "open" || m === "blocked") return m;
  if (cfg && cfg.openWeb) return "open"; // a Browser on "Open: no filter": YouTube as it is
  if (cfg && cfg.browserFilter === "custom") return "open"; // "Open: close only what I choose": YouTube is not one of the closed kinds
  return cfg && cfg.browserFilter === "moderate" ? "restricted" : "channels";
}

/** [[YouTube's name, the parent's word], ...] of the kinds that do not play; none when YouTube is off or only plays what the parent allowed anyway. */
export function closedVideoKinds(cfg) {
  const m = effectiveYoutubeMode(cfg);
  return m === "open" || m === "restricted" ? VIDEO_KINDS.filter((k) => (cfg.youtubeKindsOff || []).includes(k[0])).map((k) => [k[2], k[1]]) : [];
}

/**
 * What a phone enrolled from now on starts with: LOCKED against getting around LockGuard (NEW_PHONE_LOCKS: factory reset, safe mode, Developer
 * options, other VPNs, private DNS, the clock...; asked for 2026-12-21), and with porn closed: adult sites, and SafeSearch (2026-12-25: a
 * phone was open to it until a plan was chosen). Nothing else is chosen for the administrator: every other site open, YouTube as it is, and the phone not closing its own Settings
 * pages. Inspection is on (asked for 2026-12-24): without it nothing can be filtered inside Chrome and the other browsers. The administrator switches on what they want (or applies a ready-made setup). Phones enrolled
 * before keep exactly what they have: this is only used for a record that has never had a saved config (see configOf in index.js).
 */
export const NEW_PHONE_LOCKS = ["factoryResetDisabled", "safeBootDisabled", "debuggingDisabled", "vpnConfigDisabled", "privateDnsDisabled", "dateTimeDisabled", "addUserDisabled",
  "addManagedProfileDisabled", "addCloneProfileDisabled", "addPrivateProfileDisabled", "installUnknownSourcesDisabled", "networkResetDisabled", "oemUnlockDisabled"];
export function cleanStartConfig() {
  return {
    restrictions: Object.fromEntries(Object.keys(RESTRICTIONS).map((k) => [k, NEW_PHONE_LOCKS.includes(k)])),
    browserFilter: "custom", // "Open web": only the chosen kinds of site are closed
    filterKinds: ["adult"],
    openWeb: false,
    adultListOff: false,
    safeSearch: true,
    safeSearchOff: false,
    youtubeMode: "open",
    keepPlace: true,
    protectScreens: false,
    autoUpdate: true,
  };
}

const inspectionOff = (c) => c.tlsInspectionOff === true && (Number(c.inspectionV) >= 2 || c.networkFilterOff === true);

/**
 * "Yes, for 5 minutes" to an app that is only paused: it opens for that long inside the pause. Without this the yes did nothing while the pause went on, and
 * closed the app for good when the minutes were over. Every way of saying yes ends here (a button, a notification, Abe).
 */
export function openInPause(before, next, now = Date.now()) {
  for (const [p, x] of Object.entries(next.appPauses || {})) {
    const a = (next.apps || {})[p], was = (before.apps || {})[p];
    if (!(x.until > now) || !a || a.mode !== "allow" || !(a.until > now) || (was && was.until === a.until)) continue;
    const shut = was && (was.mode !== "allow" || was.until);
    if (!shut) { next.apps = { ...next.apps }; if (was) next.apps[p] = was; else delete next.apps[p]; }
    next.appPauses = { ...next.appPauses };
    if (shut || a.until >= x.until) delete next.appPauses[p];
    else next.appPauses[p] = { until: x.until, from: x.from, open: a.until, given: true };
  }
  return next;
}

/**
 * At most a day long (longer is a block or a schedule), and only the ones still going. ask: they may ask for up to that many minutes meanwhile.
 * open: the parent said yes, it is open until then and closed again after. given: that was it, no more asking in this pause.
 */
export function normalizeAppPauses(v, now = Date.now()) {
  const out = {};
  for (const [p, x] of Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {}).slice(0, 100)) {
    const until = Math.floor(Number(x && x.until)), from = Math.floor(Number(x && x.from));
    if (!PKG_NAME.test(p) || !(until > now) || until > now + 86400e3) continue;
    out[p] = { until, from: from > 0 && from < until ? from : now };
    const ask = Math.round(Number(x.ask)), open = Math.floor(Number(x.open));
    if (ask >= 1 && ask <= 1440 && x.given !== true) out[p].ask = ask;
    if (open > out[p].from && open < until) out[p].open = open;
    if (x.given === true) out[p].given = true;
  }
  return out;
}

/**
 * Apps from a file that the parent let online: {package: {f: this very file} or {s: whoever made it, updates too}}. The numbers are the phone's own
 * (AppOrigin.java); a changed app has another one, so an OK for one version is not an OK for the next.
 */
export function normalizeFileAppsLet(v) {
  const out = {};
  for (const [p, x] of Object.entries(v && typeof v === "object" && !Array.isArray(v) ? v : {}).slice(0, 200)) {
    if (!PKG_NAME.test(p) || !x || typeof x !== "object") continue;
    if (FILE_ID.test(x.s || "")) out[p] = { s: x.s };
    else if (FILE_ID.test(x.f || "")) out[p] = { f: x.f };
  }
  return out;
}
export const FILE_ID = /^[0-9a-f]{24}$/;

/** Kinds of site the user's code may be kept from opening (adult sites are never opened by it, whatever is chosen). */
export const UNLOCK_KINDS = ["gambling", "drugs", "scams", "piracy", "social", "news", "shopping", "games", "video", "dating", "ai"];

/** The user's code: {sites, apps, store, maxMinutes, lockedKinds}. On by default for sites, apps and the Play Store, at most 1 hour, gambling/drugs/scams locked. */
export function normalizeUnlockRules(v) {
  const r = v && typeof v === "object" ? v : {};
  const max = Math.floor(Number(r.maxMinutes));
  return {
    sites: r.sites !== false,
    apps: r.apps !== false,
    store: r.store !== false,
    maxMinutes: Number.isFinite(max) && max >= 15 ? Math.min(max, 1440) : 60,
    lockedKinds: Array.isArray(r.lockedKinds) ? [...new Set(r.lockedKinds.filter((k) => UNLOCK_KINDS.includes(k)))] : ["gambling", "drugs", "scams"],
  };
}

/** What an app that is allowed for a while goes back to: {mode, onTap, schedule}, or null (then it is blocked). */
function backTo(b, pkg) {
  if (!b || !["allow", "block", "broken"].includes(b.mode)) return null;
  const schedule = b.mode === "allow" ? normalizeSchedule(b.schedule) : null;
  return { mode: b.mode, ...(b.mode === "broken" ? { onTap: b.onTap === "close" && pkg === GOOGLE_APP ? "close" : "screen" } : {}), ...(schedule ? { schedule } : {}) };
}

/** Every app that was just allowed for a while remembers how it was closed before (whoever sent the change: the dashboard, Abe, an answer to a request). */
export function rememberBack(before, next) {
  for (const [p, a] of Object.entries(next.apps || {})) {
    if (a.mode !== "allow" || !a.until || a.back) continue;
    const had = ((before && before.apps) || {})[p], back = had && had.until ? had.back : backTo(had, p);
    if (back) a.back = back;
  }
  const was = (before && before.screenTime) || {}, is = next.screenTime;
  if (is) for (const k of ["bedtime", "schoolTime"]) if (was[k] && !is[k]) is[k + "Last"] = was[k];
  return next;
}

/**
 * Groups of apps that close together every night: [{id, name, apps, from, to, ask, auto}]. Closed from, open again at. ask: how many minutes more they may
 * ask for (0: they can't ask); auto: the first time each night they get it by itself. An app is in one group only.
 * askTo ("01:00"): they can only ask from the closing time until then, and it opens exactly until then; ask is then the minutes in between.
 * later: names of apps that are not on the phone yet; such an app is in the group from the moment it is installed.
 * kinds: whole kinds of apps ("browsers"): every app of the kind is in it, also one that is installed next year; not: the ones the parent took out.
 */
export function normalizeAppHours(v) {
  const out = [], ids = new Set(), taken = new Set(), takenKinds = new Set();
  for (const g of Array.isArray(v) ? v : []) {
    if (!g || !/^[a-z0-9]{2,20}$/.test(g.id) || ids.has(g.id) || !HHMM.test(g.from) || !HHMM.test(g.to) || g.from === g.to) continue;
    const apps = pkgList(g.apps, 100).filter((p) => !taken.has(p));
    const later = [...new Set((Array.isArray(g.later) ? g.later : []).filter((n) => typeof n === "string").map((n) => n.replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40)).filter((n) => n.length > 1))].slice(0, 20);
    const kinds = KIND_IDS.filter((k) => Array.isArray(g.kinds) && g.kinds.includes(k) && !takenKinds.has(k)), not = kinds.length ? pkgList(g.not, 100).filter((p) => !apps.includes(p)) : [];
    if (!apps.length && !later.length && !kinds.length) continue;
    for (const k of kinds) takenKinds.add(k);
    ids.add(g.id);
    for (const p of apps) taken.add(p);
    const span = (t) => (MIN_OF(t) - MIN_OF(g.from) + 1440) % 1440, askTo = g.ask !== 0 && HHMM.test(g.askTo) && span(g.askTo) > 0 && span(g.askTo) <= Math.min(180, span(g.to)) ? g.askTo : "";
    const ask = askTo ? span(askTo) : Number.isInteger(g.ask) ? Math.min(Math.max(g.ask, 0), 120) : 15;
    out.push({ id: g.id, name: String(g.name || "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40) || "Group " + (out.length + 1), apps, from: g.from, to: g.to, ask, auto: !!ask && g.auto === true, ...(askTo ? { askTo } : {}), ...(later.length ? { later } : {}), ...(kinds.length ? { kinds } : {}), ...(not.length ? { not } : {}) });
    if (out.length >= 20) break;
  }
  return out;
}

/** Does this group close at night? (Otherwise its words are "every day" and "today".) */
export function groupAtNight(g) {
  const f = MIN_OF(g.from);
  return f >= 1080 || f < 300 || MIN_OF(g.to) <= f;
}

/** Until when each group stays open past its hours tonight: {id: ms}. */
export function normalizeAppHoursMore(v, groups, now = Date.now()) {
  const out = {};
  for (const g of groups) { const t = Math.floor(Number(v && v[g.id])); if (t > now - 2 * 86400000 && t < now + 2 * 86400000) out[g.id] = t; }
  return out;
}

/** The closed stretch of a group around this moment, by the phone's own clock (tz = its offset from UTC in minutes): {closed, start} (start: when it began last, or begins next when it is open now). */
export function groupNight(g, now, tz) {
  const min = Math.floor(now / 60000) + (Number(tz) || 0), m = ((min % 1440) + 1440) % 1440, f = MIN_OF(g.from), len = (MIN_OF(g.to) - f + 1440) % 1440, since = (m - f + 1440) % 1440, closed = since < len;
  return { closed, start: Math.floor(now / 60000) * 60000 - since * 60000 + (closed ? 0 : 86400000) };
}

/** The moment this group closes again when it gets some more minutes: from now when it is closed, from its own closing time when it is still open. */
export function groupUntil(cfg, id, minutes, now, tz) {
  const g = (cfg.appHours || []).find((x) => x.id === id);
  if (!g) return 0;
  const n = groupNight(g, now, tz), had = (cfg.appHoursMore || {})[id] || 0;
  if (g.askTo && minutes === g.ask && n.start + g.ask * 60000 > now) return Math.max(had, n.start + g.ask * 60000); // "open till 1:00", whenever they asked
  return Math.max(n.closed ? now : n.start, had > now ? had : 0) + minutes * 60000;
}

/** Is this the app the parent named before it was on the phone ("Roblox")? A longer name counts too ("Call of Duty: Mobile"), but not for an app that came with the phone. */
export function namedLater(g, label, system = false) {
  const w = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim(), l = w(label);
  return !!l && (g.later || []).some((n) => w(n) && (l === w(n) || (!system && w(n).length > 3 && l.startsWith(w(n) + " "))));
}

/** Is this app in the group because of what kind of app it is? */
export function inGroupKind(g, pkg, kind) {
  const k = g.kinds || [];
  return !!kind && (k.includes(kind) || (kind === "gambling" && k.includes("games"))) && !(g.not || []).includes(pkg);
}

/** The group that keeps this app closed right now, and whether it already got more time tonight; or null. */
export function groupOf(cfg, pkg, now, tz, label = "", kind = "") {
  const g = (cfg.appHours || []).find((x) => x.apps.includes(pkg)) || (cfg.appHours || []).find((x) => namedLater(x, label) || inGroupKind(x, pkg, kind)), a = (cfg.apps || {})[pkg] || {};
  if (!g || a.schedule || a.mode === "block" || a.mode === "broken") return null;
  const n = groupNight(g, now, tz);
  return n.closed ? { ...g, given: ((cfg.appHoursMore || {})[g.id] || 0) > n.start, askEnd: g.askTo ? n.start + g.ask * 60000 : 0 } : null;
}

export function normalizeConfig(input) {
  const c = input || {};
  const frpAccounts = normalizeFrpAccounts(c.frpAccounts);
  const restrictions = { ...DEFAULT_RESTRICTIONS };
  for (const k of Object.keys(RESTRICTIONS)) {
    if (c.restrictions && typeof c.restrictions[k] === "boolean") restrictions[k] = c.restrictions[k];
  }
  const homeScreen = c.homeScreen === true;
  const apps = {};
  for (const [pkg, a] of Object.entries(c.apps && typeof c.apps === "object" ? c.apps : {})) {
    // "soft" only means anything while Home screen mode is on; once it's off, a leftover "soft"
    // entry would otherwise sit there forever (never selectable in the dashboard, never hidden
    // either) instead of going back to Default like the dashboard already shows it doing.
    if (a && a.mode === "soft" && !homeScreen) continue;
    if (a && ["allow", "force", "block", "soft", "broken"].includes(a.mode)) {
      const entry = { mode: a.mode, label: a.label };
      const schedule = normalizeSchedule(a.schedule);
      if (schedule && a.mode !== "block" && a.mode !== "soft" && a.mode !== "broken") entry.schedule = schedule;
      // A locked app (icon stays, can't be opened) always shows LockGuard's own page. ("plain", only Android's "Action not allowed" box, was a choice
      // until 2026-12-24: every time our page, never Android's.)
      // "close" (the Google app only) = not frozen: it keeps running, for the voice in Android Auto, and its screens are closed as they open.
      if (a.mode === "broken" && (a.onTap === "screen" || (a.onTap === "close" && pkg === GOOGLE_APP))) entry.onTap = a.onTap;
      // "Allow for a while" (1 hour, the time the child asked for...): after this time the app is blocked again.
      const until = Number(a.until);
      if (a.mode === "allow" && Number.isFinite(until) && until > 0) {
        const back = backTo(a.back, pkg);
        if (until > Date.now()) Object.assign(entry, { until: Math.floor(until) }, back ? { back } : {});
        else { // its time is up: it is again what it was before
          delete entry.schedule;
          Object.assign(entry, back || { mode: "block" });
        }
      }
      apps[pkg] = entry;
    }
  }
  // Kept keyed (like apps), so the dashboard can edit and label entries; normalizeSites()
  // flattens this into what's actually sent to the phone.
  const sites = {};
  // The same page or site approved twice (seen: fast.com listed twice) is kept once: the entry that lasts longer
  // (no end beats an end, a later end beats an earlier one).
  const seen = new Map();
  for (const [key, raw] of Object.entries(c.sites && typeof c.sites === "object" ? c.sites : {})) {
    const s = normalizeSite(raw);
    if (!s || expired(s)) continue;
    const sig = [s.type, s.kind || "", s.id || "", s.url || ""].join("|");
    const prev = seen.get(sig);
    if (prev) {
      const lasts = (x) => (x.until ? x.until : Infinity);
      if (lasts(s) <= lasts(sites[prev])) continue;
      delete sites[prev];
    }
    seen.set(sig, key);
    sites[key] = s;
  }
  return { apps, // Off by default so a fresh device keeps working until you have chosen what to allow.
    blockUnlisted: c.blockUnlisted === true,
    // Newly installed apps stay hidden until you approve them.
    approveNew: c.approveNew === true,
    // Settings opens to a "keeps stopping" box and goes back to the home screen (see crashApps).
    lockSettings: c.lockSettings === true,
    // Android only shows the Wi-Fi name when Location is on; this lets the agent turn it on (no location is collected).
    reportWifi: c.reportWifi !== false, autoUpdate: c.autoUpdate === true, homeScreen,
    // Makes the agent's own browser the phone's only handler for web links (so Chrome etc. stop opening them).
    restrictBrowsing: c.restrictBrowsing === true, frpAccounts,
    // How the Browser filters the open web: "off" keeps it allowlist-only (nothing opens unless approved);
    // "moderate" and "strict" open the web but block whole categories (see tools/build-blocklists.mjs).
    browserFilter: BROWSER_FILTERS.includes(c.browserFilter) ? c.browserFilter : "off",
    youtubeMode: YOUTUBE_MODES.includes(c.youtubeMode) ? c.youtubeMode : "auto",
    musicMode: YOUTUBE_MODES.includes(c.musicMode) ? c.musicMode : "auto", // our YouTube Music's own choice; "auto" = the same as YouTube
    screenTime: normalizeScreenTime(c.screenTime),
    chromePolicy: normalizeChromePolicy(c.chromePolicy),
    blockedWords: normalizeBlockedWords(c.blockedWords),
    // Kinds of YouTube videos that do not play (see VIDEO_KINDS): in our YouTube and in browsers. The channels and videos the parent allowed always play.
    youtubeKindsOff: VIDEO_KINDS.map((k) => k[0]).filter((k) => Array.isArray(c.youtubeKindsOff) && c.youtubeKindsOff.includes(k)),
    // Forces SafeSearch on Google, Bing and DuckDuckGo for every browser and app (see SafeSearchDns.java).
    safeSearch: c.safeSearch === true,
    // Forces YouTube's own Restricted Mode everywhere, the YouTube app included: "off", "moderate" or "strict".
    youtubeDns: ["moderate", "strict"].includes(c.youtubeDns) ? c.youtubeDns : "off",
    // Some networks force YouTube's Restricted Mode on everybody (no comments, videos missing): this phone asks for YouTube's real address itself.
    youtubeReal: c.youtubeReal === true,
    // Hides pictures on web pages: always in our own browsers; in Chrome and others only with inspection on.
    blockImages: c.blockImages === true,
    // Videos on web pages do not play, except on the sites marked "Allow videos" (our own browsers; Chrome and others with inspection on).
    blockVideos: c.blockVideos === true,
    // Refuses the "Images" tab of Google, Bing and DuckDuckGo (own browsers; Chrome with inspection on).
    blockImageSearch: c.blockImageSearch === true,
    // Pictures in our Browser: "off", "nudity" (hide pictures that may show nudity) or "skin" (that, and cover skin).
    pictureGuard: ["nudity", "skin"].includes(c.pictureGuard) ? c.pictureGuard : "off",
    pictureRemove: Object.hasOwn(PICTURE_REMOVE, c.pictureRemove) ? c.pictureRemove : "nudity",
    pictureLevel: PICTURE_LEVELS.includes(c.pictureLevel) ? c.pictureLevel : "normal",
    pictureLevelApps: normalizePictureLevelApps(c.pictureLevelApps),
    // Websites with an icon of their own on the phone: [{id, url, name, at}] (at: when it was last asked for, so it is put on again).
    siteApps: normalizeSiteApps(c.siteApps),
    appHours: normalizeAppHours(c.appHours),
    appHoursMore: normalizeAppHoursMore(c.appHoursMore, normalizeAppHours(c.appHours)),
    siteSchedules: normalizeSiteSchedules(c.siteSchedules),
    appSiteBlocks: normalizeAppSiteBlocks(c.appSiteBlocks),
    chores: normalizeChores(c.chores),
    musicArtists: normalizeMusicArtists(c.musicArtists),
    // "Cover skin of": everyone, or only women / only men (on the phone, NudeNet; in doubt: covered).
    skinWho: ["women", "men"].includes(c.skinWho) ? c.skinWho : "all",
    // Our Browser's own switches (all on unless switched off): open the whole web with no filter,
    // SafeSearch, the built-in adult-site list, searching from the address bar.
    openWeb: c.openWeb === true,
    safeSearchOff: c.safeSearchOff === true,
    adultListOff: c.adultListOff === true,
    // Sites no list knows yet are judged by the words on their own page (PageLook.java). Only while adult sites are closed.
    pageLookOff: c.pageLookOff === true,
    // Apps the parent paused for a while: {package: {until, from}}. Blocked apps that stay where they are on the home screen, grey (and open our page).
    appPauses: normalizeAppPauses(c.appPauses),
    keepPlace: c.keepPlace === true,
    blockNetworks: c.blockNetworks !== false, // a blocked app's servers are closed too, so a rebuilt copy of it does not load (copies.js)
    // Ways around LockGuard the parent left open on purpose: not warned about any more (names of RESTRICTIONS).
    waysLeft: [...new Set((Array.isArray(c.waysLeft) ? c.waysLeft : []).filter((k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(RESTRICTIONS, k)))].slice(0, 40),
    searchOff: c.searchOff === true,
    // How our Browser looks: "classic" (dark, tabs on top) or "chrome" (white bar like Chrome).
    browserLook: c.browserLook === "chrome" ? "chrome" : "classic",
    // Ad servers blocked phone-wide (with Moderate or Strict): the "+ads" lists.
    blockAds: c.blockAds === true,
    // The YouTube add-on (its own icon in the LockGuard app) and what YouTube shows when it is turned off.
    youtubeAddon: c.youtubeAddon === true,
    // The YouTube Music icon on the phone (same rules as YouTube).
    youtubeMusicAddon: c.youtubeMusicAddon === true,
    webBrowser: c.webBrowser === true,
    // Pictures in the YouTube Music icon (album art, thumbnails, video frames): "allowed" = only for songs the parent approved (the default),
    // "show" = everywhere, "hide" = nowhere.
    musicPictures: c.musicPictures === "show" ? "show" : c.musicPictures === "hide" ? "hide" : "allowed",
    // Downloading YouTube videos (yt-dlp, in the LockGuard app): on unless switched off.
    downloadsOff: c.downloadsOff === true,
    // "Only what I allow": the child may search YouTube and ask for videos (on unless switched off).
    youtubeSearchOff: c.youtubeSearchOff === true,
    // Search results that are not allowed: "hide" their pictures, or show them with "skin" covered.
    youtubeSearchPictures: c.youtubeSearchPictures === "skin" ? "skin" : c.youtubeSearchPictures === "show" ? "show" : "hide",
    // Signing in to YouTube (and Google's sign-in page) opens only when the parent allowed it.
    youtubeSignIn: c.youtubeSignIn === true,
    // The phone closes the Settings pages of the LockGuard app (accessibility switch, App info) and the certificate pages.
    protectScreens: c.protectScreens !== false,
    // Whole screens of apps closed the moment they open (picked on the phone with ✓ Block this screen).
    blockedScreens: normalizeBlockedScreens(c.blockedScreens),
    blockedComponents: normalizeBlockedComponents(c.blockedComponents),
    // Sites that will not open with ads blocked: their ads load but are covered (our Browser).
    adsCoveredSites: [...new Set(normalizeDnsAllowlist(c.adsCoveredSites).map((h) => h.replace(/^www\./, "")))],
    // Our Browser notices such sites by itself (on unless switched off).
    adsAutoCoverOff: c.adsAutoCoverOff === true,
    youtubeOffMessage: typeof c.youtubeOffMessage === "string" ? c.youtubeOffMessage.trim().slice(0, 200) : "",
    // Web filtering stands down until this time (ms), then returns by itself on the phone's own clock.
    pauseUntil: Number.isFinite(Number(c.pauseUntil)) && Number(c.pauseUntil) > 0 ? Math.floor(Number(c.pauseUntil)) : 0,
    // The internet is off for every app (except Android's essentials and "internet only" apps) until this time (ms).
    // "Turn off all restrictions for a while": the phone drops every restriction until this time (its own clock) and puts them back by itself.
    // Never more than 24 hours ahead, so a forgotten switch cannot leave a phone open for days. restrictionsOffSince tells the dashboard
    // whether the phone has reported the change since.
    restrictionsOffUntil: Number.isFinite(Number(c.restrictionsOffUntil)) && Number(c.restrictionsOffUntil) > 0 ? Math.min(Math.floor(Number(c.restrictionsOffUntil)), Date.now() + 30 * 24 * 3600 * 1000) : 0,
    restrictionsOffSince: Number.isFinite(Number(c.restrictionsOffSince)) && Number(c.restrictionsOffSince) > 0 ? Math.floor(Number(c.restrictionsOffSince)) : 0,
    internetOffUntil: Number.isFinite(Number(c.internetOffUntil)) && Number(c.internetOffUntil) > 0 ? Math.floor(Number(c.internetOffUntil)) : 0,
    // Only the apps listed in internetApps (plus Android's essentials) can use the internet.
    internetOnlyApps: c.internetOnlyApps === true,
    // Faster internet: the phone's filter looks at site names only (no slow-down for apps).
    filterFast: c.filterFast === true,
    fileNoAsk: c.fileNoAsk === true, // with "unknown sources" locked: an app file is refused, and can't be asked for either
    blockNotes: c.blockNotes !== false, // the phone says so when an app is closed ("X is blocked. Tap here to ask for it.")
    clearSystemNotes: c.clearSystemNotes === true, // Android's "installed by your admin" and certificate messages; needs notification access, so only when chosen
    assistKey: ["gemini", "off"].includes(c.assistKey) ? c.assistKey : "", // the side button held down: the phone's own assistant (""), always Gemini, or nothing
    coverWhole: c.coverWhole === true, // "Cover": the whole person, clothes too, instead of only skin (with pictureGuard "skin")
    pictureChipOff: c.pictureChipOff === true, // look at pictures without the phone's graphics chip (slower)
    freezeOnVpnDrop: c.freezeOnVpnDrop === true,
    filterLockdown: c.filterLockdown === true, // "Cut the internet if the filter stops"
    // Internet per app: only on Wi-Fi, or only at set hours (normalizeAppInternet).
    appInternet: normalizeAppInternet(c.appInternet),
    // A locked ("looks broken") app is offline by default; the apps listed here keep their internet while locked.
    lockedInternet: pkgList(c.lockedInternet, 200),
    // "Block ads", one part at a time: YouTube's ads stay unless this is on; apps that break with ads blocked get theirs;
    // and all ad blocking can stand down for a while when something is not working (at most a week).
    adsYoutubeOff: c.adsYoutubeOff === true,
    adsAllowedApps: pkgList(c.adsAllowedApps, 200),
    adsOffUntil: Number.isFinite(Number(c.adsOffUntil)) && Number(c.adsOffUntil) > 0 ? Math.min(Math.floor(Number(c.adsOffUntil)), Date.now() + 7 * 86400 * 1000) : 0,
    // Screen and sound: black and white, the loudest the media may go (percent, 0 = no limit), a ringer that cannot be
    // silenced (so the phone can always be reached), and a message on the lock screen ("If found, call ...").
    grayscale: normalizeGrayscale(c.grayscale),
    maxVolume: Number.isInteger(c.maxVolume) && c.maxVolume >= 10 && c.maxVolume < 100 ? c.maxVolume : 0,
    neverSilent: c.neverSilent === true,
    lockScreenMessage: typeof c.lockScreenMessage === "string" ? c.lockScreenMessage.replace(/\s+/g, " ").trim().slice(0, 140) : "",
    // What still opens while the whole phone is locked for a time: packages, "phone" and "messages" (whichever apps do that there). Nothing chosen yet: the phone.
    lockApps: Array.isArray(c.lockApps) ? [...new Set(c.lockApps.filter((p) => typeof p === "string" && PKG_NAME.test(p)))].slice(0, 20) : ["phone"],
    // The same for when the time of the day is used up; not set: the apps above.
    limitApps: Array.isArray(c.limitApps) ? [...new Set(c.limitApps.filter((p) => typeof p === "string" && PKG_NAME.test(p)))].slice(0, 20) : null,
    bedGray: c.bedGray !== false, // black and white at bedtime
    focusTimes: normalizeFocusTimes(c.focusTimes),
    modes: normalizeModes(c.modes),
    modeNow: normalizeModeNow(c.modeNow),
    blockLooks: normalizeBlockLooks(c.blockLooks),
    appLook: normalizeAppLook(c.appLook),
    plans: normalizePlans(c.plans),
    dataLimits: normalizeDataLimits(c.dataLimits),
    // The "not allowed" page: your own words under the title, and its colour.
    blockPageMessage: typeof c.blockPageMessage === "string" ? c.blockPageMessage.replace(/\s+/g, " ").trim().slice(0, 200) : "",
    blockPageColor: BLOCK_PAGE_COLORS.includes(c.blockPageColor) ? c.blockPageColor : "",
    // Automatic screenshots: about every N minutes at random moments (0 = off). Raspberry Pi only.
    autoShotEvery: [15, 30, 60, 120].includes(c.autoShotEvery) ? c.autoShotEvery : 0,
    internetApps: [...new Set((Array.isArray(c.internetApps) ? c.internetApps : []).filter((p) => typeof p === "string" && /^[A-Za-z0-9_.]{1,200}$/.test(p)))].slice(0, 300),
    // Location history: how often (minutes) the phone notes where it is; 0 = off.
    locationEvery: [15, 30, 60].includes(Number(c.locationEvery)) ? Number(c.locationEvery) : 0,
    places: normalizePlaces(c.places),
    locationTimes: normalizeLocationTimes(c.locationTimes),
    // Say so when the phone goes faster than this many miles an hour; 0 = off.
    speedAlert: [45, 55, 65, 70, 75, 80, 90].includes(c.speedAlert) ? c.speedAlert : 0,
    // Calls: who may call the phone / whom it may call: "all", "contacts" (contacts + callNumbers) or "list" (callNumbers only).
    callsIn: CALL_MODES.includes(c.callsIn) ? c.callsIn : "all",
    callsOut: CALL_MODES.includes(c.callsOut) ? c.callsOut : "all",
    callNumbers: normalizeCallNumbers(c.callNumbers),
    helpTexts: normalizeHelpTexts(c.helpTexts),
    // Texts log: say so when a number that is not in the phone's contacts texts for the first time.
    textStrangers: c.textStrangers === true,
    // Send the phone's call log / texts log to the dashboard; texts with their words only if textContent.
    // The strictest option: read every text and call, sent and received, with the words. Forces the call log and the texts log (with the words) on.
    strictComms: c.strictComms === true,
    callLog: c.callLog === true,
    // Apps the site filter leaves alone ("Not filtered"); an app it breaks can be put here.
    filterSkipApps: [...new Set((Array.isArray(c.filterSkipApps) ? c.filterSkipApps : []).filter((p) => typeof p === "string" && /^[A-Za-z0-9_.]{1,200}$/.test(p)))].slice(0, 300),
    // Apps are not filtered unless set to Filtered (browsers always are, unless set to Not filtered); "filter" = the old way.
    appsFilterDefault: c.appsFilterDefault === "filter" ? "filter" : "skip",
    filterOnlyApps: pkgList(c.filterOnlyApps, 300),
    // Apps that may update themselves (their own Update button): the new version they hand to LockGuard installs at once.
    selfUpdateApps: pkgList(c.selfUpdateApps, 100),
    // Keeps a list of the sites the phone opens (Websites → History); runs the site filter for it.
    recordSites: c.recordSites === true,
    // Keeps what is typed into search boxes (Google, YouTube, browsers...) for the dashboard. The child is told.
    recordSearches: c.recordSearches === true,
    recordVideos: c.recordVideos === true,
    // Photo alerts: new photos are checked on the phone; only "may show nudity, when, which folder" comes here.
    nudityAlerts: c.nudityAlerts === true,
    noteImages: c.noteImages === true, // take a notification with a nude picture away (needs notification access, so only when chosen)
    privateAlerts: c.privateAlerts === true, // a card number, address, password... written in a chat: say which kind
    closedWords: typeof c.closedWords === "string" ? c.closedWords.replace(/\s+/g, " ").trim().slice(0, 190) : "", // what Android's "Action not allowed" box says; empty: LockGuard's own words
    coreWords: typeof c.coreWords === "string" ? c.coreWords.replace(/\s+/g, " ").trim().slice(0, 190) : "", // the same for the locks that keep LockGuard working (VPN, factory reset...)
    infoLink: typeof c.infoLink === "string" && /^https:\/\/[^\s/]+\.[^\s]+$/.test(c.infoLink.trim()) ? c.infoLink.trim().slice(0, 300) : "", // "More info" on those pages
    phoneBackup: c.phoneBackup !== false, // Android switches Google's backup off on a managed phone; LockGuard switches it on again
    usbChargeOnly: c.usbChargeOnly === true, // the USB port charges and nothing else (Android 12+)
    // Web pages inside apps: "off", "tabs" (the browser page an app opens over itself), "all" (also pages built into apps).
    inAppBrowsers: ["tabs", "all"].includes(c.inAppBrowsers) ? c.inAppBrowsers : "off",
    // WhatsApp: close Status (watching statuses) and/or Channels; chats and calls keep working.
    blockWaStatus: c.blockWaStatus === true,
    blockWaChannels: c.blockWaChannels === true,
    // The AI inside chat apps (Gemini in Google Messages, Meta AI in WhatsApp). Not set: closed when the kind "AI chats" is closed.
    blockChatAi: typeof c.blockChatAi === "boolean" ? c.blockChatAi : null,
    // Keyboard: block the search / GIF / sticker panels inside Gboard.
    blockGboardSearch: c.blockGboardSearch === true,
    // Play Store: "open" (no restriction), "noPaid" (block paid apps), "noInstall" (block all installs).
    storeControl: ["noPaid", "noInstall"].includes(c.storeControl) ? c.storeControl : "open",
    // Force SafeSearch on Google in every browser the accessibility service can read.
    safesearch: c.safesearch === true,
    // WhatsApp for text and calls only: its photo / video / voice-message servers are blocked (see WA_MEDIA_HOSTS).
    waTextOnly: c.waTextOnly === true,
    // Message alerts: worrying words in chats on the screen (and in texts) are sent to the parent. The child is told.
    messageAlerts: c.messageAlerts === true,
    messageGroups: [...new Set((Array.isArray(c.messageGroups) ? c.messageGroups : Object.keys(MESSAGE_WORD_GROUPS)).filter((g) => Object.prototype.hasOwnProperty.call(MESSAGE_WORD_GROUPS, g)))],
    messageWords: normalizeMessageWords(c.messageWords),
    // Parts of apps blocked with "tap to block" on the phone (a button, tab, feed...), see normalizeBlockedParts.
    blockedParts: normalizeBlockedParts(c.blockedParts),
    // Contacts: send the phone's contacts to the dashboard; put the allowed numbers into the phone's contacts.
    reportContacts: c.reportContacts === true,
    syncContacts: c.syncContacts === true,
    inAppExceptions: [...new Set((Array.isArray(c.inAppExceptions) ? c.inAppExceptions : []).filter((p) => typeof p === "string" && /^[A-Za-z0-9_.]{1,200}$/.test(p)))].slice(0, 200),
    // A different filter level at set times, in the phone's own time (see effectiveFilter).
    filterSchedule: normalizeFilterSchedule(c.filterSchedule),
    filterExtras: normalizeFilterExtras(c.filterExtras),
    // Only the "Open" level uses this; nothing saved yet means adult sites are closed, an empty list means nothing is.
    filterKinds: Array.isArray(c.filterKinds) ? normalizeFilterKinds(c.filterKinds) : ["adult"],
    textLog: c.textLog === true,
    textContent: c.textContent === true,
    imagesAllow: normalizeDnsAllowlist(c.imagesAllow),
    // Sites whose pictures are off (the page itself works): our Browser, and Chrome with Inspection.
    noPictureSites: [...new Set(normalizeDnsAllowlist(c.noPictureSites).map((h) => h.replace(/^www\./, "")))],
    blockAppGroups: [...new Set((Array.isArray(c.blockAppGroups) ? c.blockAppGroups : []).filter((g) => Object.prototype.hasOwnProperty.call(APP_GROUPS, g) || KIND_IDS.includes(g)))],
    // The plan this phone was set up with (see plans.js). The kinds of apps that are closed are the ones above, whoever changed them.
    phonePlan: normalizePhonePlan(c.phonePlan),
    userMenu: normalizeUserMenu(c.userMenu),
    // Optional: the Agent installs a certificate of its own and runs a local proxy, so browsers' secure
    // pages can be filtered by what is on them (see TlsInspection.java). On unless switched off, per phone:
    // the certificate is always there, and what the filter does with it is set under Filter level.
    // Only an explicit choice to turn it off counts. From 2026-11-15 to 2026-12-24 every new phone started with "off" without anyone choosing it, so
    // an "off" from before inspectionV 2 does not count either: it is on, and the parent's switch from now on stays the way they put it. Except where
    // the parent switched the whole filter off (networkFilterOff, a phone without a browser): nothing goes on by itself there.
    inspectionV: 2,
    tlsInspectionOff: inspectionOff(c),
    tlsInspection: !inspectionOff(c),
    // No photos in Google Maps / in Waze: the servers they come from are closed for that app alone, the map keeps working (see AppPictureHosts.java).
    mapsNoPictures: c.mapsNoPictures === true,
    wazeNoPictures: c.wazeNoPictures === true,
    // Apps that did not come from an app store have no internet until the parent lets each one online (see AppOrigin.java). fileAppsOpen: they all may.
    fileAppsOpen: c.fileAppsOpen === true,
    fileAppsLet: normalizeFileAppsLet(c.fileAppsLet),
    // Google (search, Gmail...) is not looked inside: through our filter Google asks "are you a robot".
    // SafeSearch is forced by name anyway, and a bad search is caught on the phone's screen.
    inspectSkipGoogle: c.inspectSkipGoogle !== false,
    // Sites never looked inside even when inspection is on (banks and the like), added to the Agent's built-in list.
    inspectBypass: normalizeDnsAllowlist(c.inspectBypass),
    // Android caps any single freeze at 90 days and forces a 60-day gap before the next one --
    // there's no API for a true permanent block. This is the closest legal approximation.
    freezeUpdates: c.freezeUpdates === true,
    // App updates: what the user may update themselves in the app (all / only chosen apps / none),
    // apps that are never updated, and automatic overnight updates. The dashboard can always update.
    appUpdates: normalizeAppUpdates(c.appUpdates),
    // LockGuard's own app store: which categories are open, the highest age rating, apps always/never allowed, ask first.
    store: normalizeStore(c.store),
    // Opening a blocked app shows LockGuard's blocked screen with an appeal (ask, say why, a code); off = the short "keeps stopping" box.
    // They can ask for closed apps and websites at all; and the kinds that can't be asked for (null: as the plan has it, plans.js).
    blockAppeal: c.blockAppeal !== false,
    askOff: normalizeAskOff(c.askOff),
    // The closed Play Store keeps working in the background, for apps that ask it something when they open.
    storeBackground: c.storeBackground === true,
    // YouTube's addresses work only in these apps (and LockGuard's own YouTube): modded YouTube apps, other players and browsers can't reach it.
    youtubeOnlyApps: (() => { const o = c.youtubeOnlyApps && typeof c.youtubeOnlyApps === "object" ? c.youtubeOnlyApps : {}; return { on: o.on === true, allow: [...new Set((Array.isArray(o.allow) ? o.allow : []).filter((p) => typeof p === "string" && /^[A-Za-z0-9_.]{1,200}$/.test(p)))].slice(0, 50) }; })(),
    // The parent's own words on an app's blocked screen (by app; "*" = every app).
    blockMessages: (() => { const o = {}; const m = (x) => String(x || "").replace(/[\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200); for (const [k, v] of Object.entries(c.blockMessages && typeof c.blockMessages === "object" ? c.blockMessages : {})) { if ((k === "*" || /^[A-Za-z0-9_.]{1,200}$/.test(k)) && m(v)) o[k] = m(v); if (Object.keys(o).length >= 100) break; } return o; })(),
    // Abe on the phone reads each page asked for; with this on, a clearly harmless one is approved by itself (the dashboard applies it).
    abeAutoApprove: c.abeAutoApprove === true,
    // Closes the trick where a person grants a sideloaded app an accessibility service to get
    // around app controls. While this is on, no app's accessibility service runs at all --
    // including ones used for real accessibility needs, so only turn it on if nobody here needs one.
    blockAccessibility: c.blockAccessibility === true,
    // The full screen that asks for LockGuard's accessibility when it is off (AccessGate). On unless turned off.
    accessGate: c.accessGate !== false,
    // The user's code (not the administrator's): what it may open, for how long at most, and which kinds of site it never opens.
    unlockCodeRules: normalizeUnlockRules(c.unlockCodeRules),
    // No VPN and no page checking at all on this phone: only the app controls (for a phone with no browser and a few approved apps).
    networkFilterOff: c.networkFilterOff === true,
    // The phone's own master-code Administrator panel refuses to open at all while this is on --
    // every change has to come from here instead. Ignored on a standalone (no-dashboard) phone,
    // which has no other way to be managed at all.
    // The dashboard inside the phone's own LockGuard (its Parent tab, behind the parent code): off unless switched on. It took the place of
    // phoneAdminLocked, which was the other way round and off, so every phone had that tab.
    phoneDashboard: c.phoneDashboard === true,
    // Hides the agent's own icon from the launcher/app drawer -- device-owner status and every
    // other restriction keep working exactly the same either way. Dialing *#*#636#*#* on the
    // phone's own dialer brings it back too, so this isn't a one-way door even offline.
    hideAppIcon: c.hideAppIcon === true,
    // The "Block enrolling fingerprint or face unlock" restriction only stops a NEW biometric from
    // being set up -- it does nothing to one already enrolled. This is the actual off switch:
    // disables fingerprint/face at the keyguard itself (forces PIN/pattern/password), independent
    // of that restriction and of whatever's already enrolled.
    disableBiometricUnlock: c.disableBiometricUnlock === true,
    // Home screen mode's own launcher always shows an "Administrator" button below the allowed
    // apps so whoever set it up can get back in -- this hides that button for everyone else who
    // picks up the phone, same as hiding the app icon does outside home screen mode.
    hideKioskAdmin: c.hideKioskAdmin === true,
    // The lighter, built-in Browser add-on (its own icon, right inside this app, no separate
    // install) -- same on/off switch as the phone's own Add-ons screen, just reachable remotely too.
    browserAddonEnabled: c.browserAddonEnabled === true,
    // Whole-package hides (Android's setApplicationHidden, not the regular per-app Block mode) --
    // same list the phone's own Blocking > Block Whole Apps screen edits, just reachable remotely
    // too. {pkg: {paused: bool}}.
    wholeAppBlocklist: normalizeWholeAppBlocklist(c.wholeAppBlocklist),
    // The device's own local DNS filter -- see normalizeDnsBlocklist's own doc comment for how
    // this differs from the Browser's URL-level site allowlist above.
    dnsBlocklist: normalizeDnsBlocklist(c.dnsBlocklist),
    // Overrides dnsBlocklist for a hostname that matches both -- see normalizeDnsAllowlist's doc.
    dnsAllowlist: normalizeDnsAllowlist(c.dnsAllowlist),
    // Computers: sites allowed for a while ({host, until}); dropped once their time is up.
    dnsAllowTimed: normalizeTimedHosts(c.dnsAllowTimed),
    // Cuts an app's network off entirely (it still runs, just can't reach anything) -- a
    // different thing from wholeAppBlocklist above, which stops the app running at all. No
    // dashboard editor for this one yet, phone-only (Blocking > Block Whole Network), but the
    // sync plumbing is built now so the dashboard side is a pure UI addition later. {pkg:
    // {paused: bool}}, same shape as wholeAppBlocklist.
    networkBlocklist: normalizeWholeAppBlocklist(c.networkBlocklist),
    // The only exception to networkBlocklist: hostnames listed per-package here are let through
    // for that app specifically. {pkg: [host, ...]}. Deliberately NOT the same list as
    // dnsAllowlist above -- see PerAppDnsAllowlist's own doc comment on the phone for why a
    // network-blocked app doesn't get the device-wide allow list too.
    perAppDnsAllowlist: normalizePerAppDnsAllowlist(c.perAppDnsAllowlist),
    // The DNS filter notification's own title/text -- editable here or on the phone's own
    // Administrator panel (whichever changed more recently wins, same mirroring as hideAppIcon
    // etc. above). Empty/missing means "use the built-in default".
    dnsFilterNotifTitle: typeof c.dnsFilterNotifTitle === "string" ? c.dnsFilterNotifTitle.slice(0, 100) : "",
    dnsFilterNotifText: typeof c.dnsFilterNotifText === "string" ? c.dnsFilterNotifText.slice(0, 100) : "",
    sites, restrictions };
}

/** {pkg: {paused: bool}} for the whole-app blocklist, sanitized -- same shape round-tripped both
 * ways, since the phone needs the whole map to reconcile its local list against, not just a
 * derived array. */
export function normalizeWholeAppBlocklist(o) {
  const out = {};
  for (const [pkg, v] of Object.entries(o && typeof o === "object" ? o : {})) {
    if (/^[A-Za-z0-9_.]{1,200}$/.test(pkg)) out[pkg] = { paused: !!(v && v.paused) };
  }
  return out;
}

/** Hostnames for the device's own local DNS filter (DnsFilterVpnService) -- a different thing
 * from the Browser's own URL-level site allowlist: this works at the whole-device network level,
 * blocking a hostname (and every subdomain of it) no matter which app asked for it. Plain strings,
 * not objects -- nothing per-entry to track (no pause state, no label) the way the whole-app
 * blocklist has. */
function sanitizeHostnameList(list) {
  const out = new Set();
  for (const raw of Array.isArray(list) ? list : []) {
    let h = String(raw || "")
      .trim()
      .toLowerCase();
    if (!h || h.startsWith("#") || h.startsWith("!")) continue; // a blank or comment line from a pasted list
    // Pasted blocklists rarely come as bare hostnames -- accept the common export shapes
    // (AdBlock-style "||host^", a full URL, a "*." wildcard prefix) by reducing them to the
    // same bare hostname a plain line would be, rather than silently dropping every line that
    // isn't already in that exact shape.
    h = h.replace(/^\|\|/, "").replace(/\^$/, "");
    h = h.replace(/^https?:\/\//, "");
    h = h.replace(/\/.*$/, "");
    h = h.replace(/^\*\.?/, "");
    if (/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/.test(h)) out.add(h);
  }
  return [...out].slice(0, 500);
}
export function normalizeDnsBlocklist(list) {
  return sanitizeHostnameList(list);
}

/** Banks, cards and payments: Inspection never looks inside these, on every phone (the phone knows the biggest by itself). A blocked site stays blocked. */
export const BANK_SITES = [
  "bankofamerica.com", "chase.com", "wellsfargo.com", "citi.com", "citibankonline.com", "capitalone.com", "usbank.com", "pnc.com", "td.com", "tdbank.com",
  "truist.com", "citizensbank.com", "citizensbankonline.com", "mtb.com", "key.com", "regions.com", "53.com", "huntington.com", "santanderbank.com",
  "ally.com", "synchrony.com", "navyfederal.org", "usaa.com", "valley.com", "flagstar.com", "popularbank.com", "hsbc.com", "chime.com", "sofi.com",
  "americanexpress.com", "discover.com", "barclaycardus.com", "paypal.com", "venmo.com", "zellepay.com", "cash.app", "wise.com", "stripe.com", "squareup.com",
  "schwab.com", "fidelity.com", "vanguard.com", "etrade.com", "robinhood.com", "irs.gov", "ssa.gov", "login.gov", "id.me",
];

/** Overrides normalizeDnsBlocklist for a hostname that matches both -- for when a block entry is
 * deliberately broad (a whole CDN domain) but one specific host under it is still needed. Same
 * shape and same tolerant parsing as the block list; the agent checks both the same way
 * (DnsBlocklist.blocks() && !DnsAllowlist.allows()) and this just mirrors that server-side. */
export function normalizeDnsAllowlist(list) {
  return sanitizeHostnameList(list);
}

/** [{host, until}] -> valid hosts still in their time (latest end time per host), at most 200. */
export function normalizeTimedHosts(list, now = Date.now()) {
  const best = new Map();
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || typeof x !== "object") continue;
    const host = sanitizeHostnameList([x.host])[0];
    const until = Math.floor(Number(x.until));
    if (!host || !(until > now)) continue;
    if (!best.has(host) || best.get(host) < until) best.set(host, until);
  }
  return [...best].slice(0, 200).map(([host, until]) => ({ host, until }));
}

/** {pkg: [host, ...]} -- the only exception to networkBlocklist, per package. Each package's own
 * hostname list goes through the same tolerant parsing as dnsBlocklist/dnsAllowlist. */
export function normalizePerAppDnsAllowlist(o) {
  const out = {};
  for (const [pkg, list] of Object.entries(o && typeof o === "object" ? o : {})) {
    if (!/^[A-Za-z0-9_.]{1,200}$/.test(pkg)) continue;
    const hosts = sanitizeHostnameList(list);
    if (hosts.length) out[pkg] = hosts;
  }
  return out;
}

/** Overrides made on the phone itself ({pkg: "allow"|"block"}), sanitized. */
export function normalizeOverrides(o) {
  const out = {};
  for (const [pkg, mode] of Object.entries(o && typeof o === "object" ? o : {})) {
    if (/^[A-Za-z0-9_.]{1,200}$/.test(pkg) && (mode === "allow" || mode === "block")) out[pkg] = mode;
  }
  return out;
}

/**
 * Instructions for one device, given the packages it reported.
 * opts.known: packages that existed before approval mode (null = unknown, nothing is held)
 * opts.overrides: changes made on the phone with the master code; they win over the dashboard
 */
/** Is the AI inside chat apps closed? The parent's own choice, else what the kind "AI chats" says. */
export function chatAiClosed(c) {
  return typeof c.blockChatAi === "boolean" ? c.blockChatAi : (c.blockAppGroups || []).includes("ai");
}

export function buildAgentPolicy(config, reportedPackages = [], opts = {}) {
  const cfg = normalizeConfig(config);
  const apps = { ...cfg.apps };
  for (const [pkg, mode] of Object.entries(normalizeOverrides(opts.overrides))) {
    apps[pkg] = { mode, ...(mode === "allow" && cfg.apps[pkg]?.schedule ? { schedule: cfg.apps[pkg].schedule } : {}) };
  }
  const known = opts.known ? new Set(opts.known) : null;
  const hide = new Set();
  const show = new Set();
  const pending = [];
  const allowed = new Set();
  const crash = new Set(); // shown, but opening it shows "keeps stopping" and goes home (the app keeps running in the background)
  const crashClose = new Set(); // of those: only closed, not frozen (the Google app, for Android Auto)
  // Explicit blocks, soft-blocks and allows apply even to packages the device didn't report (or
  // didn't report on this particular sync) -- otherwise an app an admin explicitly allowed could
  // silently drop out of `allowed`/`show` the moment one sync's package list happens to omit it,
  // and fall through to blockUnlisted's default of hiding it instead, with no visible sign on the
  // dashboard that anything changed (the admin still sees "Allow" selected).
  // An app allowed for a while is blocked once its time is up (the phone also blocks it on time by itself: appsUntil below).
  const now = opts.now || Date.now();
  const appsUntil = {}, appsBack = []; // appsBack: locked with our page again after that, not hidden
  for (const [pkg, a] of Object.entries(apps)) {
    if (a.mode === "allow" && a.until) {
      if (a.until <= now) apps[pkg] = { label: a.label, ...(a.back || { mode: "block" }) };
      else {
        appsUntil[pkg] = a.until;
        if (a.back && a.back.mode === "broken") appsBack.push(pkg);
      }
    }
  }
  for (const [pkg, a] of Object.entries(apps)) {
    if (a.mode === "broken") {
      show.add(pkg);
      allowed.add(pkg);
      crash.add(pkg);
      if (a.onTap === "close" && pkg === GOOGLE_APP) crashClose.add(pkg);
    }
    if (a.mode === "block") hide.add(pkg);
    if (a.mode === "soft") show.add(pkg);
    if (a.mode === "allow" || a.mode === "force") {
      allowed.add(pkg);
      show.add(pkg);
    }
  }
  const categories = opts.categories || {};
  const heldNew = new Set(Array.isArray(opts.heldNew) ? opts.heldNew : []);
  // Installed from our store under the parent's rules, or allowed in the store: never held as "new".
  const storeOk = new Set([...(Array.isArray(opts.storeApps) ? opts.storeApps : []), ...((cfg.store && cfg.store.allowApps) || [])]);
  // What kind of app each one is (plans.js). With a plan, the kinds decide; the basic parts of a phone, and parts of it nobody knows, are left alone,
  // and so are the apps of a kind the parent opened in a plan of chosen apps.
  // Closed games close gambling with them: casino games were games before they had a kind of their own.
  const kinds = opts.kinds || {}, shutKind = (k) => cfg.blockAppGroups.includes(k) || (k === "gambling" && cfg.blockAppGroups.includes("games")), plan = cfg.phonePlan ? planOf(cfg.phonePlan.id) : null;
  const leftAlone = (pkg) => !!plan && !!kinds[pkg] && !shutKind(kinds[pkg]);
  // A basic part that came with the phone (camera, clock, messages) never waits as a "new app": it only looks new when Android shows it again, after
  // an update for example. One that was installed under such a name does wait, like every other app.
  const cameWith = new Set(Array.isArray(opts.system) ? opts.system : []);
  const basicPart = (pkg) => kinds[pkg] === "basic" && cameWith.has(pkg);
  const made = (pkg) => { const id = (opts.copies || {})[pkg]; return id ? FAMILIES.find((f) => f.id === id) : null; }; // a rebuilt copy belongs where the real app does
  const groupBlocked = {
    has: (pkg) => ((plan && pkg in kinds) || kinds[pkg] === "gambling" ? shutKind(kinds[pkg])
      : cfg.blockAppGroups.some((g) => inGroup(g, pkg, categories[pkg]) || (made(pkg) && inGroup(g, made(pkg).ids[0])) || (!Object.prototype.hasOwnProperty.call(APP_GROUPS, g) && kinds[pkg] === g))),
  };
  for (const pkg of reportedPackages) {
    const mode = apps[pkg]?.mode;
    if (mode === "block" || mode === "allow" || mode === "force" || mode === "soft" || mode === "broken") continue; // handled above
    if (groupBlocked.has(pkg)) {
      // Its whole group is blocked and nothing was said about this app in particular. Google's own app is only locked: Android Auto needs it running.
      if (pkg === GOOGLE_APP || (plan && cfg.phonePlan.look === "page" && pkg !== "com.android.vending")) {
        show.add(pkg);
        allowed.add(pkg);
        crash.add(pkg);
      } else hide.add(pkg);
      continue;
    }
    // An app nobody knows, on a phone whose plan leaves those to the parent: it waits, like a new one.
    if (plan && plan.unknown === "ask" && kinds[pkg] === "" && opts.kindsKnown && !storeOk.has(pkg) && !isProtected(pkg)) {
      hide.add(pkg);
      pending.push(pkg);
      continue;
    }
    // heldNew: installed while the Play Store was open with a code; it waits for the parent whatever approveNew says.
    if (((cfg.approveNew && known && !known.has(pkg)) || heldNew.has(pkg)) && !isProtected(pkg) && !storeOk.has(pkg) && !basicPart(pkg)) {
      hide.add(pkg);
      pending.push(pkg);
    } else if (cfg.blockUnlisted && !isProtected(pkg) && !leftAlone(pkg)) hide.add(pkg);
    else show.add(pkg);
  }
  // Blocked, but in its place: frozen instead of hidden, because the home screen forgets where a hidden app was. Not the Play Store, and not a new app
  // that still waits (it has no place yet).
  if (cfg.keepPlace && !(cfg.phonePlan && cfg.phonePlan.look === "hide")) for (const pkg of [...hide]) {
    if (pkg === "com.android.vending" || pending.includes(pkg) || !reportedPackages.includes(pkg)) continue;
    hide.delete(pkg);
    show.add(pkg);
    allowed.add(pkg);
    crash.add(pkg);
  }
  const restrictions = Object.entries(RESTRICTIONS)
    .filter(([k]) => cfg.restrictions[k] || (k === "configCredentialsDisabled" && cfg.tlsInspection) // with inspection on, the certificate cannot be removed
      || (k === "dateTimeDisabled" && hasTimeRules(cfg))) // moving the clock would undo every limit
    .map(([, v]) => v.key);
  // The phone checks these against its own clock, so apps open and close on time even offline.
  const schedules = {};
  for (const [pkg, a] of Object.entries(apps)) if (a.schedule) schedules[pkg] = a.schedule;
  // Whole kinds closed at night: open from the end of those hours until they begin again. An app with hours of its own keeps those, a closed one
  // stays closed, and "stay" is left open. Allow only says that it opens at all. New apps of the kind are in it by themselves.
  // A group of apps the parent made comes first. More time tonight only moves the moment it closes, so the phone keeps to it offline too.
  const EVERY = [0, 1, 2, 3, 4, 5, 6], grouped = new Set(), askMinutes = {}, groupHours = {}, askNow = [], noAskApps = [], labels = opts.labels || {}, inGroups = new Set((cfg.appHours || []).flatMap((g) => g.apps));
  for (const g of cfg.appHours || []) {
    const more = (cfg.appHoursMore || {})[g.id] || 0;
    let to = g.from;
    if (more > now) {
      const m = Math.ceil(more / 60000) + (Number(opts.tz) || 0), at = ((m % 1440) + 1440) % 1440;
      to = Number.isFinite(opts.tz) && groupNight(g, more - 1, opts.tz).closed ? String(Math.floor(at / 60)).padStart(2, "0") + ":" + String(at % 60).padStart(2, "0") : "";
    }
    const arrived = (g.later || []).length ? Object.keys(labels).filter((p) => !inGroups.has(p) && namedLater(g, labels[p], (opts.system || []).includes(p))) : [];
    const ofKind = (g.kinds || []).length ? reportedPackages.filter((p) => !inGroups.has(p) && inGroupKind(g, p, kinds[p])) : [];
    for (const pkg of g.apps.concat(arrived, ofKind)) {
      if (isProtected(pkg) || schedules[pkg] || hide.has(pkg) || crash.has(pkg) || grouped.has(pkg)) continue;
      grouped.add(pkg);
      groupHours[pkg] = g.askTo ? { from: g.from, to: g.askTo } : {};
      if (g.ask) askMinutes[pkg] = g.ask; else noAskApps.push(pkg);
      if (g.auto && g.ask && !(Number.isFinite(opts.tz) && more > groupNight(g, now, opts.tz).start)) askNow.push(pkg);
      if (to && to !== g.to && !appsUntil[pkg]) schedules[pkg] = { days: EVERY, from: g.to, to };
    }
  }
  const night = cfg.screenTime && cfg.screenTime.kindHours;
  if (night) for (const pkg of reportedPackages) {
    if ((night.kinds.includes(kinds[pkg]) || (kinds[pkg] === "gambling" && night.kinds.includes("games"))) && !grouped.has(pkg) && !appsUntil[pkg] && !isProtected(pkg) && !schedules[pkg] && !hide.has(pkg) && !crash.has(pkg) && !(night.stay || []).includes(pkg)) schedules[pkg] = { days: [0, 1, 2, 3, 4, 5, 6], from: night.to, to: night.from };
  }
  // Paused for a while: what they may ask for meanwhile. Once the parent said yes it is open until then, as hours of its own: the phone closes it again
  // by itself, also with no internet, and after the pause it is open as before.
  const pauses = Object.entries(cfg.appPauses || {}).filter(([p, x]) => x.until > now && !isProtected(p)), pausedNow = {};
  for (const [p, x] of pauses) {
    if (!(x.open > now)) { pausedNow[p] = { until: x.until, from: x.from }; if (x.ask) askMinutes[p] = x.ask; if (x.given) noAskApps.push(p); continue; }
    const clock = (t) => { const m = (((Math.ceil(t / 60000) + Number(opts.tz)) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
    if (Number.isFinite(opts.tz) && !schedules[p] && !appsUntil[p] && !hide.has(p) && !crash.has(p) && clock(x.until) !== clock(x.open)) schedules[p] = { days: EVERY, from: clock(x.until), to: clock(x.open) };
  }
  // With approval mode on, the phone also gets the approved baseline so it can hold a new app
  // right away, even when it has no connection to the dashboard.
  // homeScreen: the agent becomes the home screen; only `allowed` apps can be opened. A "soft"
  // app is excluded from that list but left running (not in `hide`); a "block" app is disabled
  // outright via `hide`, same as it always is outside home-screen mode too.
  const out = { hide: [...hide], show: [...show], allowed: [...allowed], appsUntil, restrictions, schedules, pending, approveNew: cfg.approveNew, abeAutoApprove: cfg.abeAutoApprove === true, blockMessages: cfg.blockMessages || {}, ytOnly: ytOnlyNow(cfg, now), reportWifi: cfg.reportWifi, autoUpdate: cfg.autoUpdate, homeScreen: cfg.homeScreen, restrictBrowsing: cfg.restrictBrowsing, browserFilter: cfg.browserFilter, youtubeMode: effectiveYoutubeMode(cfg), tlsInspection: cfg.tlsInspection, inspectBypass: [...new Set([...cfg.inspectBypass, ...(cfg.inspectSkipGoogle ? ["google.com"] : []), ...BANK_SITES])], frpAccounts: cfg.frpAccounts, freezeUpdates: cfg.freezeUpdates, appUpdates: cfg.appUpdates, store: planStore(cfg), blockAppeal: cfg.blockAppeal, blockAccessibility: cfg.blockAccessibility, accessGate: cfg.accessGate, unlockCodeRules: cfg.unlockCodeRules, networkFilterOff: cfg.networkFilterOff, phoneAdminLocked: !cfg.phoneDashboard, phoneDashboard: cfg.phoneDashboard, hideAppIcon: cfg.hideAppIcon, disableBiometricUnlock: cfg.disableBiometricUnlock, hideKioskAdmin: cfg.hideKioskAdmin, browserAddonEnabled: cfg.browserAddonEnabled, wholeAppBlocklist: cfg.wholeAppBlocklist, dnsBlocklist: cfg.dnsBlocklist, dnsAllowlist: cfg.dnsAllowlist, networkBlocklist: cfg.networkBlocklist, perAppDnsAllowlist: cfg.perAppDnsAllowlist, sites: normalizeSites(cfg.sites), dnsFilterNotifTitle: cfg.dnsFilterNotifTitle, dnsFilterNotifText: cfg.dnsFilterNotifText };
  // The held apps these rules know of: the phone lets one go only when it is in "allowed", or named here and shown all the same.
  if (heldNew.size) out.heldSeen = [...heldNew].sort();
  // The phone reads the kinds closed on top of (or, for "Open", instead of) a level from this one field.
  out.filterExtras = cfg.browserFilter === "custom"
    ? cfg.filterKinds
    : cfg.browserFilter === "moderate" || cfg.browserFilter === "strict"
      ? cfg.filterExtras.filter((x) => !(cfg.browserFilter === "strict" && x === "social"))
      : [];
  if (cfg.approveNew && known) out.known = [...known];
  if (cfg.lockSettings) crash.add("com.android.settings");
  out.crashApps = [...crash];
  out.crashPlain = []; // apps that showed only Android's box: none any more (phones on an older build still read it)
  // Closed apps of a kind that can't be asked for, and the kinds of websites.
  const noAsk = noAskOf(cfg);
  out.askOff = { apps: [...hide, ...crash].filter((p) => kinds[p] && noAsk.apps.includes(kinds[p])).concat(noAskApps), sites: noAsk.sites };
  if (Object.keys(askMinutes).length) out.askMinutes = askMinutes; // closed by its group's hours: this many minutes is what they can ask for
  if (askNow.length) out.askNow = askNow; // it opens as soon as they ask: the phone says so
  if (grouped.size) out.groupHours = groupHours; // the page says "Your time is up for the day"; from/to: the only time they can ask for more
  if (crashClose.size) out.crashClose = [...crashClose];
  out.userMenu = cfg.userMenu;
  out.screenTime = cfg.screenTime;
  out.chromePolicy = cfg.chromePolicy;
  out.blockedWords = cfg.blockedWords;
  out.filterFast = cfg.filterFast;
  out.youtubeReal = cfg.youtubeReal && cfg.youtubeDns === "off"; // the parent's own Restricted Mode comes first
  if (appsBack.length) out.appsBack = appsBack;
  out.pageLook = !cfg.pageLookOff;
  if (Object.keys(pausedNow).length) out.appPauses = pausedNow;
  if (cfg.keepPlace && !(cfg.phonePlan && cfg.phonePlan.look === "hide")) out.keepPlace = true;
  out.assistKey = cfg.assistKey;
  out.clearSystemNotes = cfg.clearSystemNotes;
  out.fileNoAsk = cfg.fileNoAsk;
  out.blockNotes = cfg.blockNotes;
  if (cfg.pictureChipOff) out.pictureChipOff = true;
  if (cfg.coverWhole) out.coverWhole = true;
  out.freezeOnVpnDrop = cfg.freezeOnVpnDrop === true;
  out.filterLockdown = cfg.filterLockdown === true;
  out.autoShotEvery = cfg.autoShotEvery;
  out.safeSearch = !cfg.safeSearchOff; // SafeSearch is on unless it was switched off
  out.youtubeDns = cfg.youtubeDns;
  out.blockImages = cfg.blockImages;
  out.blockImageSearch = cfg.blockImageSearch;
  out.pictureGuard = cfg.pictureGuard;
  out.pictureRemove = cfg.pictureRemove || "nudity";
  out.pictureLevel = cfg.pictureLevel || "normal";
  out.pictureLevelApps = cfg.pictureLevelApps || {};
  out.siteSchedules = cfg.siteSchedules || [];
  if (cfg.siteApps.length) out.siteApps = cfg.siteApps;
  out.appSiteBlocks = cfg.appSiteBlocks || {};
  out.picturesOffIn = [...(cfg.mapsNoPictures ? ["com.google.android.apps.maps"] : []), ...(cfg.wazeNoPictures ? ["com.waze"] : [])];
  out.fileApps = { open: cfg.fileAppsOpen, let: cfg.fileAppsLet };
  out.chores = cfg.chores || [];
  out.skinWho = cfg.skinWho;
  out.browserLook = cfg.browserLook;
  out.blockAds = cfg.blockAds;
  out.youtubeAddon = cfg.youtubeAddon;
  out.youtubeMusicAddon = cfg.youtubeMusicAddon;
  out.webBrowser = cfg.webBrowser;
  out.musicMode = cfg.musicMode === "auto" ? out.youtubeMode : cfg.musicMode; // the phone's Music icon reads this (older builds read youtubeMode)
  out.musicPictures = cfg.musicPictures;
  out.downloads = !cfg.downloadsOff;
  out.youtubeSearch = !cfg.youtubeSearchOff;
  out.youtubeSearchPictures = cfg.youtubeSearchPictures;
  if (closedVideoKinds(cfg).length) out.youtubeKinds = closedVideoKinds(cfg);
  out.youtubeSignIn = cfg.youtubeSignIn;
  out.protectScreens = cfg.protectScreens;
  out.blockedScreens = cfg.blockedScreens;
  out.blockedComponents = cfg.blockedComponents;
  out.adsCoveredSites = cfg.adsCoveredSites;
  out.adsAutoCover = !cfg.adsAutoCoverOff;
  out.adsYoutubeOff = cfg.adsYoutubeOff;
  out.adsAllowedApps = cfg.adsAllowedApps;
  out.adsOffUntil = cfg.adsOffUntil; // the phone's own clock decides when ad blocking is back
  out.appInternet = cfg.appInternet;
  out.lockedInternet = cfg.lockedInternet;
  out.grayscale = cfg.grayscale;
  out.maxVolume = cfg.maxVolume;
  out.neverSilent = cfg.neverSilent;
  out.lockScreenMessage = cfg.lockScreenMessage;
  out.lockApps = cfg.lockApps;
  if (cfg.limitApps) out.limitApps = cfg.limitApps;
  out.bedGray = cfg.bedGray;
  out.focusTimes = cfg.focusTimes || [];
  out.modeNow = cfg.modeNow || null;
  out.blockLooks = cfg.blockLooks || {};
  if (cfg.storeBackground) out.storeBackground = true;
  if (cfg.appLook) out.appLook = cfg.appLook; // LockGuard's own look, when the parent chose one
  out.plans = (cfg.plans || []).filter((p) => p.on && p.type !== "setting"); // scheduled settings are applied here, in the rules themselves
  // Only the saved places a Focus time uses go to the phone (it checks where it is against them itself).
  const usedPlaces = new Set(out.focusTimes.filter((f) => f.on && f.place).map((f) => f.place));
  out.focusPlaces = (cfg.places || []).filter((p) => usedPlaces.has(p.name));
  out.dataLimits = cfg.dataLimits;
  out.blockPageMessage = cfg.blockPageMessage;
  out.blockPageColor = cfg.blockPageColor;
  out.youtubeOffMessage = cfg.youtubeOffMessage;
  out.pauseUntil = cfg.pauseUntil;
  out.internetOffUntil = cfg.internetOffUntil;
  out.restrictionsOffUntil = cfg.restrictionsOffUntil;
  out.internetOnlyApps = cfg.internetOnlyApps;
  out.internetApps = cfg.internetApps;
  out.locationEvery = cfg.locationEvery;
  if (cfg.locationTimes.length) out.locationTimes = cfg.locationTimes;
  if (cfg.speedAlert) out.speedAlert = cfg.speedAlert;
  // Android Auto talks to the car over the car's own Wi-Fi: inside the filter it says "Turn off VPN" and may not connect. It has no icon, so the phone does
  // not report it, and it opens no websites. Around the filter unless the parent set it to Filtered.
  const chosen = cfg.filterOnlyApps.includes(ANDROID_AUTO) ? cfg.filterSkipApps : [...new Set([...cfg.filterSkipApps, ANDROID_AUTO])];
  out.filterSkipApps = chosen;
  // Which of those the parent chose by hand. The rest are there because most apps are not filtered, and the phone takes a browser off that list
  // itself, whatever it is called: here only the usual names are known.
  out.filterSkipOwn = chosen;
  // "Not filtered" by default: every installed app skips the web filter except browsers and the apps set to Filtered.
  if (cfg.appsFilterDefault === "skip") {
    const only = new Set(cfg.filterOnlyApps);
    // YouTube's own apps are left to the YouTube page ("regular, filtered" works through the filter: Restricted Mode).
    const youtubeApps = new Set(["com.google.android.youtube", "com.google.android.apps.youtube.music", "com.google.android.apps.youtube.kids"]);
    out.filterSkipApps = [...new Set([...chosen, ...reportedPackages.filter((p) => typeof p === "string" && !only.has(p) && !isBrowserPackage(p) && !youtubeApps.has(p) && p !== "com.familymdm.agent")])];
  }
  out.selfUpdateApps = cfg.selfUpdateApps;
  out.recordSites = cfg.recordSites;
  out.recordSearches = cfg.recordSearches;
  out.recordVideos = cfg.recordVideos;
  out.nudityAlerts = cfg.nudityAlerts;
  if (cfg.noteImages) out.noteImages = true;
  if (cfg.privateAlerts) out.privateAlerts = true;
  if (!cfg.phoneBackup) out.phoneBackup = false;
  for (const k of ["closedWords", "coreWords", "infoLink"]) if (cfg[k]) out[k] = cfg[k];
  if (cfg.usbChargeOnly) out.usbChargeOnly = true;
  out.inAppBrowsers = cfg.inAppBrowsers;
  out.blockWaStatus = cfg.blockWaStatus;
  out.blockWaChannels = cfg.blockWaChannels;
  if (chatAiClosed(cfg)) out.blockChatAi = true;
  if (cfg.blockGboardSearch) out.blockGboardSearch = true;
  if (cfg.storeControl !== "open") out.storeControl = cfg.storeControl;
  if (cfg.safesearch) out.safesearch = true;
  if (cfg.waTextOnly) out.dnsBlocklist = [...new Set([...(out.dnsBlocklist || []), ...WA_MEDIA_HOSTS])];
  // A rule about one app has to reach that app: most apps go around the filter, and only one with something closed inside it is kept in. Before this,
  // "text and calls only" did nothing for WhatsApp, and a player from the store still reached YouTube. What the parent sent around by hand stays out.
  const inside = (p, hosts) => { out.appSiteBlocks = { ...out.appSiteBlocks, [p]: [...new Set([...((out.appSiteBlocks || {})[p] || []), ...hosts])] }; };
  if (cfg.waTextOnly) for (const p of ["com.whatsapp", "com.whatsapp.w4b"]) inside(p, WA_MEDIA_HOSTS);
  if (out.ytOnly) for (const p of reportedPackages) {
    if (!["video", "music", ""].includes(kinds[p] || "") || (opts.system || []).includes(p) || isProtected(p) || chosen.includes(p) || out.ytOnly.includes(p) || hide.has(p) || isBrowserPackage(p)) continue;
    inside(p, ["youtube.com", "youtu.be", "youtube-nocookie.com", "googlevideo.com", "youtubei.googleapis.com"]);
  }
  closeNetworks(out, cfg, { reportedPackages, kinds, chosen, pending, hide, crash, opts, inside });
  out.messageAlerts = cfg.messageAlerts;
  out.blockedParts = cfg.blockedParts;
  out.messageWords = cfg.messageAlerts ? messageWordList(cfg) : [];
  out.reportContacts = cfg.reportContacts;
  out.contactsToAdd = cfg.syncContacts ? cfg.callNumbers.map((n) => ({ name: n.name, number: n.number })) : [];
  out.inAppExceptions = cfg.inAppExceptions;
  out.callsIn = cfg.callsIn;
  out.callsOut = cfg.callsOut;
  out.callNumbers = cfg.callNumbers.map((n) => n.number);
  if (cfg.helpTexts.length) out.helpTexts = cfg.helpTexts;
  out.strictComms = cfg.strictComms;
  out.callLog = cfg.callLog || cfg.strictComms;
  out.textLog = cfg.textLog || cfg.strictComms;
  out.textContent = cfg.textContent || cfg.strictComms;
  // Pictures and videos per site: the boxes next to each site on the allowlist, on top of the older lists.
  const siteHosts = (pick) => [...new Set(normalizeSites(cfg.sites).filter((s) => s.type !== "youtube" && !expired(s) && pick(s)).map((s) => String(s.host || "").replace(/^www\./, "")).filter(Boolean))];
  out.imagesAllow = [...new Set([...cfg.imagesAllow, ...siteHosts((s) => s.pictures === "allow")])];
  out.noPictureSites = [...new Set([...cfg.noPictureSites, ...siteHosts((s) => s.pictures === "block" || s.blockImages === true)])];
  out.blockVideos = cfg.blockVideos;
  out.videoAllow = siteHosts((s) => s.videos === "allow");
  out.noVideoSites = siteHosts((s) => s.videos === "block");
  // "Filter" on a site: its pictures / videos are checked on the phone (skin covered) even when no filter is on everywhere.
  out.pictureShowSites = siteHosts((s) => s.pictures === "allow"); // "Show as they are": the general picture filter skips these
  out.pictureFilterSites = siteHosts((s) => s.pictures === "filter");
  out.videoFilterSites = siteHosts((s) => s.videos === "filter");
  // "Filter nudity only" (pictures and videos each on their own): the same check as Filter, without covering skin that is not nudity.
  out.pictureNudityFilterSites = siteHosts((s) => s.pictures === "nudity");
  out.videoNudityFilterSites = siteHosts((s) => s.videos === "nudity");
  return out;
}

const SIMPLE_CONFIG_FIELDS = [
  ["filterLockdown", "Cut the internet if the filter stops"],
  ["freezeOnVpnDrop", "Freeze apps if the filter stops"],
  ["blockUnlisted", "Hide unlisted apps"],
  ["approveNew", "Hold new apps for approval"],
  ["homeScreen", "Home screen mode"],
  ["restrictBrowsing", "Restrict browsing to the agent's browser"],
  ["freezeUpdates", "Freeze system updates"],
  ["blockAccessibility", "Block accessibility services"],
  ["phoneDashboard", "The dashboard inside the phone (Parent tab)"],
  ["hideAppIcon", "Hide the app icon"],
  ["disableBiometricUnlock", "Disable fingerprint/face at the lock screen"],
  ["hideKioskAdmin", "Hide the Administrator button in home screen mode"],
  ["browserAddonEnabled", "Browser add-on"],
  ["webBrowser", "LockGuard Browser"],
  ["reportWifi", "Report Wi-Fi name"],
  ["autoUpdate", "Auto-update the agent"],
];

/**
 * A plain-English list of what a config PUT actually changed, for a dashboard-side log separate
 * from the phone's own self-reported one -- so "I turned this on" and "the phone applied it" can
 * be compared side by side instead of taking it on faith that a save reached the phone at all.
 */
export function summarizeConfigChange(before, after) {
  const lines = [];
  for (const [k, v] of Object.entries(RESTRICTIONS)) {
    if (!!before.restrictions[k] !== !!after.restrictions[k]) lines.push(v.label + ": " + (after.restrictions[k] ? "on" : "off"));
  }
  for (const [field, label] of SIMPLE_CONFIG_FIELDS) {
    if (!!before[field] !== !!after[field]) lines.push(label + ": " + (after[field] ? "on" : "off"));
  }
  const beforeApps = before.apps || {};
  const afterApps = after.apps || {};
  for (const pkg of new Set([...Object.keys(beforeApps), ...Object.keys(afterApps)])) {
    const b = beforeApps[pkg]?.mode;
    const a = afterApps[pkg]?.mode;
    if (b !== a) lines.push((afterApps[pkg]?.label || beforeApps[pkg]?.label || pkg) + ": " + (a || "default"));
  }
  if ((before.browserFilter || "off") !== (after.browserFilter || "off")) lines.push("Browser filter: " + (after.browserFilter || "off"));
  // A plan closes many kinds at once: then only the ones the parent changed in it are named.
  const newPlan = ((before.phonePlan || {}).id || "") !== ((after.phonePlan || {}).id || ""), byPlan = newPlan && after.phonePlan ? planOf(after.phonePlan.id).closed : null;
  if (newPlan) lines.push("Plan: " + (after.phonePlan ? planOf(after.phonePlan.id).name : "none"));
  else if ((before.phonePlan || {}).look !== (after.phonePlan || {}).look) lines.push("Closed apps: " + (after.phonePlan.look === "page" ? "the icon stays and shows the block page" : "the icon is taken away"));
  for (const [k, name] of KINDS) {
    if (Object.prototype.hasOwnProperty.call(APP_GROUPS, k)) continue; // below, with its own words
    const b = (before.blockAppGroups || []).includes(k), a = (after.blockAppGroups || []).includes(k);
    if (byPlan ? a !== byPlan.includes(k) : a !== b) lines.push(name + ": " + (a ? "closed" : byPlan ? "open" : "no longer closed as a kind"));
  }
  for (const [g, info] of Object.entries(APP_GROUPS)) {
    const b = (before.blockAppGroups || []).includes(g), a = (after.blockAppGroups || []).includes(g);
    if (byPlan ? a !== byPlan.includes(g) : a !== b) lines.push(info.label + ": " + (a ? "blocked" : byPlan ? "open" : "no longer blocked as a group"));
  }
  for (const [k, label] of Object.entries(USER_MENU)) {
    const b = normalizeUserMenu(before.userMenu)[k], a = normalizeUserMenu(after.userMenu)[k];
    if (a !== b) lines.push('Phone menu "' + label + '": ' + (a ? "shown" : "hidden"));
  }
  if (!!before.blockAds !== !!after.blockAds) lines.push("Ads: " + (after.blockAds ? "blocked" : "allowed"));
  if (!!before.adsYoutubeOff !== !!after.adsYoutubeOff) lines.push("YouTube ads: " + (after.adsYoutubeOff ? "allowed" : "removed"));
  if ((before.adsOffUntil || 0) !== (after.adsOffUntil || 0)) lines.push(after.adsOffUntil > Date.now() ? "Ad blocking paused until " + new Date(after.adsOffUntil).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "Ad blocking back on");
  if (!sameStringSet(before.adsAllowedApps || [], after.adsAllowedApps || [])) lines.push("Apps that may show ads: " + ((after.adsAllowedApps || []).length || "none"));
  if (JSON.stringify(before.appInternet || {}) !== JSON.stringify(after.appInternet || {})) lines.push("Internet per app: " + Object.keys(after.appInternet || {}).length + " app(s) on Wi-Fi only or set hours");
  if (JSON.stringify(before.grayscale || {}) !== JSON.stringify(after.grayscale || {})) lines.push("Black and white screen: " + ({ always: "always", hours: "at set hours" }[(after.grayscale || {}).mode] || "off"));
  if ((before.maxVolume || 0) !== (after.maxVolume || 0)) lines.push("Volume limit: " + (after.maxVolume ? after.maxVolume + "%" : "none"));
  if (!!before.neverSilent !== !!after.neverSilent) lines.push("Ringer " + (after.neverSilent ? "cannot be silenced" : "can be silenced again"));
  if (JSON.stringify(before.lockApps || ["phone"]) !== JSON.stringify(after.lockApps || ["phone"])) lines.push("Opens while the phone is locked: " + ((after.lockApps || []).map((p) => (p === "phone" ? "Phone" : p === "messages" ? "Messages" : ((after.apps || {})[p] || {}).label || p)).join(", ") || "only emergency calls"));
  if (JSON.stringify(before.limitApps || null) !== JSON.stringify(after.limitApps || null)) lines.push("Apps that open when the time of the day is used up: changed");
  if ((before.bedGray !== false) !== (after.bedGray !== false)) lines.push("Black and white at bedtime: " + (after.bedGray !== false ? "on" : "off"));
  if (JSON.stringify(before.plans || []) !== JSON.stringify(after.plans || [])) lines.push("Planned: " + ((after.plans || []).filter((p) => p.on).map((p) => p.label || p.type).join("; ") || "nothing"));
  if (JSON.stringify(before.modeNow || null) !== JSON.stringify(after.modeNow || null)) lines.push(after.modeNow ? "Mode on: " + after.modeNow.name : "Mode ended: " + before.modeNow.name);
  if (JSON.stringify(before.modes || []) !== JSON.stringify(after.modes || [])) lines.push("Modes changed: " + (after.modes || []).map((m) => m.name).join(", "));
  if (JSON.stringify(before.blockLooks || {}) !== JSON.stringify(after.blockLooks || {})) lines.push("The look of the block page changed");
  if (!!before.storeBackground !== !!after.storeBackground) lines.push("Closed Play Store: " + (after.storeBackground ? "keeps working in the background" : "completely off"));
  if (JSON.stringify(normalizeAppLook(before.appLook)) !== JSON.stringify(normalizeAppLook(after.appLook))) {
    const l = normalizeAppLook(after.appLook), r = l && LOOK.ready.find((x) => x[0] === l.id);
    lines.push("LockGuard's look on the phone: " + (!l ? "chosen on the phone" : (r ? r[1] : "your own, " + l.color) + (l.lock ? ", cannot be changed there" : "")));
  }
  if (JSON.stringify(before.focusTimes || []) !== JSON.stringify(after.focusTimes || [])) lines.push("Focus times: " + ((after.focusTimes || []).filter((f) => f.on).map((f) => f.name).join(", ") || "none"));
  if (JSON.stringify(before.chores || []) !== JSON.stringify(after.chores || [])) lines.push("Chores for extra time: " + ((after.chores || []).map((ch) => ch.name + " " + ch.minutes + " min").join(", ") || "none"));
  if (JSON.stringify(before.appSiteBlocks || {}) !== JSON.stringify(after.appSiteBlocks || {}))
    lines.push("Websites blocked in single apps: " + (Object.entries(after.appSiteBlocks || {}).map(([p, l]) => p + " (" + l.length + ")").join(", ") || "none"));
  if (JSON.stringify(before.appHours || []) !== JSON.stringify(after.appHours || [])) lines.push("App groups: " + ((after.appHours || []).map((g) => g.name + " (" + ((g.kinds || []).length ? "all " + g.kinds.map((k) => (KINDS.find((x) => x[0] === k) || [k, k])[1]).join(", ") + (g.apps.length ? " and " : "") : "") + (g.apps.length || !(g.kinds || []).length ? g.apps.length + " apps" : "") + ") closed " + SAY_TIME(g.from) + " to " + SAY_TIME(g.to)).join(", ") || "none"));
  for (const g of after.appHours || []) if (((after.appHoursMore || {})[g.id] || 0) > ((before.appHoursMore || {})[g.id] || 0)) lines.push(g.name + ": more time " + (groupAtNight(g) ? "tonight" : "today"));
  if (JSON.stringify(before.siteApps || []) !== JSON.stringify(after.siteApps || [])) lines.push("Websites as apps: " + ((after.siteApps || []).map((s) => s.name).join(", ") || "none"));
  if (JSON.stringify(before.siteSchedules || []) !== JSON.stringify(after.siteSchedules || [])) lines.push("Website hours: " + ((after.siteSchedules || []).map((s) => s.host).join(", ") || "none"));
  if ((before.pictureLevel || "normal") !== (after.pictureLevel || "normal") || JSON.stringify(before.pictureLevelApps || {}) !== JSON.stringify(after.pictureLevelApps || {}))
    lines.push("Picture check: " + (after.pictureLevel || "normal") + (Object.keys(after.pictureLevelApps || {}).length ? " (" + Object.keys(after.pictureLevelApps).length + " app(s) set differently)" : ""));
  if (JSON.stringify(before.dataLimits || {}) !== JSON.stringify(after.dataLimits || {})) lines.push("Daily data limits: " + Object.keys(after.dataLimits || {}).length + " app(s)");
  if ((before.blockPageMessage || "") !== (after.blockPageMessage || "") || (before.blockPageColor || "") !== (after.blockPageColor || "")) lines.push("The \"not allowed\" page changed");
  if ((before.lockScreenMessage || "") !== (after.lockScreenMessage || "")) lines.push("Lock screen message: " + (after.lockScreenMessage ? '"' + after.lockScreenMessage + '"' : "removed"));
  if (!!before.blockImageSearch !== !!after.blockImageSearch) lines.push("Image search: " + (after.blockImageSearch ? "blocked" : "allowed"));
  if ((before.internetOffUntil || 0) !== (after.internetOffUntil || 0)) lines.push(after.internetOffUntil ? "Internet off for a while" : "Internet back on");
  if ((before.restrictionsOffUntil || 0) !== (after.restrictionsOffUntil || 0)) lines.push(after.restrictionsOffUntil ? "ALL restrictions turned off for a while" : "Restrictions back on");
  if ((before.pauseUntil || 0) !== (after.pauseUntil || 0)) lines.push(after.pauseUntil ? "Web filtering paused for a while" : "Web filtering back on");
  if (!!before.internetOnlyApps !== !!after.internetOnlyApps || JSON.stringify(before.internetApps || []) !== JSON.stringify(after.internetApps || [])) lines.push("Internet only for chosen apps: " + (after.internetOnlyApps ? "on (" + (after.internetApps || []).length + " apps)" : "off"));
  if (JSON.stringify(normalizeLocationTimes(before.locationTimes)) !== JSON.stringify(normalizeLocationTimes(after.locationTimes))) lines.push("Location at set times: " + (normalizeLocationTimes(after.locationTimes).map((x) => x.time).join(", ") || "off"));
  if ((before.speedAlert || 0) !== (after.speedAlert || 0)) lines.push("Speed alert: " + (after.speedAlert ? "over " + after.speedAlert + " mph" : "off"));
  if ((before.locationEvery || 0) !== (after.locationEvery || 0)) lines.push("Location history: " + (after.locationEvery ? "every " + after.locationEvery + " minutes" : "off"));
  if (JSON.stringify(before.filterSkipApps || []) !== JSON.stringify(after.filterSkipApps || [])) lines.push("Apps not filtered: " + (after.filterSkipApps || []).length);
  if (!!before.blockWaStatus !== !!after.blockWaStatus) lines.push("WhatsApp Status: " + (after.blockWaStatus ? "closed" : "allowed"));
  if (!!before.blockGboardSearch !== !!after.blockGboardSearch) lines.push("Keyboard search and GIFs: " + (after.blockGboardSearch ? "blocked" : "allowed"));
  if ((before.storeControl || "open") !== (after.storeControl || "open")) lines.push("Play Store: " + ({ open: "no restriction", noPaid: "free apps only", noInstall: "no installing" }[after.storeControl || "open"]));
  if (!!before.safesearch !== !!after.safesearch) lines.push("SafeSearch on Google: " + (after.safesearch ? "forced" : "off"));
  if (JSON.stringify(before.blockedParts || []) !== JSON.stringify(after.blockedParts || [])) lines.push("Blocked parts of apps: " + (after.blockedParts || []).length);
  if (JSON.stringify(before.blockedComponents || []) !== JSON.stringify(after.blockedComponents || [])) lines.push("Blocked app screens (by name of the screen): " + (after.blockedComponents || []).length);
  if (JSON.stringify(before.blockedScreens || []) !== JSON.stringify(after.blockedScreens || [])) lines.push("Blocked whole screens of apps: " + (after.blockedScreens || []).length);
  if (!!before.blockVideos !== !!after.blockVideos) lines.push("Videos on web pages: " + (after.blockVideos ? "blocked" : "shown"));
  if (!!before.protectScreens !== !!after.protectScreens) lines.push("Protected Settings pages (LockGuard app, certificate): " + (after.protectScreens ? "on" : "off"));
  if (!!before.youtubeSignIn !== !!after.youtubeSignIn) lines.push("Signing in to YouTube: " + (after.youtubeSignIn ? "allowed" : "not allowed"));
  if (!!before.messageAlerts !== !!after.messageAlerts) lines.push("Message alerts: " + (after.messageAlerts ? "on" : "off"));
  if (JSON.stringify(before.messageWords || []) !== JSON.stringify(after.messageWords || []) || JSON.stringify(before.messageGroups || null) !== JSON.stringify(after.messageGroups || null)) lines.push("Message alert words changed");
  if (!!before.waTextOnly !== !!after.waTextOnly) lines.push("WhatsApp photos, videos and voice messages: " + (after.waTextOnly ? "blocked" : "allowed"));
  if (chatAiClosed(before) !== chatAiClosed(after)) lines.push("AI inside chat apps: " + (chatAiClosed(after) ? "closed" : "allowed"));
  if (!!before.blockWaChannels !== !!after.blockWaChannels) lines.push("WhatsApp Channels: " + (after.blockWaChannels ? "closed" : "allowed"));
  if (!!before.reportContacts !== !!after.reportContacts) lines.push("Contacts shown on the dashboard: " + (after.reportContacts ? "on" : "off"));
  if (!!before.syncContacts !== !!after.syncContacts) lines.push("Allowed numbers in the phone's contacts: " + (after.syncContacts ? "on" : "off"));
  if ((before.inAppBrowsers || "off") !== (after.inAppBrowsers || "off")) lines.push("Web pages inside apps: " + ({ off: "allowed", tabs: "browser pages opened by apps closed", all: "all closed" })[after.inAppBrowsers || "off"]);
  if (JSON.stringify(before.inAppExceptions || []) !== JSON.stringify(after.inAppExceptions || [])) lines.push("Apps allowed web pages: " + (after.inAppExceptions || []).length);
  if (!!before.recordSearches !== !!after.recordSearches) lines.push("Searches list: " + (after.recordSearches ? "on" : "off"));
  if (!!before.noteImages !== !!after.noteImages) lines.push("Notifications with a nude picture: " + (after.noteImages ? "taken away" : "left alone"));
  if (!!before.privateAlerts !== !!after.privateAlerts) lines.push("Alert when private details are written: " + (after.privateAlerts ? "on" : "off"));
  if ((before.closedWords || "") !== (after.closedWords || "")) lines.push("Words on closed settings: " + (after.closedWords ? '"' + after.closedWords + '"' : "LockGuard's own"));
  if ((before.coreWords || "") !== (after.coreWords || "")) lines.push("Words on protection locks: " + (after.coreWords ? '"' + after.coreWords + '"' : "LockGuard's own"));
  if ((before.infoLink || "") !== (after.infoLink || "")) lines.push("More info link: " + (after.infoLink || "LockGuard's own page"));
  if ((before.phoneBackup !== false) !== (after.phoneBackup !== false)) lines.push("Google backup: " + (after.phoneBackup !== false ? "allowed" : "off"));
  if (!!before.usbChargeOnly !== !!after.usbChargeOnly) lines.push("USB port: " + (after.usbChargeOnly ? "only charges" : "works normally"));
  if (!!before.nudityAlerts !== !!after.nudityAlerts) lines.push("Photo alerts: " + (after.nudityAlerts ? "on" : "off"));
  if (JSON.stringify(normalizeHelpTexts(before.helpTexts)) !== JSON.stringify(normalizeHelpTexts(after.helpTexts))) lines.push("Texted when they ask for help: " + (normalizeHelpTexts(after.helpTexts).length || "nobody"));
  if (!!before.textStrangers !== !!after.textStrangers) lines.push("Alert when an unknown number texts: " + (after.textStrangers ? "on" : "off"));
  if (!!before.recordVideos !== !!after.recordVideos) lines.push("Videos watched list: " + (after.recordVideos ? "on" : "off"));
  if (!!before.recordSites !== !!after.recordSites) lines.push("Sites visited list: " + (after.recordSites ? "on" : "off"));
  if ((after.browserFilter === "custom" || before.browserFilter === "custom") && JSON.stringify(normalizeFilterKinds(before.filterKinds || ["adult"])) !== JSON.stringify(normalizeFilterKinds(after.filterKinds || ["adult"]))) {
    lines.push("Open web, closed kinds: " + (normalizeFilterKinds(after.filterKinds || ["adult"]).join(", ") || "none"));
  }
  if (JSON.stringify(normalizeFilterExtras(before.filterExtras)) !== JSON.stringify(normalizeFilterExtras(after.filterExtras))) {
    lines.push("Also closed in every browser: " + (normalizeFilterExtras(after.filterExtras).join(", ") || "nothing extra"));
  }
  if (JSON.stringify(normalizeFilterSchedule(before.filterSchedule)) !== JSON.stringify(normalizeFilterSchedule(after.filterSchedule))) {
    const s = normalizeFilterSchedule(after.filterSchedule);
    lines.push("Filter schedule: " + (s.on ? s.level + " " + s.from + " to " + s.to : "off"));
  }
  if ((before.callsIn || "all") !== (after.callsIn || "all")) lines.push("Who can call: " + CALL_MODE_WORDS[after.callsIn || "all"]);
  if ((before.callsOut || "all") !== (after.callsOut || "all")) lines.push("Who the phone can call: " + CALL_MODE_WORDS[after.callsOut || "all"]);
  if (JSON.stringify(normalizeCallNumbers(before.callNumbers)) !== JSON.stringify(normalizeCallNumbers(after.callNumbers))) lines.push("Allowed numbers: " + normalizeCallNumbers(after.callNumbers).length);
  if (!!before.strictComms !== !!after.strictComms) lines.push("Read every text and call: " + (after.strictComms ? "on (the strictest option)" : "off"));
  if (!!before.callLog !== !!after.callLog) lines.push("Call log: " + (after.callLog ? "on" : "off"));
  if (!!before.textLog !== !!after.textLog || !!before.textContent !== !!after.textContent) lines.push("Texts log: " + (after.textLog ? (after.textContent ? "on, with the words" : "on, who and when only") : "off"));
  if (JSON.stringify(normalizePlaces(before.places)) !== JSON.stringify(normalizePlaces(after.places))) lines.push("Places: " + normalizePlaces(after.places).length);
  if (JSON.stringify(normalizeBlockedWords(before.blockedWords)) !== JSON.stringify(normalizeBlockedWords(after.blockedWords))) lines.push("Blocked words: " + normalizeBlockedWords(after.blockedWords).length);
  const cpB = normalizeChromePolicy(before.chromePolicy), cpA = normalizeChromePolicy(after.chromePolicy);
  for (const [k, label] of [["noIncognito", "Chrome: no incognito tabs"], ["adultFilter", "Chrome: Google's adult-site filter"], ["noSignin", "Chrome: no signing in"]]) {
    if (cpB[k] !== cpA[k]) lines.push(label + ": " + (cpA[k] ? "on" : "off"));
  }
  const stB = normalizeScreenTime(before.screenTime), stA = normalizeScreenTime(after.screenTime);
  if (JSON.stringify(stB.today || null) !== JSON.stringify(stA.today || null)) lines.push("Only today: " + (stA.today ? (stA.today.limit ? stA.today.limit + " minutes" : "no limit") : "the usual limit again"));
  if (stB.dailyLimit !== stA.dailyLimit) lines.push("Daily screen time: " + (stA.dailyLimit ? stA.dailyLimit + " minutes" : "no limit"));
  if (JSON.stringify(stB.kindHours || null) !== JSON.stringify(stA.kindHours || null)) lines.push("Kinds of apps closed at night: " + (stA.kindHours ? KINDS.filter((k) => stA.kindHours.kinds.includes(k[0])).map((k) => k[1]).join(", ") + ", " + stA.kindHours.from + " to " + stA.kindHours.to : "off"));
  if (JSON.stringify(stB.bedtime) !== JSON.stringify(stA.bedtime)) lines.push("Bedtime: " + (stA.bedtime ? [stA.bedtime, ...(stA.bedtime.more || [])].map((b) => b.from + " to " + b.to + (b.days.length < 7 ? " (" + b.days.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(" ") + ")" : "")).join(", ") : "off"));
  if (JSON.stringify(stB.siteLimits) !== JSON.stringify(stA.siteLimits)) lines.push("Daily time per site: " + (Object.entries(stA.siteLimits).map(([h, m]) => h + " " + m + " min").join(", ") || "none"));
  if (JSON.stringify(stB.groups || []) !== JSON.stringify(stA.groups || [])) lines.push("Shared time for app groups: " + ((stA.groups || []).map((g) => g.name).join(", ") || "none"));
  if (JSON.stringify(stB.dayLimits || null) !== JSON.stringify(stA.dayLimits || null) || JSON.stringify(stB.appDayLimits || {}) !== JSON.stringify(stA.appDayLimits || {}))
    lines.push("Limits for single days changed");
  if (JSON.stringify(stB.appLimits) !== JSON.stringify(stA.appLimits)) lines.push("App time limits changed (" + Object.keys(stA.appLimits).length + " app(s))");
  if (!!before.safeSearch !== !!after.safeSearch) lines.push("Forced SafeSearch: " + (after.safeSearch ? "on" : "off"));
  if (!!before.safeSearchOff !== !!after.safeSearchOff) lines.push("SafeSearch: " + (after.safeSearchOff ? "off" : "on"));
  if ((before.youtubeDns || "off") !== (after.youtubeDns || "off")) lines.push("YouTube Restricted Mode everywhere: " + (after.youtubeDns || "off"));
  if ((before.pictureGuard || "off") !== (after.pictureGuard || "off")) lines.push("Pictures in our Browser: " + ({ off: "all shown", nudity: "may-be-nude hidden", skin: "skin covered" })[after.pictureGuard || "off"]);
  if ((before.pictureRemove || "nudity") !== (after.pictureRemove || "nudity")) lines.push("Pictures removed: " + PICTURE_REMOVE[after.pictureRemove || "nudity"]);
  if (!!before.coverWhole !== !!after.coverWhole) lines.push(after.coverWhole ? "In pictures the whole person is covered, clothes too" : "In pictures only skin is covered");
  if (!!before.pictureChipOff !== !!after.pictureChipOff) lines.push(after.pictureChipOff ? "Pictures are checked without the graphics chip" : "Pictures are checked with the graphics chip");
  if (!!before.blockImages !== !!after.blockImages) lines.push("Block pictures on web pages: " + (after.blockImages ? "on" : "off"));
  if (!!before.fileNoAsk !== !!after.fileNoAsk) lines.push("Asking to install an app from a file: " + (after.fileNoAsk ? "off" : "on"));
  if ((before.blockNotes !== false) !== (after.blockNotes !== false)) lines.push("Notification when an app is blocked: " + (after.blockNotes !== false ? "on" : "off"));
  if (!!before.clearSystemNotes !== !!after.clearSystemNotes) lines.push("Android's own messages (installed by your admin, certificate): " + (after.clearSystemNotes ? "cleared away" : "left alone"));
  if ((before.assistKey || "") !== (after.assistKey || "")) lines.push("Assistant button: " + ({ gemini: "only Gemini", off: "off" }[after.assistKey] || "the phone's own assistant"));
  if (!!before.tlsInspection !== !!after.tlsInspection) lines.push("Browser inspection: " + (after.tlsInspection ? "on" : "off"));
  for (const [k, app] of [["mapsNoPictures", "Google Maps"], ["wazeNoPictures", "Waze"]]) if (!!before[k] !== !!after[k]) lines.push("Pictures in " + app + ": " + (after[k] ? "hidden" : "shown"));
  for (const [p, x] of Object.entries(after.appPauses || {})) if (((before.appPauses || {})[p] || {}).until !== x.until) lines.push("Paused " + (((after.apps || {})[p] || {}).label || p) + " for " + Math.round((x.until - x.from) / 60000) + " minutes" + (x.ask ? ", they can ask for " + x.ask + " more" : ""));
    else if (x.open && ((before.appPauses || {})[p] || {}).open !== x.open) lines.push((((after.apps || {})[p] || {}).label || p) + ": open for a few minutes during its pause");
  if (!!before.youtubeReal !== !!after.youtubeReal) lines.push("YouTube filter of the Wi-Fi: " + (after.youtubeReal ? "ignored" : "followed"));
  if ((before.blockNetworks !== false) !== (after.blockNetworks !== false)) lines.push("Blocked apps’ websites and copies: " + (after.blockNetworks !== false ? "closed too" : "left open"));
  if (!!before.keepPlace !== !!after.keepPlace) lines.push("Blocked apps keep their place on the home screen: " + (after.keepPlace ? "on" : "off"));
  if (!!before.pageLookOff !== !!after.pageLookOff) lines.push("New adult sites found by their own words: " + (after.pageLookOff ? "off" : "on"));
  if (!!before.fileAppsOpen !== !!after.fileAppsOpen) lines.push("Apps not from an app store: " + (after.fileAppsOpen ? "go online by themselves" : "no internet until you say so"));
  if (JSON.stringify(before.fileAppsLet || {}) !== JSON.stringify(after.fileAppsLet || {})) lines.push("Apps from a file that may go online: " + (Object.keys(after.fileAppsLet || {}).join(", ") || "none"));
  if (!!before.inspectSkipGoogle !== !!after.inspectSkipGoogle) lines.push("Inspecting Google: " + (after.inspectSkipGoogle ? "skipped" : "on"));
  if ((before.blockAppeal !== false) !== (after.blockAppeal !== false)) lines.push("Asking for closed apps and websites: " + (after.blockAppeal !== false ? "on" : "off"));
  if (JSON.stringify(before.askOff || null) !== JSON.stringify(after.askOff || null)) {
    const n = noAskOf(after), name = (list, k) => (list.find((x) => x[0] === k) || [k, k])[1];
    lines.push("Can't be asked for: " + ([...n.apps.map((k) => name(KINDS, k)), ...n.sites.map((k) => (k === "*" ? "every website" : name(SITE_KINDS, k) + " websites"))].join(", ") || "nothing"));
  }
  if ((before.youtubeMode || "auto") !== (after.youtubeMode || "auto")) lines.push("YouTube in the browsers: " + (after.youtubeMode || "auto"));
  if (JSON.stringify(before.youtubeKindsOff || []) !== JSON.stringify(after.youtubeKindsOff || [])) lines.push("YouTube, closed kinds of videos: " + (VIDEO_KINDS.filter((k) => (after.youtubeKindsOff || []).includes(k[0])).map((k) => k[1]).join(", ") || "none"));
  if ((before.musicMode || "auto") !== (after.musicMode || "auto")) lines.push("Our YouTube Music: " + (after.musicMode || "auto"));
  if (JSON.stringify(before.frpAccounts) !== JSON.stringify(after.frpAccounts)) lines.push("Factory Reset Protection accounts changed");
  if (JSON.stringify(Object.keys(before.sites || {})) !== JSON.stringify(Object.keys(after.sites || {}))) lines.push("Sites list changed");
  if (JSON.stringify(Object.keys(before.wholeAppBlocklist || {}).sort()) !== JSON.stringify(Object.keys(after.wholeAppBlocklist || {}).sort()))
    lines.push("Block Whole Apps list changed");
  if (!sameStringSet(before.dnsBlocklist, after.dnsBlocklist))
    lines.push("DNS Hostname Block list changed (" + (after.dnsBlocklist || []).length + " host(s))");
  if (!sameStringSet(before.dnsAllowlist, after.dnsAllowlist))
    lines.push("DNS Hostname Allow list changed (" + (after.dnsAllowlist || []).length + " host(s))");
  if (JSON.stringify(Object.keys(before.networkBlocklist || {}).sort()) !== JSON.stringify(Object.keys(after.networkBlocklist || {}).sort()))
    lines.push("Block Whole Network list changed");
  if (JSON.stringify(before.perAppDnsAllowlist || {}) !== JSON.stringify(after.perAppDnsAllowlist || {}))
    lines.push("Per-app DNS Hostname Allow changed");
  // Never silent: a change none of the lines above has words for is still named (the settings history and the log go by this list).
  if (!lines.length) {
    const other = Object.keys(after).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(after[k]));
    if (other.length) lines.push("Changed: " + other.slice(0, 6).map((k) => k.replace(/([A-Z])/g, " $1").toLowerCase()).join(", "));
  }
  return lines;
}

/** Order doesn't matter for either list -- only content. */
function sameStringSet(a, b) {
  const as = [...new Set(a || [])].sort();
  const bs = [...new Set(b || [])].sort();
  return JSON.stringify(as) === JSON.stringify(bs);
}

/* ------------------------------ message alerts ------------------------------ */

/** Built-in word groups for message alerts. Whole words and phrases; the parent can add their own. */
export const MESSAGE_WORD_GROUPS = {
  bullying: { label: "Bullying and threats", words: ["kill yourself", "kys", "go die", "nobody likes you", "everyone hates you", "you're ugly", "youre ugly", "loser", "i will hurt you", "beat you up", "gonna kill you"] },
  selfharm: { label: "Self-harm and suicide", words: ["suicide", "kill myself", "want to die", "wanna die", "cut myself", "cutting myself", "end it all", "self harm", "hurt myself", "no reason to live"] },
  sexual: { label: "Sexual messages", words: ["nudes", "send nudes", "send pics", "naked", "sexting", "porn", "onlyfans", "dick pic", "horny", "sex"] },
  drugs: { label: "Drugs and alcohol", words: ["weed", "vape", "vaping", "cocaine", "molly", "xanax", "edibles", "get high", "getting high", "drunk", "plug"] },
  strangers: { label: "Strangers and secrets", words: ["dont tell your parents", "don't tell your parents", "our secret", "delete this chat", "meet up alone", "how old are you", "where do you live", "snap me", "add me on"] },
};

export function normalizeMessageWords(v) {
  const list = Array.isArray(v) ? v : typeof v === "string" ? v.split(/[,\n]/) : [];
  return [...new Set(list.map((w) => String(w || "").trim().toLowerCase().slice(0, 60)).filter((w) => w.length >= 2))].slice(0, 200);
}

/** The full list a phone checks: the chosen groups plus the parent's own words. */
export function messageWordList(cfg) {
  const out = [];
  for (const g of cfg.messageGroups || []) if (MESSAGE_WORD_GROUPS[g]) out.push(...MESSAGE_WORD_GROUPS[g].words);
  out.push(...(cfg.messageWords || []));
  return [...new Set(out)];
}

/** Same matching as the phone's MessageRules: whole words, case and punctuation ignored. */
export function matchMessageWord(text, words) {
  const norm = (x) => " " + String(x || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
  const t = norm(text);
  for (const w of words) {
    const n = norm(w);
    if (n.trim() && t.includes(n)) return w;
  }
  return null;
}

/* ------------------------------ tap to block: parts of apps ------------------------------ */

/**
 * A part of an app picked on the phone (Administrator → Apps → Tap to block): the app, and what
 * identifies that part on the screen (its view id, its description, its text, its kind). "cover"
 * puts a "Blocked" box over it wherever it shows (so it cannot be seen or tapped); "close" leaves
 * the screen whenever it appears.
 */
/** "app.package<US>first words<US>..." strings: a screen is told apart by the words at the top of it. */
export function normalizeBlockedScreens(v) {
  const out = [];
  for (const s of Array.isArray(v) ? v : []) {
    if (typeof s !== "string") continue;
    const parts = s.split("\u001f").map((x) => x.trim());
    if (parts.length < 2 || !/^[A-Za-z0-9_.]{1,200}$/.test(parts[0]) || parts.slice(1).some((x) => !x || x.length > 80)) continue;
    const clean = parts.slice(0, 6).join("\u001f");
    if (!out.includes(clean)) out.push(clean);
    if (out.length >= 100) break;
  }
  return out;
}

/** Whole app screens blocked on the phone with the ✓ picker: "package/ClassName". Shown on the dashboard, removable from either side. */
export function normalizeBlockedComponents(v) {
  const out = [];
  for (const s of Array.isArray(v) ? v : []) {
    if (typeof s !== "string") continue;
    const t = s.trim();
    if (!/^[A-Za-z0-9_.]{1,200}\/[A-Za-z0-9_.$]{1,300}$/.test(t) || out.includes(t)) continue;
    out.push(t);
    if (out.length >= 100) break;
  }
  return out;
}

export function normalizeBlockedParts(v) {
  const str = (x, n) => (typeof x === "string" ? x.trim().slice(0, n) : "");
  const out = [];
  const seen = new Set();
  for (const p of Array.isArray(v) ? v : []) {
    if (!p || typeof p !== "object") continue;
    const pkg = str(p.pkg, 200);
    if (!/^[A-Za-z0-9_.]{1,200}$/.test(pkg)) continue;
    const part = { id: /^[0-9a-f]{6,16}$/.test(p.id || "") ? p.id : Math.random().toString(16).slice(2, 10), pkg, viewId: str(p.viewId, 200), desc: str(p.desc, 200), text: str(p.text, 200), cls: str(p.cls, 200), mode: p.mode === "close" ? "close" : "cover", label: str(p.label, 120) || str(p.desc, 120) || str(p.text, 120) || str(p.viewId, 120) || pkg, at: Number.isFinite(Number(p.at)) ? Number(p.at) : 0 };
    if (!part.viewId && !part.desc && !part.text) continue;
    const key = [part.pkg, part.viewId, part.desc, part.text].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(part);
    if (out.length >= 100) break;
  }
  return out;
}

/**
 * WhatsApp's media servers (photos, videos, voice messages), from network admins' reports (Symantec,
 * Broadcom, Fortinet, Meraki threads). Only these exact names (and what is under them): the wider
 * cdn.whatsapp.net also holds chat.cdn.whatsapp.net, which carries the text itself in some places.
 */
export const WA_MEDIA_HOSTS = ["mmg.whatsapp.net", "mmg-fna.whatsapp.net", "mmx-ds.cdn.whatsapp.net"];
