// Search that finds what you mean, not only what you typed exactly: used by every search box on the dashboard
// (and, as Fuzzy.java, in the phone app). A word matches another when it is the same word, another form of it
// (block / blocked / blocking), the start of it (still typing), has a typo or two in it, or means the same thing
// here (porn -> adult, wifi -> network, kid -> child). The functions below are also sent to the browser as they
// are (FUZZY_JS), so they use nothing outside themselves except SYNONYM_GROUPS.

/** Words that mean the same thing in this app. Kept in step with android/.../Fuzzy.java (a test checks). */
export const SYNONYM_GROUPS = [
  ["porn", "adult", "nsfw", "explicit", "sex", "sexual", "nudity", "nude", "naked", "xxx", "inappropriate", "skin"],
  ["wifi", "wireless", "network", "hotspot", "router"],
  ["internet", "online", "data", "connection", "web", "offline"],
  ["kid", "kids", "child", "children", "young", "son", "daughter", "teen", "teenager", "boy", "girl"],
  ["lock", "pin", "password", "passcode", "code", "unlock"],
  ["block", "close", "ban", "stop", "forbid", "deny", "hide", "restrict", "disallow", "prevent"],
  ["allow", "permit", "unblock", "approve", "whitelist", "let", "enable", "accept"],
  ["time", "limit", "hours", "minutes", "daily", "usage", "screentime"],
  ["bedtime", "night", "sleep", "curfew", "schedule", "school", "break", "lunch", "shabbos", "sabbath"],
  ["app", "application", "program", "software"],
  ["site", "website", "page", "url", "domain", "link", "web"],
  ["browser", "chrome", "jelly", "firefox", "samsung"],
  ["youtube", "yt", "video", "shorts", "channel"],
  ["music", "song", "artist", "album", "playlist"],
  ["call", "phone", "dial", "dialer", "contact", "ring"],
  ["text", "sms", "message", "chat", "whatsapp", "mms"],
  ["location", "gps", "where", "map", "track", "tracking", "locate"],
  ["screenshot", "picture", "photo", "image", "snapshot", "watch", "live", "spy", "monitor"],
  ["remote", "control", "takeover", "tap", "mirror", "teamviewer"],
  ["update", "upgrade", "version", "build", "latest", "new"],
  ["delete", "remove", "uninstall", "erase", "clear", "trash"],
  ["install", "download", "apk", "sideload", "upload", "installer", "setup"],
  ["pause", "suspend", "disable", "turnoff", "off", "temporarily"],
  ["setting", "menu", "option", "preference", "config", "configuration"],
  ["ad", "advert", "advertising", "advertisement", "popup", "banner", "sponsored"],
  ["filter", "filtering", "safe", "safesearch", "protection", "guard", "clean"],
  ["vpn", "dns", "proxy", "inspection", "certificate", "https", "ssl"],
  ["battery", "power", "charge", "charging"],
  ["reset", "factory", "wipe", "restore"],
  ["usb", "debugging", "developer", "adb", "cable"],
  ["account", "google", "login", "signin", "email", "gmail"],
  ["game", "gaming", "play"],
  ["social", "instagram", "tiktok", "facebook", "snapchat", "twitter", "reddit", "reels"],
  ["permission", "access", "grant", "right", "privilege"],
  ["notification", "alert", "notify", "warning", "alarm", "push"],
  ["restriction", "rule", "policy", "setting"],
  ["owner", "client", "customer", "parent", "user", "family", "person"],
  ["store", "playstore", "market", "shop", "shopping"],
  ["camera", "photo", "selfie"],
  ["word", "keyword", "swear", "curse", "bad", "language", "profanity"],
  ["home", "launcher", "kiosk", "homescreen"],
  ["admin", "administrator", "master", "recovery", "manager"],
  ["computer", "pc", "windows", "laptop", "desktop"],
  ["device", "phone", "tablet", "mobile"],
  ["crash", "broken", "stopping", "stopped", "freeze", "fake", "glitch", "fail", "kill", "forcestop"],
  ["focus", "school", "homework", "routine", "downtime", "study"],
  ["strict", "strictness", "sensitivity", "sensitive", "level", "strength", "aggressive"],
  ["shared", "together", "combined", "total", "bundle", "group"],
  ["weekday", "weekend", "sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "day"],
];

/** Lower case, no accents, no apostrophes or hyphens ("Wi-Fi" -> "wifi", "phone's" -> "phones"), then words. */
export function fuzzyWords(s) {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’\-]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** The plain form of a word: settings -> sett, blocked -> block, blocking -> block, sites -> site, stories -> story. */
export function fuzzyStem(w) {
  if (w.length > 4 && w.endsWith("ies")) w = w.slice(0, -3) + "y";
  else if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  return w;
}

/** Typos between two words (letters swapped, missing, extra or wrong), stopping early above max. */
export function fuzzyTypos(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

/** How well one typed word matches one word of the text: 1 = the same, 0 = not at all. */
export function fuzzyWordScore(q, t, syn) {
  if (q === t) return 1;
  const qs = fuzzyStem(q), ts = fuzzyStem(t);
  if (qs === ts) return 0.95;
  if (t.startsWith(q)) return q.length >= 2 ? 0.9 : 0.6; // still typing
  let best = 0;
  if (q.length >= 3 && t.includes(q)) best = 0.75;
  // Short words get no typos ("app" is not "apk"), except one letter left out of a three-letter word ("tme" -> "time").
  const allowed = q.length <= 2 ? 0 : q.length === 3 ? (t.length === 4 && t[0] === q[0] ? 1 : 0) : q.length <= 6 ? 1 : 2;
  if (allowed && best < 0.7) {
    if (fuzzyTypos(q, t, allowed) <= allowed) best = 0.7;
    else if (q.length >= 4 && t.length > q.length && fuzzyTypos(q, t.slice(0, q.length), 1) <= 1) best = Math.max(best, 0.62); // typing, with a typo
  }
  if (best < 0.8 && syn) {
    const group = syn.get(qs);
    if (group && (group.has(ts) || group.has(t))) best = 0.8;
  }
  return best;
}

const FUZZY_STOP = new Set(["the", "a", "an", "to", "of", "on", "in", "for", "and", "or", "my", "i", "how", "do", "can", "is", "it", "me", "with", "from", "at", "by", "be", "this", "that", "where", "what", "want"]);

/** word (plain form) -> every word that means the same, for fuzzyWordScore. */
export function fuzzySynonyms(groups) {
  const m = new Map();
  for (const g of groups) {
    const set = new Set();
    for (const w of g) for (const x of fuzzyWords(w)) { set.add(x); set.add(fuzzyStem(x)); }
    for (const x of set) {
      const cur = m.get(x);
      if (cur) for (const y of set) cur.add(y);
      else m.set(x, new Set(set));
    }
  }
  return m;
}

/**
 * How well a search matches a text, 0..1 (0 = leave it out). Every typed word has to find a match in the text,
 * except that one word in three may miss once three or more are typed. Little words ("the", "how") are skipped.
 */
export function fuzzyScore(query, text, syn) {
  let qw = fuzzyWords(query);
  const kept = qw.filter((w) => !FUZZY_STOP.has(w));
  if (kept.length) qw = kept;
  if (!qw.length) return 0;
  const tw = fuzzyWords(text);
  if (!tw.length) return 0;
  let sum = 0, missed = 0;
  for (const q of qw) {
    let best = 0;
    for (const t of tw) {
      const s = fuzzyWordScore(q, t, syn);
      if (s > best) best = s;
      if (best === 1) break;
    }
    // A misspelt word ("pasword") is first put right to the nearest word this app knows, so the words that mean
    // the same as that one (pin, lock, code) count too.
    if (best < 0.9 && syn && q.length >= 4 && !syn.has(fuzzyStem(q))) {
      const keys = syn.__keys || (syn.__keys = Array.from(syn.keys()).sort()); // sorted: the phone app picks the same word
      const allowed = q.length <= 6 ? 1 : 2;
      let fixed = null;
      for (const k of keys) if (Math.abs(k.length - q.length) <= allowed && fuzzyTypos(q, k, allowed) <= allowed) { fixed = k; break; }
      if (fixed) for (const t of tw) best = Math.max(best, 0.9 * fuzzyWordScore(fixed, t, syn));
    }
    if (best < 0.6) missed++;
    else sum += best;
  }
  if (missed > Math.floor(qw.length / 3)) return 0;
  const score = sum / qw.length;
  // The whole phrase as typed, in the text: on top.
  const flat = tw.join(" ");
  return flat.includes(qw.join(" ")) ? Math.min(1, score + 0.1) : score;
}

/** The browser's copy (inside the dashboard page). */
export const FUZZY_JS = [
  "const SYNONYM_GROUPS=" + JSON.stringify(SYNONYM_GROUPS) + ";",
  "const FUZZY_STOP=new Set(" + JSON.stringify([...FUZZY_STOP]) + ");",
  fuzzyWords.toString(),
  fuzzyStem.toString(),
  fuzzyTypos.toString(),
  fuzzyWordScore.toString(),
  fuzzySynonyms.toString(),
  fuzzyScore.toString(),
  "const FUZZY_SYN=fuzzySynonyms(SYNONYM_GROUPS);",
  "/** Does a search match this text well enough to show it? (every search box) */",
  "function fuzzyHit(q,text){return !String(q||'').trim()||fuzzyScore(q,text,FUZZY_SYN)>=0.6}",
].join("\n");
