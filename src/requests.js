/**
 * Requests from the phones (a website, an app, more time): how long they wait for an answer. One that nobody answered goes away after a day, or
 * sooner when what it was about is over by then: more time for today at midnight, an app that was closed for school once school is out. The
 * phone knows why something is closed, so it sends that moment along (until). For a phone that does not send it yet, "more time" ends at
 * midnight by the phone's own clock and everything else after a day. The child can always ask again.
 */
const DAY = 24 * 3600 * 1000;

/** The first midnight after this moment by the phone's own clock (tz = its offset from UTC in minutes). */
export function midnightAfter(at, tz) {
  const off = Number(tz) * 60000;
  return (Math.floor((at + off) / DAY) + 1) * DAY - off;
}

/** When a request goes away by itself (ms). */
export function requestEnds(r, tz) {
  if (!r.at) return Infinity;
  const day = r.at + DAY;
  if (Number.isFinite(r.until) && r.until > 0) return Math.min(day, r.until);
  return r.kind === "time" && tz !== null && Number.isFinite(Number(tz)) ? Math.min(day, midnightAfter(r.at, tz)) : day;
}

/** The ones that still wait for an answer. */
export function freshRequests(list, now = Date.now(), tz = null) {
  return (Array.isArray(list) ? list : []).filter((r) => r && now < requestEnds(r, tz));
}

/** What the phone sent as the end of a new request: {until} to keep with it, {} for a plain day, or null when it is already over (it was offline). */
export function askedUntil(r, now) {
  const u = Math.floor(Number(r && r.until));
  if (!Number.isFinite(u) || u <= 0) return {};
  if (u <= now) return null;
  return u < now + DAY - 60000 ? { until: u } : {};
}
