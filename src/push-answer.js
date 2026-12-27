/**
 * "Allow" and "Say no" on a notification: the answer to one request without opening the dashboard. The notification carries a secret made for that one
 * request. The answer goes the same way as a press on the dashboard (same checks, same history); it is good for that request alone, for a day.
 */
import { freshRequests } from "./requests.js";

const DAY = 24 * 3600 * 1000;
const words = (m) => (m >= 1440 && m % 1440 === 0 ? m / 1440 + (m === 1440 ? " day" : " days") : m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : "") : m + " min");
const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch { return ""; } };

/** What the first button of a request does, or null when it takes a choice (then the notification only opens the Requests page). */
export function quickAnswer(kind, r) {
  const m = r.minutes || 0;
  if (kind === "site") {
    const host = hostOf(r.url);
    if (!host || /(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com)$/.test(host)) return null; // a video or a channel: looked at first
    return { yes: m ? "Allow " + words(m) : "Allow", host, minutes: m, done: host + " is allowed" + (m ? " for " + words(m) : "") + "." };
  }
  if (r.kind === "time") return { yes: "Give " + words(m || 15), command: "addTime", minutes: m || 15, done: "They get " + words(m || 15) + " more." };
  if (r.kind === "store" && !r.pkg) return { yes: "Open " + words(m || 60), command: "openStore", minutes: m || 60, done: "The Play Store opens for " + words(m || 60) + "." };
  if (r.kind === "app" && r.pkg && !/youtube/i.test(r.pkg)) return { yes: m ? "Allow " + words(m) : "Allow", app: true, minutes: m, done: (r.label || r.pkg) + " is allowed" + (m ? " for " + words(m) : "") + "." };
  return null;
}

/** For the alert about exactly one request: what the notification needs for its buttons, or null. */
export function askOf(devId, kind, r) {
  const q = quickAnswer(kind, r);
  return q ? { dev: devId, kind, key: kind === "site" ? r.url : r.key, yes: q.yes } : null;
}

/** Whose notifications these are, as a signed-in person; null when they may not answer (a login that only looks, or one that was removed). */
export async function pushPerson(env, sub) {
  if (!sub) return null;
  if (!sub.login) return sub.who === "Administrator" ? { role: "admin" } : null;
  const hp = await env.STATE.get("helper:" + sub.login, "json");
  return hp && hp.owner === "admin" && !hp.viewOnly ? { role: "admin", helper: hp.id, helperName: hp.name, viewOnly: false } : null;
}

const same = (a, b) => { if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length || !a) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };

/** b: {endpoint, id, token, answer}. api(method, path, body, person): the dashboard's own door. Gives {status, said}. */
export async function answerPush(env, b, subs, api, now = Date.now()) {
  const no = (status, said) => ({ status, said });
  const person = await pushPerson(env, (subs || []).find((x) => b && x.endpoint === b.endpoint));
  const item = person && ((await env.STATE.get("pushlog", "json")) || []).find((x) => x.id === b.id);
  if (!item || !item.ask || !same(item.ask.token, b.token) || now - item.at > DAY || !["yes", "no"].includes(b.answer)) return no(403, "This can only be answered on the dashboard.");
  const { dev, kind, key } = item.ask, d = await env.STATE.get("device:" + dev, "json");
  const list = d && freshRequests(kind === "site" ? d.siteRequests : d.appRequests, now, d.info && d.info.tz);
  const r = list && list.find((x) => (kind === "site" ? x.url : x.key) === key);
  if (!r) return no(410, "This was already answered, or it is too old.");
  const base = "/api/devices/" + dev, yes = b.answer === "yes", q = quickAnswer(kind, r);
  if (yes) {
    if (!q) return no(409, "Open the dashboard to answer this one.");
    let res;
    if (q.command) res = await api("POST", base + "/command", { type: q.command, args: { minutes: q.minutes } }, person);
    else {
      const until = q.minutes ? { until: now + q.minutes * 60000 } : {}, c = d.config || {};
      const over = (old, entry) => ({ ...Object.fromEntries(Object.keys(old || {}).map((k) => [k, null])), ...entry }); // in place of what was there
      const patch = q.app
        ? { apps: { [r.pkg]: over((c.apps || {})[r.pkg], { mode: "allow", label: r.label || r.pkg, ...until }) } }
        : { sites: { ["domain:" + q.host]: over((c.sites || {})["domain:" + q.host], { type: "domain", url: q.host, label: q.host, blockImages: false, installable: true, ...until }) } };
      res = await api("PUT", base + "/config", { __mergePatch: patch }, person);
    }
    if (!res.ok) return no(res.status, (await res.json().catch(() => ({}))).error || "That did not work. Open the dashboard to answer.");
  }
  const gone = await api("DELETE", base + (kind === "site" ? "/site-requests?url=" : "/app-requests?key=") + encodeURIComponent(key) + "&answer=" + b.answer + (yes && q.command ? "&minutes=" + q.minutes : ""), null, person);
  return gone.ok ? no(200, yes ? q.done : "You said no.") : no(gone.status, "That did not work. Open the dashboard to answer.");
}
