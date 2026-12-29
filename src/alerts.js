import { freshRequests } from "./requests.js";
import { attemptsSince } from "./attempts.js";
// Alerts: the dashboard can send you a message (to a phone notification service such as ntfy, or a
// Discord / Slack / Teams-style webhook) when something needs attention. It never emails or texts
// anyone itself, and nothing is sent until an admin pastes a webhook address into Settings.

export const DEFAULT_ALERTS = {
  url: "",
  offline: true, // a phone has not checked in for a while
  offlineHours: 3,
  battery: true, // a phone's battery is very low
  batteryPct: 15,
  requests: true, // the phone asked for a site or sent you a message
  tamper: true, // the Agent noticed something security related on the phone
  places: true, // a phone arrived at or left a saved place (location history)
  weekly: true, // a summary of every phone, Sunday evenings
  daily: false, // a short summary of today, every evening at 8 (the phones' own time)
  apps: true, // a new app was installed on a phone
  quiet: false, // quiet hours: alerts wait until they are over (a call for help never waits)
  quietFrom: "22:00",
  quietTo: "07:00",
  quietTz: "", // the time zone of whoever set them, e.g. America/New_York
  messages: true, // worrying words in a child's chats (only phones with "Message alerts" on)
};

export const ALERTS_KEY = "alerts";

export async function getAlerts(env) {
  const stored = (await env.STATE.get(ALERTS_KEY, "json")) || {};
  return { ...DEFAULT_ALERTS, ...stored };
}

/** Only https addresses, nothing with a login baked in, nothing absurdly long. */
export function validWebhook(url) {
  if (typeof url !== "string" || url.length > 500) return false;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && !u.username && !u.password && u.hostname.includes(".");
  } catch {
    return false;
  }
}

/** What the settings page may see: the address itself can contain a secret token, so only a hint. */
export function publicAlerts(a) {
  let hint = "";
  if (a.url) {
    try {
      const u = new URL(a.url);
      hint = `${u.hostname}/…${u.pathname.slice(-4)}`;
    } catch {
      hint = "set";
    }
  }
  const { url, push, ...rest } = a;
  return { ...rest, urlSet: !!a.url, urlHint: hint, pushCount: (push || []).length };
}

/** Merges an admin's edit into the stored alerts. An absent `url` keeps the old one; "" clears it. */
export function mergeAlerts(current, body) {
  const out = { ...current };
  if (typeof body.url === "string") {
    const u = body.url.trim();
    if (u && !validWebhook(u)) throw new Error("That is not a valid https:// address.");
    out.url = u;
  }
  for (const k of ["offline", "battery", "requests", "tamper", "places", "weekly", "messages", "apps", "daily", "quiet"]) if (typeof body[k] === "boolean") out[k] = body[k];
  for (const k of ["quietFrom", "quietTo"]) if (/^([01]\d|2[0-3]):[0-5]\d$/.test(body[k] || "")) out[k] = body[k];
  if (typeof body.quietTz === "string" && body.quietTz && body.quietTz.length < 60) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: body.quietTz });
      out.quietTz = body.quietTz;
    } catch {
      // not a time zone: keep the old one
    }
  }
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v))));
  if (body.offlineHours !== undefined && Number.isFinite(Number(body.offlineHours))) out.offlineHours = clamp(body.offlineHours, 1, 72);
  if (body.batteryPct !== undefined && Number.isFinite(Number(body.batteryPct))) out.batteryPct = clamp(body.batteryPct, 5, 50);
  return out;
}

/** Is it quiet hours now, on the clock of whoever set them? The hours may run past midnight. */
export function inQuietHours(a, now = Date.now()) {
  if (!a.quiet || a.quietFrom === a.quietTo) return false;
  let hm;
  try {
    hm = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", ...(a.quietTz ? { timeZone: a.quietTz } : {}) }).format(new Date(now));
  } catch {
    return false;
  }
  return a.quietFrom < a.quietTo ? hm >= a.quietFrom && hm < a.quietTo : hm >= a.quietFrom || hm < a.quietTo;
}
const HELD_KEY = "alertsheld";
/** Quiet hours are over: what waited comes as one message. Called every 15 minutes with the other checks. */
export async function flushHeldAlerts(env, now = Date.now()) {
  const held = (await env.STATE.get(HELD_KEY, "json")) || [];
  if (!held.length) return false;
  const a = await getAlerts(env);
  if (inQuietHours(a, now)) return false;
  await env.STATE.put(HELD_KEY, "[]");
  await sendAlert(env, held.length === 1 ? held[0].title : held.length + " alerts while it was quiet", held.map((x) => (held.length === 1 ? "" : x.title + ": ") + x.message).join("\n").slice(0, 3500), a, { urgent: true });
  return true;
}

/** Sends one message. Never throws: a broken webhook must not break whatever triggered it. In quiet hours it waits, unless urgent. */
export async function sendAlert(env, title, message, alerts, { urgent = false, now = Date.now(), ask = null } = {}) {
  try {
    const a = alerts || (await getAlerts(env));
    if (!urgent && inQuietHours(a, now)) {
      const held = (await env.STATE.get(HELD_KEY, "json")) || [];
      await env.STATE.put(HELD_KEY, JSON.stringify([...held, { title: String(title).slice(0, 100), message: String(message).slice(0, 500), at: now }].slice(-50)));
      return { ok: true, held: true };
    }
    const pushed = await sendPush(env, a, title, message, ask);
    if (!a.url || !validWebhook(a.url)) return pushed ? { ok: true } : { ok: false, error: "no webhook set and no phone signed up for notifications" };
    const host = new URL(a.url).hostname;
    const isNtfy = host === "ntfy.sh" || host.endsWith(".ntfy.sh");
    const r = await fetch(
      a.url,
      isNtfy
        ? { method: "POST", headers: { Title: title, "content-type": "text/plain; charset=utf-8" }, body: message }
        : {
            method: "POST",
            headers: { "content-type": "application/json" },
            // "content" is what Discord reads, "text" is what Slack and Teams read.
            body: JSON.stringify({ content: `**${title}**\n${message}`, text: `${title}\n${message}`, username: "LockGuard" }),
          }
    );
    return r.ok || pushed ? { ok: true } : { ok: false, error: `the address answered ${r.status}` };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
}

/** Runs the message in the background when we have a way to, otherwise waits for it. */
export async function sendAlertLater(env, ctx, title, message) {
  const a = await getAlerts(env);
  if (!alertsOn(a)) return;
  const p = sendAlert(env, title, message, a);
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(p);
  else await p;
}

/**
 * The every-15-minutes check for things that are about *absence* (a phone gone quiet, a battery
 * running down) -- nothing arrives to trigger those, so they are looked for on a timer. Each
 * condition alerts once and only again after it has cleared, so a phone that stays offline for a
 * day sends one message, not ninety-six.
 */
export async function checkDevices(env, devices, now = Date.now()) {
  await flushHeldAlerts(env, now);
  const a = await getAlerts(env);
  if (!alertsOn(a) || (!a.offline && !a.battery)) return { sent: 0 };
  let sent = 0;
  for (const d of devices) {
    const key = `alertstate:${d.id}`;
    const prev = (await env.STATE.get(key, "json")) || {};
    const next = { ...prev };
    const quietFor = d.lastSeen ? now - d.lastSeen : 0;
    const offline = !!d.lastSeen && !d.syncPaused && !(d.results || []).some((r) => r.type === "release" && r.ok && r.at >= d.lastSeen) && quietFor > a.offlineHours * 3600 * 1000;
    if (a.offline) {
      if (offline && !prev.offline) {
        next.offline = true;
        const h = Math.floor(quietFor / 3600000);
        if ((await sendAlert(env, `${d.name} is offline`, `No check-in for about ${h} hour${h === 1 ? "" : "s"}.`, a)).ok) sent++;
      } else if (!offline && prev.offline) {
        next.offline = false;
      }
    }
    const bat = d.info && d.info.battery;
    if (a.battery && bat && typeof bat.pct === "number") {
      const low = bat.pct <= a.batteryPct && !bat.charging;
      if (low && !prev.battery) {
        next.battery = true;
        if ((await sendAlert(env, `${d.name} battery is low`, `${bat.pct}% and not charging.`, a)).ok) sent++;
      } else if (prev.battery && (bat.charging || bat.pct >= a.batteryPct + 10)) {
        next.battery = false;
      }
    }
    if (JSON.stringify(next) !== JSON.stringify(prev)) await env.STATE.put(key, JSON.stringify(next));
  }
  return { sent };
}

/* ------------------------------ weekly report ------------------------------ */

const fmtMin = (m) => (m >= 60 ? Math.floor(m / 60) + " h " + (m % 60) + " min" : m + " min");

/** The weekly summary, in plain words: screen time, top apps, blocked sites, calls, places. Pure, for tests. */
export function weeklyReport(devices, now = Date.now()) {
  const since = now - 7 * 86400000;
  const days = new Set(Array.from({ length: 7 }, (_, i) => new Date(now - i * 86400000).toISOString().slice(0, 10)));
  const blocks = [];
  for (const d of devices) {
    const lines = [];
    const usage = Object.entries(d.usage || {}).filter(([day, u]) => days.has(day) && u && u.ok !== false);
    if (usage.length) {
      const total = usage.reduce((n, [, u]) => n + (u.total || 0), 0);
      const apps = {};
      for (const [, u] of usage) for (const a of u.apps || []) apps[a.l || a.p] = (apps[a.l || a.p] || 0) + (a.m || 0);
      const top = Object.entries(apps).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([l, m]) => l + " " + fmtMin(m));
      lines.push("Screen time: about " + fmtMin(Math.round(total / usage.length)) + " a day" + (top.length ? " (most: " + top.join(", ") + ")" : ""));
    }
    const blocked = {};
    let visited = 0;
    for (const [day, sites] of Object.entries(d.siteHistory || {})) {
      if (!days.has(day)) continue;
      for (const [site, r] of Object.entries(sites)) {
        visited++;
        if (r[1]) blocked[site] = (blocked[site] || 0) + r[1];
      }
    }
    const nb = Object.keys(blocked).length;
    if (visited) lines.push("Sites: " + visited + " visits to sites" + (nb ? ", " + nb + " blocked (" + Object.entries(blocked).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s]) => s).join(", ") + ")" : ", none blocked"));
    const calls = (d.calls || []).filter((c) => c.at >= since);
    if (calls.length) lines.push("Calls: " + calls.length + (calls.some((c) => c.type === "blocked") ? ", " + calls.filter((c) => c.type === "blocked").length + " blocked" : ""));
    const ev = (d.events || []).filter((e) => e.at >= since);
    const sos = ev.filter((e) => e.k === "sos" && !/maps\.google/.test(e.m)).length;
    if (sos) lines.push("Asked for help: " + sos + " time" + (sos === 1 ? "" : "s"));
    const sec = ev.filter((e) => e.k === "security").length;
    if (sec) lines.push("Security notices: " + sec + " (see the phone log)");
    const tries = attemptsSince(d.attempts, since);
    if (tries) lines.push("Tried to get around LockGuard: " + tries + " time" + (tries === 1 ? "" : "s"));
    const reqs = waitingRequests(d, now);
    if (reqs) lines.push("Requests waiting for you: " + reqs);
    if (!d.lastSeen || d.lastSeen < since) lines.push("Did not check in this week");
    blocks.push(d.name + "\n" + (lines.length ? lines.map((l) => "- " + l).join("\n") : "- Nothing to report"));
  }
  return blocks.join("\n\n");
}

/** Requests from this phone that still wait for an answer. */
function waitingRequests(d, now = Date.now()) {
  return freshRequests(d.siteRequests, now).length + freshRequests(d.appRequests, now, d.info && d.info.tz).length;
}

/** Sunday from 17:00 UTC (the first 15-minute check after), once a week, if switched on. */
export async function maybeSendWeekly(env, devices, now = Date.now()) {
  const t = new Date(now);
  if (t.getUTCDay() !== 0 || t.getUTCHours() < 17 || !devices.length) return { sent: false };
  const a = await getAlerts(env);
  if (!alertsOn(a) || !a.weekly) return { sent: false };
  const week = t.toISOString().slice(0, 10);
  if ((await env.STATE.get("weeklySent")) === week) return { sent: false };
  await env.STATE.put("weeklySent", week);
  const r = await sendAlert(env, "Weekly report", weeklyReport(devices, now), a);
  return { sent: !!r.ok };
}

/** Today's summary for each phone, short: screen time and top apps, blocked sites, worrying words, requests. Pure, for tests. */
export function dailyReport(devices, today) {
  const blocks = [];
  for (const d of devices) {
    const lines = [];
    const u = (d.usage || {})[today];
    if (u && u.ok !== false && u.total) {
      const top = (u.apps || []).slice().sort((a, b) => (b.m || 0) - (a.m || 0)).slice(0, 3).map((a) => (a.l || a.p) + " " + fmtMin(a.m || 0));
      lines.push("Screen time: " + fmtMin(u.total) + (top.length ? " (most: " + top.join(", ") + ")" : ""));
    }
    const sites = (d.siteHistory || {})[today] || {};
    const blocked = Object.entries(sites).filter(([, r]) => r[1]).sort((a, b) => b[1][1] - a[1][1]);
    if (blocked.length) lines.push("Blocked sites: " + blocked.length + " (" + blocked.slice(0, 3).map(([s]) => s).join(", ") + ")");
    const start = Date.parse(today + "T00:00:00Z") - 14 * 3600000; // generous: the phone's day in any time zone
    const words = (d.msgAlerts || []).filter((m) => m.at >= start).length;
    if (words) lines.push("Worrying words: " + words + " (Safety → Alerts)");
    const reqs = waitingRequests(d);
    if (reqs) lines.push("Requests waiting for you: " + reqs);
    if (lines.length) blocks.push(d.name + "\n" + lines.map((l) => "- " + l).join("\n"));
  }
  return blocks.join("\n\n");
}

/** Every evening from 20:00 in the phones' own time (the first phone that reports its time zone), once a day, if switched on. */
export async function maybeSendDaily(env, devices, now = Date.now()) {
  if (!devices.length) return { sent: false };
  const tz = Number((devices.find((d) => d.info && Number.isFinite(Number(d.info.tz))) || { info: { tz: 0 } }).info.tz) || 0;
  const local = new Date(now + tz * 60000);
  if (local.getUTCHours() < 20) return { sent: false };
  const a = await getAlerts(env);
  if (!alertsOn(a) || !a.daily) return { sent: false };
  const today = local.toISOString().slice(0, 10);
  if ((await env.STATE.get("dailySent")) === today) return { sent: false };
  await env.STATE.put("dailySent", today);
  const text = dailyReport(devices, today);
  if (!text) return { sent: false };
  const r = await sendAlert(env, "Today", text, a);
  return { sent: !!r.ok };
}

/* ------------------------------ change history ------------------------------ */

const AUDIT_KEY = "auditlog";
const MAX_AUDIT = 300;

export async function auditAdd(env, entry) {
  try {
    const list = (await env.STATE.get(AUDIT_KEY, "json")) || [];
    list.push({ at: Date.now(), ...entry });
    await env.STATE.put(AUDIT_KEY, JSON.stringify(list.slice(-MAX_AUDIT)));
  } catch {
    // The history is a convenience; failing to write it must never fail the real action.
  }
}

export async function auditList(env) {
  return ((await env.STATE.get(AUDIT_KEY, "json")) || []).slice().reverse();
}

/** A plain-English line for an admin or client action, or null for ones not worth recording. */
export function describeChange(method, path, body) {
  if (path === "/api/helpers" && method === "POST") return { text: `Added another parent's login "${(body && body.loginName) || ""}"${body && body.viewOnly ? " (view only)" : body && body.answerOnly ? " (only answers requests)" : ""}` };
  if (/^\/api\/helpers\/[^/]+$/.test(path) && method === "DELETE") return { text: "Removed another parent's login " + path.split("/").pop() };
  const m = /^\/api\/(devices|browsers|windevices)\/([0-9a-f]+)(\/[a-z-]+)?$/.exec(path);
  const target = m ? { kind: m[1], id: m[2] } : null;
  const sub = m ? m[3] || "" : "";
  if (m && sub === "/command" && method === "POST") return { text: `Sent the "${String((body && body.type) || "?").slice(0, 30)}" command`, target };
  if (m && sub === "/config") return { text: "Changed settings", target };
  if (m && sub === "/owner") return { text: "Changed which client owns it", target };
  if (m && sub === "/master") return { text: "Changed the administrator code", target };
  if (m && !sub && method === "DELETE") return { text: "Removed it", target };
  if (m && !sub && method === "PUT") return { text: "Renamed it", target };
  if (path === "/api/codes" && method === "POST") return { text: `Made a "${String((body && body.type) || "?").slice(0, 20)}" code`, target: null };
  if (path === "/api/clients" && method === "POST") return { text: "Created a client account", target: null };
  if (/^\/api\/clients\//.test(path) && method === "DELETE") return { text: "Deleted a client account", target: null };
  if (path === "/api/time-shares") return { text: "Changed the time several phones share", target: null };
  if (path === "/api/logo") return { text: method === "DELETE" ? "Removed the logo" : "Changed the logo", target: null };
  if (path.startsWith("/api/2fa/")) return { text: "Changed two-step login", target: null };
  if (path === "/api/alerts") return { text: "Changed alert settings", target: null };
  if (path === "/api/templates" && method === "POST") return { text: "Saved a template", target: null };
  if (/^\/api\/templates\/[0-9a-f]+\/apply$/.test(path)) return { text: "Applied a template to " + ((body && Array.isArray(body.deviceIds) && body.deviceIds.length) || 0) + " phone(s)", target: null };
  if (/^\/api\/templates\/[0-9a-f]+$/.test(path) && method === "DELETE") return { text: "Deleted a template", target: null };
  if (path.startsWith("/api/apk")) return { text: "Uploaded an APK", target: null };
  return null;
}

/* ------------------------------ notifications on the parent's own phone (Web Push) ------------------------------ */
// The dashboard, installed on a phone's home screen (or open in a computer's browser), signs up for
// notifications. An alert then "pokes" each signed-up phone through its browser's push service
// (Google, Apple, Mozilla, Microsoft) with an empty message; the dashboard's service worker wakes up,
// fetches the newest alert from here, and shows it. Nothing about the alert passes through the push
// service itself. The poke is signed with this dashboard's own key (VAPID), made on first use.

/** Is there anywhere to send alerts to? */
export function alertsOn(a) {
  return !!a.url || (Array.isArray(a.push) && a.push.length > 0);
}

const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^android\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /\.notify\.windows\.com$/];
export function validPushEndpoint(u) {
  if (typeof u !== "string" || u.length > 1000) return false;
  try {
    const x = new URL(u);
    return x.protocol === "https:" && PUSH_HOSTS.some((r) => r.test(x.hostname));
  } catch {
    return false;
  }
}

const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const b64uText = (t) => b64u(new TextEncoder().encode(t));

/** This dashboard's push key pair, made once and kept. Returns the public key (for the browser) and the private key. */
export async function vapidKeys(env) {
  let k = await env.STATE.get("vapid", "json");
  if (!k) {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const raw = await crypto.subtle.exportKey("raw", pair.publicKey);
    k = { publicKey: b64u(raw), privateJwk: await crypto.subtle.exportKey("jwk", pair.privateKey) };
    await env.STATE.put("vapid", JSON.stringify(k));
  }
  return k;
}

async function vapidHeader(env, endpoint, subject) {
  const k = await vapidKeys(env);
  const key = await crypto.subtle.importKey("jwk", k.privateJwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const aud = new URL(endpoint).origin;
  const head = b64uText(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const body = b64uText(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject && /^https:\/\/[a-z0-9.-]+$/i.test(subject) ? subject : "mailto:alerts@example.invalid" }));
  const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(head + "." + body));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${k.publicKey}`;
}

/**
 * Keeps the newest alerts for the service worker to pick up, then pokes every signed-up phone. True if any took it.
 * ask: the one request this is about ({dev, kind, key, yes}), for the two answer buttons (see push-answer.js); it gets a secret of its own.
 */
export async function sendPush(env, a, title, message, ask = null) {
  const subs = Array.isArray(a.push) ? a.push : [];
  if (!subs.length) return false;
  const log = ((await env.STATE.get("pushlog", "json")) || []).concat([{ id: Math.random().toString(36).slice(2, 10), title: String(title).slice(0, 120), message: String(message).slice(0, 1000), at: Date.now(), ...(ask ? { ask: { ...ask, token: b64u(crypto.getRandomValues(new Uint8Array(24))) } } : {}) }]).slice(-20);
  await env.STATE.put("pushlog", JSON.stringify(log));
  let any = false;
  const gone = [];
  for (const sub of subs) {
    try {
      const r = await fetch(sub.endpoint, { method: "POST", headers: { TTL: "86400", Urgency: "high", authorization: await vapidHeader(env, sub.endpoint, a.pushOrigin), "content-length": "0" } });
      if (r.status === 404 || r.status === 410) gone.push(sub.endpoint);
      else if (r.ok) any = true;
    } catch {
      // that phone just misses this one
    }
  }
  if (gone.length) {
    const cur = await getAlerts(env);
    cur.push = (cur.push || []).filter((x) => !gone.includes(x.endpoint));
    await env.STATE.put(ALERTS_KEY, JSON.stringify(cur));
  }
  return any;
}

/** What a woken service worker shows: the newest alert, only for an endpoint that is signed up. */
export async function latestForPush(env, endpoint) {
  const a = await getAlerts(env);
  if (!(a.push || []).some((x) => x.endpoint === endpoint)) return null;
  const log = (await env.STATE.get("pushlog", "json")) || [];
  return log[log.length - 1] || null;
}

/** The service worker for the installed dashboard. */
export const SERVICE_WORKER = `self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let t = 'LockGuard', body = 'Something needs your attention. Tap to open the dashboard.', tag = 'mdm', ask = null;
    try {
      const sub = await self.registration.pushManager.getSubscription();
      const r = await fetch('/push/latest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub && sub.endpoint }) });
      const j = await r.json();
      if (j && j.title) { t = j.title; body = j.message; tag = j.id; ask = j.ask || null; }
    } catch (err) {}
    await self.registration.showNotification(t, { body, tag, icon: '/icon-192.png', badge: '/icon-192.png', data: { id: tag, title: t, ask },
      actions: ask ? [{ action: 'yes', title: ask.yes }, { action: 'no', title: 'Say no' }] : [] });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const d = e.notification.data || {};
  if (d.ask && (e.action === 'yes' || e.action === 'no')) {
    // Answered right here; what came of it is shown in the same place.
    e.waitUntil((async () => {
      let said = 'That did not work. Open the dashboard to answer.';
      try {
        const sub = await self.registration.pushManager.getSubscription();
        const r = await fetch('/push/answer', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub && sub.endpoint, id: d.id, token: d.ask.token, answer: e.action }) });
        const j = await r.json();
        said = j.said || j.error || said;
      } catch (err) { said = 'No connection. Open the dashboard to answer.'; }
      await self.registration.showNotification(d.title || 'LockGuard', { body: said, tag: d.id, silent: true, icon: '/icon-192.png', badge: '/icon-192.png' });
    })());
    return;
  }
  const to = d.ask ? '/#requests' : '/';
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => cs.length ? cs[0].focus().then((c) => (d.ask && c.navigate ? c.navigate(to).catch(() => c) : c)) : self.clients.openWindow(to)));
});
self.addEventListener('fetch', () => {});
`;
