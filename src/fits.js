// Settings that lean on each other. One place that knows which setting does nothing (or works against another one) while something else is off, so
// the dashboard never shows a switch as on that changes nothing on the phone. Every line here was checked against the phone's own code.
//   misfits(cfg, x): what does not go together right now, for the pages and the health check
//   settle(before, next, x): what has to change along with a change that was just made ("let him ask" while asking is off switches asking on)
//   clashes(before, next): what is refused, because both can't be true and the parent has to choose
import { effectiveYoutubeMode, hasTimeRules } from "./policy.js";

const size = (v) => (Array.isArray(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : v ? 1 : 0);
const bare = (h) => String((h && h.host) || h || "").toLowerCase().replace(/^www\./, "");
const under = (h, x) => h === x || h.endsWith("." + x);
const siteHost = (s) => { try { return bare(s.host || new URL(/^[a-z]+:\/\//i.test(s.url || "") ? s.url : "https://" + s.url).hostname); } catch { return ""; } };
const and = (list) => (list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " and " + list[list.length - 1]);
const few = (list, n = 3) => (list.length > n ? list.slice(0, n).join(", ") + " and " + (list.length - n) + " more" : and(list));

/** Everything that works only through the website filter (the VPN): [its name, how many]. */
function filterUsers(c, now) {
  return [
    ["the filter level", c.browserFilter && c.browserFilter !== "off" ? 1 : 0], ["SafeSearch", size(c.safeSearch)], ["Block ads", size(c.blockAds)], ["blocked words", size(c.blockedWords)],
    ["YouTube Restricted Mode", c.youtubeDns && c.youtubeDns !== "off" ? 1 : 0], ["YouTube only in the apps you allow", c.youtubeOnlyApps && c.youtubeOnlyApps.on ? 1 : 0],
    ["website hours", size(c.siteSchedules)], ["websites blocked inside apps", size(c.appSiteBlocks)], ["the filter at set times", c.filterSchedule && c.filterSchedule.on ? 1 : 0],
    ["internet off", c.internetOffUntil > now ? 1 : 0], ["internet only for chosen apps", size(c.internetOnlyApps)], ["apps without internet", size(c.networkBlocklist)],
    ["internet rules of apps", size(c.appInternet)], ["data limits", size(c.dataLimits)], ["the list of sites visited", size(c.recordSites)], ["WhatsApp text and calls only", size(c.waTextOnly)],
    ["no pictures in Maps", size(c.mapsNoPictures)], ["no pictures in Waze", size(c.wazeNoPictures)], ["Cut the internet if the filter stops", size(c.filterLockdown)], ["Freeze apps if the filter stops", size(c.freezeOnVpnDrop)],
    ["websites you blocked", size(c.dnsBlocklist)],
  ];
}
/** What was set up for asking. */
const askers = (c, now) => [
  ...(c.appHours || []).filter((g) => g.ask).map((g) => g.name),
  ...Object.values(c.appPauses || {}).filter((p) => p.ask && p.until > now).map(() => "a paused app"),
  ...(c.abeAutoApprove ? ["Abe approves safe pages"] : []),
];
const menuCodes = (c) => !!(c.userMenu && c.userMenu.codes === true);
const allowedSites = (c) => [...(c.dnsAllowlist || []).map(bare), ...Object.values(c.sites || {}).filter((s) => s && s.type === "domain").map(siteHost)].filter(Boolean);

/**
 * x: {master, unlock: is there such a code; apps: [{p, l}]; applied: buildAgentPolicy's answer; now}.
 * Answers [{id, at: [[group, tab], ...], what, why, fix: {label, patch} | null, soft}]. soft: said on its own page and in the health check, but not
 * on the home page (somebody may well want it like that).
 */
export function misfits(c, x = {}) {
  const out = [], now = x.now || Date.now(), r = c.restrictions || {};
  const name = (p) => ((x.apps || []).find((a) => a.p === p) || {}).l || ((c.apps || {})[p] || {}).label || p;
  const add = (id, at, what, why, label, patch, soft) => out.push({ id, at, what, why, fix: patch ? { label, patch } : null, ...(soft ? { soft: true } : {}) });

  if (x.master && !c.phoneDashboard) add("parent-tab", [["security", "extra"]], "The administrator code opens nothing on the phone.",
    "The Parent tab is off there, and that is where it is typed.", "Show the Parent tab", { phoneDashboard: true }, true);
  if (x.unlock && !menuCodes(c)) add("codes", [["security", "admincode"], ["device", "usermenu"]], "The user code can’t be typed anywhere.",
    "The “I have a code” buttons are off on the phone.", "Show the code buttons", { userMenu: { codes: true } }, true);

  const asking = [...new Set(askers(c, now))];
  if (c.blockAppeal === false && asking.length) add("ask", [["apps", "blocking"], ["time", "limits"], ["browser", "main"]], "They can’t ask, but asking is set up for " + few(asking) + ".",
    "“They can ask you to open things” is off, so there is no Ask button.", "Let them ask", { blockAppeal: true });

  if (c.networkFilterOff) {
    const users = filterUsers(c, now).filter((u) => u[1]).map((u) => u[0]), stays = size(c.dnsBlocklist) || c.waTextOnly;
    if (stays) add("vpn", [["browser", "advanced"], ["browser", "main"], ["browser", "sites"]], "The website filter is switched off, but it keeps running.", "You blocked " + (size(c.dnsBlocklist) ? "websites one by one" : "pictures in WhatsApp") + ", and that needs it.", "Switch the filter on", { networkFilterOff: false });
    else if (users.length) add("vpn", [["browser", "advanced"], ["browser", "main"], ["browser", "words"], ["internet", "appnet"]], "The website filter is off, so " + (users.length > 1 ? "these do" : "this does") + " nothing: " + few(users, 4) + ".", "All of it runs in the filter.", "Switch the filter on", { networkFilterOff: false });
  }
  if (c.filterFast && c.filterLockdown) add("fast", [["internet", "appnet"]], "Faster internet does nothing.", "“Cut the internet if the filter stops” needs the full filter.", "Switch Faster internet off", { filterFast: false });
  else if (c.filterFast && !c.networkFilterOff) {
    const cut = [...Object.keys(c.networkBlocklist || {}), ...Object.keys(c.appInternet || {})].map(name);
    if (c.internetOnlyApps || cut.length) add("fast-waits", [["internet", "appnet"]], "Faster internet is waiting.", (c.internetOnlyApps ? "“Internet only for chosen apps”" : "The internet rule of " + few(cut)) + " needs the full filter.", "", null, true);
  }
  if (c.neverSilent && r.unmuteDeviceDisabled) add("silent", [["device", "screen"], ["security", "restrictions"]], "“Never silent” and “Keep the ringer forced silent” are both on.", "The phone can’t do both. Silent wins.", "Let it ring", { restrictions: { unmuteDeviceDisabled: false } });

  if (c.restrictBrowsing && !c.browserAddonEnabled) add("no-browser", [["browser", "advanced"], ["apps", "addons"]], "There is no browser on this phone.", "“Make this the only browser” closes all the others, and our own is switched off.", "Switch ours on", { browserAddonEnabled: true });
  if (c.restrictBrowsing && c.webBrowser) add("web-browser", [["browser", "advanced"], ["apps", "addons"]], "The LockGuard Browser stays hidden.", "“Make this the only browser” closes every browser except the small one inside LockGuard.", "Allow other browsers", { restrictBrowsing: false });

  const numbers = size(c.callNumbers), inList = c.callsIn === "list", outList = c.callsOut === "list";
  if (!numbers && (inList || outList)) add("no-numbers", [["calls", "rules"]], (inList && outList ? "Nobody can call, and no one can be called" : inList ? "Nobody can call this phone" : "This phone can’t call anyone") + ".", "It is set to “Only the numbers below”, and there are none. Add a number, or change it.", "Anyone", { ...(inList ? { callsIn: "all" } : {}), ...(outList ? { callsOut: "all" } : {}) });
  if (numbers && (c.callsIn || "all") === "all" && (c.callsOut || "all") === "all" && !c.syncContacts && !r.outgoingCallsDisabled) add("numbers", [["calls", "rules"]], "The allowed numbers do nothing.", "Anyone can call and be called. Choose “Only the numbers below” to use them.", "", null, true);
  if (r.outgoingCallsDisabled && (numbers || (c.callsOut || "all") !== "all")) add("calls-off", [["calls", "rules"], ["security", "restrictions"]], "No number can be called, not even the allowed ones.", "“Block making calls” is on under Restrictions.", "Use the list instead", { restrictions: { outgoingCallsDisabled: false }, ...((c.callsOut || "all") === "all" ? { callsOut: "list" } : {}) });
  if (c.syncContacts && !numbers) add("sync", [["calls", "contacts"]], "There are no allowed numbers to put into the contacts.", "Add them under Who can call.", "", null, true);
  if (r.smsDisabled && (c.textLog || c.strictComms)) add("sms", [["calls", "texts"], ["security", "restrictions"]], "The texts log stays empty.", "Texts are blocked on this phone under Restrictions.", "Allow texts", { restrictions: { smsDisabled: false } }, true);

  if (c.messageAlerts && !size(c.messageGroups) && !size(c.messageWords)) add("alerts", [["safety", "msgalerts"]], "Message alerts watch for nothing.", "No kind of word is chosen, and there are no words of your own.", "", null);
  if (!c.messageAlerts && size(c.messageWords)) add("words", [["safety", "msgalerts"]], "Your alert words do nothing.", "Message alerts are off.", "Switch alerts on", { messageAlerts: true }, true);
  if (c.internetOnlyApps && !size(c.internetApps)) add("net-only", [["internet", "appnet"]], "No app has internet.", "“Only chosen apps can use the internet” is on, and none is chosen.", "Switch it off", { internetOnlyApps: false });

  const groups = c.blockAppGroups || [], looked = [c.blockVideos && "Block videos", c.blockImageSearch && "Block image search", c.pictureGuard && c.pictureGuard !== "off" && "the picture check"].filter(Boolean);
  if (looked.length && !c.tlsInspection && !c.restrictBrowsing && !groups.includes("browsers")) add("inspect", [["browser", "pictures"], ["browser", "main"], ["browser", "advanced"]], few(looked).replace(/^./, (s) => s.toUpperCase()) + " works only in our own browser.", "For Chrome and the others the phone has to look inside pages, and Inspection is off.", "Switch Inspection on", { tlsInspectionOff: false, tlsInspection: true });
  if (!c.pageLookOff && !c.networkFilterOff && (c.adultListOff || (c.browserFilter === "custom" && !(c.filterKinds || []).includes("adult")))) add("look", [["browser", "main"]], "“Check unknown websites” does nothing.", "It only closes adult sites, and those are open on this phone.", "", null, true);

  const shutSites = (c.dnsBlocklist || []).map(bare), open = allowedSites(c), both = shutSites.filter((h) => open.some((o) => under(h, o)));
  if (both.length) add("both", [["browser", "sites"], ["internet", "dns"]], few(both) + (both.length === 1 ? " is" : " are") + " blocked and allowed.", "Allowed wins, so " + (both.length === 1 ? "it opens" : "they open") + ".", "Block " + (both.length === 1 ? "it" : "them"),
    { dnsAllowlist: (c.dnsAllowlist || []).filter((o) => !both.some((h) => under(h, bare(o)))), sites: Object.fromEntries(Object.entries(c.sites || {}).filter(([, s]) => s && s.type === "domain" && both.some((h) => under(h, siteHost(s)))).map(([k]) => [k, null])) });
  const dead = (c.siteApps || []).filter((a) => shutSites.some((h) => under(siteHost(a), h)) && !open.some((o) => under(siteHost(a), o)));
  if (dead.length) add("icon", [["apps", "get"], ["browser", "sites"]], "The icon" + (dead.length === 1 ? "" : "s") + " for " + few(dead.map((a) => a.name)) + " open" + (dead.length === 1 ? "s" : "") + " a blocked website.", "You blocked the site, and its icon is still on the phone.", dead.length === 1 ? "Take the icon off" : "Take the icons off", { siteApps: c.siteApps.filter((a) => !dead.includes(a)) });
  if (c.youtubeAddon && effectiveYoutubeMode(c) === "blocked") add("yt-icon", [["youtube", "yt"]], "Our YouTube icon plays nothing.", "YouTube is blocked on this phone.", "Take the icon off", { youtubeAddon: false }, true);

  const up = c.appUpdates || {}, two = (c.selfUpdateApps || []).filter((p) => (up.never || []).includes(p));
  if (two.length) add("updates", [["apps", "updates"]], few(two.map(name)) + ": “Never update” and “May update itself” are both on.", "It can still update itself.", "Never update", { selfUpdateApps: c.selfUpdateApps.filter((p) => !two.includes(p)) });

  // Hours and minutes for an app that is closed all the time. (Closed for a while, or waiting for an OK, is not that.)
  const A = x.applied;
  if (A) {
    const pause = c.appPauses || {}, always = new Set([...(A.hide || []), ...(A.crashApps || [])].filter((p) => !(A.pending || []).includes(p) && !(pause[p] && pause[p].until > now)));
    const timed = [...new Set([...Object.keys((c.screenTime || {}).appLimits || {}), ...(c.appHours || []).flatMap((g) => g.apps || [])])].filter((p) => always.has(p));
    if (timed.length) add("timed", [["time", "limits"]], few(timed.map(name)) + (timed.length === 1 ? " is" : " are") + " closed all the time.", "So the hours or minutes you set for " + (timed.length === 1 ? "it" : "them") + " change nothing.", "", null, true);
  }
  if (size(c.chores) && !hasTimeRules(c)) add("chores", [["time", "main"], ["time", "limits"]], "Chores give extra time, but there is no time limit.", "Set a daily limit or hours, and the extra minutes count.", "", null, true);
  return out;
}

/** Restrictions the phone keeps on by itself, whatever their own switch says: {name: why}. */
export function forcedRestrictions(c) {
  return {
    ...(c.tlsInspection ? { configCredentialsDisabled: "On because of Inspection: without it the certificate could be taken off." } : {}),
    ...(hasTimeRules(c) ? { dateTimeDisabled: "On because there are time limits or hours: moving the clock would undo them." } : {}),
  };
}

/** {patch, also}: what goes along with this change, and one short line for each. The newest choice wins. */
export function settle(before, next, x = {}) {
  const now = x.now || Date.now(), patch = {}, also = [], b = before || {}, n = next, rb = b.restrictions || {}, rn = n.restrictions || {};
  const fresh = (k) => !!n[k] && !b[k], rest = (k, v) => { patch.restrictions = { ...patch.restrictions, [k]: v }; };
  if (n.blockAppeal === false && b.blockAppeal === false && askers(n, now).length > askers(b, now).length) { patch.blockAppeal = true; also.push("Asking was off, so I switched it on."); }
  if (n.networkFilterOff && b.networkFilterOff) {
    const had = filterUsers(b, now), add = filterUsers(n, now).find((u, i) => u[1] > had[i][1]);
    if (add) { patch.networkFilterOff = false; also.push("The website filter was off, and this needs it: it is on again."); }
  }
  if (n.neverSilent && rn.unmuteDeviceDisabled) {
    if (!rb.unmuteDeviceDisabled && !fresh("neverSilent")) { patch.neverSilent = false; also.push("“Never silent” is off now."); }
    else if (fresh("neverSilent")) { rest("unmuteDeviceDisabled", false); also.push("“Keep the ringer forced silent” is off now."); }
  }
  if (!n.textLog && !n.strictComms && ((fresh("textStrangers") || fresh("textContent")))) { patch.textLog = true; also.push("The texts log is on too: this needs it."); }
  if (fresh("filterLockdown") && n.filterFast) { patch.filterFast = false; also.push("Faster internet is off now: the two can’t both work."); }
  if (fresh("restrictBrowsing") && !n.browserAddonEnabled) { patch.browserAddonEnabled = true; also.push("Our own Browser is on too, or there would be none."); }
  if (fresh("restrictBrowsing") && n.webBrowser) { patch.webBrowser = false; also.push("The LockGuard Browser is off: only the one inside LockGuard stays."); }
  else if (fresh("webBrowser") && n.restrictBrowsing) { patch.restrictBrowsing = false; also.push("“Make this the only browser” is off now, or this one would be hidden."); }
  { // never update <-> may update itself
    const nv = (n.appUpdates || {}).never || [], bv = (b.appUpdates || {}).never || [], ns = n.selfUpdateApps || [], bs = b.selfUpdateApps || [];
    const two = ns.filter((p) => nv.includes(p)), self = two.filter((p) => !bs.includes(p)), never = two.filter((p) => !self.includes(p) && !bv.includes(p));
    if (self.length) { patch.appUpdates = { never: nv.filter((p) => !self.includes(p)) }; also.push("It is off the “Never update” list."); }
    if (never.length) { patch.selfUpdateApps = ns.filter((p) => !never.includes(p)); also.push("It may not update itself any more."); }
  }
  { // one website blocked and allowed
    const nb = (n.dnsBlocklist || []).map(bare), bb = (b.dnsBlocklist || []).map(bare), na = allowedSites(n), ba = allowedSites(b);
    const shut = nb.filter((h) => !bb.includes(h) && na.includes(h)), open = na.filter((h) => !ba.includes(h) && nb.includes(h) && !shut.includes(h));
    if (shut.length) {
      patch.dnsAllowlist = (n.dnsAllowlist || []).filter((h) => !shut.includes(bare(h)));
      const gone = Object.entries(n.sites || {}).filter(([, s]) => s && s.type === "domain" && shut.includes(siteHost(s))).map(([k]) => [k, null]);
      if (gone.length) patch.sites = Object.fromEntries(gone);
      also.push(few(shut) + (shut.length === 1 ? " is" : " are") + " off the allowed list.");
    }
    if (open.length) { patch.dnsBlocklist = (n.dnsBlocklist || []).filter((h) => !open.includes(bare(h))); also.push(few(open) + (open.length === 1 ? " is" : " are") + " not blocked any more."); }
  }
  return { patch, also };
}

/** Both can't be true, and neither is clearly what was meant: not saved, the parent chooses. */
export function clashes(before, next) {
  const out = [];
  if (next.filterFast && !before.filterFast && next.filterLockdown && before.filterLockdown) out.push({ id: "fast", text: "Faster internet would do nothing: “Cut the internet if the filter stops” (Alerts and health) needs the full filter." });
  return out;
}
