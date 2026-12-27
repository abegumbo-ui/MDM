/**
 * One daily limit for several phones ("two hours on the phone and the tablet together"). The phones count their own minutes and know nothing of each
 * other; this server knows them all, so at each check-in a phone gets what the others have left of the day. Only today's number is lowered: a phone
 * that is offline tomorrow starts the day with the whole limit again.
 * A share: {id, owner, phones: [device id], minutes, days: [7 numbers or null] or null}. A phone is in one share at most.
 */
import { normalizeDayMinutes } from "./policy.js";

const STEP = 5; // the others' minutes in steps, so the phone's settings do not change at every check-in

export function normalizeShares(list, owner, maySee) {
  const taken = new Set(), out = [];
  for (const s of (Array.isArray(list) ? list : []).slice(0, 20)) {
    const phones = [...new Set(Array.isArray(s && s.phones) ? s.phones.map(String) : [])].filter((p) => /^[0-9a-f]{4,64}$/.test(p) && !taken.has(p) && maySee(p)).slice(0, 10);
    const minutes = Math.round(Number(s && s.minutes));
    if (phones.length < 2 || !(minutes >= 1 && minutes <= 1440)) continue;
    phones.forEach((p) => taken.add(p));
    out.push({ id: /^[0-9a-f]{6,16}$/.test(s.id || "") ? s.id : [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, "0")).join(""), owner, phones, minutes, days: normalizeDayMinutes(s.days) });
  }
  return out;
}

/** The share's limit on a day of the week (0 = Sunday); 0 = none that day. */
export const shareLimit = (s, dow) => (s.days && s.days[dow] !== null && s.days[dow] !== undefined ? s.days[dow] : s.minutes);

/** The phone's own limit on a day of the week, as the phone works it out; 0 = none. */
function ownLimit(st, dow) {
  const day = st.dayLimits && st.dayLimits[dow];
  if (Number.isInteger(day)) return day;
  return st.weekendLimit > 0 && (st.weekendDays || []).includes(dow) ? st.weekendLimit : st.dailyLimit || 0;
}

/** The phone's screen-time settings with the share in them. others: minutes the other phones used today; dow: today, by the phone's own clock. */
export function withShare(st, share, others, dow) {
  const own = st || {};
  const dayLimits = [0, 1, 2, 3, 4, 5, 6].map((d) => {
    const mine = ownLimit(own, d), all = shareLimit(share, d);
    if (!all) return mine;
    const left = d !== dow ? all : others >= all ? 1 : Math.max(1, all - Math.floor(others / STEP) * STEP);
    return mine ? Math.min(mine, left) : left;
  });
  return { ...own, dayLimits };
}
