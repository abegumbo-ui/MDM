// "Tried to get around it": out of everything a phone notes, only what somebody did against LockGuard itself, in plain words.
// Opening a closed app is not one (that is an ordinary day), and neither is anything Android or an update can do by itself.
const RULES = [
  [/^Someone opened LockGuard's accessibility page/, "Opened the page where LockGuard's accessibility can be switched off"],
  [/^Someone switched the accessibility service off/, "LockGuard's accessibility was switched off. It is back on"],
  [/^Someone switched LockGuard's usage access off/, "Usage access was switched off. It is back on"],
  [/^A protected Settings page opened \((.*)\)/, (m) => "Opened a protected Settings page: " + m[1]],
  [/^Tried to reset all app preferences/, "Tried to reset all app settings"],
  [/^Code entry locked/, "5 wrong codes in a row"],
  [/^(Master code locked|User code: too many)/, "Too many wrong codes in a row"],
  [/^Automatic date and time was off/, "The automatic clock was switched off. It is back on"],
  [/^The time zone was changed by hand/, "The time zone was changed by hand"],
  [/^SIM card (removed|changed)/, (m) => "The SIM card was " + (m[1] === "removed" ? "taken out" : "swapped")],
  [/^The phone's location is made up/, "An app is giving the phone a made-up location"],
];

/** The plain words for one event {k, m, at}, or "" when it is not an attempt. */
export function attemptOf(e) {
  const text = String((e && e.m) || "");
  for (const [re, say] of RULES) {
    const m = re.exec(text);
    if (m) return (typeof say === "function" ? say(m) : say).slice(0, 160);
  }
  return "";
}

const SAME_MS = 10 * 60000; // the same thing again within 10 minutes is one line with a count

/** Adds what is in these events to the phone's list [{at, m, n}], oldest first. Returns the same list when there was nothing. */
export function addAttempts(list, events, max = 200) {
  let out = Array.isArray(list) ? list : [];
  for (const e of Array.isArray(events) ? events : []) {
    const m = attemptOf(e);
    if (!m) continue;
    const at = Number(e.at) || Date.now(), i = out.findLastIndex((x) => x.m === m);
    if (i >= 0 && Math.abs(at - out[i].at) < SAME_MS) out = out.map((x, k) => (k === i ? { ...x, at: Math.max(at, x.at), n: (x.n || 1) + 1 } : x));
    else out = [...out, { at, m, n: 1 }];
  }
  return out.slice(-max);
}

export const attemptsSince = (list, since) => (Array.isArray(list) ? list : []).filter((x) => x.at >= since).reduce((n, x) => n + (x.n || 1), 0);
