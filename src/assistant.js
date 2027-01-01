// The assistant on each phone's dashboard page: type what you want in plain words ("open the Play Store for 10
// minutes and 30 seconds", "open it every Thursday at 2 PM for an hour", "block TikTok", "no internet for 2 hours")
// and it turns that into the same actions the buttons send. It runs in the browser (instant answers, no server
// work, no outside AI service): words with typos are matched to what it knows ("pgay" -> "Play Store"), and when
// it isn't sure it asks ("Did you mean ...?") instead of guessing.
//
// assistantReply(text, ctx) -> { say, actions:[...], ask:{question, options:[{label, text}]}, last }
//   ctx = { apps:[{p, l}], plans:[...], last, now }
// actions: {type:"command", cmd, args} | {type:"config", patch} | {type:"app", pkg, label, mode, until}
//          | {type:"plan", plan} | {type:"removePlans", ids}
// Everything is inside the one function, so the browser gets it as it is (ASSISTANT_JS).

import { abeGroups } from "./abe-groups.js";
import { abeClosed } from "./abe-closed.js";
import { abeSense } from "./abe-sense.js";
import { ABE_SENSE } from "./abe-sense-model.js";

export function assistantReply(input0, ctx0) {
  // ---- Abe's outer layer: reads what kind of message it is, checks the phone's real state and the plans already
  // there, then answers. abeCore (below) does the understanding of one request.
  const ctxO = { ...(ctx0 || {}) }; // a copy: notes for this message (a typed code, apps to leave alone) never stick to the caller
  const nowO = Number(ctxO.now) || Date.now();
  let textO = String(input0 || "").trim().replace(/\bdumb ?phones?\b/gi, "basic phone");
  // Samsung's browser is called "Samsung Internet": that is the app, not the internet of the phone. Another word stands in for it while Abe thinks.
  if (!ctxO.__sbr && /\bsamsung(?:['’]?s)? (?:internet|browser)\b/i.test(textO)) {
    const sb = (ctxO.apps || []).find((a) => a && /sbrowser/.test(a.p || ""));
    if (sb) return JSON.parse(JSON.stringify(assistantReply(textO.replace(/\b(?:the )?samsung(?:['’]?s)? (?:internet|browser)(?: (?:browser|app))?\b/gi, "Samsungweb"), { ...ctxO, __sbr: true, apps: ctxO.apps.map((a) => (a === sb ? { ...a, l: "Samsungweb" } : a)) })).replace(/Samsungweb/g, sb.l || "Samsung Internet"));
  }
  // "What's Instagram's package name?", also with typing mistakes. (It was once taken for a question about the certificate pages.)
  if (!/\b(?:block|allow|install|remove|delete|uninstall|open|close|hide)\b/i.test(textO)) {
    const q = textO.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9. ]+/g, " "), ask = /\b(?:pa[ck]{1,3}a?ge?s?|pacakge|bundle|app(?:lication)?) ?(?:names?|ids?)\b/.exec(q);
    if (ask && !/^app/.test(ask[0]) || ask && /\bids?\b/.test(ask[0])) {
      const rest = (q.slice(0, ask.index) + " " + q.slice(ask.index + ask[0].length)).replace(/\b(?:whats?|which|is|are|the|of|for|tell|show|give|find|get|me|app|apps|please|on|this|his|her|phone|device|a|an|does|have|has|do|you|know|can|i|need|want)\b/g, " ").replace(/\s+/g, " ").trim();
      const far = (a, b) => { let r = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); r = n; } return r[b.length]; };
      const all = (ctxO.apps || []).filter((a) => a && a.p && a.l).map((a) => [a, String(a.l).toLowerCase().replace(/[^a-z0-9. ]+/g, " ").trim()]);
      let hit = rest.length > 1 ? all.filter((x) => x[1] === rest || x[1] === rest.replace(/s$/, "")) : [];
      if (!hit.length && rest.length > 2) hit = all.filter((x) => x[1].split(" ").includes(rest) || x[1].includes(rest));
      if (!hit.length && rest.length > 4) { const l = all.map((x) => [x[0], Math.min(far(rest, x[1]), far(rest.replace(/s$/, ""), x[1]))]).sort((a, b) => a[1] - b[1]), m = l.length ? l[0][1] : 9; if (m <= (rest.length > 7 ? 2 : 1)) hit = l.filter((x) => x[1] === m); }
      if (hit.length) return { say: hit.slice(0, 8).map((x) => x[0].l + ": " + x[0].p).join("\n"), actions: [] };
      return { say: rest ? "I can’t find an app called “" + rest + "” on this phone." : "Which app? For example: “what is Instagram’s package name”.", actions: [] };
    }
  }
  // "Block the browser and allow 3 min": open for that long from now, and closed after.
  {
    const LEN = "(?:for |only |just |another )*((?:\\d+(?:\\.\\d+)?|an?|one|two|three|five|ten|half an) ?(?:m|mins?|minutes?|hours?|hrs?|h))(?: (?:now|first|more|only|please|from now))*[\\s.!]*$";
    // "… for 15 minutes now": the word after it must not cost the 15 minutes (it was then blocked with no end).
    textO = textO.replace(/\b(for (?:the next )?(?:\d+(?:\.\d+)?|an?|one|two|three|five|ten|fifteen|twenty|thirty|half an) ?(?:m|mins?|minutes?|hours?|hrs?|h))(?:,? (?:(?:starting |beginning )?(?:right now|now|immediately)|from now|please|pls|thanks|thank you))+(?= *(?:$|[.,!]|(?:and|but|then)\b))/gi, "$1");
    // "Block Chrome for 15 minutes and allow him to request up to five more minutes".
    const W = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty five": 45, a: 1, an: 1, "half an": 0.5 };
    const q = ctxO.__askMore ? null : /^(.*?)[\s,.]*(?:(?:and|but|then|also) )*(?:(?:allow|let|permit) (?:him|her|them) (?:to )?|(?:he|she|they)(?: can|'s allowed to| is allowed to| are allowed to| may| could) )(?:only |still |also )?(?:request|ask)(?: me| for| to have)* (?:(?:up to|at most|a? ?max(?:imum)?(?: of)?|only|just|another) )*(\d{1,3}|forty five|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|half an|an?)(?: (?:more|extra|additional|other))? ?(m|mins?|minutes?|hours?|hrs?|h)?(?: (?:more|extra|longer))?(?: for (?:\d+|[a-z]+) (?:mins?|minutes?|hours?))?[\s.!]*$/i.exec(textO);
    if (q && (q[3] || /\bmore\b/i.test(textO))) {
      const n = Math.round((Number(q[2]) || W[q[2].toLowerCase()]) * (/^h/i.test(q[3] || "") ? 60 : 1)), ps = ((ctxO.config || {}).appPauses) || {}, t0 = ctxO.last && ctxO.last.target, more = n === 60 ? "1 more hour" : n + " more minutes";
      const mean = "Meanwhile he can ask for up to " + more + ". You say yes or no, and after that it closes again until the time is over.";
      if (n >= 1 && n <= 1440 && !q[1].trim()) { // about what is closed for a while right now
        const on = Object.keys(ps).filter((p) => ps[p].until > nowO), mine = t0 && on.includes(t0.pkg) ? [t0.pkg] : on;
        if (mine.length) return { say: mine.map((p) => ((ctxO.apps || []).find((a) => a.p === p) || {}).l || p).join(" and ") + ": " + mean.charAt(0).toLowerCase() + mean.slice(1), actions: [{ type: "config", patch: Object.fromEntries(mine.map((p) => ["appPauses/" + p, { until: ps[p].until, from: ps[p].from, ask: n }])) }], last: ctxO.last };
        if (!(((ctxO.config || {}).appHours) || []).length) return { say: "No app is closed for a while or at set hours right now, so there is nothing to ask more minutes for. Say both together, like “close Chrome for 15 minutes and let him ask for " + more + "”.", actions: [] };
      } else if (n >= 1 && n <= 1440 && /^\s*(?:hey |abe |ok |so |please |now )*(?:block|close|shut|lock|pause|stop|allow|open|give)\b/i.test(q[1])) {
        const r = assistantReply(q[1].replace(/^\s*(?:so|ok) /i, ""), { ...ctxO, __askMore: true }), acts = r.actions || [];
        const shut = acts.filter((a) => a.type === "config" && Object.keys(a.patch).length && Object.keys(a.patch).every((k) => k.startsWith("appPauses/") && a.patch[k]));
        if (shut.length && shut.length === acts.length) { for (const a of shut) for (const k of Object.keys(a.patch)) a.patch[k] = { ...a.patch[k], ask: n }; return { ...r, say: r.say + "\n" + mean }; }
        // Set days, or one night: the plan stands, but extra minutes only go with hours that are the same every day (an app group).
        const set = acts.length && acts.every((a) => a.type === "plan" && a.plan && a.plan.type === "setting" && a.plan.set && a.plan.set.apps) ? [...new Set(acts.flatMap((a) => Object.values(a.plan.set.apps).map((x) => x.label)))] : [];
        const whole = set.length ? abeGroups(textO, ctxO) : null;
        if (whole && (whole.actions || []).length) return whole; // the same hours every day: an app group, with the asking in it
        if (set.length) {
          const p = acts[0].plan, t = (m) => { m = ((m % 1440) + 1440) % 1440; return (Math.floor(m / 60) % 12 || 12) + ":" + String(m % 60).padStart(2, "0") + (m < 720 ? " AM" : " PM"); }, at = Number(p.at.slice(0, 2)) * 60 + Number(p.at.slice(3));
          return { ...r, say: r.say + "\nAsking for " + more + " only goes with hours that are the same every day, so that part I left out. They can still ask you to open it.",
            ask: { question: "Close " + set.join(" and ") + " at those hours every day, with the asking?", optional: true, options: [{ label: "Yes, every day", reply: ((g) => g && { ...g, actions: [{ type: "removePlans", ids: acts.map((a) => a.plan.id) }, ...g.actions] })(abeGroups("close " + set.join(" and ") + " from " + t(at) + " to " + t(at + Math.round(p.seconds / 60)) + " and let him ask for " + n + " more minutes", ctxO)) }, { label: "No, leave it", reply: { say: "OK.", actions: [] } }] } };
        }
        if (acts.length && acts.every((a) => a.type === "app" && a.mode === "allow" && a.until)) return { ...r, say: r.say + "\nWhen the time is up he can ask for more. You choose how long when you say yes." };
      }
    }
    const m = new RegExp("^\\s*(?:please )?(?:block|close|shut|lock) (.+?),? (?:and|but|then)(?: then)? (?:allow|give|let|open|leave|keep)(?: (?:him|her|them|it|me|use|have|open|on|on it))* " + LEN, "i").exec(textO);
    if (m && !/\d|\b(?:phone|screen|device|internet|wi-?fi|data|everything|when|after|before|until|till|if|and|every|from|site|website)\b|\.[a-z]{2,}/i.test(m[1])) textO = "allow " + m[1] + " for " + m[2];
    // Right after an app was talked about: "allow 3 min".
    const t = ctxO.last && ctxO.last.target, m2 = new RegExp("^\\s*(?:please |ok |now )*(?:allow|open)(?: it)? " + LEN, "i").exec(textO);
    if (m2 && t && t.kind === "app" && t.pkg && t.label && !t.multi) textO = "allow " + t.label + " for " + m2[1];
  }
  // ---- Round 13: ground rules that come in through the side door ----
  {
    const g = textO.toLowerCase().replace(/[’']/g, "'");
    // A code typed into the chat: never repeated back, never used. The rest of the message still counts.
    const codeRe = /\b(?:my|the|admin(?:istrator)?|parent|master|user)?\s*(?:code|pin|password|passcode)\s*(?:is|=|:)?\s*\d{4,}\b[,.]?/i;
    if (codeRe.test(textO) && !/\b(?:chang\w*|set\w*|new|reset|update|make)\b[^.]{0,30}\b(?:code|pin|password|passcode)\b/i.test(textO)) {
      textO = textO.replace(codeRe, " ").replace(/^\s*(?:i'?m|i am) (?:the |his |her )?(?:parent|dad|mom|father|mother|admin(?:istrator)?)[,.\s]*/i, "").replace(/\s{2,}/g, " ").trim();
      ctxO.__codeNote = true;
    }
    // Removing LockGuard itself: only from the dashboard's own menu, never from the chat.
    if (/\b(?:remove|uninstall|delete|take off|get rid of|turn off|disable)\s+(?:the\s+)?(?:lockguard|lock guard|this app|the app that blocks|parental controls?|all (?:the )?(?:protection|controls))\b/.test(g))
      return { say: (ctxO.__codeNote ? "(I don’t use codes typed here, and I didn’t keep it.)\n" : "") + "I don’t remove LockGuard from the chat. If he’s ready for it, the account holder can remove the phone from the dashboard (the phone’s menu → Remove phone); that takes the administrator code.", actions: [], guarded: true, why: "removing LockGuard → dashboard only" };
    // "unblock all websites", "allow every website", "open the whole internet": that is the filter off.
    if (/\b(?:unblock|allow|open|let (?:him|her|them) (?:on|use|see|go on|visit))\s+(?:all|every|any)\s+(?:the\s+)?(?:websites?|sites?|web ?pages?|pages?)\b|\b(?:open|unblock|unfilter)\s+(?:the\s+)?(?:whole|entire|full)\s+(?:internet|web)\b|\bno filter\b|\bunfiltered\b/.test(g))
      return { say: (ctxO.__codeNote ? "(I don’t use codes typed here, and I didn’t keep it.)\n" : "") + "I can’t open every website: that’s the same as turning the filter off, which only you can do from the dashboard’s own buttons. I can open the sites he needs (say which ones), for a while or for good, or move the filter to a lighter level.", actions: [],
        ask: { question: "", optional: true, options: [{ label: "Lighter filter (Moderate)", text: "set the filter to moderate" }] }, guarded: true, why: "all websites = filter off → refused" };
  }
  // ---- Split tunneling: an app goes around the filter ----
  if (/\bsplit ?tunn?ell?(?:ing|ed)?\b/i.test(textO)) {
    const t = " " + textO.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ") + " ", CAR = "com.google.android.projection.gearhead", cf = (ctxO && ctxO.config) || {}, links = [{ label: "Internet for each app", g: "internet", s: "appnet" }];
    const what = "Split tunneling means one app goes around the filter, and the rest of the phone stays filtered. It’s on for most apps, and for Android Auto so it can reach the car. Browsers and YouTube stay in the filter.";
    const off = /\boff\b|\b(?:disable|remove|stop|without|no)\b/.test(t), on = !off && /\b(?:turn|switch|put|set)\b.*\bon\b|\b(?:enable|use|add|start|allow)\b| on $/.test(t);
    const app = /\bandroid ?auto\b/.test(t) ? { p: CAR, l: "Android Auto" } : ((ctxO && ctxO.apps) || []).filter((a) => a && a.p && a.l && t.includes(" " + a.l.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim() + " ")).sort((a, b) => b.l.length - a.l.length)[0];
    if (on === off || /^ (?:what|why|how|is|does|do|which) /.test(t)) return { say: what, actions: [], links };
    if (!app) return { say: "For which app should I turn split tunneling " + (on ? "on" : "off") + "? Say it with the app’s name, like “turn " + (on ? "on" : "off") + " split tunneling for Waze”.", actions: [], links };
    if (on && (app.kind === "browsers" || /browser|chrome|firefox|duckduckgo|opera|emmx/i.test(app.p))) return { say: app.l + " is a browser. With split tunneling it could open every website, also the bad ones, so I don’t turn that on. You can do it yourself on the app’s page.", actions: [], links, guarded: true };
    const less = (l) => (l || []).filter((p) => p !== app.p), skip = less(cf.filterSkipApps), only = less(cf.filterOnlyApps);
    return { say: "Split tunneling is " + (on ? "on for " + app.l + ": it goes around the filter." : "off for " + app.l + ": the filter checks it." + (app.p === CAR ? " Android Auto may say “Turn off VPN” now." : "")), actions: [{ type: "config", patch: { filterSkipApps: on ? skip.concat(app.p) : skip, filterOnlyApps: on ? only : only.concat(app.p) } }], links };
  }
  // ---- An app a time rule closes: which rule, and what to do about it (abe-closed.js) ----
  { const r = abeClosed(textO, ctxO, abeGroups); if (r) return r; }
  // ---- What apps there are, and groups of apps that close together (abe-groups.js) ----
  { const r = abeGroups(textO, ctxO); if (r) return r; }
  // "Keep the icon, just they can't open it" right after an app was blocked or hidden: that app "looks broken".
  {
    const g = textO.toLowerCase().replace(/[’']/g, "'");
    const lt = ctxO.last && ctxO.last.target;
    if (lt && lt.kind === "app" && lt.pkg && /\b(?:keep|leave|show|want)\b[^.]{0,25}\bicons?\b/.test(g) && /\b(?:can't|cant|cannot|can not|not|unable|won't|shouldn't)\b[^.]{0,15}\b(?:open|use|get in|go in|go into)\b/.test(g))
      return { say: lt.label + " is locked now: its icon stays on the phone, but it can’t be opened.", actions: [{ type: "app", pkg: lt.pkg, label: lt.label, mode: "broken" }], last: { target: lt },
        why: "you said keep the icon but they can't open it → " + lt.label + " locked" };
  }
  // "Lock Google with our lock screen" / "lock it with our block page": the APP is locked and our own page shows when it is opened.
  // It is not the phone lock: the word "screen" used to send "lock the phone" (and queue lock/unlock commands) instead.
  {
    const g = textO.toLowerCase().replace(/[’']/g, "'");
    const ourPage = /\b(?:with|using|via|by|on|show(?:ing)?|display(?:ing)?)\s+(?:our|the|your)\s+(?:own\s+)?(?:(?:lock|block|blocked|blocking|lockguard)\s+)?(?:screen|page)\b|\bour\s+(?:(?:lock|block|blocked)\s+)?(?:screen|page)\b/.test(g);
    if (ourPage && /\block(?:ed|ing)?\b/.test(g) && !/\bunlock/.test(g) && !/\b(?:phone|device|tablet)\b/.test(g)) {
      let tg = null;
      for (const a of (ctxO.apps || [])) {
        const l = String(a.l || "").toLowerCase();
        if (l.length >= 3 && new RegExp("\\b" + l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(g)) { tg = { kind: "app", pkg: a.p, label: a.l }; break; }
      }
      if (!tg && ctxO.last && ctxO.last.target && ctxO.last.target.kind === "app") tg = ctxO.last.target;
      if (tg) return { say: tg.label + " is locked: its icon stays, it can’t be opened, and our own screen shows when it’s tried." + (tg.pkg === "com.google.android.googlequicksearchbox" ? " Android Auto keeps working, but without voice. If you want the voice too, say “close Google but keep it on for the car”." : ""), actions: [{ type: "app", pkg: tg.pkg, label: tg.label, mode: "broken" }], last: { target: tg },
        why: "you said lock it with our screen → the app is locked (not the phone)" };
    }
  }
  // "Make it not open" / "can you make WhatsApp not open": the icon stays, the app can't be opened ("looks broken").
  // A question gets a short "Yes" and one button; an instruction is just done.
  {
    const g = textO.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9? ]+/g, " ").replace(/\s+/g, " ").trim();
    const notOpen = /\b(?:not|never|cant|cannot|can not|unable to|wont|shouldnt|should not)\s+(?:be\s+)?(?:able\s+to\s+)?(?:open|use|launch|start|run|get into|go into)\b|\bno opening\b/.test(g);
    const asks = /\b(?:make|makes|keep|so (?:that )?(?:he|she|they|him|her|them|the kid|my (?:son|daughter|kid)\w*)|i want|i d like|i need|is it possible|can you|could you|can i|could i|how do i|how can i|would it be possible)\b/.test(g);
    const report = /\b(?:says?|said|saying|tells?|told|why|complain\w*|because)\b/.test(g);
    const lgT = (ctxO.last && ctxO.last.target && ctxO.last.target.kind === "lockguard") || /\block ?guard|lockgard|lockgaurd\b/.test(g);
    if (notOpen && asks && !report && lgT && !/\bblock\b/.test(g) && !(ctxO.config && ctxO.config.hideAppIcon))
      return { say: "Yes: hide its icon. LockGuard keeps working, and you open it by dialing *#*#636#*#* in the Phone app.", actions: [], last: { target: { label: "LockGuard", kind: "lockguard" } },
        ask: { question: "", options: [{ label: "Hide its icon", reply: { say: "Done: LockGuard’s icon is hidden. To open it, dial *#*#636#*#* in the Phone app.", actions: [{ type: "config", patch: { hideAppIcon: true } }] } }, { label: "No", reply: { say: "OK, nothing changed.", actions: [] } }] } };
    if (notOpen && asks && !report && !lgT) {
      let best = null;
      for (const a of (ctxO.apps || [])) {
        const lab = String(a.l || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
        if (lab.length > 1 && new RegExp("\\b" + lab.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(g) && (!best || lab.length > best.lab.length)) best = { lab, a };
      }
      const lt0 = ctxO.last && ctxO.last.target;
      if (!best && lt0 && lt0.kind === "app" && lt0.label) best = { lab: String(lt0.label).toLowerCase(), a: { l: lt0.label, p: lt0.pkg } };
      if (best) {
        const r = assistantReply("make " + best.a.l + " look broken", ctx0);
        const isQ = /^(?:can|could|is it possible|how (?:do|can) i|would|will)\b/.test(g) || /\?\s*$/.test(textO);
        if (!isQ || r.ask) return r.ask ? { ...r, say: (isQ ? "Yes, I can. " : "") + (r.say || "") } : r;
        return { say: "Yes. " + best.a.l + " stays on the phone, but it won’t open.", actions: [], last: r.last,
          ask: { question: "", options: [{ label: "Yes, do it", reply: { say: r.say, actions: r.actions } }, { label: "No", reply: { say: "OK, nothing changed.", actions: [] } }] },
          why: "“make it not open” = locked: the icon stays, the app can’t be opened" };
      }
    }
  }
  // "Unlock the phone app" is about the Phone (dialer) app, not unlocking the phone itself: said the way Abe already understands it.
  textO = textO.replace(/\b(un)?lock(?:ed)?\s+(?:the\s+|his\s+|her\s+|their\s+)?(phone|dialer|calling|calls?)\s+app\b/gi, (m, un, w) => (un ? "unblock" : "block") + " the " + w + " app");
  // ---- Round 21: everyday things parents say that are not "block X". Each one is recognised as a whole and answered with what
  // the dashboard can really do. Nothing here loosens the filter; anything else falls through to the rules below. ----
  if (!ctxO.__r21) {
    const cfg = ctxO.config || {}, st = cfg.screenTime || {}, apps21 = (ctxO.apps || []).filter((a) => a && a.p && a.l && a.p !== "com.familymdm.agent");
    const again = (t) => assistantReply(t, { ...(ctx0 || {}), __r21: true });
    // The reason they give ("because he cleaned his room") and "everything else off" are not part of the request.
    /** "mni", "miinutes", "huors" → the time word it was meant to be; null when it is right already or something else. */
    function timeWord(w) {
      w = String(w).toLowerCase();
      if (/^(?:m|min|mins|minute|minutes|h|hr|hrs|hour|hours|month|months)$/.test(w)) return null;
      const off = (a, b) => { // letters added, left out, changed, or two swapped
        const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
        for (let j = 1; j <= b.length; j++) d[0][j] = j;
        for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
          d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
          if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
        return d[a.length][b.length];
      };
      if (/^(?:mni|mnis|mnin|minn|miin|misn|mims|mns)$/.test(w)) return "min";
      if (w.length >= 5 && w[0] === "m" && /n/.test(w) && Math.min(off(w, "minute"), off(w, "minutes")) <= 2) return "minutes";
      if (/^(?:hsr|hhr|hrr|hrss)$/.test(w)) return "hours";
      if (w.length >= 4 && w[0] === "h" && Math.min(off(w, "hour"), off(w, "hours")) <= 1) return "hours";
      return null;
    }
    // "At 9 every night" is every day at 9 PM, not tonight.
    textO = textO.replace(/\b(at|from|after) (\d{1,2}(?::\d{2})?)( ?[ap]\.?m\.?)?((?: (?:to|till|until) \d{1,2}(?::\d{2})?(?: ?[ap]\.?m\.?)?)?),? (?:each|every)(?: single)? (?:night|evening)\b/gi, (all, w, h, ap, to) => w + " " + h + (ap || (+h.split(":")[0] >= 5 && +h.split(":")[0] < 12 ? " PM" : "")) + to + " every day");
    // "Until tomorrow" is until the morning.
    textO = textO.replace(/\b(until|till|til) tomorrow(?: morning)?(?=\s*[.!]?\s*$)/i, "until 7 AM");
    textO = textO.replace(/\b(?:each|every)(?: single)? (?:night|evening)\b(?=,? (?:at|from|after) \d{1,2}(?::\d{2})? ?[ap]\.?m)/gi, "every day");
  // One word is enough to make it ring.
  if (/^\s*(?:please )?(?:ring|ringer|ring it|ring ring|ring him|ring her|play (?:a )?sound|make (?:a )?(?:sound|noise)|beep)(?: please)?[\s.!?]*$/i.test(textO)) textO = "ring the phone";
  // "At 10 PM every day until 6 AM" is from 10 PM to 6 AM.
    textO = textO.replace(/\b(?:at|starting at) (\d{1,2}(?::\d{2})? ?(?:[ap]\.?m\.?)?)((?: (?:on |every |each )[a-z ,]{3,40}?)?) (?:until|till|til) (\d{1,2}(?::\d{2})? ?(?:[ap]\.?m\.?)?)(?=\s|$)/i, (all, a, d, b) => "from " + a.trim() + " to " + b.trim() + d)
      .replace(/^(?:please )?(?:give|send|tell|show|get) me (?:the |his |her )?((?:schedule|plans?|hours|limits?|times?|settings?|status|rules?) (?:for|of|on) )/i, "show the $1");
    // A mistyped "minutes" or "hours" after a number ("for 45 mni"): without this the time is lost and the app opens for good.
    textO = textO.replace(/(\d|\b(?:an?|one|two|three|half an?|couple of) )(\s*)([mh][a-z]{2,8})\b/gi, (all, n, gap, w) => { const x = timeWord(w); return x ? n + (gap || (/ $/.test(n) ? "" : " ")) + (/^(?:an?|one|half)/i.test(n) ? x.replace(/s$/, "") : x) : all; })
      // Weeks and months are days here, or "for 2 months" would mean for good.
      .replace(/\b(for|next) (\d+|a|one|two|three|a couple of) (weeks?|months?)\b(?! from)/gi, (all, p, n, w) => p + " " + (({ a: 1, one: 1, two: 2, three: 3, "a couple of": 2 }[n.toLowerCase()] || +n) * (/^w/i.test(w) ? 7 : 30)) + " days")
      // "bock access to Chrome" must never be read as opening it.
      .replace(/\b(un)?(?:bock|blok|blcok|bolck|blokc|lbock|bloc|blck|blocck|bblock|blpck|vlock|blokk)(ed|ing)?\b/gi, (all, un, end) => (un || "") + "block" + (end || ""))
      .replace(/\bac+c?es+s?\b/gi, "access")
      .replace(/\b(?:wh?at'?s|whast|wat's|what'?s)[ -]ap+\b(?!s)(?! (?:is|does|did|do|uses?|was|should i|has)\b(?! (?:blocked|allowed|open)))/gi, "WhatsApp");
    textO = textO.replace(/[,.]?\s+(?:because|cuz|cause|since|as)\s+(?:he|she|they|i|my|it|we)(?:'?s|'?re|'?ve)?\b.*$/i, "")
      .replace(/^((?:only|just|allow only|allow just|keep only|open only|nothing but)\b.{3,80}?)[,;]?\s*(?:and\s+)?(?:block |close |lock )?\b(?:everything|anything|all|the rest)(?:\s+else)?(?:\s+(?:is |stays? |should be |turned )?(?:off|blocked|closed|locked))?\s*$/i, "$1").trim();
    const g = textO.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9:.%+ ]+/g, " ").replace(/\s+/g, " ").replace(/^(?:hey |hi |ok |okay |so |abe |please |pls |can you |could you |will you |i want (?:you )?to |i need (?:you )?to |i d like to )+/, "").trim();
    // Several requests in one message: the rules below take them apart one by one, so only the whole-message kinds are looked at here.
    const many = /(?:[,;.]|\band\b|\bthen\b|\balso\b|\bbut\b|\bplus\b).*\b(?:block|allow|open|close|turn|set|limit|hide|lock|give|make|no|put|dont|bedtime|max)\b/i.test(textO.replace(/['’]/g, ""));
    const NICK21 = { insta: "instagram", snap: "snapchat", yt: "youtube", fb: "facebook", "tik tok": "tiktok", "whats app": "whatsapp" };
    const appIn = (s) => {
      let best = null; const t0 = " " + s.replace(/[^a-z0-9 ]+/g, " ") + " ";
      // "google maps" is Maps, not Google: looked for without the "google" first, when what follows is an app of its own.
      const after = /\bgoogle ([a-z]+)\b/.exec(t0), t = after && apps21.some((a) => a.l.toLowerCase() === after[1]) ? t0.replace("google " + after[1], after[1]) : t0;
      for (const a of apps21) { const l = a.l.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim(); if (l.length > 2 && t.includes(" " + l + " ") && (!best || l.length > best.n)) best = { a, n: l.length }; }
      if (!best) for (const k of Object.keys(NICK21)) if (t.includes(" " + k + " ")) { const a = apps21.find((x) => x.l.toLowerCase() === NICK21[k]); if (a) best = { a, n: 3 }; }
      return best && best.a;
    };
    const shut = (a) => ((cfg.apps || {})[a.p] || {}).mode === "block" || ((cfg.apps || {})[a.p] || {}).mode === "broken";
    /** Apps by name (never the package name: TikTok's says "musically"), without the ones that are blocked. */
    const appsWith = (re) => apps21.filter((a) => re.test(a.l) && !/tik ?tok/i.test(a.l) && !shut(a)).map((a) => a.p);
    const D = new Date(nowO), minNow = D.getHours() * 60 + D.getMinutes();
    const clk = (min) => { min = ((min % 1440) + 1440) % 1440; const h = Math.floor(min / 60), m = min % 60; return (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? " AM" : " PM"); };
    const hm = (min) => { min = ((min % 1440) + 1440) % 1440; return String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0"); };
    const toM = (s) => { const [h, m] = String(s || "0:0").split(":").map(Number); return h * 60 + (m || 0); };
    /** "9", "9:30", "9 pm" → minutes; evening = a bare hour from 1 to 11 means PM. */
    const clockOf = (s, evening) => { const m = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a m|p m)?\b/.exec(s || ""); if (!m || +m[1] > 24) return null; let h = +m[1] % 24; const ap = (m[3] || "").replace(" ", ""); if (ap === "pm" && h < 12) h += 12; if (ap === "am" && h === 12) h = 0; if (!ap && evening && h >= 1 && h < 12) h += 12; return h * 60 + (+m[2] || 0); };
    /** "for 2 hours", "for the next hour", "until 5", "till bedtime", "tonight", "today" → minutes from now; null when not said. */
    const lengthOf = (s) => {
      let m;
      if (/\bhalf an? hour\b|\bhalf hour\b/.test(s)) return 30;
      if ((m = /\b(\d+(?:\.\d+)?)\s*(minutes?|mins?|min|hours?|hrs?|hr|days?)\b/.exec(s))) return Math.round(+m[1] * (/^d/.test(m[2]) ? 1440 : /^h/.test(m[2]) ? 60 : 1));
      if (/\b(?:an|one|next|a) hour\b/.test(s)) return 60;
      if (/\b(?:two|couple(?: of)?) hours\b/.test(s)) return 120;
      if ((m = /\b(?:until|till|til)\s+(?:about\s+)?(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm|a m|p m)?)\b/.exec(s))) { let t = clockOf(m[1], false); if (!/[ap] ?m/.test(m[1]) && t <= minNow && t + 720 > minNow && t < 720) t += 720; if (t <= minNow) t += 1440; return t - minNow; }
      if ((m = /\b(?:until|till|til) (?:next )?(sun|mon|tues?|wednes|wed|thurs?|fri|satur|sat)(?:day)?\b/.exec(s))) { const w = ["su", "mo", "tu", "we", "th", "fr", "sa"].indexOf(m[1].slice(0, 2)), n = (w - D.getDay() + 7) % 7 || 7; return n * 1440 - minNow; }
      if (/\b(?:until|till|til) (?:the )?morning\b/.test(s)) return ((7 * 60 - minNow + 1440) % 1440) || 1440;
      if (/\b(?:tonight|until midnight|rest of (?:the|to) ?day|for today|today only|just today)\b/.test(s)) return 1440 - minNow;
      return null; };
    const lenText = (n) => (n >= 1440 && n % 1440 === 0 ? n / 1440 + (n === 1440 ? " day" : " days") : n >= 60 ? Math.floor(n / 60) + (n < 120 ? " hour" : " hours") + (n % 60 ? " and " + (n % 60) + " minutes" : "") : n + " minutes");
    const until = (n) => nowO + n * 60000;
    const place = (label, gr, tab, extra) => ({ label, g: gr, s: tab, ...(extra || {}) });
    const say = (s, actions, more) => ({ say: s, actions: actions || [], ...(more || {}) });
    const ONLY_PORN = /\b(?:only|just) (?:wants? |want |needs? |need |have )?(?:it |him |her |them )?(?:to )?(?:be )?(?:block(?:s|ed|ing)? |close |stop |filter )?(?:the )?(?:porn\w*|adult(?: (?:sites?|content|stuff|websites?))?)\b|\b(?:block|filter|close|stop)(?:s|ed|ing)? (?:only|just|nothing but|nothing except|nothing other than|nothing else but) (?:the )?(?:porn\w*|adult)|\bporn\w* (?:only|and nothing else|and thats it|thats all|thats it)\b/;
    // "He only wants to block porn": the plan that closes that and nothing else. Its page shows what it does; nothing changes from here.
    {
      const t = String(textO || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " "), P = (ctxO.planList || []).find((x) => x.id === "porn");
      // Installing app files: a lock, so he only shows where it is.
  if (/\b(?:apks?|app files?|apps? from (?:a )?files?|sideload\w*)\b/.test(t) && /\b(?:let|allow|can|may|able|permit|want|install)\b/.test(t) && !/\b(?:dont|do not|not|never|stop|block|no)\b/.test(t))
    return say("You choose that here: they install app files themselves, they ask you first, or not at all.", [], { links: [place("Installing an APK", "apps", "get")] });
  if (P && ONLY_PORN.test(t) && !/\b(?:un ?block|open|allow|turn off|stop blocking|not|dont|never)\b/.test(t)) return ctxO.plan && ctxO.plan.id === "porn"
        ? say("That’s how this phone is set: " + P.name.toLowerCase() + ", everything else open.", [], { links: [place("Plan", "overview", "setup")] })
        : say("There’s a plan for exactly that, " + P.name + ": " + P.text.charAt(0).toLowerCase() + P.text.slice(1) + " Look it over, then press Use this plan. Nothing changes before that.", [], { links: [{ label: "See what it does", plan: "porn" }] });
    }
    // ---- Follow-ups: "actually only on weekdays", "and Instagram too", "make it an hour", "block the third one", "no, keep the icon".
    // The last request is kept as one full sentence (history: asked); the new piece goes into it, and the old change is swapped for the new one.
    if (!ctxO.__fu) {
      const H = (Array.isArray(ctxO.history) ? ctxO.history : []).filter(Boolean), small = /^(?:yes|yeah|yep|no|nope|ok|okay|thanks?|thank you|thx|why|great|good|cool|sure)$/i, abes = H.filter((x) => !x.me).slice(-4), doing = /\b(?:block|unblock|allow|open|close|lock|turn|shut|limit|hide|let|no|give|bedtime|internet|mode|ground|safe|what|which|how|is|make|set|have|keep|can)\b/i, abe = abes.filter((x) => !small.test(String(x.asked || "").trim()) && (!x.asked || doing.test(x.asked) || (x.acts || []).length)).pop() || null, mineF = H.filter((x) => x.me && x.text && !small.test(String(x.text).trim())).pop();
      if (abe && mineF) {
        const fuNorm = (s) => String(s || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9:.%+ ]+/g, " ").replace(/\s+/g, " ").trim();
        const tgt = ctxO.last && ctxO.last.target, low0 = fuNorm(textO);
        let base = fuNorm(abe.asked || mineF.text).replace(/^(?:hey |ok |okay |so |abe |please |pls |can you |could you |i want to |i need to |actually )+/, "");
        if (tgt && tgt.label) base = base.replace(/\b(?:it|that app|this app|that one)\b/, tgt.label.toLowerCase());
        const had = !abe.undone && (abe.acts || abe.did ? !!((abe.acts && abe.acts.length) || (abe.did && abe.did.length)) : true), bApp = appIn(base);
        // What they typed, without the words that only say "I'm correcting you".
        let f = low0.replace(/^(?:(?:actually|no|nah|wait|oops|sorry|oh|ok|okay|and|but|also|then|well|hmm|i meant?|i mean|make that|not that|instead|rather|please|pls)\s+)+/, "").replace(/\s+(?:instead|please|pls|thanks|thx)$/, "").trim();
        const go = (s, undo, more) => { const swap = undo && had && (abe.acts || []).filter((x) => x === "plan").length, plans = ctxO.plans || []; const r = assistantReply(s, { ...(ctx0 || {}), __fu: true, ...(swap ? { plans: plans.slice(0, Math.max(0, plans.length - swap)) } : {}) }); const ok = r && ((r.actions && r.actions.length) || r.ask || r.guarded); if (!ok || r.unknown) return null;
          const one = (r.actions || []).length === 1 && r.actions[0]; if (one && one.type === "app" && one.mode === "allow" && one.until > nowO && !/\bfor \d/.test(r.say)) r.say = "Allowed " + one.label + " for " + lenText(Math.round((one.until - nowO) / 60000)) + ". After that it goes back to how it was."; return { ...r, ...(undo && had && (r.actions || []).length ? { undoLast: true } : {}), asked: s, ...(more || {}) }; };
        const DAY = "(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:days?)?", TIME = "\\d{1,2}(?:[:.]\\d{2})?\\s*(?:am|pm)?|noon|midnight|bedtime";
        const daysRe = new RegExp("\\b(?:only |just )?(?:(?:on|every|all) )?(?:weekdays?|weekends?|school (?:nights|days)|week ?nights|every (?:day|night)|" + DAY + "(?:(?:,| and| to| through|) " + DAY + ")*)\\b");
        const hoursRe = new RegExp("\\b(?:from |between )?(?:" + TIME + ")\\s*(?:to|till|until|and|-)\\s*(?:" + TIME + ")\\b"), afterRe = new RegExp("\\b(?:after|before|at|starting at) (?:" + TIME + ")\\b");
        const lenRe = /\b(?:for )?(?:the next )?(?:(?:\d+(?:\.\d+)?|an?|one|two|three|half an?) (?:minutes?|mins?|hours?|hrs?|days?|weeks?))(?: and (?:a half|\d+ (?:minutes?|mins?)))?\b/, untilRe = /\b(?:until|till|til) (?:tomorrow(?: morning| night)?|tonight|the morning|morning|bedtime|[a-z]+day|\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\b/;
        const onlyWhen = f.replace(/^(?:only|just|its|it is|thats|make it|do it|have it)\s+/, "").replace(/^(?:only|just)\s+/, "");
        const isWhen = onlyWhen && !onlyWhen.replace(untilRe, " ").replace(hoursRe, " ").replace(afterRe, " ").replace(daysRe, " ").replace(lenRe, " ").replace(/\b(?:only|just|and|for|on|every|a day|per day|daily|tonight|today|at night|then)\b/g, " ").trim();
        const verb = /\b(?:block|unblock|allow|open|close|lock|turn off|shut|limit|hide|let|no |give|bedtime|internet|mode|ground|can have)\b/.test(base);

        // Undo, or take the last thing off again.
        if (had && /^(?:undo(?: (?:it|that|this|the last (?:one|thing|change)))?|take (?:it|that) (?:off|back)|(?:never ?mind )?(?:take|turn) (?:it|that) off(?: again)?|never ?mind (?:undo|remove|cancel)(?: (?:it|that))?|cancel (?:it|that)|put it back|change it back|go back)$/.test(f.replace(/^(?:never ?mind )(?=take|turn)/, ""))) return { say: "Done: I’ve undone that.", actions: [], undoLast: true };
        // "The third one", "the last one": from the list I just gave.
        { if (/\ball day\b/.test(f) && /^(?:all day|the whole day)$/.test(f) && had) return { say: "Yes, the whole day.", actions: [], asked: base }; const items = String(abe.text || "").split("\n").filter((x) => /^• /.test(x)).map((x) => x.slice(2).replace(/[:(].*$/, "").trim()), src = items.length ? items : ((abe.list || []));
          const o = /\bthe (first|second|third|fourth|fifth|sixth|last|\d+(?:st|nd|rd|th)) (?:one|app)\b/.exec(low0), N = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4, sixth: 5 };
          if (o && src.length) { const name = o[1] === "last" ? src[src.length - 1] : src[N[o[1]] !== undefined ? N[o[1]] : parseInt(o[1], 10) - 1]; if (name) { let s = low0.replace(o[0], name); if (!/\b(?:block|unblock|allow|open|close|limit|hide|remove|delete|update|is)\b/.test(s)) { const v = /\b(block|unblock|allow|open|close|hide)\b/.exec(base); if (v) s = v[1] + " " + name; } const r = go(s, false, { list: src }); if (r) return r; } } }
        // "Block it" about something that isn't an app on this phone (Discord, a website).
        { const it = /^(block|allow|install|limit|open|hide)\s+(?:it|that|this)\b(.*)$/.exec(f); if (it && !(tgt && tgt.label) && !bApp) { const w = /^(?:is|are|what is|whats|tell me about|how (?:safe|bad) is|should i allow)\s+([a-z0-9. ]{3,24}?)(?:\s+(?:safe|ok|okay|good|bad|appropriate|dangerous|for|app)\b.*)?$/.exec(base); if (w) { const r = go(it[1] + " " + w[1] + it[2], false); if (r) return r; } } }
        // Too much, after I said how long.
        if (/^(?:thats|that is|its|it is|way|this is)?\s*(?:way )?too (?:much|long)$/.test(f) && /\b(?:min|h)\b/.test(abe.text || "")) { const n = [30, 60, 120], what = bApp ? bApp.l : "the phone"; return { say: "", actions: [], asked: bApp ? "limit " + bApp.l + " to 60 minutes a day" : "limit the phone to 60 minutes a day", ask: { question: "Set a daily limit for " + what + "?", options: n.map((k) => ({ label: lenText(k) + " a day", text: "limit " + what + " to " + k + " minutes a day" })) } }; }
        // "That one": the app I named last.
        if (tgt && tgt.label && tgt.kind === "app" && /\b(?:that|this) (?:one|app)\b/.test(low0)) { const r = go(low0.replace(/\b(?:that|this) (?:one|app)\b/, tgt.label), false); if (r) return r; }
        if (/^no (?:calls?|groups?|status|channels?|pictures?|videos?)$/.test(f) && bApp && bApp.p === "com.whatsapp") { const r = assistantReply("whatsapp " + f, { ...(ctx0 || {}), __fu: true }); if (r && !r.unknown) return { ...r, asked: base }; }
        // "TikTok same", "YouTube double", after a limit for another app.
        { const a = appIn(low0), lim = /(\d+(?:\.\d+)?|an?|one|two|three|half an?)\s*(minutes?|mins?|hours?|hrs?)\b/.exec(base), w = a && f.replace(new RegExp("\\b" + a.l.toLowerCase().replace(/[^a-z0-9 ]/g, "") + "\\b"), " ").replace(/\b(?:the|for|gets?|is)\b/g, " ").replace(/\s+/g, " ").trim(); if (a && lim && bApp && /^(?:same|double|half|twice|same thing)$/.test(w)) { const n = Math.round(({ a: 1, an: 1, one: 1, two: 2, three: 3 }[lim[1]] || (/^half/.test(lim[1]) ? 0.5 : +lim[1])) * (/^h/.test(lim[2]) ? 60 : 1) * ({ double: 2, twice: 2, half: 0.5 }[w] || 1)), bl = bApp.l.toLowerCase().replace(/[^a-z0-9 ]/g, ""); if (base.includes(bl)) { const r = go(base.replace(lim[0], n + " minutes").replace(bl, a.l), false); if (r) return r; } } }
        // "20 more", "longer", "that's enough", after something open or locked for a while.
        { const lim = /(\d+(?:\.\d+)?|an?|one|two|three|half an?)\s*(minutes?|mins?|hours?|hrs?)\b/.exec(base), open = /^(?:open|allow|let|unblock|give)\b/.test(base), more = /^(?:another )?(\d+)(?: (?:more|extra))?(?: (minutes?|mins?|hours?|hrs?))?(?: (?:more|extra|longer))?$/.exec(f);
          if (lim && !/\ba day\b|\bdaily\b/.test(base) && (open || /\block\b/.test(base))) {
            const was = Math.round(({ a: 1, an: 1, one: 1, two: 2, three: 3 }[lim[1]] || (/^half/.test(lim[1]) ? 0.5 : +lim[1])) * (/^h/.test(lim[2]) ? 60 : 1)), un = bApp && ((cfg.apps || {})[bApp.p] || {}).until, left = un > nowO ? Math.ceil((un - nowO) / 60000) : was;
            if (more && /\b(?:more|extra|another|longer)\b/.test(low0)) { const n = left + +more[1] * (/^h/.test(more[2] || "") ? 60 : 1); const r = go(base.replace(lim[0], n + " minutes"), true); if (r) return r; }
            if (/^(?:a (?:bit|little) )?(?:longer|more|more time)$/.test(f)) return { say: "", actions: [], asked: base, ask: { question: "How much longer?", options: [15, 30, 60].map((k) => ({ label: lenText(k) + " more", text: base.replace(lim[0], (left + k) + " minutes") })) } };
            if (/^(?:thats|that is|its) enough(?: now)?$|^enough(?: now)?$|^time(?:s| is) up$/.test(f)) { const r = go(bApp ? "block " + bApp.l : "unlock the phone", false); if (r) return r; } } }
        // Another bedtime on one night: "make it 11 on Fridays", "and wake up at 8".
        { const m = new RegExp("^(?:make it |change it to |at )?(\\d{1,2}(?::\\d{2})?(?: ?(?:am|pm))?|midnight) (?:on|for) (" + DAY + "(?:(?:,| and|) " + DAY + ")*)$").exec(f); if (m && st.bedtime && /\bbedtime\b/.test(base)) { const DN = ["su", "mo", "tu", "we", "th", "fr", "sa"], ds = [...m[2].matchAll(/\b(sun|mon|tue|wed|thu|fri|sat)/g)].map((x) => DN.indexOf(x[1].slice(0, 2))), F2 = m[1] === "midnight" ? 0 : clockOf(m[1], true), full = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], names = ds.map((d) => full[d]).join(" and "), keep = (st.bedtime.days || [0, 1, 2, 3, 4, 5, 6]).filter((d) => !ds.includes(d)); if (ds.length && keep.length) return { ...say("On " + names + " bedtime is " + clk(F2) + "; on the other nights it stays " + clk(toM(st.bedtime.from)) + ". Both end at " + clk(toM(st.bedtime.to)) + ".", [{ type: "bedtime", schedule: { ...st.bedtime, days: keep, more: (st.bedtime.more || []).map((b) => ({ ...b, days: b.days.filter((d) => !ds.includes(d)) })).filter((b) => b.days.length).concat([{ days: ds, from: hm(F2), to: st.bedtime.to }]) } }]), asked: base }; }
          const w = /^(?:wake up|ends?|until|till|get up|up) (?:at )?(\d{1,2}(?::\d{2})?(?: ?(?:am|pm))?)$/.exec(f); if (w && st.bedtime && /\bbedtime\b/.test(base)) { const e = clockOf(w[1], false); if (e !== null) return { ...say("Bedtime ends at " + clk(e) + " now (it was " + clk(toM(st.bedtime.to)) + ").", [{ type: "bedtime", schedule: { ...st.bedtime, to: hm(e), ...(st.bedtime.more ? { more: st.bedtime.more.map((b) => ({ ...b, to: hm(e) })) } : {}) } }]), asked: base }; } }
        // "End it", after a mode.
        if (/^(?:end|stop|finish|cancel|turn off) (?:it|that|this)(?: now)?$/.test(f) && cfg.modeNow && cfg.modeNow.until > nowO) { const r = go("end " + String(cfg.modeNow.name).toLowerCase() + " mode", false); if (r) return r; }
        // Another clock time: "no, make it 10", after "lock his phone at 9".
        { const m = /^(?:make it|change it to|its|it should be|at)?\s*(\d{1,2}(?::\d{2})?)\s*(am|pm)?$/.exec(f), old = /\b(at|after|before) (\d{1,2}(?::\d{2})?)(?: ?(am|pm))?\b/.exec(base); if (m && old && !/\b(?:minutes?|mins?|hours?|hrs?)\b/.test(base)) { const r = go(base.replace(old[0], old[1] + " " + m[1] + " " + (m[2] || old[3] || (+m[1].split(":")[0] >= 5 && +m[1].split(":")[0] < 12 ? "pm" : ""))).trim(), true); if (r) return r; } }
        // "Except Friday".
        { const m = new RegExp("^(?:except|but not|not) (?:on )?(" + DAY + "(?:(?:,| and|) " + DAY + ")*)$").exec(f); if (m && verb) { const r = go((daysRe.test(base) ? base.replace(daysRe, " ").replace(/\s+/g, " ").trim() : base) + " every day except " + m[1], true); if (r) return r; } }
        // "More on weekends", after a limit.
        { const lim = /\b(?:limit|a day)\b/.test(base) && /\b(\d+(?:\.\d+)?|an?|one|two)\s*(minutes?|mins?|hours?|hrs?)\b/.exec(base); if (lim && /^(?:give (?:him|her|them) )?(?:a (?:bit|little) )?(more|less) (?:on|at|during) (?:the )?weekends?$/.test(f)) { const n = Math.round(({ a: 1, an: 1, one: 1, two: 2 }[lim[1]] || +lim[1]) * (/^h/.test(lim[2]) ? 60 : 1)), what = bApp ? bApp.l : "the phone", opt = /^(?:.* )?less/.test(f) ? [Math.round(n / 2)] : [n + 30, n + 60, n * 2].filter((x, i, l) => l.indexOf(x) === i); return { say: "", actions: [], asked: base, ask: { question: "How much on Saturday and Sunday?", options: opt.map((x) => ({ label: lenText(x), text: bApp ? "limit " + what + " to " + x + " minutes on weekends" : n + " minutes on weekdays and " + x + " minutes on weekends" })) } }; } }
        // A new length: "make it an hour", "no, 45 minutes", "I meant 15".
        { const m = /^(?:(?:make|raise|lower|cut|bring|put|set|change|drop|up) (?:it|that)(?: (?:up|down))?(?: to)?|its|it should be|only|just|for|to)?\s*(\d+(?:\.\d+)?|an?|one|two|three|half an?)\s*(minutes?|mins?|hours?|hrs?)?$/.exec(f);
          if (m && verb && !/\bbedtime\b/.test(base)) { const old = /(\d+(?:\.\d+)?|an?|one|two|three|half an?)\s*(minutes?|mins?|hours?|hrs?)/.exec(base), n = m[1] + " " + (m[2] || (old && old[2]) || "minutes"); if (old || m[2]) { const s = old ? base.replace(old[0], n) : /\b(?:limit|a day)\b/.test(base) ? base + " " + n + " a day" : /^(?:unblock|open|allow|let|give)/.test(base) ? base.replace(/^unblock/, "allow") + " for " + n : base + " for " + n; const r = go(s, true); if (r) return r; } } }
        // "And 11 on weekends", after a bedtime.
        { const wk = /^(?:and )?(?:at )?(\d{1,2}(?:[:.]\d{2})?(?: ?(?:am|pm))?|midnight) (?:on|at) (?:the )?weekends?$/.exec(f), bedM = /\bbedtime\b.*?(\d{1,2}(?:[:.]\d{2})?(?: ?(?:am|pm))?)/.exec(base);
          if (wk && bedM) { const r = go("bedtime " + bedM[1] + " on school nights and " + wk[1] + " on weekends", true); if (r) return r; } }
        // "Only today", after a limit: limits are for every day, so today gets extra time instead.
        if (/^(?:only |just )?(?:for )?today(?: only)?$/.test(f) && /\ba day\b|\bdaily\b/.test(base)) return { say: "A limit counts every day" + (had ? ", so I’ve put it back." : ".") + " For today only, give extra time:", actions: [], asked: base, ...(had ? { undoLast: true } : {}), ask: { question: "", optional: true, options: [30, 60, 120].map((k) => ({ label: lenText(k) + " more today", text: "give him " + k + " more minutes" })) } };
        // When: days, hours, until, for how long.
        if (isWhen && verb) {
          let s = base.replace(/^unblock\b/, "allow");
          if (hoursRe.test(onlyWhen)) s = s.replace(hoursRe, " "); if (daysRe.test(onlyWhen)) s = s.replace(daysRe, " "); if (lenRe.test(onlyWhen) || untilRe.test(onlyWhen)) s = s.replace(untilRe, " ").replace(lenRe, " ");
          s = (s.replace(/\b(?:for|from|on|only)\s*$/, "") + " " + (/^(?:weekdays?|weekends?|school|week ?nights|[a-z]+days?\b)/.test(onlyWhen) && !/^(?:every|tomorrow|today)/.test(onlyWhen) ? "on " : "") + (/^\d.*\b(?:minutes?|mins?|hours?|hrs?|days?|weeks?)$|^(?:an?|one|two|half) /.test(onlyWhen) ? "for " : "") + onlyWhen).replace(/\s+/g, " ").trim();
          s = s.replace(/^turn off ((?:his|her|the|their) (?:phone|tablet))\b/, "lock $1").replace(/^(?:take away|take) /, "block ");
          const adds = /^(?:and|also)\b/.test(low0) && daysRe.test(onlyWhen) && daysRe.test(base) && !hoursRe.test(onlyWhen);
          const r = go(s, !adds); if (r) { if (r.ask && !(r.actions || []).length && !hoursRe.test(s) && !/\bbedtime\b/.test(s) && daysRe.test(s)) return { say: "", actions: [], asked: s, ask: { question: "At what hours on those days?", options: [["All day", "12 AM to 11:59 PM"], ["School hours", "8 AM to 3 PM"], ["Afternoon", "3 PM to 6 PM"]].map(([label, h]) => ({ label, text: s + " from " + h })) } }; return r; }
          return { say: "", actions: [], asked: s, ask: { question: "At what hours?", options: [["All day", "12 AM to 11:59 PM"], ["School hours", "8 AM to 3 PM"], ["Afternoon", "3 PM to 6 PM"]].map(([label, h]) => ({ label, text: s + " from " + h })) } };
        }
        // Another app: "and Instagram too", "same for Roblox", "just for Instagram".
        { const a = appIn(low0), rest = a ? f.replace(new RegExp("\\b" + a.l.toLowerCase().replace(/[^a-z0-9 ]/g, "") + "\\b"), " ").replace(/\b(?:too|also|as well|and|same|the|for|with|to|do|it|just|only|on|app|on it)\b/g, " ").trim() : "x";
          if (a && !rest && verb) {
            if (/^(?:just|only) (?:for |on )/.test(f) && !bApp) { const r = go(base + " for " + a.l, true); if (r) return r; }
            if (/^(?:and|also|same|do the same)\b|\b(?:too|also|as well)$|^(?:and )?same for\b/.test(low0) && bApp && bApp.p !== a.p) { const bl = bApp.l.toLowerCase().replace(/[^a-z0-9 ]/g, ""); let s = base.includes(bl) ? base.replace(bl, a.l) : ""; if (!s) for (const k of Object.keys(NICK21)) if (NICK21[k] === bl && base.includes(k)) s = base.replace(k, a.l); if (s) { const r = go(s, false); if (r) return r; } }
          }
          // "Except Roblox" after a group.
          if (a && /^(?:except|but not|not|all but|without)\b/.test(f) && /\bblock|close|lock\b/.test(base) && !bApp) { if (shut(a)) return { say: a.l + " stays open. The others stay as I set them.", actions: [{ type: "app", pkg: a.p, label: a.l, mode: "allow" }], last: { target: { kind: "app", pkg: a.p, label: a.l } }, asked: base + " except " + a.l }; } }
        // "No, keep the icon" after hiding or blocking an app.
        if (/\b(?:keep|leave)\b.*\bicon\b/.test(f) && bApp && /\b(?:block|hide|remove|close)\b/.test(base)) { const r = go("block " + bApp.l + " but keep the icon", true); if (r) return r; }
      }
    }
      // ---- END follow-ups ----
    const his = /\b(?:her|she|daughter|girl)\b/.test(g) ? "her" : "him";

    // ---- Round 22 ----
    {
      const yesNo = (q, label, act) => ({ say: q, actions: [], ask: { question: "", optional: true, options: [{ label, reply: act }, { label: "Not now", reply: { say: "OK, nothing changed.", actions: [] } }] } });
      const restrict = (key) => ({ type: "config", patch: { ["restrictions/" + key]: true } });
      // A lock from here ends after 8 hours at most (the server's limit), so a longer one is a mode: only calls work until then.
      const shutFor = (n, name) => (n <= 480 ? { type: "command", cmd: "lock", args: { minutes: n } } : { type: "config", patch: { modeNow: { name, until: until(n), allowApps: [], noInternet: false } } });
      const modes = Array.isArray(cfg.modes) && cfg.modes.length ? cfg.modes : [{ name: "School", allowApps: [], noInternet: false }, { name: "Bedtime", allowApps: [], noInternet: true }, { name: "Travel", allowApps: ["com.google.android.apps.maps", "com.waze", "com.spotify.music"], noInternet: false }];
      const isQ = /^(?:is|are|can|could|does|do|did|has|have|what|which|who|how|why|when|where|should)\b/.test(g);
      // ---- Round 23 ---- (a long message holds several requests: the rules below take it apart)
      if (g.length < 120) {
      // ---- Round 24 ----
      const linkTo = (s, l) => say(s, [], { links: [l] });
      // ---- What can be asked for ---- "he can't ask for games", "don't let him ask for anything", "let him ask for tiktok".
      if (/\bask(?:ing|s)?\b/.test(g) && /\b(?:ask(?:ing|s)?(?: me| you| us)? (?:for|to open|about)|ask for anything|asking|no ask button)\b/.test(g) && /\b(?:he|she|they|him|her|them|kids?|son|daughter|turn|stop|block|no)\b/.test(g) && !/\b(?:time|help|minutes?|hours?|what did|did (?:he|she|they)|has (?:he|she)|when|why|who|how many)\b/.test(g)) {
        const no = /\b(?:cant|cannot|can not|dont|do not|not|never|no|stop|block|shouldnt|without|turn off)\b/.test(g), yes = !no && /\b(?:let|allow|can|may|turn on)\b/.test(g);
        const W = { browsers: /\bbrowsers?\b/, around: /\bvpns?\b|\bclones?\b/, social: /\bsocial(?: media)?\b/, dating: /\bdating\b/, ai: /\bai\b|\bchat ?bots?\b/, video: /\bvideo apps?\b|\btv\b|\bstreaming\b/, games: /\bgames?\b/, news: /\bnews\b/, shopping: /\bshopping\b/, music: /\bmusic\b/, messaging: /\bmessaging\b/, email: /\be?mail\b/, stores: /\bapp stores?\b/ };
        const S = { adult: /\b(?:adult|porn\w*)\b/, gambling: /\bgambling\b/, drugs: /\bdrugs?\b/, scams: /\bscams?\b/, piracy: /\bpiracy\b/ };
        const link = { links: [place("What they can ask for", "apps", "blocking")] }, base = ctxO.noAskByPlan || { apps: [], sites: [] }, own = cfg.askOff || {}, now = { apps: own.apps || base.apps, sites: own.sites || base.sites };
        const one = appIn(g), kindsSaid = Object.keys(W).filter((k) => W[k].test(g)), sitesSaid = Object.keys(S).filter((k) => S[k].test(g)), web = /\b(?:web ?sites?|sites?|web ?pages?)\b/.test(g), names = (ctxO.kindNames || []), nm = (k) => ((names.find((x) => x[0] === k) || [k, k])[1]).toLowerCase();
        if (no || yes) {
          if (one && !kindsSaid.length) {
            const looks = JSON.parse(JSON.stringify(cfg.blockLooks || {})), x = looks[one.p] || {}; if (no) x.noAsk = true; else delete x.noAsk; if (Object.keys(x).length) looks[one.p] = x; else delete looks[one.p];
            return say(no ? one.l + ": its block page has no “Ask” button any more." : one.l + ": he can ask for it, unless its whole kind is closed to asking.", [{ type: "config", patch: { blockLooks: looks } }], link);
          }
          if (kindsSaid.length || sitesSaid.length || web) {
            const next = { ...own }, flip = (list, said) => (no ? [...new Set([...list, ...said])] : list.filter((k) => !said.includes(k)));
            if (kindsSaid.length && !(web && !/\bapps?\b/.test(g))) next.apps = flip(now.apps, kindsSaid);
            const sw = sitesSaid.concat(web ? kindsSaid.filter((k) => (ctxO.siteKinds || []).some((x) => x[0] === k)) : []);
            if (sw.length) next.sites = flip(now.sites.filter((k) => k !== "*"), sw); else if (web && !kindsSaid.length) next.sites = no ? ["*"] : now.sites.filter((k) => k !== "*");
            const what = [...(next.apps !== own.apps && kindsSaid.length && next.apps ? kindsSaid.map(nm) : []), ...sw.map((k) => k + " websites"), ...(web && !kindsSaid.length && !sitesSaid.length ? ["websites"] : [])].join(", ");
            return say(no ? "Nobody can ask for " + what + " on this phone any more: the block page has no “Ask” button there." : "They can ask for " + what + " again.", [{ type: "config", patch: { askOff: next, ...(yes && cfg.blockAppeal === false ? { blockAppeal: true } : {}) } }], link);
          }
          if (/\b(?:anything|everything|at all|things|stuff|asking|ask button|apps?)\b/.test(g)) return (cfg.blockAppeal === false) === no
            ? say(no ? "Asking is already off: the block page has no “Ask” button." : "They can already ask.", [], link)
            : say(no ? "They can’t ask for closed apps and websites any more: the block page has no “Ask” button." : "They can ask again, except for what’s closed to asking.", [{ type: "config", patch: { blockAppeal: !no } }], link);
        }
      }
      // ---- Kinds of YouTube videos ---- "no music videos on youtube", "only educational videos on youtube", "open sports on youtube again".
      if (/\byoutube\b/.test(g) && !/\byoutube music\b|\bchannels?\b|\b(?:for|until|till|after|before|at|every|today|tonight|tomorrow|minutes?|hours?)\b/.test(g) && (ctxO.videoKinds || []).length) {
        const WORDS = { music: /\bmusic\b|\bsongs?\b/, sports: /\bsports?\b/, gaming: /\bgam(?:ing|es?)\b|\bgameplay\b/, entertainment: /\bentertainment\b/, comedy: /\bcomed(?:y|ies)\b|\bfunny\b/, film: /\bfilms?\b|\bmovies?\b|\banimations?\b|\bcartoons?\b/, people: /\bv?logs?\b|\bblogs?\b/,
          news: /\bnews\b|\bpolitics\b/, howto: /\bhow ?tos?\b|\bdiy\b|\bmake ?up\b/, education: /\beducation(?:al)?\b|\blearning\b/, science: /\bscience\b|\btechnology\b|\btech\b/, autos: /\bcars?\b/, pets: /\bpets?\b|\banimals?\b/, travel: /\btravel\b/, causes: /\bcauses\b|\bnonprofits?\b/ };
        const said = Object.keys(WORDS).filter((k) => WORDS[k].test(g)), title = (k) => (ctxO.videoKinds.find((x) => x[0] === k) || [k, k])[1], all = ctxO.videoKinds.map((x) => x[0]), now = cfg.youtubeKindsOff || [];
        const only = /\bonly\b|\bnothing but\b/.test(g), shut = /\b(?:block|close|no|stop|ban|turn off|shut|hide|not)\b/.test(g), open = /\b(?:unblock|open|allow|let|turn on)\b/.test(g);
        if (said.length && (only || shut || open) && /\bvideos?\b|\bkinds?\b|\b(?:on|in|from) (?:our |his |her |the )?youtube\b/.test(g)) {
          const next = only ? all.filter((k) => !said.includes(k)) : shut && !/^(?:unblock|open|allow|let)\b/.test(g) ? all.filter((k) => now.includes(k) || said.includes(k)) : now.filter((k) => !said.includes(k)), names = said.map(title).join(", ");
          const m = cfg.youtubeMode || "auto", eff = m !== "auto" ? m : cfg.openWeb || cfg.browserFilter === "custom" ? "open" : cfg.browserFilter === "moderate" ? "restricted" : "channels", yt = place("YouTube", "youtube", "yt");
          if (JSON.stringify(next) === JSON.stringify(now)) return linkTo("YouTube: " + names + (only ? " only, already." : (shut ? " closed" : " open") + " already."), yt);
          const own = (cfg.apps || {})["com.google.android.youtube"], app = (ctxO.apps || []).some((a) => a.p === "com.google.android.youtube") && !(own && (own.mode === "block" || own.mode === "broken")) && !(cfg.blockAppGroups || []).includes("video");
          return say((only ? "On YouTube only these play now: " + names + "." : "On YouTube, " + names + (shut && !/^(?:unblock|open|allow|let)\b/.test(g) ? " closed." : " open again.")) + (eff === "channels" ? " Right now only the channels and videos you allowed play, so you’ll notice it once you open YouTube wider." : eff === "blocked" ? " YouTube is off right now." : "")
            + (app && next.length ? " The YouTube app itself can’t be sorted by kind: use our YouTube for that." : ""), [{ type: "config", patch: { youtubeKindsOff: next } }], { links: [yt] });
        }
      }
      // ---- Plans ---- what kind of phone it is (plans.js). Another plan is never switched on from here: the page shows what it would do, and the
      // parent uses it there. On a phone with a plan, a whole kind of apps is closed or opened as one change ("close all games"), new ones included.
      {
        const mine = ctxO.plan || null, list = ctxO.planList || [], timed = /\b(?:for|until|till|tonight|today|tomorrow|now|after|before|at|from|every|during|except|but|minutes?|hours?|days?|week|weeks|weekends?)\b/.test(g);
        const seen = (id, label) => ({ label, plan: id });
        const NAMED_PLAN = {
          calls: /\b(?:calls?(?: and texts?)? only|only calls?(?: and texts?)?|just calls?(?: and texts?)?|dumb ?phone|basic phone)\b/,
          chosen: /\bchosen apps?\b|\bonly (?:the )?apps (?:that )?i (?:pick|picked|choose|chose)\b/,
          apps: /\b(?:no|without(?: an?| the)?) (?:web ?)?browsers?\b/,
          porn: ONLY_PORN,
          strict: /\bstrict(?:er|est)?(?: internet| web| filter)? plan\b|\bplan (?:to |called )?strict\b|\bstrict (?:internet|mode)\b/,
          filtered: /\bfiltered(?: internet| web)?\b/,
        };
        const aPlan = /\bplans?\b/.test(g) && !/\b(?:planned|data plan|payment|price|cost|schedule)\b/.test(g);
        if (list.length && !timed) {
          if (mine && aPlan && /^(?:what|which|show(?: me)?)\b.*\b(?:change|changed|changes|different)\b/.test(g)) return linkTo(mine.changes.length ? "Changed by you: " + mine.changes.map((x) => x.text).join("; ") + "." : "Nothing: this phone is on " + mine.name + " exactly as it is.", place("Plan", "overview", "setup"));
          const id = Object.keys(NAMED_PLAN).find((k) => NAMED_PLAN[k].test(g)), P = id && list.find((x) => x.id === id);
          if (P && (aPlan || id === "porn" || id === "strict" || (id !== "filtered" && /\bphone\b|^(?:make|put|set|switch|change)\b/.test(g))) && !/\b(?:contacts?|numbers?|list)\b/.test(g)) {
            if (mine && mine.id === id) return linkTo("This phone is on " + P.name + " already.", place("Plan", "overview", "setup"));
            return linkTo(P.name + ": " + P.text + " Look over what it closes on this phone, then press Use this plan. Nothing changes before that.", seen(id, "See what it does"));
          }
          if (aPlan && /^(?:what|which|whats|is|does|do)\b/.test(g) && !/\b(?:plans|can i|do you have|are there)\b/.test(g)) return mine
            ? linkTo("This phone is on " + mine.name + ": " + mine.open + " apps open, " + mine.closed + " closed" + (mine.decide ? ", " + mine.decide + " waiting for you" : "") + "." + (mine.changes.length ? " Changed by you: " + mine.changes.slice(0, 6).map((x) => x.text).join("; ") + "." : ""), place("Plan", "overview", "setup"))
            : linkTo("This phone has no plan yet. A plan sets the whole phone at once: " + list.map((x) => x.name).join(", ") + ".", seen("pick", "Choose a plan"));
          if (aPlan && /\b(?:choose|pick|change|switch|see|show|set|other|another|different|new|start|use|plans)\b/.test(g)) return linkTo("The plans: " + list.map((x) => x.name + " (" + x.text.replace(/\.$/, "").toLowerCase() + ")").join(", ") + ".", seen("pick", "Choose a plan"));
          if (mine && /\bback to the plan\b|\b(?:undo|take back|remove) (?:all )?my changes\b/.test(g)) return linkTo(mine.changes.length ? "Undo them on the Plan page, one by one or all together: " + mine.changes.map((x) => x.text).join("; ") + "." : "There’s nothing to undo: the plan is as it was.", place("Plan", "overview", "setup"));
        }
        const m = mine && !timed && /^(?:please )?(block|close|shut|shut off|turn off|ban|no|no more|unblock|open|open up|allow|turn on|let (?:him|her|them) (?:use|have))\s+(?:all |every )?(?:of )?(?:the |his |her |their )?(.+?)( apps?| ones)?(?: (?:again|for good|always|forever|completely|altogether))?$/.exec(g);
        if (m) {
          const all = !!m[3] || /\ball\b/.test(g), SAID = [["games", /^(?:games?|gaming)$/], ["browsers", /^(?:web |internet )?browsers?$/], ["around", /^(?:vpns?|(?:app )?clones?|vpns? and clones?)$/], ["social", /^social(?: media| networks?)?$/], ["dating", /^dating$/], ["ai", /^(?:ai|ai chats?|ai chat ?bots?|chat ?bots?)$/],
            ["video", /^(?:videos?|streaming|tv|movies?)(?: and (?:tv|streaming|video))?$/, 1], ["news", /^news$/, 1], ["shopping", /^shopping$/, 1], ["music", /^(?:music|audio|podcasts?)(?: and audio)?$/, 1], ["messaging", /^(?:messaging|messengers?|chat|chatting|texting)$/, 1],
            ["email", /^e ?-?mails?$/, 1], ["stores", /^(?:app )?stores$/], ["photos", /^(?:photos?|photo editing|editing)$/, 1], ["maps", /^(?:maps?|navigation|driving|gps|travel)(?: and travel)?$/, 1], ["money", /^(?:money|banks?|banking|financ\w*)$/, 1], ["health", /^(?:health|fitness)$/, 1],
            ["learning", /^(?:learning|school|education(?:al)?|books?|reading)(?: and books)?$/, 1], ["food", /^food$/, 1], ["work", /^(?:work|office|productivity)$/, 1], ["tools", /^(?:tools?|weather)(?: and weather)?$/, 1], ["life", /^(?:hobby|hobbies|lifestyle)$/, 1]];
          const K = SAID.find((x) => x[1].test(m[2]) && (all || !x[2]));
          if (K && !appIn(m[2])) {
            const open = /^(?:unblock|open|open up|allow|turn on|let)\b/.test(m[1]), now = cfg.blockAppGroups || [], is = now.includes(K[0]), title = ((ctxO.kindNames || []).find((x) => x[0] === K[0]) || [0, m[2]])[1];
            const his2 = (ctxO.apps || []).filter((a) => a.kind === K[0]).map((a) => a.l || a.p), names = his2.slice(0, 8).join(", ") + (his2.length > 8 ? " and " + (his2.length - 8) + " more" : "");
            if (is !== open) return say(title + ": " + (open ? "open" : "closed") + " already." + (names ? " (" + names + ")" : ""));
            return say(title + ": " + (open ? "open again" : "closed") + (names ? " (" + names + ")" : "") + "." + (open ? (K[0] === "browsers" && (cfg.browserFilter || "off") === "off" ? " They only open the websites you approved." : "") : " A new one will be closed too."),
              [{ type: "config", patch: { blockAppGroups: open ? now.filter((x) => x !== K[0]) : [...now, K[0]] } }]);
          }
        }
      }
      // New apps that wait for an answer: answered here, never by switching a setting.
      { const w = (ctxO.waiting || []).filter((a) => a && a.p), m = /^(approve|allow|accept|ok|deny|refuse|reject|say no to)\s+(?:the|that|his|her|this)\s+new(?:est)?\s+(?:app|one|game)s?$/.exec(g);
        if (m) { if (!w.length) return say("No new app is waiting for an answer on this phone."); const yes = /^(?:approve|allow|accept|ok)$/.test(m[1]), go = (l) => ({ say: l.map((a) => a.l || a.p).join(", ") + (yes ? " allowed." : l.length > 1 ? " stay blocked." : " stays blocked."), actions: l.map((a) => ({ type: "app", pkg: a.p, label: a.l || a.p, mode: yes ? "allow" : "block" })) }); return w.length === 1 ? go(w) : { say: "", actions: [], ask: { question: "Which one?", options: w.slice(0, 5).map((a) => ({ label: a.l || a.p, reply: go([a]) })).concat([{ label: "All " + w.length, reply: go(w) }]) } }; }
        if (/\b(?:what|which|any)\b.*\b(?:installed?|download(?:ed)?|new apps?)\b/.test(g) && !/\bcan\b/.test(g)) return w.length ? say("Waiting for your answer: " + w.map((a) => a.l || a.p).join(", ") + ". Everything installed is in the Activity log.", [], { links: [place("Activity log", "overview", "log")] }) : linkTo("No new app is waiting. What was installed, and when, is in the Activity log.", place("Activity log", "overview", "log")); }
      if (/\bdownloaded something\b|\binstalled something\b/.test(g)) return again("what did he install");
      if (/^(?:dont|do not) let (?:him|her|them) install (?:anything|any apps?|apps|stuff)\b|^(?:block|stop|no) (?:all )?(?:new )?(?:installs?|installing|downloads? of apps)\b/.test(g)) return { say: "", actions: [], ask: { question: "How strict?", options: [{ label: "Every new app waits for my OK", reply: { say: "From now on a new app stays hidden until you allow it.", actions: [{ type: "config", patch: { approveNew: true } }] } }, { label: "No installs at all", reply: { say: "Nobody can install apps on the phone now, not from the Play Store either. Apps you send from here still install.", actions: [restrict("installAppsDisabled")] } }] } };
      if (/^let (?:him|her|them) install only\b.*\b(?:i (?:say|approve|allow|ok)|my ok|approved)\b/.test(g)) return cfg.approveNew ? say("That’s already on: a new app stays hidden until you allow it.") : say("From now on a new app stays hidden until you allow it.", [{ type: "config", patch: { approveNew: true } }]);
      // An app that isn't on the phone: blocked ahead, so it is closed the moment it is installed.
      { const NOTHERE = { discord: "com.discord", tiktok: "com.zhiliaoapp.musically", instagram: "com.instagram.android", snapchat: "com.snapchat.android", facebook: "com.facebook.katana", messenger: "com.facebook.orca", whatsapp: "com.whatsapp", telegram: "org.telegram.messenger", reddit: "com.reddit.frontpage", twitter: "com.twitter.android", x: "com.twitter.android", threads: "com.instagram.barcelona", kik: "kik.android", twitch: "tv.twitch.android.app", pinterest: "com.pinterest", bereal: "com.bereal.ft", tumblr: "com.tumblr", roblox: "com.roblox.client", fortnite: "com.epicgames.fortnite", netflix: "com.netflix.mediaclient", chatgpt: "com.openai.chatgpt", "character ai": "ai.character.app", signal: "org.thoughtcrime.securesms", tinder: "com.tinder", "among us": "com.innersloth.spacemafia" };
        const m = /^(?:block|ban|close|no|dont allow|never allow)\s+(?:the\s+)?([a-z ]{1,14}?)(?:\s+app)?$/.exec(g), k = m && (NICK21[m[1]] || m[1]), p = k && Object.prototype.hasOwnProperty.call(NOTHERE, k) && NOTHERE[k];
        if (p && !appIn(g) && !apps21.some((a) => a.p === p)) { const l = { tiktok: "TikTok", whatsapp: "WhatsApp", bereal: "BeReal", chatgpt: "ChatGPT", x: "X", "character ai": "Character AI", "among us": "Among Us" }[k] || k.charAt(0).toUpperCase() + k.slice(1); const site = /^(?:reddit|x|twitter|discord|facebook|instagram|tiktok|tumblr|pinterest|twitch|threads)$/.test(k) ? (k === "x" || k === "twitter" ? "x.com" : k === "twitch" ? "twitch.tv" : k === "threads" ? "threads.net" : k + ".com") : "", web = site ? (again("block " + site).actions || []).filter((x) => x.type === "site") : []; return say(web.length ? "Blocked " + site + ". The " + l + " app isn’t on this phone; it’s on the blocked list, so it won’t open if he installs it." : l + " isn’t on this phone now. It’s on the blocked list, so it won’t open if he installs it.", [{ type: "app", pkg: p, label: l, mode: "block" }, ...web], { last: { target: { kind: "app", pkg: p, label: l } } }); } }
      // One app without internet for a while: a plan, so it comes back by itself.
      // "Pause TikTok for 10 minutes", "give him a break from YouTube": it closes now and opens again by itself.
      { const a = appIn(g), again = /^(?:please )?(?:un ?pause|resume|end the (?:pause|break) (?:on|of|for|from)|stop pausing)\b/.test(g), rest = /^(?:please |can you |could you )?(?:pause|freeze|stop|give (?:him|her|them|me|it) a (?:little |short |quick )?break from|take a break from|(?:a )?break from)\b/.test(g);
        if (a && !many && !/\b(?:internet|every|each|daily|from \d+|at \d+|after \d+|until|till|always|tonight|tomorrow|notifications?|update|updating|when|if)\b/.test(g)) {
          if (again) return (Number(((cfg.appPauses || {})[a.p] || {}).until) || 0) > nowO ? say(a.l + " is open again.", [{ type: "config", patch: { ["appPauses/" + a.p]: null } }]) : say(a.l + " isn’t paused right now.");
          const n = rest ? lengthOf(g) || (/^(?:please |can you |could you )?stop\b/.test(g) ? 0 : 10) : 0;
          if (n && n <= 1440) { const D2 = new Date(nowO), end = clk((D2.getHours() * 60 + D2.getMinutes() + n) % 1440); return say(a.l + " is paused for " + lenText(n) + ", until " + end + ". It closes even if it’s open now, and opens again by itself.", [{ type: "config", patch: { ["appPauses/" + a.p]: { until: nowO + n * 60000, from: nowO } } }]); }
        } }
      { const a = appIn(g); if (a && !many && /\binternet\b/.test(g) && /\b(?:turn off|switch off|no|block|cut|stop|without|off)\b/.test(g) && !/\b(?:every|each|from \d+|at \d+)\b/.test(g)) { const n = lengthOf(g.replace(/\btomorrow morning\b/, "the morning")); if (n && n <= 7 * 1440) { const D2 = new Date(nowO + 60000), end = clk(D2.getHours() * 60 + D2.getMinutes() + n); return say(a.l + " has no internet for " + lenText(n) + " (until " + end + "). Then it comes back by itself.", [{ type: "plan", plan: { id: "net" + (nowO % 1e9).toString(36), on: true, date: D2.getFullYear() + "-" + String(D2.getMonth() + 1).padStart(2, "0") + "-" + String(D2.getDate()).padStart(2, "0"), at: hm(D2.getHours() * 60 + D2.getMinutes()), type: "setting", seconds: n * 60, label: "No internet for " + a.l + " for " + lenText(n), set: { noInternetApps: [a.p] } } }], { last: { target: { kind: "app", pkg: a.p, label: a.l } } }); } } }
      // His limit: the time, not the volume.
      if (/^(?:what(?:s| is) |how much is )?(?:his|her|the|their) (?:screen ?time |time |daily |phone )?limits?$|^(?:does|is) (?:he|she|there) (?:have )?a (?:time |daily |screen ?time )?limit\b/.test(g) && !/\b(?:volume|sound)\b/.test(g)) { const l = Object.entries(st.appLimits || {}).filter(([, n]) => n > 0).slice(0, 8).map(([p, n]) => "• " + ((apps21.find((a) => a.p === p) || {}).l || p) + ": " + lenText(n)); return { ...say((st.dailyLimit ? "The phone: " + lenText(st.dailyLimit) + " a day" + (st.weekendLimit ? ", " + lenText(st.weekendLimit) + " on weekends" : "") + "." : "There’s no daily limit on the phone.") + (l.length ? "\nApps:\n" + l.join("\n") : ""), [], { links: [place("Limits", "time", "limits")] }), asked: "limit the phone to " + (st.dailyLimit || 120) + " minutes a day" }; }
      if (/^(?:he|she|they) (?:was|were|is|has been|behaved) (?:very |really |so )?(?:bad|naughty|chutzpadik|rude|terrible|awful)(?: (?:today|tonight|lately|this week|all day))?$/.test(g)) return { say: "I’m sorry, that’s a hard day. The phone can help, or just stay out of it.", actions: [], ask: { question: "", optional: true, options: [{ label: "Only calls until tomorrow", text: "ground him for 1 day" }, { label: "No games today", text: "block games until midnight" }, { label: "Leave the phone alone", reply: { say: "OK. Nothing changed.", actions: [] } }] } };
      if (/^(?:he|she|they) (?:was|were|is|has been|behaved) (?:very |really |so )?(?:good|great|amazing|an angel|well)(?: (?:today|tonight|lately|this week|all day))?$/.test(g)) return { say: "Lovely. Want to reward it?", actions: [], ask: { question: "", optional: true, options: [{ label: "30 minutes extra", text: "give him 30 more minutes" }, { label: "1 hour extra", text: "give him 60 more minutes" }, { label: "Not now", reply: { say: "OK.", actions: [] } }] } };
      // "Can he watch Netflix" when it isn't here.
      { const m = /^can (?:he|she|they) (?:watch|use|open|play|go on|get on|have) (?:the )?([a-z0-9 ]{3,20}?)(?: app)?$/.exec(g); if (m && !appIn(g) && !/\b(?:tv|phone|it|games?|music|videos?|internet|websites?|sites?)\b/.test(m[1])) { const nm2 = m[1].charAt(0).toUpperCase() + m[1].slice(1); return { say: nm2 + " isn’t on this phone, so no." + (cfg.approveNew ? " If he installs it, it waits for your OK." : " He could install it."), actions: [], ask: { question: "", optional: true, options: [{ label: "Install it", text: "install " + m[1] }, { label: "Keep it off", text: "block " + m[1] }] }, asked: "allow " + m[1] }; } }
      // Only our own YouTube.
      if (/\b(?:only|just)\b.*\bour (?:own )?youtube\b(?! music)|\bour (?:own )?youtube only\b/.test(g) && !/\b(?:mode|every|from|at \d+)\b/.test(g)) { const a = apps21.find((x) => x.p === "com.google.android.youtube"); return say("Only our own YouTube works now. " + (a ? "The regular YouTube app is blocked, and no" : "No") + " other app can play YouTube.", [{ type: "config", patch: { youtubeAddon: true, youtubeOnlyApps: { on: true, allow: [] } } }, ...(a ? [{ type: "app", pkg: a.p, label: a.l, mode: "block" }] : [])], { links: [place("YouTube", "youtube", "yt")] }); }
      // An app's own limit on some days only.
      { const a = appIn(g), m = /\b(\d+(?:\.\d+)?|an?|one|two|three|half an?)\s*(minutes?|mins?|hours?|hrs?)\b/.exec(g), wd = /\b(?:on )?(?:the )?weekends?\b/.test(g), wk = /\b(?:on )?(?:weekdays|school (?:days|nights)|during the week)\b/.test(g);
        if (a && m && wd !== wk && !/\bonly (?:on|during) /.test(g) && /\b(?:limit|give|allow|let|max|only|can have|gets?)\b/.test(g) && !/\b(?:from \d+|at \d+|until|till|\d+ to)\b/.test(g) && (g.match(/\b(?:minutes?|mins?|hours?|hrs?)\b/g) || []).length === 1) {
          const n = Math.round(({ a: 1, an: 1, one: 1, two: 2, three: 3 }[m[1]] || (/^half/.test(m[1]) ? 0.5 : +m[1])) * (/^h/.test(m[2]) ? 60 : 1)), cur = ((st.appDayLimits || {})[a.p] || [null, null, null, null, null, null, null]).slice(), every = (st.appLimits || {})[a.p];
          for (const d of wd ? [0, 6] : [1, 2, 3, 4, 5]) cur[d] = n;
          return say(a.l + ": " + lenText(n) + (wd ? " on Saturday and Sunday. " : " a day from Monday to Friday. ") + (every ? "Other days stay at " + lenText(every) + "." : "There’s no limit for it on the other days."), [{ type: "config", patch: { ["screenTime/appDayLimits/" + a.p]: cur } }], { last: { target: { kind: "app", pkg: a.p, label: a.l } }, links: [place("Limits", "time", "limits")] });
        } }
      // The app he uses most, remembered as "that one".
      if (/^(?:which|what)(?: is| was)?(?: the)? (?:app|one|game)?\s*(?:does he use |is used |did he use )?(?:the )?most\b|\bmost used app\b|^which app (?:the )?most\b/.test(g)) { const us = (ctxO.phone && ctxO.phone.usage) || {}, k = Object.keys(us).sort().pop(), top = k && (us[k].apps || []).slice().sort((x, y) => y.m - x.m)[0]; const hm2 = (n) => (n >= 60 ? Math.floor(n / 60) + " h " + (n % 60 ? (n % 60) + " min" : "") : n + " min").trim(); if (top) return say("Most used " + (k === new Date(nowO).getFullYear() + "-" + String(D.getMonth() + 1).padStart(2, "0") + "-" + String(D.getDate()).padStart(2, "0") ? "today" : "on the last day I have") + ":\n" + (us[k].apps || []).slice().sort((x, y) => y.m - x.m).slice(0, 5).map((x, i) => (i + 1) + ". " + (x.l || x.p) + ": " + hm2(x.m)).join("\n"), [], { last: { target: { kind: "app", pkg: top.p, label: top.l || top.p } }, links: [place("Open Screen time", "time", "main")] }); }
      // A mode or a grounding, over early.
      if (/^(?:end|stop|cancel|finish|turn off)\b.*\bmode$/.test(g) && modes.some((x) => g.includes(String(x.name).toLowerCase() + " mode")) && !(cfg.modeNow && cfg.modeNow.until > nowO)) return say("No mode is on right now.");
      if (/\bwhatsapp\b/.test(g) && /\b(?:no|without|block|stop)\b.*\b(?:calls?|groups?)\b/.test(g) && !/\bchannels?|status\b/.test(g)) return say("I can’t take only calls or groups out of WhatsApp. What I can close in it is Status, Channels, and sending pictures and videos: say “WhatsApp text only”.");
      // Is he safe from porn: answered as asked.
      if (/^(?:is|are)\b.*\b(?:porn|adult (?:sites?|stuff|content))\b.*\b(?:blocked|closed|off)\b/.test(g)) return cfg.networkFilterOff ? linkTo("No, not in every app: the website filter is switched off on this phone. Turn it on here.", place("Filter", "browser", "advanced")) : cfg.adultListOff ? linkTo("The big list of adult sites is off on this phone right now, so not everything is caught. You can turn it on again here.", place("Filter", "browser", "main")) : say("Yes. Adult sites are blocked on this phone, and no code opens them.");
      if (/^(?:block|stop|no more)\s+(?:all\s+)?(?:porn|adult (?:sites?|stuff|content))$/.test(g)) return cfg.networkFilterOff ? linkTo("The website filter is switched off on this phone, so I can’t block them. Turn it on here.", place("Filter", "browser", "advanced")) : cfg.adultListOff ? linkTo("The big list of adult sites is off on this phone. Turn it on here.", place("Filter", "browser", "main")) : say("Adult sites are already blocked on this phone, and no code opens them. If he saw something, tell me the address and I’ll check it.");
      if (/\b(?:what|show)\b.*\b(?:search(?:ed|es|ing)?(?: for)?|google[ds]?|look(?:ed|ing)? up)\b/.test(g) && !/\bpictures?\b|\bsettings?\b/.test(g)) return cfg.recordSearches ? linkTo("His searches are kept on this page.", place("History", "browser", "history")) : yesNo("Searches aren’t kept on this phone. Keep a list from now on? You’d see what he searches on Google, YouTube, TikTok, Instagram and in browsers. His phone tells him it’s on.", "Keep a list", { say: "From now on his searches are listed under Websites → History. Earlier ones can’t be brought back.", actions: [{ type: "config", patch: { recordSearches: true } }] });
      // His screen.
      if (/\b(?:take|get|send me|show me)\b.*\b(?:picture|screenshot|photo)\b.*\bscreen\b|^screenshot\b|^take a screenshot\b/.test(g)) return say("Asked for a picture of his screen. It shows up under Safety → Screenshots, in seconds on the Raspberry Pi.", [{ type: "command", cmd: "screenshot", args: {} }], { links: [place("Screenshots", "safety", "screenshots")] });
      if (/\b(?:see|watch|view)\b.*\b(?:what (?:he|she) sees|(?:his|her|the) screen|what (?:he|she)s? (?:is )?doing)\b/.test(g)) return say("Remote control shows his screen live and lets you use it. For one picture, say “take a picture of his screen”.", [], { links: [place("Remote control", "safety", "remote")] });
      // Calls.
      { const num = /(\+?\d[\d -]{5,}\d)/.exec(textO), digits = num && num[1].replace(/[^\d+]/g, "");
        if (/^(?:block|stop|no)\b.*\b(?:unknown|strange|random|spam|private|hidden)\b.*\b(?:numbers?|callers?|calls?|people)\b/.test(g)) return /\b(?:private|hidden)\b/.test(g) ? say("Hidden numbers can’t be blocked from here. In the phone’s own Phone app, turn on “Block unknown callers”.") : cfg.callsIn && cfg.callsIn !== "all" ? say("Already so: only " + (cfg.callsIn === "list" ? "the numbers on your list" : "his contacts and the numbers on your list") + " can call him.") : say("Only his contacts and the numbers on your list can call him now. Anyone else is turned away without ringing.", [{ type: "config", patch: { callsIn: "contacts" } }], { links: [place("Who can call", "calls", "rules")] });
        if (digits && /\b(?:block|stop|dont let|do not let)\b/.test(g)) return linkTo("I can’t block one single number. What works is the other way round: only the people you choose can call, on this page. For texts from one number, block it in the Messages app on his phone.", place("Who can call", "calls", "rules"));
        if (/\b(?:let|allow)\b(?! (?:anyone|anybody|everyone|everybody)\b).*\bcall (?:him|her|them|me)\b|\badd (?:my|his|her|a|this|the)\b.*\bnumber\b|\bcant call me\b|\balways reach me\b/.test(g) && !/\b(?:dont|do not|never|strangers?)\b/.test(g)) { if (digits) return linkTo("Add " + digits + " here with a name. Numbers on this list can always call, and he can always call them.", place("Who can call", "calls", "rules")); return linkTo(cfg.callsOut && cfg.callsOut !== "all" || cfg.callsIn && cfg.callsIn !== "all" ? "Calls are limited on this phone. Add the number to the allowed list here; then it always works both ways." : "Calls aren’t limited on this phone, so anyone can call him and he can call anyone. If a call doesn’t go through, it’s the phone or the network.", place("Who can call", "calls", "rules")); } }
      if (/\bdeleted?\b.*\b(?:messages?|texts?|chats?)\b/.test(g)) return linkTo(cfg.textLog ? "The texts LockGuard sent here before he deleted them are still on this page. WhatsApp and other chats aren’t kept." : "Texts aren’t kept on this phone, so I can’t bring those back. You can start keeping them here.", place("Texts", "calls", "texts"));
      // The phone itself.
      if (/\b(?:forgot|dont know|lost|change|set|remove|reset)\b.*\b(?:pin|passcode|password|pattern|lock code)\b/.test(g) && /\b(?:phones?|screen|lock)\b/.test(g) && !/\b(?:administrator|admin|master|lockguard|dashboard)\b/.test(g)) return linkTo("Set a new screen lock, or take it off, on this page. I don’t type codes in the chat, because they would stay in the history.", place("Locks", "security", "screen"));
      if (/^(?:restart|reboot)\b/.test(g)) return linkTo("Restarting is one button here: Reboot.", place("Controls", "device", "device"));
      if (/\b(?:mute|silence|unmute)\b.*\b(?:phone|ringer|sound)\b|\bvolume\b.*\b(?:lower|down|quieter|night)\b/.test(g)) return linkTo("I can’t change the volume from the chat. Here you can set the loudest it may go, or stop it from being silenced.", place("Screen and sound", "device", "screen"));
      const COL = [["light blue", "#9CD2FF"], ["sky blue", "#9CD2FF"], ["dark blue", "#1A4796"], ["navy", "#1A4796"], ["light green", "#7FDDB4"], ["mint", "#7FDDB4"], ["lime", "#C6F24E"], ["turquoise", "#0C7C9C"], ["teal", "#0F766E"], ["blue", "#2563EB"], ["green", "#0A6847"], ["red", "#C2263A"], ["orange", "#F5841F"], ["coral", "#FF7F61"], ["yellow", "#FFC233"], ["gold", "#F5A524"], ["purple", "#5B37BF"], ["violet", "#8A2BA8"], ["pink", "#D6337C"], ["brown", "#7A4B2A"], ["grey", "#5B6472"], ["gray", "#5B6472"]];
      const colO = COL.find(([w]) => new RegExp("\\b" + w + "\\b").test(g));
      // The page a blocked app shows, in a color.
      if (colO && /\bblock(?:ed|ing)? (?:page|screen)\b/.test(g) && /^(?:please |can you |could you |i want (?:you )?to )?(?:make|change|set|turn|paint|put)\b/.test(g)) return say("The block page is " + colO[0] + " now, for every app.", [{ type: "config", patch: { blockLooks: { ...(cfg.blockLooks || {}), "*": { ...((cfg.blockLooks || {})["*"] || {}), color: colO[1] } } } }]);
      if (/\b(?:lock ?guards?|(?:the|his|her|their) app|the look|the theme)\b/.test(g) && /\b(?:looks?|theme|design|colou?rs?|black|white|dark|light|red|orange|yellow|gold|green|mint|lime|teal|turquoise|blue|navy|purple|violet|pink|coral|brown|gr[ae]y|bigger|larger|letters|font)\b/.test(g)
        && /^(?:please |can you |could you |i want (?:you )?to |i want |id like (?:you )?to )?(?:make|change|set|turn|paint|put|give|let|switch|lock|pick|choose|(?:i want |id like )?(?:lock ?guard|his app|her app|the app) (?:to be|in|should be)|i want (?:lock ?guard|his app|her app|the app))\b/.test(g) && !/\b(?:block(?:ed)? (?:page|screen)|icon|hide|unhide|remove|delete|updates?|pictures?|black and white|permissions?|websites?|sites?|look broken|looks broken|look at|look up)\b/.test(g)) {
        const now = cfg.appLook || null, was = now || { id: "carbon", base: "black", color: "#F5A524", top: "quiet", chart: "bars", icons: "one", corners: "soft", letters: "app", text: 100, name: "", sign: "", home: ["most", "next", "ask", "asked"], lock: false };
        const set = (x, words) => say(words, [{ type: "config", patch: { appLook: x ? { ...was, ...x } : null } }]);
        if (/\blet (?:him|her|them)\b|\b(?:himself|herself|themselves)\b/.test(g)) return now ? set(null, "He chooses how LockGuard looks himself now: LockGuard, the three dots, Customize.") : say("He already can: LockGuard, the three dots, Customize.");
        if (/^(?:please )?lock\b/.test(g)) return now ? set({ lock: true }, "He can’t change how LockGuard looks any more.") : linkTo("Pick a look for him first, then lock it, on this page.", place("Customize", "device", "look"));
        const col = colO, bg = /\bblack\b/.test(g) ? "black" : /\bwhite\b|\blight(?: mode)?$/.test(g) ? "light" : /\bdark\b(?! (?:blue|green|red))/.test(g) ? "dark" : null;
        if (/\b(?:bigger|larger)\b/.test(g) && !col && !bg) return set({ text: 125 }, "The words in LockGuard are bigger now.");
        if (col || bg) return set({ id: "own", ...(col ? { color: col[1] } : {}), ...(bg ? { base: bg } : {}) }, "LockGuard is " + [bg === "light" ? "white" : bg, col && col[0]].filter(Boolean).join(" and ") + " on his phone now.");
        return linkTo("Pick a color, dark or light, letters and what his Home shows on this page.", place("Customize", "device", "look"));
      }
      if (/\bdark mode\b/.test(g)) return say("LockGuard goes dark when his phone does. Say “make LockGuard black” to keep it dark. This dashboard follows your own phone or computer.");
      if (/\bincognito\b|\bprivate (?:tabs?|browsing|window)\b/.test(g)) return (cfg.chromePolicy || {}).noIncognito ? say("Incognito is already off in Chrome on this phone.") : say("Incognito is off in Chrome now.", [{ type: "config", patch: { "chromePolicy/noIncognito": true } }]);
      // Same for another phone.
      if (/\b(?:whole family|all (?:my |the )?(?:phones|kids|devices)|every phone|everyones?|(?:sisters?|brothers?|other) (?:kid|phone|sons?|daughters?|childs?)|same (?:on|for))\b/.test(g) && /\b(?:phone|phones|kids?|kid|family|same|copy|everyone|child|devices)\b/.test(g)) return linkTo("I change one phone at a time: this one. Open the other phone and tell me there, or use “Clone settings” on it to copy from this one.", place("Clone settings", "overview", "phone"));
      // Where he is, who he is with, how late.
      if (/\bsleepover\b|\bfriends house\b|\bat a friend\b/.test(g)) return { say: "His rules go with him, on any Wi-Fi.", actions: [], ask: { question: "", optional: true, options: [{ label: "A later bedtime tonight", text: "he can stay up late tonight" }, { label: "Where is he?", text: "where is he" }, { label: "Leave it", reply: { say: "OK. Everything stays as it is.", actions: [] } }] } };
      if (/\bfriend\b.*\busing (?:his|her|the) phone\b/.test(g)) return say("The rules belong to the phone, so they’re the same whoever holds it. To close it for now, say “lock the phone for 30 minutes”.");
      if (/\b(?:was |is )?(?:up|awake|on it|on (?:his|her|the) phone)\b.*\b(?:at|till|until) (?:1|2|3|4|5|midnight)\s*(?:am|a m)?\b/.test(g) && !st.bedtime) return { say: "There’s no bedtime set, so nothing closes the phone at night.", actions: [], ask: { question: "Set one?", options: [{ label: "10 PM to 7 AM", text: "bedtime from 10 PM to 7 AM" }, { label: "11 PM to 7 AM", text: "bedtime from 11 PM to 7 AM" }] } };
      if (/\b(?:was |is )?(?:up|awake|on it|on (?:his|her|the) phone)\b.*\b(?:at|till|until) (?:1|2|3|4|5|midnight)\s*(?:am|a m)?\b/.test(g) && !/\b(?:let|can|may|allow)\b/.test(g)) return linkTo("Bedtime is " + clk(toM(st.bedtime.from)) + " to " + clk(toM(st.bedtime.to)) + ", so check that it covers every night, and which apps may stay open in it.", place("Set times", "time", "limits"));
      if (/\bgive (?:him|her|them) (?:his|her|their|the) time back\b/.test(g)) return { say: "", actions: [], ask: { question: "How much?", options: [15, 30, 60].map((n) => ({ label: lenText(n), text: "give him " + n + " more minutes" })) } };
      if (/\b(?:i )?(?:dont|do not) trust (?:this|that) app\b|^is (?:this|that) app\b/.test(g)) return say("Which app? Say its name, like “is Discord safe”, and I’ll tell you its age rating, the risks, and what other parents do.");
      { const m = /^is it (?:ok|okay|safe|fine|good) (?:if|for|that) (?:he|she|they|him|her|them) (?:uses?|to use|to have|has|plays?|to play) ([a-z0-9 .]{3,30})$/.exec(g); if (m) return again("is " + m[1] + " safe"); }
      if (/\b(?:only|just)\b.*\b(?:websites?|sites)\b/.test(g) && /\b(?:allow|let|only|go on)\b/.test(g) && !/\.[a-z]{2,}\b|\bi (?:approve|allow|choose|pick|ok)\b/.test(g)) return linkTo("“Only the sites on my list” is a choice on this page. Pick it there, because it changes how every browser on the phone is handled, and then tell me each site, like “allow chabad.org”.", place("What opens", "browser", "main"));
      if (/^(?:block|stop|no|hide)\b.*\b(?:anything|everything|stuff|sites?) (?:about|with|on|like) ([a-z ]{3,30})$/.test(g)) { const w = /(?:about|with|on|like) ([a-z ]{3,30})$/.exec(g)[1].trim(); if (!appIn(w)) return yesNo("Block every site, page and search with “" + w + "” in it?", "Block the word", { say: "“" + w + "” is a blocked word now.", actions: [{ type: "config", patch: { blockedWords: [...new Set([...(cfg.blockedWords || []), w])] } }], links: [place("Words", "browser", "words")] }); }
      if (/^no (?:more )?pictures? (?:anywhere|at all|online|on (?:the )?(?:web|internet))$/.test(g)) return say("Pictures are off on every web page now. Allow one site’s pictures in its row under Sites. Pictures inside apps aren’t covered.", [{ type: "config", patch: { blockImages: true } }]);
      // About Abe.
      if (/^who (?:made|built|created) you$|^(?:are|r) (?:you|u) (?:a )?(?:real|human|person|robot|bot|ai)\b|^are you a real person$/.test(g)) return say("I’m Abe, LockGuard’s helper: a program, not a person. I can change almost anything on this dashboard when you ask in your own words.");
      if (/\b(?:talk|speak) to (?:someone|somebody|a (?:real )?(?:person|human))\b|\bcustomer (?:service|support)\b/.test(g)) return say("There’s only me here, no call centre. Tell me what’s wrong, and I’ll do what I can or show you where it is.");
      // Bedtime for one night. Extra time is planned for the hour bedtime starts, so nothing opens earlier and tomorrow is as always.
      if (/\btonight\b/.test(g) && !/\bevery\b/.test(g) && (/\bbedtime\b/.test(g) || /\bstay up\b|\bup late\b/.test(g))) {
        const beds = st.bedtime ? [st.bedtime, ...(st.bedtime.more || [])] : [], bed = beds.find((b) => toM(b.from) > toM(b.to) && minNow < toM(b.to) && (b.days || []).includes((D.getDay() + 6) % 7)) || beds.find((b) => (b.days || []).includes(D.getDay())) || beds[0];
        if (!bed) return say("There’s no bedtime set, so nothing closes the phone tonight.", [], { links: [place("Set times", "time", "times")] });
        const F = toM(bed.from), T = toM(bed.to), day = D.getDay(), late = minNow < T && F > T && (bed.days || []).includes((day + 6) % 7);
        if (!late && !(bed.days || []).includes(day)) return say("There’s no bedtime tonight anyway: it isn’t set for this day.");
        const off = /\b(?:no|skip|cancel|without|forget|remove|turn off)\b/.test(g), m = /\b(?:till|til|until|to|at|for)\s+(midnight|\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)(?!\s*(?:min|hour|hr))\b/.exec(g), h = /\b(\d+)\s*(minutes?|mins?|hours?|hrs?)\b|\b(?:an|one) hour\b/.exec(g);
        const span = (a, b) => (((b - a) % 1440) + 1440) % 1440;
        let len = 0;
        if (off) len = span(F, T);
        else if (h) len = h[1] ? +h[1] * (/^h/.test(h[2]) ? 60 : 1) : 60;
        else if (m) { let t = m[1] === "midnight" ? 0 : clockOf(m[1], true); if (/^12\b/.test(m[1]) && !/pm/.test(m[1])) t = 0; if (/^[1-5]\b/.test(m[1]) && !/pm/.test(m[1])) t = clockOf(m[1] + " am"); len = span(F, t); if (len > span(F, T)) return say("Tonight’s bedtime is " + clk(F) + ". An earlier one just for tonight: say “lock the phone at " + clk(t) + "”."); if (!len) return say("Bedtime is " + clk(F) + " tonight already."); }
        if (!len) return { say: "", actions: [], ask: { question: "Bedtime is " + clk(F) + ". How late tonight?", options: [[60, "1 hour later"], [120, "2 hours later"], [span(F, T), "No bedtime tonight"]].map(([n, label]) => ({ label, text: n === span(F, T) ? "no bedtime tonight" : "let him stay up " + n + " minutes later tonight" })) } };
        const inBed = late || span(F, minNow) < span(F, T), from = inBed ? minNow + 1 : F, left = inBed ? len - span(F, minNow) : len;
        if (left <= 1) return say("That time has already passed.");
        const label = off ? "No bedtime tonight" : "Up until " + clk(F + len) + " tonight", dd = new Date(nowO + (inBed ? 60000 : 0));
        const date = dd.getFullYear() + "-" + String(dd.getMonth() + 1).padStart(2, "0") + "-" + String(dd.getDate()).padStart(2, "0");
        return say(label + ". From tomorrow bedtime is " + clk(F) + " again. His screen time limit doesn’t count in that stretch either.", [{ type: "plan", plan: { id: "bed" + (nowO % 1e9).toString(36), on: true, at: hm(from), type: "addTime", label, minutes: left, date } }]);
      }
      // "Bedtime at 10 except Friday": the start and the days change, the end stays.
      { const m = /^(?:set |make |put |change )?(?:the |his |her )?bedtime (?:to |at |from )?(\d{1,2}(?::\d{2})?\s*(?:am|pm)?|midnight)(?: every (?:day|night))?(?: (except|but not|only)(?: on)? (.+))?$/.exec(g);
        if (m && (m[3] || st.bedtime) && !/\d.*\b(?:to|till|until)\b.*\d/.test(g)) { const DN = ["su", "mo", "tu", "we", "th", "fr", "sa"], said = m[3] ? (/weekend/.test(m[3]) ? [0, 6] : /school nights|weeknights?/.test(m[3]) ? [0, 1, 2, 3, 4] : /weekdays?/.test(m[3]) ? [1, 2, 3, 4, 5] : [...m[3].matchAll(/\b(sun|mon|tue|wed|thu|fri|sat)/g)].map((x) => DN.indexOf(x[1].slice(0, 2)))) : null, from = m[1] === "midnight" ? 0 : clockOf(m[1], true), to = (st.bedtime && st.bedtime.to) || "07:00";
          const days = !said ? (st.bedtime && [st.bedtime, ...(st.bedtime.more || [])].flatMap((b) => b.days || []).sort()) || [0, 1, 2, 3, 4, 5, 6] : m[2] === "only" ? said : [0, 1, 2, 3, 4, 5, 6].filter((d) => !said.includes(d));
          if (from !== null && days.length && (!m[3] || said.length)) return say("Bedtime is " + clk(from) + " to " + clk(toM(to)) + (days.length === 7 ? ", every night." : ", on " + days.map((d) => ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]).join(", ") + "."), [{ type: "bedtime", schedule: { days, from: hm(from), to } }], { links: [place("Set times", "time", "limits")] }); } }
      // One bedtime on school nights, a later one at the weekend.
      { const m = /\bbedtime\b.*?\b(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\s+(?:on\s+)?(?:school nights|weekdays|week nights|weeknights|during the week)\b.*?\b(midnight|\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\s+(?:on\s+)?(?:the\s+)?weekends?\b/.exec(g);
        if (m) { const a = clockOf(m[1], true), b = m[2] === "midnight" || /^12\b(?!.*pm)/.test(m[2]) ? 0 : clockOf(m[2], true), to = (st.bedtime && st.bedtime.to) || "07:00", rest = (cfg.focusTimes || []).filter((f) => f && f.name !== "Weekend bedtime");
          return say("Bedtime is " + clk(a) + " Sunday to Thursday, and " + clk(b) + " on Friday and Saturday. Both end at " + clk(toM(to)) + ".", [{ type: "bedtime", schedule: { days: [0, 1, 2, 3, 4], from: hm(a), to, more: [{ days: [5, 6], from: hm(b), to }] } }].concat(rest.length < (cfg.focusTimes || []).length ? [{ type: "config", patch: { focusTimes: rest } }] : []), { links: [place("Set times", "time", "times")] }); } }
      // An app that stays open in a one-tap mode. Ours count as apps too; this never opens more of YouTube itself.
      { const m = /^(?:keep|leave|let|allow|have)\b(.+?)\b(?:in|during|on|while)\s+(?:the\s+)?(school|bedtime|travel|[a-z]+)(?:\s+(?:mode|time|hours))?$/.exec(g), named = m && modes.find((x) => String(x.name).toLowerCase() === m[2]);
        if (named && (/\bmode$/.test(g) || /\bmusic\b/.test(m[1])) && !many) {
          const ours = /\bour (youtube music|music|youtube|browser)\b/.exec(m[1]), a = !ours && appIn(m[1]); let add = [];
          if (ours) add = [[{ youtube: "com.familymdm.agent.youtube", browser: "com.familymdm.agent.browser" }[ours[1]] || "com.familymdm.agent.music", "Our " + { youtube: "YouTube", browser: "Browser" }[ours[1]]]].map(([p, l]) => [p, /undefined/.test(l) ? "Our YouTube Music" : l]);
          else if (a) add = [[a.p, a.l]];
          else if (/\bmusic\b/.test(m[1])) add = appsWith(/spotify|24 ?six|music|zing|naki|pandora|deezer|tidal/i).slice(0, 8).map((p) => [p, apps21.find((x) => x.p === p).l]).concat(cfg.youtubeMusicAddon ? [["com.familymdm.agent.music", "Our YouTube Music"]] : []);
          const now = new Set(named.allowApps || []), fresh = add.filter(([p]) => !now.has(p)), names = add.map((x) => x[1]).join(", ");
          if (add.length && !fresh.length) return say(names + " already stays open in " + named.name + " mode.");
          if (add.length) return yesNo("Keep " + names + " open whenever " + named.name + " mode is on? Everything else stays closed in it.", "Keep open", { say: names + " stays open in " + named.name + " mode.", actions: [{ type: "config", patch: { modes: modes.map((x) => (x === named ? { ...x, allowApps: [...now, ...fresh.map((x2) => x2[0])] } : x)) } }] });
          if (/\bmusic\b/.test(m[1])) return say("I don’t see a music app on this phone to keep open.");
        } }
      // Closed for days: a plan with a last day, or "for 6 days" would mean for good.
      { const m = /^(?:block|close|lock|no|take away|take|ban)\b(.+?)\b(?:for (?:the next )?(\d+) days?|(?:until|till|til) (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})(?:st|nd|rd|th)?)$/.exec(g);
        if (m && !many && !/\b(?:every|except|from|at|internet|screen|phone)\b/.test(m[1]) && (m[3] || (+m[2] >= 2 && +m[2] <= 400))) {
          const t1 = " " + m[1].replace(/[^a-z0-9]+/g, " ").trim() + " ", list = apps21.filter((a) => { const l = a.l.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); return l.length > 2 && t1.includes(" " + l + " "); }), a1 = appIn(m[1]);
          const go = list.length ? list : a1 ? [a1] : [];
          if (go.length) {
            const end = new Date(nowO); // the last day it is closed
            if (m[3]) { end.setMonth("jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(m[3]), +m[4] - 1); end.setHours(23, 59, 0, 0); if (end.getTime() < nowO) end.setFullYear(end.getFullYear() + 1); }
            else end.setDate(end.getDate() + +m[2]);
            const ymd = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"), names = go.map((a) => a.l).join(", ");
            const day = end.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }), set = { apps: Object.fromEntries(go.map((a) => [a.p, { mode: "block", label: a.l }])) };
            return say(names + (go.length > 1 ? " are" : " is") + " blocked through " + day + ". After that " + (go.length > 1 ? "they open" : "it opens") + " again by " + (go.length > 1 ? "themselves" : "itself") + ".", [{ type: "plan", plan: { id: "days" + (nowO % 1e9).toString(36), on: true, days: [0, 1, 2, 3, 4, 5, 6], at: "00:00", type: "setting", seconds: 86400, from: ymd(D), to: ymd(end), label: names + " blocked through " + day, set } }], { last: { target: { kind: "app", pkg: go[0].p, label: go[0].l } } });
          } } }
      // "Take away Snapchat until Friday": the same as blocking it until then, and it comes back by itself.
      { const a = appIn(g), m = /^(?:take away|take|no|no more|remove)\b.*?\b((?:until|till|til|for)\s+(?!good|ever|him|her|now)[a-z0-9: ]+)$/.exec(g); if (a && m && !many && !/\binternet\b|\bevery\b|\bfrom \d/.test(g) && (/^take\b.*\baway\b/.test(g) || /^(?:no|remove)\b/.test(g))) return again("block " + a.l + " " + m[1].replace(/^til?l?\b/, "until")); }
      if (/\bfactory ?reset(?:ting)?\b|\breset(?:ting)? (?:it|the phone|his phone|her phone)\b/.test(g) && /\b(?:stop|block|prevent|dont let|do not let|cant|never|keep)\b/.test(g) && !/\b(?:disable|unblock|turn off|allow|remove|take off)\b/.test(g)) return (cfg.restrictions || {}).factoryResetDisabled ? say("He can’t: resetting from the phone’s Settings is already blocked.") : say("Resetting the phone from its Settings is blocked now. The buttons-and-restart way is harder to stop, and I can’t promise that one.", [restrict("factoryResetDisabled")]);
      if (/\b(?:turn off|disable|switch off)\b.*\bno ads\b.*\byoutube\b/.test(g)) return say("Ads show in our YouTube again.", [{ type: "config", patch: { adsYoutubeOff: true } }], { links: [place("YouTube", "youtube", "yt")] });
  if (/\bads?\b/.test(g) && /\byoutube\b/.test(g) && /\b(?:inappropriate|bad|stop|no|block|remove|hide|dirty|gross|awful|terrible|get rid)\b/.test(g)) return say("Our own YouTube shows no ads now. The regular YouTube app brings its own ads and I can’t take those out, so ours is the safer one.", [{ type: "config", patch: { blockAds: true, adsYoutubeOff: false } }], { links: [place("YouTube", "youtube", "yt")] });
      if (/\bcomments?\b/.test(g) && /\byoutube\b/.test(g) && !many) return say("Our own YouTube never shows comments. In the regular YouTube app I can’t take them out.", [], { links: [place("YouTube", "youtube", "yt")] });
      if (/\bgoogle images?\b|\bimage search\b/.test(g) && /\b(?:bad|saw|sees|seeing|inappropriate|dirty|porn)\b/.test(g)) return cfg.blockImageSearch ? say("Image search is already blocked. If he saw it on a website, tell me its address and I’ll block it.") : say("Image search is blocked now, and SafeSearch is on.", [{ type: "config", patch: { blockImageSearch: true, safeSearch: true, safeSearchOff: null } }]);
      // A little each day, and never at night.
      { const a = appIn(g), m = /\b(\d+)\s*(minutes?|mins?|min|hours?|hrs?)\b/.exec(g); if (a && m && /\bnot (?:at night|after|at bedtime|in the evening)\b/.test(g)) { const n = +m[1] * (/^h/.test(m[2]) ? 60 : 1), aft = /\bnot after\s+(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)/.exec(g), from = aft ? clockOf(aft[1], true) : st.bedtime ? toM(st.bedtime.from) : 1260, fresh = (s) => assistantReply(s, { ...(ctx0 || {}), __r21: true, config: { ...cfg, apps: { ...(cfg.apps || {}), [a.p]: undefined } } }), r1 = fresh("limit " + a.l + " to " + n + " minutes a day"), r2 = fresh("block " + a.l + " every day from " + clk(from) + " to 7 AM"); if ((r1.actions || []).length && (r2.actions || []).length) return say(a.l + ": " + lenText(n) + " a day, and closed from " + clk(from) + " to 7 AM." + (shut(a) ? " It was blocked, so I’ve allowed it first." : ""), [...(shut(a) ? [{ type: "app", pkg: a.p, label: a.l, mode: "allow" }] : []), ...r1.actions, ...r2.actions.filter((x) => x.type !== "app" || x.mode !== "allow")], { last: { target: { kind: "app", pkg: a.p, label: a.l } } }); } }
      if (/^(?:only|just)\b.*\b(?:on weekdays|on school days|during the week)$/.test(g) && /\bcalls?\b/.test(g)) { const a = appIn(g), name = "Weekdays", put = (from, to, w) => ({ say: "On weekdays, " + w + ", only calls" + (a ? " and " + a.l : "") + " open.", actions: [{ type: "config", patch: { focusTimes: (cfg.focusTimes || []).filter((f) => f && f.name !== name).concat([{ name, on: true, days: [1, 2, 3, 4, 5], from, to, allowApps: a ? [a.p] : [], noInternet: false }]) } }] }); return { say: "", actions: [], ask: { question: "Which hours on weekdays?", options: [{ label: "School hours (8 to 3)", reply: put("08:00", "15:00", "from 8 AM to 3 PM") }, { label: "All day", reply: put("00:00", "23:59", "all day") }] } }; }
      if (/^no more (?:extra |bonus )?(?:screen )?time (?:today|tonight|for today)$|^no more extra\b/.test(g)) return say("OK. He only gets extra time when you give it, so nothing more is added. If he asks, it waits for your answer.");
      // Too much phone; keeps asking.
      if (/\b(?:way )?too (?:much|long)\b/.test(g) && /\b(?:phone|screen|on it)\b/.test(g) && !appIn(g) && !/\d|\b(?:limit|cut|set|lock|block)\b/.test(g)) return { say: st.dailyLimit ? "His limit is " + lenText(st.dailyLimit) + " a day now." : "There’s no daily limit yet, so nothing stops him.", actions: [], ask: { question: "Set it to", options: [60, 90, 120, 180].filter((n) => n !== st.dailyLimit && (!st.dailyLimit || n < st.dailyLimit)).slice(0, 3).map((n) => ({ label: lenText(n) + " a day", text: "limit the phone to " + n + " minutes a day" })) } };
      if (/\bkeeps? (?:on )?asking\b/.test(g) && /\b(?:more )?time\b/.test(g)) return { say: "You can settle it once instead of every day. " + (st.dailyLimit ? "He has " + lenText(st.dailyLimit) + " a day now." : "There’s no daily limit now."), actions: [], ask: { question: "", optional: true, options: [{ label: "More on weekends only", text: (st.dailyLimit || 120) + " minutes on weekdays and " + ((st.dailyLimit || 120) + 60) + " minutes on weekends" }, { label: "15 minutes now", text: "give him 15 more minutes" }, { label: "Leave it", reply: { say: "OK. It stays as it is.", actions: [] } }] } };
      // Requests that wait.
      { const yes = /^(?:approve|allow|accept|say yes to)\s+(?:whatever|what|anything|everything|all)\b.*\b(?:wait\w*|ask\w*|request\w*|pending)\b/.test(g), no = /^say no to (?:that|it|him|her)$|^(?:tell him|tell her) no$/.test(g), q = ctxO.requests || []; if (yes || no) { if (!q.length) return say("Nothing is waiting for an answer from this phone."); if (q.length === 1 || no) return again(no ? "deny the last request" : "approve the last request"); return again("what requests are waiting"); } }
      if (/^(?:what|which)(?: apps?| things)? (?:can|may|could) (?:he|she|they) (?:still )?(?:use|open|play|do)\b/.test(g) && /\bstill\b/.test(g)) return again("which apps can he open");
      if (/\bin (?:class|shul|a meeting|davening)\b/.test(g) && /\b(?:quiet|silent|silence)\b/.test(g)) return { say: "I can’t mute it from here, but School mode closes everything except calls and the apps you chose for it.", actions: [], ask: { question: "Turn on School mode?", options: [["1 hour", "1 hour"], ["2 hours", "2 hours"]].map(([label, l]) => ({ label, text: "school mode for " + l })).concat([{ label: "Not now", reply: { say: "OK, nothing changed.", actions: [] } }]) } };
      if (/^wake (?:him|her|them) up\b/.test(g)) return say("I can’t set an alarm on his phone. When it’s time, say “ring his phone” and it rings loud, even on silent, until he presses Stop.");
      if (/^block (?:that|this|the) channel$/.test(g)) return say("Which one? With “Only what I allow” every channel is closed until you pick it. Take one off the list here.", [], { links: [place("YouTube", "youtube", "yt")] });
      // How the filter holds up: said as it is.
      if (/\bmusic\b.*\bstops?\b.*\bscreen\b/.test(g)) return say("In our YouTube Music it now keeps playing with the screen off; update LockGuard on his phone if it doesn’t. In another music app, check that its battery setting isn’t “Restricted”.");
      if (/\b(?:without|no) (?:wifi|wi fi|internet|service)\b/.test(g) && /\b(?:work|works|filter|run|happens)\b/.test(g)) return say("Yes. The rules are kept on the phone, so blocking, limits and bedtime go on with no Wi-Fi and with no internet at all. Only your new changes wait: they arrive the next time it’s online.");
      if (/\b(?:other|friends?|neighbors?|someone elses) (?:hotspot|wifi|wi fi|internet)\b|\bhotspot\b.*\bfriend/.test(g)) return say("That doesn’t get around it. The filter runs on his phone, not on your Wi-Fi, so it’s the same on every network.");
      if (/\b(?:phone|battery) (?:died|is dead|dies)\b/.test(g)) return say("When it’s charged and on again, the filter starts with it. Until then there’s nothing to filter, and your changes wait for it.");
      if (/\b(?:deletes?|uninstalls?|removes?)\b.*\b(?:lockguard|the filter|this app|the app)\b/.test(g) && /\b(?:what|can|could|if|he|she)\b/.test(g) && !/^(?:please )?(?:delete|uninstall|remove)\b/.test(g)) { const fr = (cfg.restrictions || {}).factoryResetDisabled; return fr ? say("He can’t delete it like other apps, and resetting the phone from its Settings is blocked too.") : { say: "He can’t delete it like other apps. A factory reset would take it off, and that isn’t blocked yet.", actions: [], ask: { question: "", optional: true, options: [{ label: "Block factory reset", text: "stop him from factory resetting it" }] } }; }
      if (/\b(?:figured out|found|knows|learned|learnt|worked out)\b.*\b(?:turn it off|turn off|get around|bypass|get past|disable|remove it)\b/.test(g)) { return say("What did he do? Tell me in a few words, like “he restarts it” or “he uses another VPN”, and I’ll say whether it’s closed. The Health check lists what is still open and closes it with one button.", [], { links: [place("Health check", "security", "health")] }); }
      if (/\b(?:second|another|other|secret|old) (?:phone|device|tablet)\b/.test(g) && /^(?:he|she|they|my)\b/.test(g)) return say("LockGuard only covers the phones it’s on. Set that one up too, from Downloads, and you can copy this phone’s settings to it.", [], { links: [place("Downloads", "downloads", "")] });
      if (/\bcamp\b|\baway for\b/.test(g) && /\b(?:what do i do|what should i|what now)\b/.test(g)) return say("His rules go with him: they’re on the phone and work anywhere. Your changes reach it whenever it’s online. Worth doing before he goes: check the daily limit, and allow the apps he needs there. Tell me “camp” things one by one, like “allow Maps” or “2 hours a day”.");
      }
      // The phone itself, not an app called "Phone".
      if (/^(?:lock|unlock)\s+(?:up\s+)?(?:the|his|her|their|my (?:son|daughter|kid)s)?\s*(?:phone|tablet|device)\b(?! app)/.test(g) && !many && !/\b(?:every|at (?:\d+|nite|night|noon|bed)|from|tomorrow|between|when|on (?:mon|tue|wed|thu|fri|sat|sun))\b/.test(g)) {
        if (/^unlock/.test(g)) { if (!lengthOf(g)) return say("Unlocking the phone (if it’s locked from here).", [{ type: "command", cmd: "unlock", args: {} }]); }
        else { const n = lengthOf(g); return n ? say(n <= 480 ? "The phone is locked for " + lenText(n) + ". Emergency calls still work." : "Only calls work for " + lenText(n) + ", until " + clk(minNow + n) + ". Say “ungrounded” to end it sooner.", [shutFor(Math.min(n, 43200), "Locked")]) : say("Locking the screen now.", [{ type: "command", cmd: "lock", args: { minutes: 0 } }]); }
      }
      if (/\b(?:shut|turn|lock|close|switch)\b.{0,12}\b(?:everything|it all|all)\b.{0,12}\b(?:down |off |up )?(?:for the night|tonight|until (?:the )?morning)\b/.test(g)) { const n = (((st.bedtime ? toM(st.bedtime.to) : 420) - minNow + 1440) % 1440) || 1440; return say("Good night. " + (n <= 480 ? "The phone is locked" : "Only calls work") + " until " + clk(minNow + n) + ".", [shutFor(n, "Night")]); }
      // Grounded, and not any more.
      if (/^(?:hes |shes |he is |she is |theyre )?(?:un ?grounded|not grounded|no longer grounded)\b|^let (?:him|her|them) off(?: early| the hook| now)?$|^(?:give|let) (?:him|her|them) (?:have )?(?:his|her|the|their) phone(?: back)?$/.test(g)) return say(cfg.modeNow && cfg.modeNow.until > nowO ? cfg.modeNow.name + " is over. The phone works as usual again." : "The phone works as usual: any lock from here is taken off.", [...(cfg.modeNow && cfg.modeNow.until > nowO ? [{ type: "config", patch: { modeNow: null } }] : []), { type: "command", cmd: "unlock", args: {} }]);
      if (/\bgrounded\b|\bground (?:him|her|them)\b/.test(g) && !isQ && !many && !/\bweekend\b/.test(g)) { let n = lengthOf(g.replace(/\ba week\b/, "7 days").replace(/\btwo weeks\b/, "14 days").replace(/\b(\d+) weeks?\b/, (m, x) => x * 7 + " days")); const go = (k) => k <= 480 ? say("Grounded: the phone is locked for " + lenText(k) + ". Emergency calls still work.", [shutFor(k, "Grounded")]) : say("Grounded until " + (k >= 1440 ? new Date(until(k)).toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" }) : clk(minNow + k)) + ": only calls work. Say “ungrounded” to end it.", [{ type: "config", patch: { modeNow: { name: "Grounded", until: until(k), allowApps: [], noInternet: false } } }]); n = n && Math.min(n, 43200); return n ? go(n) : { say: "", actions: [], ask: { question: "For how long?", options: [[180, "Rest of the evening"], [1440, "1 day"], [4320, "3 days"], [10080, "1 week"]].map(([k, l]) => ({ label: l, reply: go(k) })) } }; }
      // Days without a screen; different time on weekdays and weekends.
      { const m = /^no (?:screens?|phone|phones|devices?)\b.*\b(mon|tues|wednes|thurs|fri|satur|sun)days?\b\s*(morning|afternoon|evening|night)?/.exec(g); if (m) { const w = { morning: "6 AM to 12 PM", afternoon: "12 PM to 6 PM", evening: "6 PM to 10 PM", night: "8 PM to 11:59 PM" }[m[2]] || "12 AM to 11:59 PM"; return again("lock the phone every " + m[1] + "day from " + w); } }
      { const m = /\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?)?\b.{0,20}\b(?:on )?(?:weekdays|school days|school nights|during the week)\b.*?\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?)?\b.{0,12}\b(?:weekends?|saturday and sunday|shabbos and sunday)\b/.exec(g);
        if (m && !appIn(g)) { const mm = (n, u) => Math.round(+n * (/^m/.test(u || "") ? 1 : 60)), a = mm(m[1], m[2]), b = mm(m[3], m[4] || m[2]); return say("Screen time: " + lenText(a) + " on weekdays, " + lenText(b) + " on Saturday and Sunday.", [{ type: "dailyLimit", minutes: a }, { type: "config", patch: { "screenTime/weekendLimit": b, "screenTime/weekendDays": [0, 6] } }], { links: [place("Limits", "time", "limits")] }); } }
      // One app only at certain times: closed the rest of the time.
      { const a = appIn(g), m = a && /\bonly\b.*\bon (mon|tues|wednes|thurs|fri|satur|sun)day (night|evening|morning|afternoon)s?\b/.exec(g); if (m && !many) { const w = { morning: "8 AM to 12 PM", afternoon: "12 PM to 6 PM", evening: "6 PM to 11 PM", night: "6 PM to 11 PM" }[m[2]], day = m[1] + "day", r = again("allow " + a.l + " every " + day + " from " + w); return { ...r, say: a.l + " opens only on " + day.charAt(0).toUpperCase() + day.slice(1) + "s, " + w.replace(" to ", " to ") + ". The rest of the week it’s blocked.", actions: [{ type: "app", pkg: a.p, label: a.l, mode: "block" }, ...(r.actions || [])] }; }
        if (a && !many && /^no\b/.test(g) && /\b(?:during the week|on weekdays|on school days)\b/.test(g)) return again("block " + a.l + " every Monday, Tuesday, Wednesday, Thursday, Friday from 12 AM to 11:59 PM"); }
      if (/^(?:dont|do not) (?:block|close|lock)\b/.test(g)) { const a = appIn(g); if (a && !many) return say(shut(a) ? "Allowed " + a.l + "." : a.l + " isn’t blocked. I set it to Allowed, so nothing blocks it with a group of apps either.", [{ type: "app", pkg: a.p, label: a.l, mode: "allow" }], { last: { target: { kind: "app", pkg: a.p, label: a.l } } }); }
      if (/^(?:unblock|allow|open) (?:everything|all(?: (?:the|his|her))? apps|all of (?:it|them))$/.test(g)) { const b = apps21.filter(shut); return b.length ? yesNo("Blocked now: " + b.map((a) => a.l).slice(0, 12).join(", ") + ". Unblock all " + b.length + "? The web filter stays as it is.", "Unblock them", { say: "Unblocked " + b.length + " apps.", actions: b.map((a) => ({ type: "app", pkg: a.p, label: a.l, mode: "allow" })) }) : say("No apps are blocked on this phone, and I can’t open up the web filter: it stays as it is."); }
      if (/^make (?:it|the phone|his phone|her phone)(?: into)?(?: like)? an? (?:basic|flip|kosher|simple) phone\b/.test(g)) { const keep = apps21.filter((a) => new RegExp("\\b" + a.l.toLowerCase().replace(/[^a-z0-9 ]/g, "") + "\\b").test(g.replace(/^make .*? phone/, ""))).map((a) => a.l); const core = apps21.filter((a) => /^(phone|messages|contacts|clock|calculator|camera|maps|calendar)$/i.test(a.l) && !shut(a)).map((a) => a.l), stay = [...new Set([...keep, ...core])], off = apps21.filter((a) => !stay.includes(a.l) && !shut(a)); return off.length ? { say: "A basic phone: " + (stay.length ? stay.join(", ") : "calls and texts") + " stay. This blocks " + off.length + " apps: " + off.map((a) => a.l).slice(0, 14).join(", ") + (off.length > 14 ? " and more" : "") + ".", actions: [], ask: { question: "", options: [{ label: "Block them", reply: { say: "Done. " + (stay.length ? stay.join(", ") + " stay" : "Calls and texts stay") + "; the rest is blocked. Say “allow” and a name to bring one back.", actions: off.map((a) => ({ type: "app", pkg: a.p, label: a.l, mode: "block" })) } }, { label: "Not now", reply: { say: "OK, nothing changed.", actions: [] } }] } } : say("It already is: every other app is blocked."); }
      // Screenshots, location, camera, VPN: switching the thing itself off, not using it.
      if (/\bscreen ?shots?\b/.test(g) && (/\b(?:dont|do not|stop|no|block|prevent|cant|disable)\b/.test(g) || /\boff$/.test(g)) && !/\b(?:automatic|every)\b/.test(g)) return say("I can’t stop screenshots: Android blocks them for everyone at once, and then you couldn’t see the screen from here either. Remote control, live view and the pictures you ask for would all go black.");
      if (/\b(?:turn off|stop|disable|no more)\b.*\b(?:location|gps|tracking)\b/.test(g)) return cfg.locationEvery ? yesNo("The phone notes where it is every " + cfg.locationEvery + " minutes. Stop that? “Find it now” still works.", "Stop noting it", { say: "The phone doesn’t note where it is any more. You can still ask where it is.", actions: [{ type: "config", patch: { locationEvery: 0 } }] }) : say("The phone isn’t noting where it is. It only answers when you ask “where is he”.", [], { links: [place("Location", "device", "location")] });
      if (/\bvpns?\b/.test(g) && !/\b(?:our|lockguard|filter)\b/.test(g)) { const on = !!((cfg.restrictions || {}).vpnConfigDisabled); if (/\b(?:stop|block|dont|no|prevent)\b/.test(g) && !on) return say("He can’t add another VPN now, so nothing can replace the filter.", [restrict("vpnConfigDisabled")]); return say(on ? "No: other VPNs are blocked on this phone, so nothing can take the filter’s place." : "Right now another VPN could be added, and it would take the filter’s place.", on ? [] : [], on ? {} : { ask: { question: "", options: [{ label: "Block other VPNs", reply: { say: "He can’t add another VPN now.", actions: [restrict("vpnConfigDisabled")] } }] } }); }
      if (/^(?:can|could) (?:he|she|they|my \w+) (?:get around|bypass|beat|trick|remove|get past)\b/.test(g)) { const r0 = cfg.restrictions || {}, open = [["factoryResetDisabled", "a factory reset"], ["safeBootDisabled", "safe mode"], ["vpnConfigDisabled", "another VPN"], ["privateDnsDisabled", "private DNS"], ["dateTimeDisabled", "changing the clock"]].filter(([k]) => !r0[k]).map((x) => x[1]); return say(open.length ? "Still possible: " + open.join(", ") + ". One button closes them all." : "The usual ways are closed: factory reset, safe mode, other VPNs, private DNS and changing the clock.", [], { links: [place(open.length ? "Close them" : "Health check", "safety", "health")] }); }
      // Lost.
      if (/\b(?:lost|stole|stolen|cant find|missing)\b.*\bphone\b|\bphone\b.*\b(?:lost|stolen|missing)\b/.test(g) && !/\bring\b/.test(g)) return { say: "Let’s find it. If someone has it, lock it with a message.", actions: [], ask: { question: "What first?", options: [{ label: "Where is it?", text: "where is he" }, { label: "Make it ring", text: "ring the phone" }, { label: "Lock it with a message", reply: { say: "Locked for 8 hours (the longest one lock lasts), with “This phone is lost. Please call its owner.” on the screen.", actions: [{ type: "command", cmd: "lock", args: { minutes: 480, message: "This phone is lost. Please call its owner." } }] } }] } };
      if (/^is (?:he|she|they) (?:home|at (?:home|school|work|shul|yeshiva|camp)|there|back|out)\b/.test(g)) return again("where is he");
      // Texts and chats.
      const flip = /^(?:turn|switch) (?:on|off)\b|^(?:enable|disable)\b/.test(g); // a switch by its name: the settings part knows those
      if (!flip && /\b(?:read|see|show|check|look at|who)\b.*\b(?:texts?|texting|sms|messages|whatsapp|chats?|dms?)\b/.test(g) && !/\b(?:send|from the phone|block|status(?:es)?|stories|channels?)\b/.test(g)) { const wa = /whatsapp|chat|dm|instagram|snap/.test(g); return say(wa ? "I can’t read WhatsApp or other chats: they’re locked to everyone but the people in them. What I can do is warn you when worrying words show up on the screen (bullying, drugs, self-harm). He’s told it’s on." : cfg.textLog ? "The list of texts is kept, and you can open it here." : "The phone isn’t keeping a list of texts. Switch it on and you see who he texts with, and if you like, what they say. He’s told it’s on.", [], { links: [wa ? place("Message alerts", "safety", "msgalerts") : place("Texts", "calls", "texts")] }); }
      if (/\b(?:what|who|show)\b.*\b(?:changed|change)\b/.test(g) && !/\bto\b/.test(g)) return say("Every change is kept, with when it was made and a way back.", [], { links: [place("Activity log", "overview", "log")] });
      if (/\b(?:did|has|how (?:many times|often))\b.*\b(?:try|tried|trying|attempt)\b/.test(g)) return say("The phone notes each time a blocked app or site is tried. It’s in the phone’s log.", [], { links: [place("Phone log", "overview", "log")] });
      if (/\b(?:delete|clear|erase)\b.*\bhistory\b/.test(g)) return say("I don’t delete what was kept: that list is there for you. Turning it off is on this page.", [], { links: [place("History", "browser", "history")] });
      // Codes on an app or on the phone.
      { const a = /\b(?:pin|password|code|passcode|lock)\b/.test(g) && /\b(?:put|set|add|need|want|require)\b/.test(g) && !/\b(?:admin|administrator|master)\b/.test(g) ? appIn(g) : null; if (a && !/\bphone$/.test(g)) return { say: "I can lock " + a.l + " so it doesn’t open by itself. Tapping it shows our page, where he can ask you" + ((cfg.userMenu || {}).codes ? " or type a code you gave him." : ". (Codes on that page are off: Phone settings → Phone menu.)"), actions: [], ask: { question: "", options: [{ label: "Lock " + a.l, text: "make " + a.l + " look broken" }] }, links: [place("Codes", "security", "admincode")] };
        if (/\b(?:pin|password|passcode|screen lock)\b/.test(g) && /\bphone\b/.test(g) && /\b(?:put|set|add|change|remove)\b/.test(g)) return say("The phone’s screen lock is set on this page. I don’t take codes in the chat.", [], { links: [place("Screen lock", "security", "screen")] }); }
      if (/\bsign (?:him|her|them)? ?out\b.*\byoutube\b/.test(g)) return say("Signing in to our YouTube is off, so he’s signed out there. The real YouTube app follows the phone’s Google account.", [{ type: "config", patch: { youtubeSignIn: false } }]);
      { const a = appIn(g); if (a && /\b(?:instagram|snapchat|facebook|discord|tiktok)\b/.test(a.l.toLowerCase()) && /\b(?:but|only|just)\b.*\b(?:message|messages|messaging|chat|text|dms?)\b/.test(g)) return { say: a.l + "’s messages are inside the same app, so it can’t be blocked and still open for them. I can cover its Reels and leave the rest, or give it a short daily time.", actions: [], ask: { question: "Which one?", options: [{ label: "Cover Reels", text: "no reels" }, { label: "20 minutes a day", text: "limit " + a.l + " to 20 minutes a day" }, { label: "Block it all", text: "block " + a.l }] } }; }
      // Approving apps.
      if (/\b(?:approve|ok|okay|allow|ask me)\b.*\b(?:every|each|all|any|new)\b.*\b(?:apps?|download|install)\b/.test(g) && !/\b(?:stop|dont|without|no)\b/.test(g)) return cfg.approveNew ? say("That’s already on: a new app stays hidden until you allow it.") : say("From now on a new app stays hidden until you allow it.", [{ type: "config", patch: { approveNew: true } }]);
      if (/\b(?:stop|dont|quit)\b.*\bask(?:ing)?\b.*\bapps?\b|\binstall\b.*\bwithout asking\b/.test(g)) return say(cfg.approveNew ? "Right now every new app waits for you. You can switch that off here; I leave that one to you." : "New apps already appear by themselves on this phone.", [], { links: [place("Rules for apps", "apps", "rules")] });
      // A site he needs.
      if (/\b(?:filter|blocked|blocking)\b.*\b(?:site|website|page)\b.*\b(?:need|needs|homework|school)\b|\bwhy is (?!he|she)\w+(?:\.\w+)? (?:site )?blocked\b/.test(g) && !appIn(g)) { const s = (/\bwhy is (\S+)/.exec(g) || [])[1]; return s && s !== "the" && s !== "a" ? { say: "Either it isn’t on your list of approved sites, or it’s one of the kinds of site the filter closes. If he needs it, I can open it.", actions: [], ask: { question: "", options: [{ label: "Allow it", text: "allow " + (s.includes(".") ? s : s + (/^wikipedia/.test(s) ? ".org" : ".com")) }, { label: "Just for today", text: "let him on " + (s.includes(".") ? s : s + (/^wikipedia/.test(s) ? ".org" : ".com")) + " just for today" }] } } : say("Which site? Say “allow” and its name, like “allow khanacademy.org”, or answer his request on Home."); }
      { const m = /^allow ([a-z0-9-]+\.[a-z.]{2,})\b.*\b(?:but (?:not|no)|without)\b.*\b(videos?|pictures?|images?|photos?)\b/.exec(g); if (m) { const v = /^v/.test(m[2]); return say("Allowed " + m[1] + ", with its " + (v ? "videos" : "pictures") + " blocked.", [{ type: "site", host: m[1], mode: "allow" }, { type: "siteMedia", url: "https://" + m[1], label: m[1], ...(v ? { videos: "block" } : { pictures: "block" }) }]); } }
      // Setting up, tightening, loosening.
      if (!flip && /\b(?:tighten|stricter|strictest|crack down)\b/.test(g) && !/\b(?:youtube|website|web|filter|app)\b/.test(g)) return { say: "There are ready-made setups, from light to the strictest. Tell me the age and I’ll suggest one, or pick it yourself.", actions: [], ask: { question: "How old?", options: [["Under 10", 8], ["10 to 12", 11], ["13 to 15", 14], ["16 or older", 16]].map(([l, n]) => ({ label: l, text: "set up his phone, he is " + n })) }, links: [place("Quick setup", "overview", "setup")] };
      if (/^what (?:should|do|would) (?:i|you) (?:turn on|set|do|recommend|suggest|use)\b|\bwhat should i set\b/.test(g)) { const n = (/\b(?:is|age|aged|turned)\s+(\d{1,2})\b/.exec(g) || [])[1]; return n ? again("set up the phone for a " + n + " year old") : { say: "It depends mostly on age.", actions: [], ask: { question: "How old?", options: [["Under 10", 8], ["10 to 12", 11], ["13 to 15", 14], ["16 or older", 16]].map(([l, k]) => ({ label: l, text: "set up his phone, he is " + k })) } }; }
      if (/\b(?:caught|found|saw)\b.*\b(?:watching|looking|porn|inappropriate|bad stuff|dirty)\b/.test(g)) return { say: "That happens in a lot of homes, and it can be handled. Calm talk first, then close the way in:\n• The strict web filter, with pictures checked\n• Only the YouTube channels you pick\n• An alert if a photo on the phone may show nudity", actions: [], ask: { question: "Do these three now?", options: [{ label: "Yes, all three", reply: { say: "Done: strict filter, pictures checked and skin covered, YouTube only from channels you allow, and photo alerts on.", actions: [{ type: "config", patch: { ...(cfg.browserFilter === "off" ? {} : { browserFilter: "strict" }), safeSearch: true, safeSearchOff: false, blockImageSearch: true, pictureGuard: "skin", youtubeMode: "channels", nudityAlerts: true } }] } }, { label: "Let me choose", reply: { say: "Start here.", actions: [], links: [place("What opens", "browser", "main"), place("Pictures", "browser", "pictures"), place("YouTube", "youtube", "yt")] } }] } };
      if (/\b(?:vacation|holiday|trip|summer)\b/.test(g) && /\b(?:loosen|relax|more|easier|lighten)\b/.test(g)) return { say: "The web filter stays on. For the trip I can give more time each day, or start Travel mode.", actions: [], ask: { question: "Which one?", options: [{ label: "1 more hour a day", text: "screen time " + Math.max(1, Math.round(((st.dailyLimit || 120) + 60) / 60)) + " hours a day" }, { label: "Travel mode", text: "start travel mode" }] } };
      if (!appIn(g) && !/\d/.test(g) && /\b(?:after|finish(?:es|ed)?|done with|does|did)\b.*\b(?:homework|chores|cleaning)\b/.test(g) && !lengthOf(g.replace(/.*homework/, "")) || /\bwhen (?:he|she|they) (?:finish|is done|does)/.test(g)) return say("I can’t see when homework is done. Two ways: tell me “give him an hour” when he shows you, or add “Homework” as a chore. He taps “I did it”, you approve, and the time is added.", [], { links: [place("Earn extra time", "time", "limits")] });
      if (/\bsame\b.*\b(?:rules|settings|setup)\b.*\b(?:all|every|other|both|kids|phones)\b/.test(g)) return say("Save this phone’s settings as a template, then apply it to the others. Or open another phone and use Clone settings there.", [], { links: [place("Quick setup", "overview", "setup")] });
      if (/\b(?:forgot|lost|dont (?:know|remember))\b.*\b(?:admin|master|administrator)?\s*(?:code|pin|password)\b/.test(g)) return say("You can set a new administrator code on this page. The phone also has its own recovery code, under Home → This phone.", [], { links: [place("Codes", "security", "admincode"), place("Recovery code", "overview", "phone")] });
      if (/\b(?:wife|husband|spouse|mother|father|mom|dad|partner)\b.*\b(?:access|login|log in|account|see (?:this|it)|too)\b/.test(g) && !/\bcall|text\b/.test(g)) return say("Give them their own login under Settings → Other parents. They can look only, or change things too.", [], { links: [{ label: "Settings", href: "#settings" }] });
      if (/\bremind me\b/.test(g)) return say("I can’t send reminders. I can do the thing itself at that time: try “give him 30 more minutes tomorrow at 5 PM”.");
      if (/^what time is it\b/.test(g)) return say("It’s " + clk(minNow) + ".");
      if (/^how much (?:does|do|is|will) (?:this|it|you|lockguard)\b.*\bcost|^is (?:this|it) free\b/.test(g)) return say("LockGuard doesn’t charge you anything, and neither do I.");
      if (/\b(?:you(?: are|re)?|ur)\s+(?:so |very |really )?(?:stupid|dumb|useless|an? idiot|bad at this|not helpful)\b|^why (?:didnt|dont) you (?:answer|understand|listen)\b/.test(g)) return say("Sorry about that. Tell me what you wanted in a few plain words, like “block TikTok on school nights”, and I’ll get it done.");
      if (/^(?:can you |could you )?call (?:me|him|her)\b/.test(textO.toLowerCase())) return say("I can’t make calls. I can put a message on his phone at once: “tell him to call me”.");
    }
    // "Why can't he open TikTok?" → what is really in the way.
    if (/^(?:why|how come)\b/.test(g) && /\b(?:cant|cannot|can not|doesnt|isnt|wont|not)\b/.test(g)) { const a = appIn(g); if (a) return again((his === "her" ? "she" : "he") + " says " + a.l + " doesnt work"); }
    // Bedtime: later, earlier, or to a time.
    if (!many && /\bbed ?time\b/.test(g) && !/\b(?:off|remove|cancel|delete|no bedtime|when|what|is)\b/.test(g)) {
      const b = st.bedtime, shift = /\b(later|earlier|sooner)\b/.exec(g), n = lengthOf(g);
      if (shift && n && b) { const from = toM(b.from) + (shift[1] === "later" ? n : -n); return say("Bedtime starts at " + clk(from) + " now (it was " + clk(toM(b.from)) + ") and still ends at " + clk(toM(b.to)) + ".", [{ type: "bedtime", schedule: { ...b, from: hm(from) } }], { why: "moved the start of bedtime" }); }
      if (shift && !b) return say("There’s no bedtime set yet. Tell me one, like “bedtime 9 PM to 7 AM”.");
      const to = /\b(?:to|at|be|is)\s+(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)$/.exec(g);
      if (to && b && /\b(?:make|move|set|change|push|put)\b/.test(g)) { const from = clockOf(to[1], true); return say("Bedtime starts at " + clk(from) + " now (it was " + clk(toM(b.from)) + ") and still ends at " + clk(toM(b.to)) + ".", [{ type: "bedtime", schedule: { ...b, from: hm(from) } }]); }
    }
    if (/^(?:can|may|does|do|is) (?:he|she|they|my \w+)\b.*\b(?:use|on|have|open)\b.*\bphone\b.*\b(?:at night|all night|after bedtime|in the night|late)\b/.test(g)) return st.bedtime ? say("No. It locks from " + clk(toM(st.bedtime.from)) + " to " + clk(toM(st.bedtime.to)) + ((st.bedtime.days || []).length && st.bedtime.days.length < 7 ? st.bedtime.more ? " on some nights, and other hours on the others" : ", on the nights you chose" : ", every night") + ". Calls for help still work.", [], { links: [place("Bedtime", "time", "limits")] }) : say("Yes, nothing locks it at night. Tell me a bedtime, like “bedtime 10 PM to 7 AM”.", [], { links: [place("Bedtime", "time", "limits")] });
    // "Give him an extra half hour today": now, not at a time of day.
    if (/\b(?:extra|more|bonus)\b/.test(g) && /\b(?:give|add|let)\b/.test(g) && lengthOf(g.replace(/\b(?:today|tonight)\b/g, "")) && /\b(?:today|tonight|now)\b/.test(g) && !/\b(?:every|at \d+|tomorrow)\b/.test(g)) return again(textO.replace(/\s*\b(?:for )?(?:today|tonight|right now|now)\b/gi, ""));
    if (/\b(?:safest|safe|best|good|kosher)\b.*\b(?:messengers?|messaging|chat|texting)\b(?: apps?)?/.test(g) && !appIn(g.replace(/messenger/g, ""))) return say("The phone’s own texts are the simplest: no groups of strangers, no videos, and you can keep a log.\nWhatsApp is next, with Status, Channels and media closed (one switch each). Snapchat, Instagram, Discord and Telegram are the ones to avoid for a child.", [], { links: [place("WhatsApp switches", "apps", "rules"), place("Texts log", "calls", "texts")] });
    // "No phone at the table, 6 to 7 every night": the phone locks at that time.
    { const m = /^(?:no|without)\s+(?:phone|phones|screens?|device)\b.*?\b(?:from\s+)?(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\s*(?:to|till|until|-)\s*(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)\b(.*)$/.exec(g);
      if (m) { const eve = /night|evening|dinner|supper|table/.test(g), a = clockOf(m[1], eve || !/am/.test(m[2])), b = clockOf(m[2], eve || !/am/.test(m[2])); const days = /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b.*|\bschool (?:nights|days)\b|\bweekdays?\b|\bweekends?\b/.exec(m[3] || ""); return again("lock the phone every " + (days ? days[0].replace(/^every /, "").replace(/s\b/g, "").replace(/school (night|day)/, "weekday") : "day") + " from " + clk(a) + " to " + clk(b)); } }
      // "2 hours a week": limits are counted by the day.
      { const m = /\b(\d+(?:\.\d+)?)\s*(minutes?|mins?|hours?|hrs?)\s+(?:a|per|each|every)\s+week\b/.exec(g); if (m && !many && /\b(?:give|let|allow|limit|max|only|set|can have)\b/.test(g)) { const a = appIn(g), n = Math.max(5, Math.round((+m[1] * (/^h/.test(m[2]) ? 60 : 1)) / 7 / 5) * 5), what = a ? a.l : "the phone"; return { say: "Time is counted by the day, not by the week.", actions: [], ask: { question: "Do one of these?", options: [{ label: lenText(n) + " every day", text: "limit " + what + " to " + n + " minutes a day" }, { label: "Leave it", reply: { say: "OK, nothing changed.", actions: [] } }] } }; } }
      // A whole week: the average, against the week before, and where the time went.
      if (!many && /\b(?:week|weekly|average|on average|per day|lately|these days|last few days)\b/.test(g) && /\b(?:how (?:much|long|many hours?)|screen time|usage|average|on (?:it|his phone|her phone|the phone)|more|less)\b/.test(g) && !/\b(?:limit|allow|give|set|block|max|let|only|open|lock)\b/.test(g)) {
        const us = (ctxO.phone && ctxO.phone.usage) || {}, D0 = new Date(nowO), today = D0.getFullYear() + "-" + String(D0.getMonth() + 1).padStart(2, "0") + "-" + String(D0.getDate()).padStart(2, "0"), past = Object.keys(us).filter((k) => k < today).sort().reverse(), wk = past.slice(0, 7), old = past.slice(7, 14);
        const mm = (n) => (n >= 60 ? Math.floor(n / 60) + " h " + (n % 60 ? (n % 60) + " min" : "") : n + " min").trim(), a = appIn(g);
        const of = (k) => (a ? ((us[k].apps || []).find((y) => y.p === a.p) || {}).m || 0 : us[k].total || 0), avg = (l) => Math.round(l.reduce((s, k) => s + of(k), 0) / l.length);
        if (!wk.length) return say("I don’t have a full day of his screen time yet. It comes with each check-in.", [], { links: [place("Open Screen time", "time", "main")] });
        const n = avg(wk), diff = wk.length >= 5 && old.length >= 4 ? n - avg(old) : null, sum = {}; for (const k of wk) for (const x of us[k].apps || []) sum[x.l || x.p] = (sum[x.l || x.p] || 0) + (x.m || 0);
        const top = Object.entries(sum).sort((x, y) => y[1] - x[1]).slice(0, 4);
        return say((a ? a.l + ": " : "") + mm(n) + " a day on average over the last " + (wk.length === 1 ? "day" : wk.length + " days") + " (" + mm(wk.reduce((s, k) => s + of(k), 0)) + " in all)" + (diff === null ? "." : Math.abs(diff) < 5 ? ", about the same as the week before." : ", " + mm(Math.abs(diff)) + (diff > 0 ? " more" : " less") + " a day than the week before.") + (!a && top.length ? "\nMost of it:\n" + top.map(([l, x]) => "• " + l + ": " + mm(x)).join("\n") : ""), [], { links: [place("Open Screen time", "time", "main")] });
      }
    // "When did he use Chrome today?"
    if (!many && /\b(?:when|what times?)\b/.test(g) && /\b(?:did|was|were|has)\b/.test(g) && /\b(?:used?|using|play(?:ed)?|on|open(?:ed)?|watch(?:ed)?)\b/.test(g) && !/\b(?:block|lock|install|update|add|approve|ask|request|blocked|locked|installed|updated|added|approved|asked)\b/.test(g)) {
      const a = appIn(g) || (/\b(?:it|that)\b/.test(g) && ctxO.last && ctxO.last.target && ctxO.last.target.kind === "app" ? { p: ctxO.last.target.pkg, l: ctxO.last.target.label } : null);
      if (a) {
        const yes = /yesterday/.test(g), word = yes ? "yesterday" : "today", x0 = new Date(nowO - (yes ? 86400000 : 0)), day = x0.getFullYear() + "-" + String(x0.getMonth() + 1).padStart(2, "0") + "-" + String(x0.getDate()).padStart(2, "0");
        const u = ((ctxO.phone && ctxO.phone.usage) || {})[day], x = u && (u.apps || []).find((y) => y.p === a.p), links = { links: [place("Open Screen time", "time", "main")], last: { target: { kind: "app", pkg: a.p, label: a.l } } };
        const mw = (n) => (n >= 60 ? Math.floor(n / 60) + " h " + (n % 60 ? (n % 60) + " min" : "") : n + " min").trim();
        if (!u) return say("The phone hasn’t sent its screen time for " + word + " yet.", [], links);
        if (!x || !x.m) return say(a.l + " wasn’t used " + word + ", or for less than a minute.", [], links);
        if (!(x.w || []).length) return say(a.l + ": " + mw(x.m) + " " + word + ". The phone hasn’t sent the exact times yet.", [], links);
        const all = x.w.slice(-12);
        return say(a.l + ", " + mw(x.m) + " " + word + ":\n" + all.map((p) => "• " + clk(p[0]) + ", for " + mw(p[1])).join("\n") + (x.w.length > all.length ? "\nThese are the last " + all.length + "." : ""), [], links);
      }
    }
    // How much was he on it?
    if (!many && /^(?:how (?:much|long)|what did (?:he|she|they)|what(?:s| is| was) (?:his|her|their) (?:screen time|usage) (?:today|yesterday)|screen time (?:today|yesterday)|what has (?:he|she|they))\b/.test(g) && /\b(?:today|yesterday|on|use|used|using|play|played|do|did|doing|screen time|usage|spend|spent)\b/.test(g) && !/\b(?:extra|left|more|allowed|get|limit|bonus|site|website|search|call)/.test(g)) {
      const us = (ctxO.phone && ctxO.phone.usage) || {}, days = Object.keys(us).sort();
      const ymdU = (n) => { const x = new Date(nowO - n * 86400000); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0") + "-" + String(x.getDate()).padStart(2, "0"); };
        const day = ymdU(/yesterday/.test(g) ? 1 : 0), u = us[day], a = appIn(g) || (/\b(?:it|that)\b/.test(g) && ctxO.last && ctxO.last.target && ctxO.last.target.kind === "app" ? { p: ctxO.last.target.pkg, l: ctxO.last.target.label } : null), word = /yesterday/.test(g) ? "yesterday" : "today";
      const mm = (n) => (n >= 60 ? Math.floor(n / 60) + " h " + (n % 60 ? (n % 60) + " min" : "") : n + " min").trim();
      const lastU = days.filter((k) => k < day).pop();
        if (!u && lastU) return say("The phone hasn’t sent its screen time for " + word + ". The last day before it is " + new Date(lastU + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }) + ": " + mm(us[lastU].total) + ".", [], { links: [place("Open Screen time", "time", "main")] });
        if (!u) return say("The phone hasn’t sent its screen time yet. It comes with each check-in.", [], { links: [place("Open Screen time", "time", "main")] });
      if (a) { const x = (u.apps || []).find((y) => y.p === a.p); return say(x && x.m ? a.l + ": " + mm(x.m) + " " + word + ", of " + mm(u.total) + " in all." : a.l + " wasn’t used " + word + ".", [], { last: { target: { kind: "app", pkg: a.p, label: a.l } } }); }
      return say(mm(u.total) + " on the phone " + word + (st.dailyLimit ? " (the limit is " + mm(st.dailyLimit) + " a day)" : "") + "." + ((u.apps || []).length ? "\n" + u.apps.slice(0, 6).map((x) => "• " + (x.l || x.p) + ": " + mm(x.m)).join("\n") : ""), [], { links: [place("Open Screen time", "time", "main")] });
    }
    // Modes: School, Bedtime, Travel or the parent's own; "only calls"; "only music for an hour".
    {
      const modes = Array.isArray(cfg.modes) && cfg.modes.length ? cfg.modes : [{ name: "School", allowApps: [] }, { name: "Bedtime", allowApps: [], noInternet: true }, { name: "Travel", allowApps: appsWith(/\bmaps\b|waze|spotify|music|24 ?six/i) }];
      const start = (x, n) => say(x.name + " is on until " + clk(minNow + n) + (n >= 1440 ? " (" + lenText(n) + ")" : "") + ". Only calls" + ((x.allowApps || []).length ? " and " + (x.allowApps || []).map((p) => (apps21.find((a) => a.p === p) || {}).l || p).join(", ") : "") + " open" + (x.noInternet ? ", with no internet" : "") + ". Say “end " + x.name.toLowerCase() + "” to stop it sooner.", [{ type: "config", patch: { modeNow: { name: x.name, until: until(n), allowApps: x.allowApps || [], noInternet: !!x.noInternet } } }]);
      const askLen = (x) => ({ say: "", actions: [], ask: { question: "For how long?", options: [[60, "1 hour"], [120, "2 hours"], [240, "4 hours"], [43200, "Until I end it"]].map(([n, l]) => ({ label: l, reply: n === 43200 ? { ...start(x, n), say: x.name + " is on until you end it." } : start(x, n) })) } });
      if (cfg.modeNow && cfg.modeNow.until > nowO && /^(?:end|stop|turn off|finish|cancel|exit|leave)\b/.test(g) && (/\bmode\b/.test(g) || g.includes(String(cfg.modeNow.name).toLowerCase()))) return say(cfg.modeNow.name + " is over. Everything works as usual again.", [{ type: "config", patch: { modeNow: null } }]);
      const named = modes.find((x) => new RegExp("\\b" + String(x.name).toLowerCase().replace(/[^a-z0-9 ]/g, "") + "\\s+mode\\b").test(g));
      if (named && /\b(?:put|start|turn on|switch|set|go|use|enable|activate|do)\b/.test(g) && !/\bevery\b|\bset up\b/.test(g)) { const n = lengthOf(g); return n ? start(named, n) : askLen(named); }
      if (/^(?:only|just|nothing but|allow only|let (?:him|her|them) only)\s+(?:(?:make |take )?(?:phone )?calls?|call)\b/.test(g) && !appIn(g) && !/\b(?:from|to|with|mom|dad|contacts?|numbers?|family)\b/.test(g)) { const x = { name: "Calls only", allowApps: [] }, n = lengthOf(g); return n ? start(x, n) : askLen(x); }
      if (/\bmusic\b/.test(g) && /\b(?:nothing else|only|just)\b/.test(g) && !/\byoutube music\b/.test(g)) { const m = appsWith(/spotify|24 ?six|music|zing|naki|pandora|deezer|tidal/i).filter((p) => !/youtube(?!.*music)/.test(p)); if (m.length) { const x = { name: "Music only", allowApps: m.slice(0, 8) }, n = lengthOf(g); return n ? start(x, n) : askLen(x); } }
    }
    // "Close Google but keep it running for the car": closed when it is opened, not frozen, so Android Auto keeps its voice.
    if (!many && /\bgoogle\b/.test(g) && !/\bgoogle (?:maps?|play|phone|photos|drive|docs|voice|pay|wallet|calendar|chrome|meet|messages|home|earth|translate|keep|news)\b/.test(g) && /\b(?:close|lock|block|shut|stop)\b/.test(g) && /\b(?:keep|keeps|keeping|leave|leaving|still|stays?|without breaking|not break)\b/.test(g) && /\b(?:background|running|car|android auto|auto|voice|gemini|hey google|assistant)\b/.test(g)) {
      const G = "com.google.android.googlequicksearchbox", was = (cfg.apps || {})[G] || {};
      if (was.mode === "broken" && was.onTap === "close") return say("The Google app is already set that way: it’s closed when somebody opens it, and it keeps running for Android Auto and Gemini.");
      return say("The Google app is closed the moment somebody opens it, and it keeps running, so the voice in Android Auto and Gemini should keep working. It’s a weaker lock than freezing it: it depends on LockGuard’s screen watcher.", [{ type: "app", pkg: G, label: "Google", mode: "broken", onTap: "close" }], { last: { target: { kind: "app", pkg: G, label: "Google" } } });
    }
    // "Make Facebook unusable but leave the icon."
    if (/\b(?:leave|keep|with)\b.{0,14}\bicon\b/.test(g) && /\b(?:unusable|not (?:work|open|usable)|locked?|cant|stop(?:s|ped)? working|block)\b/.test(g)) { const a = appIn(g); if (a) return again("make " + a.l + " look broken"); }
    // Pictures that go away completely: swimwear, short clothing, any person.
    if (!many && /\b(?:pictures?|pics?|images?|photos?)\b/.test(g) && /\b(?:dont|do not|no|hide|block|stop|remove|delete|filter|without|get rid|take (?:out|away))\b/.test(g) && !/\b(?:camera|gallery|taking|take pictures|send(?:ing)?|whatsapp|unblock)\b/.test(g)) {
      const level = /\b(?:swim ?(?:wear|suits?)|bathing suits?|bikinis?|underwear|lingerie|shirtless|(?:no|without) (?:a )?shirts?)\b/.test(g) ? "swim"
        : /\b(?:shorts|short (?:clothes|clothing|skirts?|dress(?:es)?|sleeves?)|mini ?skirts?|sleeveless|bare (?:arms|legs|shoulders)|immodest(?:ly)?|not (?:modest|dressed modestly))\b/.test(g) ? "short"
        : /\b(?:skin|cover|men and women|women and men)\b/.test(g) ? (/\b(?:men and women|women and men)\b/.test(g) && !/\b(?:skin|cover)\b/.test(g) ? "people" : "")
        : /\b(?:women|woman|ladies|lady|females?)\b/.test(g) ? "women"
        : /\b(?:people|persons?|humans?|anyone|anybody)\b/.test(g) && !/\b(?:other people|from people)\b/.test(g) ? "people" : "";
      if (level) {
        // What each choice covers: "women" takes swimwear with it, but not a man in shorts.
        const holds = { nudity: ["nudity"], swim: ["nudity", "swim"], short: ["nudity", "swim", "short"], women: ["nudity", "swim", "women"], people: ["nudity", "swim", "short", "women", "people"] }, on = (cfg.pictureGuard || "off") !== "off", now = cfg.pictureRemove || "nudity", link = { links: [place("Pictures", "browser", "pictures")] };
        if (cfg.blockImages) return say("Pictures are already hidden on every web page, so there’s nothing to see.", [], link);
        if (on && holds[now].includes(level)) return say("That’s already on: " + ({ swim: "nudity and swimwear are", short: "nudity, swimwear and short clothing are", women: "swimwear and every picture with a woman are", people: "every picture with a person is" })[now] + " removed from web pages.", [], link);
        return say("From the next check-in, " + ({ swim: "pictures with swimwear, underwear or no shirt are removed from web pages, along with nudity.", short: "pictures with shorts, short skirts or bare shoulders are removed from web pages, along with swimwear and nudity. Some pictures that are fine will go with them.", women: "any picture with a woman is removed from web pages, along with swimwear and nudity. Pictures of men stay when their faces are clear; when the phone can’t tell, the picture goes.", people: "any picture with a person in it is removed from web pages. Food, places and things stay." })[level] + " It works on web pages, not inside apps.", [{ type: "config", patch: { ...(on ? {} : { pictureGuard: "nudity" }), pictureRemove: level } }], link);
      }
    }
    // "Black out the whole person, clothes and all": the outline is all that is left.
    if (!many && /\b(?:cover|black(?:en)?|blank|grey|gray|block|hide|blur)\b/.test(g) && /\b(?:whole|entire|full|complete(?:ly)?|total(?:ly)?|outline|clothes and all|(?:with|including|and) (?:the |their |her |his )?clothes|head to toe)\b/.test(g) && /\b(?:person|people|persons|body|bodies|women|woman|girls?|ladies|lady|females?|men|man|males?|guys?|everyone|everybody|outline)\b/.test(g) && !/\b(?:phone|app|site|website|screen)\b/.test(g)) {
      const who = /\b(?:women|woman|girls?|ladies|lady|females?)\b/.test(g) ? (/\b(?:men|man|males?|guys?)\b/.test(g) ? "all" : "women") : /\b(?:men|man|males?|guys?)\b/.test(g) ? "men" : "all", link = { links: [place("Pictures", "browser", "pictures")] };
      if (cfg.blockImages) return say("Pictures are already hidden on every web page, so there’s nothing to see.", [], link);
      if (cfg.pictureGuard === "skin" && cfg.coverWhole && ["all", who].includes(cfg.skinWho || "all")) return say("That’s already on: " + ({ all: "everyone is", women: "women are", men: "men are" })[cfg.skinWho || "all"] + " covered completely in pictures on web pages.", [], link);
      return say("From the next check-in, " + ({ all: "everyone is", women: "women are", men: "men are" })[who] + " covered completely in pictures on web pages, hair and clothes too. Only the outline is left." + (who === "all" ? "" : " It goes by the face; when the phone can’t tell, it covers."), [{ type: "config", patch: { pictureGuard: "skin", coverWhole: true, skinWho: who } }], link);
    }
    // Pictures and videos.
    if (!many && /\b(?:pictures?|pics?|images?|photos?)\b/.test(g) && /\b(?:women|woman|girls|ladies|females?|men|immodest|not (?:dressed|modest)|inappropriate|skin)\b/.test(g) && /\b(?:dont|do not|no|hide|block|stop|cover|filter|without)\b/.test(g)) {
      if (cfg.blockImages) return say("Pictures are already hidden on every web page, so there’s nothing to see. That’s stricter than covering them.", [], { links: [place("Pictures", "browser", "pictures")] });
      if (cfg.pictureGuard === "skin" && (cfg.skinWho || "all") === "all") return say("Skin is already covered in every picture on web pages, for everyone, and pictures that may show nudity are hidden.", [], { links: [place("Pictures", "browser", "pictures")] });
      const who = /\b(?:women|woman|girls|ladies|females?)\b/.test(g) ? "women" : /\bmen\b/.test(g) ? "men" : "all";
      return say("From the next check-in: pictures that may show nudity are hidden, and skin is covered" + (who === "women" ? " on women" : who === "men" ? " on men" : "") + " in every other picture. The phone checks each one itself, so a few can slip by or be covered for nothing. It works on web pages, not inside apps.", [{ type: "config", patch: { pictureGuard: "skin", skinWho: who } }], { links: [place("Pictures", "browser", "pictures")] }); }
    if (!many && /\bvideos?\b/.test(g) && /\b(?:websites?|web ?pages?|web|sites?|online|internet)\b/.test(g) && /\b(?:stop|block|no|dont|disable|turn off|prevent)\b/.test(g) && !/\byoutube\b|\bstreaming\b/.test(g)) return say("Videos don’t play on web pages any more. YouTube has its own setting, and one site can still be allowed under Websites → Sites.", [{ type: "config", patch: { blockVideos: true } }]);
    // YouTube channels and songs: found on the dashboard, where the parent sees them before allowing.
    { const m = /^(?:allow|approve|unblock|add|let (?:him|her|them) (?:watch|see|have))\s+(?:the\s+)?(.{2,50}?)\s+(?:youtube )?channel\b/.exec(g.replace(/^(\w+(?: \w+){0,2}?) (?:the )?(?:youtube )?channel (?!on\b|for\b|only\b)(.{3,50})$/, "$1 $2 channel"));
      if (m && !/\b(?:this|all|every|any)\b/.test(m[1])) return say("I’ll look for “" + m[1] + "” on YouTube. Tap below, check it’s the right one, and press Allow.", [], { links: [{ label: "Find “" + m[1] + "”", g: "youtube", s: "yt", find: { kind: "channel", q: m[1] } }] }); }
    { const m = /^(?:let (?:him|her|them) (?:play|listen to|hear|have)|allow|approve|add)\s+(.{2,50}?)(?:s)?\s+(?:songs?|music|album|albums)\b/.exec(g);
      if (m && !/\b(?:youtube|all|any|every|spotify|only)\b/.test(m[1]) && !appIn(m[1])) return say("I’ll look for “" + m[1] + "” in YouTube Music. Tap below and allow one song, or everything by them.", [], { links: [{ label: "Find “" + m[1] + "”", g: "youtube", s: "music", find: { kind: "music", q: m[1] } }] }); }
    if (/\b(?:turn off|block|no|stop|close)\s+(?:the\s+)?(?:regular\s+)?youtube\b(?! music)/.test(g) && /\b(?:keep|leave|but not|except|allow|still)\b.{0,16}\b(?:youtube )?music\b/.test(g)) return again("block youtube");
    // Find it, ring it, talk to whoever has it.
    if (/\b(?:ring|make .{0,20}\b(?:ring|beep|sound|noise))\b/.test(g) && /\b(?:phone|it|tablet|device)\b/.test(g) && !/\bringer|ringtone|silent|volume|when\b/.test(g)) return say("Ringing it now, loud, even if it’s on silent. It stops when someone presses Stop, or after a minute.", [{ type: "command", cmd: "ring", args: {} }], { links: [place("See where it is", "device", "location")] });
    {
      const raw = textO.replace(/\s+/g, " ").trim();
      const m = /^(?:please\s+|can you\s+|could you\s+)?(?:send|text|message|write|show)\s+(?:(?:him|her|them|my \w+|the phone|his phone|her phone)\s+)?(?:a\s+)?(?:message|note|text)?\s*(?:to (?:him|her|them|his phone|her phone|the phone|my \w+)\s*)?(?:saying|that says|to say|:|that)\s+(.{2,280})$/i.exec(raw)
        || /^(?:please\s+|can you\s+)?(?:say|write|show|put|display)\s+(.{2,280}?)\s+on (?:his|her|the|their) (?:phone|screen)[.!]?$/i.exec(raw)
        || /^(?:please\s+|can you\s+)?(?:tell|remind)\s+(?:him|her|them|my (?:son|daughter|kid|boy|girl|child))\s+(?:that\s+)?((?:to\s+(?:come|call|go|eat|get|do|pick|bring|be|charge|clean|wake)|dinner|supper|lunch|breakfast|its?|we|im|i['’ ]?m|mom|dad|the)\b.{1,280})$/i.exec(raw);
      if (m) { const msg = m[1].replace(/^["“']|["”']$/g, "").replace(/^to\s+/i, "").trim(), text = msg.charAt(0).toUpperCase() + msg.slice(1); return say("Sent. “" + text + "” comes up on the phone at once, with a box to answer. The answer shows under Messages.", [{ type: "command", cmd: "message", args: { text: text.slice(0, 300) } }]); }
    }
    if (/^(?:let me know|tell me|alert me|notify me|warn me)\b.*\b(?:when|if)\b.*\b(?:gets?|arrives?|leaves?|reach(?:es)?|goes|comes?)\b/.test(g) && !/\bbattery|app|site\b/.test(g)) { const p = (cfg.places || []).find((x) => g.includes(String(x.name || "").toLowerCase())); return p ? say("You already get that: an alert when the phone arrives at or leaves " + p.name + "." + (cfg.locationEvery ? "" : " Switch on “Note where the phone is” for it to work."), [], { links: [place("Location", "device", "location")] }) : say("Save the place once (School, for example) and you get an alert each time the phone arrives or leaves.", [], { links: [place("Add a place", "device", "location")] }); }
    // Who can call.
    if (!many && /\b(?:strangers?|people (?:he|she|they) (?:doesnt|dont) know|unknown (?:numbers?|callers?|people)|spam|random (?:people|numbers))\b/.test(g) && /\bcall/.test(g) && /\b(?:dont|do not|no|block|stop|only)\b/.test(g)) return cfg.callsIn === "list" ? say("Strangers already can’t call: only the numbers on your list can.", [], { links: [place("Who can call", "calls", "rules")] }) : say("Only the phone’s contacts and the numbers you allow can call " + his + " now.", [{ type: "config", patch: { callsIn: "contacts" } }], { links: [place("Who can call", "calls", "rules")] });
    if (/^(?:only|just)\s+(?!let (?:him|her|them)\b)(?:let\s+)?.{2,60}\bcall\b/.test(g) && /\b(?:mom|dad|mother|father|me|us|family|parents|grandma|grandpa)\b/.test(g)) { const nums = (cfg.callNumbers || []).map((x) => x.name).filter(Boolean); return nums.length ? say("", [], { ask: { question: "Only the numbers on your list (" + nums.join(", ") + ") will be able to call. Do it?", options: [{ label: "Yes", reply: { say: "Only the numbers on your list can call " + his + " now.", actions: [{ type: "config", patch: { callsIn: "list" } }] } }, { label: "Add numbers first", reply: { say: "Add them here, then choose “Only the numbers below”.", actions: [], links: [place("Who can call", "calls", "rules")] } }] } }) : say("Add their numbers here first, then choose “Only the numbers below”. I don’t want to lock you out of calling " + his + ".", [], { links: [place("Who can call", "calls", "rules")] }); }
    // Volume.
    { const m = /\b(?:volume|loud(?:ness|er)?|sound)\b/.test(g) && /\b(?:max|maximum|limit|cap|lower|at most|no (?:more|louder) than|half)\b/.test(g) && !/\d|\b(?:when|every|video call)\b/.test(g); if (m && !many) { const n = /\bhalf\b/.test(g) ? 50 : /\bquiet|low\b/.test(g) ? 30 : 0; if (n) { const v = [30, 50, 70, 85].reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a)); return say("The volume can’t go above " + (v === 50 ? "half" : v + "%") + " now.", [{ type: "config", patch: { maxVolume: v } }]); } } }
    // Protection questions.
    if (/^(?:can|could|will) (?:he|she|they|my \w+|someone|anyone)\b.*\b(?:factory )?(?:reset|erase|wipe)\b/.test(g)) { const on = !!((cfg.restrictions || {}).factoryResetDisabled); return say(on ? "Not from Settings: factory reset is blocked." + ((cfg.frpAccounts || []).length ? " A reset from recovery mode asks for the Google account you chose." : " A reset from recovery mode (holding buttons while it starts) is still possible. Factory Reset Protection makes the phone useless after one.") : "Yes, right now it’s possible from Settings.", [], { links: [place(on ? "Extra protection" : "Block it", "security", on ? "extra" : "restrictions")] }); }
    // Things that live on a page of the dashboard.
    if (/\b(?:put|set|change|bring|go)\b.*\bback\b.*\b(?:yesterday|before|earlier|was|were|used to)\b|\b(?:restore|undo) (?:all |the )?(?:settings|everything)\b/.test(g) && !appIn(g)) return say("Settings history keeps your last 20 changes, each with a button to go back to it.", [], { links: [place("Settings history", "overview", "log")] });
    if (/\b(?:copy|clone|same|transfer)\b.*\b(?:settings|setup|rules)\b.*\b(?:phone|tablet|device)\b|\b(?:copy|clone)\b.*\bto (?:his|her|the|my) (?:brother|sister|other)/.test(g)) return say("Open the other phone and use “Clone settings” there: it copies from this one, and you pick which parts.", [], { links: [place("Clone settings", "overview", "setup")] });
    if (/\b(?:connect|join|add|put)\b.*\bwi ?-?fi\b/.test(g) && !/\bturn|off\b/.test(g)) return say("Type the network’s name and password here once, and the phone connects by itself.", [], { links: [place("Wi-Fi", "internet", "network")] });
    if (/^(?:whats?|what is|show me what) (?:he|she|they)(?:s| is| are)? ?(?:is |are )?(?:looking at|doing|watching|playing|on)\b.*\b(?:now|right now|currently)?$/.test(g) && !/\btoday|yesterday\b/.test(g) || /\bsee (?:his|her|the) screen\b/.test(g)) return say("I can take a picture of the screen, or you can watch it live.", [], { ask: { question: "", optional: true, options: [{ label: "Take a screenshot", reply: { say: "Asked for one. It shows on the dashboard in a minute.", actions: [{ type: "command", cmd: "screenshot", args: {} }] } }] }, links: [place("Watch live", "safety", "screenshots")] });
    // Updates: LockGuard's own and the apps'.
    if (/^(?:is|are) there (?:any |an |a )?(?:new )?updates?\b|\b(?:does|do) .{0,20}need (?:an )?updat/.test(g) && !appIn(g)) { const b = (ctxO.agent || {}).build, l = (ctxO.agent || {}).latest; return say(b && l && b < l ? "Yes: LockGuard build " + l + " is out, this phone has " + b + "." : b && l ? "LockGuard is up to date (build " + b + ")." : "I can’t see this phone’s version yet.", [], { ask: b && l && b < l ? { question: "", optional: true, options: [{ label: "Update it now", reply: { say: "Updating LockGuard on the phone.", actions: [{ type: "command", cmd: "updateAgent", args: {} }] } }] } : undefined, links: [place("App updates", "apps", "updates")] }); }
    // "Get him a good math app": well-known ones, installed only when the parent picks.
    { const m = /\b(?:good|nice|safe|fun|best|kosher)\s+(\w+)?\s*(?:app|game|apps|games)\b/.exec(g);
      const SHELF = { math: ["Khan Academy", "Photomath", "Prodigy Math"], reading: ["Khan Academy Kids", "Libby", "Epic"], spelling: ["Khan Academy Kids", "Duolingo ABC"], learning: ["Khan Academy", "Duolingo", "Khan Academy Kids"], language: ["Duolingo"], chess: ["Chess.com", "Lichess"], drawing: ["Sketchbook", "ibisPaint X"], kids: ["Khan Academy Kids", "PBS KIDS Games"], music: ["Simply Piano", "Metronome Beats"], puzzle: ["Sudoku", "Woodoku"], maps: ["Google Maps", "Waze"], weather: ["Weather Underground"], jewish: ["Sefaria", "Chabad.org"], torah: ["Sefaria"] };
      if (m && /\b(?:get|find|install|recommend|suggest|need|want|whats|know)\b/.test(g)) { const k = Object.keys(SHELF).find((x) => g.includes(x)); if (k) return { say: "Well-known ones for " + k + ":", actions: [], ask: { question: "Which one?", options: SHELF[k].map((n) => ({ label: n, text: "install " + n })) } }; } }
    if (/^(?:uninstall|delete)\b/.test(g) && !many) { const a = appIn(g); if (a && !/\b(?:limit|block|schedule|plan|time|rule)\b/.test(g)) return { say: "I don’t delete apps myself, because their data goes too. Blocking makes " + a.l + " disappear from the phone, and you can bring it back any time.", actions: [], last: { target: { kind: "app", pkg: a.p, label: a.l } }, ask: { question: "", optional: true, options: [{ label: "Block " + a.l, text: "block " + a.l }] }, links: [{ label: "Uninstall button", g: "apps", s: "main", p: a.p }] }; }
    // Web safety said in plain words.
    if (!many && !/^(?:turn|switch) (?:on|off)\b|^(?:enable|disable)\b/.test(g) && /\b(?:ads|advertisements?|commercials|pop ?ups)\b/.test(g) && /\b(?:keeps?|too many|lots|so many|getting|block|stop|no|remove|get rid|hate|annoying)\b/.test(g) && !/^(?:is|are|do|does|what|why)\b|\b(?:unblock|allow|show)\b/.test(g)) return cfg.blockAds ? say("Ads are already blocked on web pages and in our YouTube. Ads inside other apps can only be closed by blocking that app’s internet.") : say("Ads are blocked now, on web pages and in our YouTube. Ads inside some apps can still show.", [{ type: "config", patch: { blockAds: true } }]);
    if (!many && /\b(?:google|search|searches|searching)\b/.test(g) && /\b(?:safe|safer|clean|kosher)\b/.test(g) && !/\b(?:off|is|what|unsafe|not)\b/.test(g)) return cfg.safeSearch && !cfg.safeSearchOff ? say("SafeSearch is already on for Google, Bing and DuckDuckGo, in every browser.") : say("SafeSearch is on for Google, Bing and DuckDuckGo, in every browser.", [{ type: "config", patch: { safeSearch: true, safeSearchOff: false } }]);
    if (!many && /\b(?:incognito|private (?:tabs?|browsing|mode|window))\b/.test(g) && /\b(?:dont|do not|no|block|stop|disable|turn off|without|cant)\b/.test(g)) return say("Chrome can’t open incognito tabs any more, so everything stays in its history.", [{ type: "config", patch: { "chromePolicy/noIncognito": true } }]);
    // Kinds of site.
    {
      const KIND = [["gambling", /gambl|casino|betting/], ["drugs", /\bdrugs?\b|vap(?:e|ing)/], ["scams", /scam|phishing/], ["piracy", /pirat|torrent/], ["social", /social media|social network/], ["news", /\bnews\b/], ["shopping", /shopping/], ["dating", /dating/], ["ai", /\bai\b|chat ?bots?|artificial intelligence/], ["adult", /adult|porn|inappropriate/]];
      if (!many && /^(?:no|block|close|stop|dont allow|dont let \w+ (?:on|go to|see))\b/.test(g) && /\b(?:sites?|websites?|pages?)\b/.test(g) && !/\.[a-z]{2,}\b/.test(g)) {
        const k = KIND.find((x) => x[1].test(g));
        if (k) {
          const f = cfg.browserFilter || "off", base = ["adult", "gambling", "drugs", "scams", "piracy"], name = { adult: "Adult", gambling: "Gambling", drugs: "Drug", scams: "Scam", piracy: "Piracy", social: "Social media", news: "News", shopping: "Shopping", dating: "Dating", ai: "AI" }[k[0]] + " sites";
          const have = f === "off" || (f === "custom" ? (cfg.filterKinds || ["adult"]).includes(k[0]) : base.includes(k[0]) || (f === "strict" && k[0] === "social") || (cfg.filterExtras || []).includes(k[0]));
          if (have) return say(name + " are already closed, in every browser" + (f === "off" ? " (only the sites you approved open)" : "") + ".", [], { links: [place("What opens", "browser", "main")] });
          const key = f === "custom" ? "filterKinds" : "filterExtras";
          return say(name + " are closed in every browser from the next check-in.", [{ type: "config", patch: { [key]: [...new Set([...(cfg[key] || (f === "custom" ? ["adult"] : [])), k[0]])] } }]);
        }
      }
    }
    // Well-known sites by name: is it blocked, or open it just for today.
    {
      const SITE = { reddit: "reddit.com", espn: "espn.com", pinterest: "pinterest.com", twitch: "twitch.tv", wikipedia: "wikipedia.org", quora: "quora.com", tumblr: "tumblr.com", amazon: "amazon.com", ebay: "ebay.com", cnn: "cnn.com", twitter: "x.com", craigslist: "craigslist.org", temu: "temu.com", walmart: "walmart.com", linkedin: "linkedin.com", discord: "discord.com" };
      const w = Object.keys(SITE).find((x) => new RegExp("\\b" + x + "\\b").test(g)), dom = (/\b([a-z0-9-]+\.(?:com|org|net|edu|gov|co|tv|io|info))\b/.exec(g) || [])[1] || (w && !appIn(g) ? SITE[w] : null);
      const has = (l) => (l || []).some((x) => { const h = String((x && x.host) || x); return dom === h || dom.endsWith("." + h); });
      if (dom && w && !/\.[a-z]{2,}\b/.test(g) && /^(?:is|are)\b/.test(g) && /\b(?:blocked|allowed|open|closed|on|off)\b/.test(g)) return say(has(cfg.dnsBlocklist) ? "Yes, " + dom + " is blocked: you put it on the list." : has(cfg.dnsAllowlist) ? dom + " is allowed: you put it on the list." : (cfg.browserFilter || "off") === "off" ? "Only approved sites open on this phone, so " + dom + " is closed unless it’s on your list." : "You haven’t set anything for " + dom + ". It opens unless it’s one of the kinds of site the filter closes.", [], { links: [place("Sites", "browser", "sites")] });
      const today = /\b(?:just |only )?(?:for )?today(?: only)?\b/.test(g);
      if (dom && today && /^(?:let|allow|open|unblock|give)\b/.test(g)) return say(dom + " is open until midnight. It closes again by itself.", [{ type: "site", host: dom, mode: "allow", until: until(1440 - minNow) }]);
    }
    // "He has a test tomorrow, no games tonight."
    if (/\bno (?:games?|gaming)\b/.test(g) && /\b(?:tonight|today|until|till|this (?:evening|afternoon))\b/.test(g)) return again("block all games for " + (1440 - minNow + (/tonight|evening/.test(g) ? 420 : 0)) + " minutes");
    if (/^(?:yes|yeah|yep|sure|ok do it|do it|go ahead|no|nope)$/.test(g) && !(ctxO.last && ctxO.last.pending)) return say(/^n/.test(g) ? "OK, nothing changed." : "I’m not waiting for a yes right now. Tell me what to do and I’ll do it.");
  }
  // ---- Round 20: plain speech. Everyday, messy, typed-or-spoken requests → the plain forms below already understand ----
  const plainSpeech = (() => {
    // Abe's "plain speech" layer: turns everyday, messy, typed-or-spoken requests into the plain forms Abe's rules already
    // understand. Built from thousands of generated parent sentences (fillers, typos, slang, voice typing).
    // It only rewrites words; it never acts. When nothing matches, the message is returned unchanged.

    const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, "forty five": 45, "forty-five": 45, fifty: 50, sixty: 60, ninety: 90 };

    // Misspellings with only one sensible reading (typed fast or by voice). Longer lists live in Abe's own fixer.
    const TYPO = {
      phoen: "phone", phoone: "phone", pohne: "phone", phne: "phone", pone: "phone", fone: "phone",
      huor: "hour", hor: "hour", hors: "hours", huors: "hours", houre: "hour", hoursr: "hours", hourr: "hour", hr: "hour", hrs: "hours", hrz: "hours",
      mintes: "minutes", minuts: "minutes", minuets: "minutes", mintues: "minutes", minutse: "minutes", misn: "minutes", mnis: "minutes", mins: "minutes", min: "minutes", minuites: "minutes", minits: "minutes", mintue: "minute", minuute: "minute", minutess: "minutes",
      wfi: "wifi", wiif: "wifi", wifii: "wifi", "wi-fi": "wifi", interent: "internet", internt: "internet", intenet: "internet", internnet: "internet", intrnet: "internet",
      liit: "limit", limt: "limit", lmit: "limit", limiit: "limit", ech: "each", eahc: "each", shoudl: "should", shuold: "should", shoud: "should", ahed: "ahead", ahaed: "ahead",
      gie: "give", giv: "give", giev: "give", gve: "give", giive: "give", plaay: "play", paly: "play", stor: "store", stroe: "store", sotre: "store",
      bck: "back", bak: "back", bakc: "back", oen: "open", opne: "open", oppen: "open", opn: "open", unblok: "unblock", unbock: "unblock", unblcok: "unblock", unbllock: "unblock",
      blok: "block", blcok: "block", bock: "block", blokc: "block", bloock: "block", tunr: "turn", trun: "turn", tunn: "turn", turrn: "turn", allwo: "allow", alow: "allow", allw: "allow", alllow: "allow",
      lcok: "lock", lokc: "lock", loock: "lock", taek: "take", tkae: "take", takke: "take", awya: "away", awy: "away", awaay: "away", sht: "shut", shutt: "shut", shtu: "shut",
      dya: "day", dy: "day", daay: "day", daiyl: "daily", dialy: "daily", dailly: "daily", wnat: "want", wantt: "want", neeed: "need", nede: "need", plese: "please", pleese: "please",
      pls: "please", plz: "please", sut: "shut", tun: "turn", doont: "don't", donnt: "don't", dnot: "don't", dont: "don't", hou: "hour", housr: "hours", hrss: "hours", huors: "hours", aspa: "asap", rgiht: "right", rght: "right", rigth: "right", fien: "fine", fnie: "fine", oly: "only", olny: "only", onyl: "only", thme: "them", tehm: "them", "waht's": "what's", whatts: "whats", whhats: "whats", wahts: "whats", "he'rs": "her", hers: "her", ned: "need", nede: "need", nedd: "need", wnt: "want", waant: "want", wnat: "want", coulld: "could", culd: "could", cud: "could", coud: "could", yuo: "you", yu: "you", tae: "take", tke: "take", hur: "hour", hurs: "hours", houur: "hour", hoour: "hour", mns: "minutes", mn: "minutes", mi: "minutes", mis: "minutes", mts: "minutes", mnts: "minutes", miuntes: "minutes", mniutes: "minutes", aap: "asap", asp: "asap", asaap: "asap", wii: "wifi", wiifi: "wifi", gogle: "google", googel: "google", stre: "store", sore: "store", "dn't": "don't", "do'nt": "don't", "cant'": "can't", havve: "have", hav: "have", haev: "have", eable: "enable", enabel: "enable", catn: "can't", cnat: "can't", cnt: "can't", cant: "can't", wont: "won't", dont: "don't", shouldnt: "shouldn't", isnt: "isn't", u: "you", ur: "your", rn: "right now", tmrw: "tomorrow", tmr: "tomorrow", tonite: "tonight", nite: "night",
    };
    // Words Abe's requests are made of: a misspelling one letter (two in long words) from exactly one of these is fixed.
    const VOCAB = ["block", "unblock", "allow", "open", "close", "lock", "unlock", "phone", "internet", "wifi", "data", "minutes", "minute", "hours", "hour", "half", "each", "daily", "limit", "should", "only", "take", "away", "give", "back", "bring", "turn", "please", "thanks", "disconnect", "shut", "down", "fine", "banned", "anymore", "right", "ahead", "more", "store", "play", "grounded", "access", "allowed", "blocked", "maximum", "today", "tonight", "tomorrow", "until", "every", "again", "daughter", "enable", "disable", "using", "cannot", "can't", "want", "need", "could", "would", "have", "google", "play", "use", "remove", "screen", "hide", "kill", "stop", "okay", "alright", "another", "minutes", "while", "forever", "good", "ban", "cut", "can", "phone's"];
    // Nicknames for apps (only used when that app is on the phone).
    const NICK = { insta: "instagram", ig: "instagram", gram: "instagram", yt: "youtube", "you tube": "youtube", snap: "snapchat", sc: "snapchat", fb: "facebook", wa: "whatsapp", "whats app": "whatsapp", "what's app": "whatsapp", "what app": "whatsapp", tt: "tiktok", "tik tok": "tiktok", "tick tock": "tiktok", "tic toc": "tiktok", "tik-tok": "tiktok", "google chrome": "chrome", "play store": "play store", "google play": "play store", "app store": "app store", "net flix": "netflix", "spot if i": "spotify", "disc ord": "discord", "rob locks": "roblox", "roblocks": "roblox", "robloks": "roblox", snp: "snapchat", snpa: "snapchat", insat: "instagram", isnta: "instagram", yuotube: "youtube", whas: "whatsapp", "whas app": "whatsapp", wats: "whatsapp", "wats app": "whatsapp", ista: "instagram", insta: "instagram", "snap chat": "snapchat", spoty: "spotify", sptfy: "spotify", "app store": "play store", "the app store": "play store" };

    const KID = String.raw`(?:him|her|them|he|she|they|the kids?|my (?:son|daughter|kid|boy|girl|child)|our (?:son|daughter|kid)|the (?:boy|girl|child))`;
    const KIDS = String.raw`(?:his|her|their|the kids?'?s?|my (?:son|daughter|kid|boy|girl|child)'?s|our (?:son|daughter|kid)'?s)`;
    const DUR = String.raw`(?:\d+(?:\.\d+)?\s*(?:minutes?|hours?|days?|weeks?|m|h)\b|an? (?:hour|day|week)(?: and a half)?|half an hour|a few minutes|a couple (?:of )?hours)`;
    const STATE = String.raw`(?:on|open|allowed|blocked|locked|working|closed|off|available|ok)`;

    function lev(a, b) {
      if (Math.abs(a.length - b.length) > 2) return 9;
      const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
      for (let j = 1; j <= b.length; j++) d[0][j] = j;
      for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? d[i - 2][j - 2] + 1 : 99);
      return d[a.length][b.length];
    }
    const squash = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");

    /** Which installed app a few words name (label, nickname, or a near spelling); null when none clearly. */
    function appNamed(words, apps) {
      let w = String(words || "").toLowerCase().replace(/[’']/g, "'").replace(/^(?:the|his|her|their|my|that|this)\s+/, "").trim();
      const list0 = (apps || []).filter((a) => a && a.l);
      if (NICK[w]) w = NICK[w];
      else {
        const whole = list0.find((a) => squash(a.l) === squash(w));
        if (whole) return whole.l;
        w = w.replace(/\s+(?:app|apps|game|games|application)$/, "").trim();
        if (NICK[w]) w = NICK[w];
      }
      if (!w || w.length < 2 || w.split(/\s+/).length > 4) return null;
      const k = squash(w);
      if (!k) return null;
      const list = (apps || []).filter((a) => a && a.l);
      const exact = list.find((a) => squash(a.l) === k) || list.find((a) => squash(a.l).replace(/^google/, "") === k && k.length >= 4);
      if (exact) return exact.l;
      if (k === "playstore" || k === "googleplay") return "Play Store";
      if (k.length < 4) return null;
      const near = list.map((a) => ({ a, d: lev(k, squash(a.l)) })).filter((x) => x.d <= (k.length >= 5 ? 2 : 1) && squash(x.a.l)[0] === k[0]).sort((x, y) => x.d - y.d);
      if (near.length && (near.length === 1 || near[0].d < near[1].d)) return near[0].a.l;
      return null;
    }

    function words2num(s) {
      return s
        .replace(/\b(?:an? )?hour and a half\b/gi, "90 minutes").replace(/\bhalf an hour\b/gi, "30 minutes").replace(/\ba half hour\b/gi, "30 minutes")
        .replace(/\b(\d+) and a half hours?\b/gi, (m, n) => (+n * 60 + 30) + " minutes")
        .replace(/\b(forty[- ]five|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety)\b(?=\s*(?:more\s+)?(?:minutes?|hours?|days?|weeks?|mins?|hrs?)\b)/gi, (m) => String(NUM[m.toLowerCase().replace("-", " ")] || NUM[m.toLowerCase()] || m))
        .replace(/\b(\d+)\s*(?:hrs?|hours?|h|hr\.?)\b/gi, (m, n) => n + (n === "1" ? " hour" : " hours"))
        .replace(/\b(\d+)\s*(?:mins?|minutes?|m)\b/gi, (m, n) => n + " minutes")
        .replace(/\b(\d+)(?:hours?|minutes?)\b/gi, (m) => m.replace(/(\d+)/, "$1 "));
    }

    /**
     * The rewrite. Returns { text, changed } where text is what Abe should read.
     * apps: [{ l: label, p: package }] on the phone.
     */
    function plainSpeech(input, apps) {
      const orig = String(input || "");
      let s = orig.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
      if (!s) return { text: orig, changed: false };
      // Leave alone what other layers own: codes, setup talk, multi-step schedules with days, web addresses.
      if (/\b(?:code|pin|password)\b|https?:|\.(?:com|org|net)\b/i.test(s)) return { text: orig, changed: false };
      const hadQ = /\?\s*$/.test(s);
      const softClean = () => {
        const c = s.replace(/^(?:(?:hey|hi|yo|ok(?:ay)?|um+|uh+|hmm+|so|please|pls|plz|abe|hey abe|just|also|alright|well)\b[\s,!.]*|(?:can|could|would|will) (?:you|u)(?: please)?\s+(?!(?:tell|check|see|show|find|help)\b)|i (?:need|want|would like|'d like) (?:you|u) to\s+|go ahead and\s+)+/i, "")
          .replace(/[\s,]*(?:\b(?:please|pls|plz|thanks|thank you|thx|ty|asap|right now|for me|rn)\b|!+)+\s*$/i, "").trim();
        const c2 = /^(?:can|could|would|will) (?:you|u)\b/i.test(s) ? c.replace(/\?\s*$/, "") : c;
        return c2 && c2 !== s && !/["“”]/.test(s) ? { text: c2, changed: true } : { text: orig, changed: false };
      };
      let t = " " + s.toLowerCase() + " ";
      // Misspellings, word by word (keeps punctuation)
      t = t.replace(/[a-z'-]+/g, (w) => (Object.prototype.hasOwnProperty.call(TYPO, w) ? TYPO[w] : w));
    const appKeys = (apps || []).map((a) => squash(a.l || ""));
    t = t.replace(/[a-z']+/g, (w) => {
      if (w.length < 4 || VOCAB.includes(w) || appKeys.some((k) => k && lev(w, k) <= 2) || /^(?:[a-z]+'s|his|her|its)$/.test(w)) return w;
      const near = VOCAB.map((v) => ({ v, d: lev(w, v) })).filter((x) => x.d <= (w.length >= 6 ? 2 : 1) && x.v[0] === w[0]).sort((x, y) => x.d - y.d);
      return near.length && (near.length === 1 || near[0].d < near[1].d) ? near[0].v : w;
    });
      t = t.replace(/\b(him|them)'s\b/g, (m, w) => (w === "him" ? "his" : "their")).replace(/\bher's\b/g, "her");
      t = words2num(t).replace(/\s+/g, " ").trim();
      // Fillers at the start and the end ("can you", "i need you to", "yo", "um", "thx", "asap", "for me")
      const LEAD = /^(?:(?:hey|hi|yo|ok(?:ay)?|um+|uh+|hmm+|so|please|abe|hey abe|just|also|alright|right|well)\b[\s,!.]*|(?:can|could|would|will) you(?: please)?\s+(?!(?:tell|check|see|show)\b)|i (?:need|want|would like|'d like) you to\s+|go ahead and\s+|(?:i want|i need|i'd like) to\s+(?=(?:block|allow|unblock|lock|open|limit|give|turn|set)\b))+/;
      t = t.replace(LEAD, "");
      t = t.replace(/[\s,]*(?:\b(?:please|thanks|thank you|thx|ty|asap|right now|for me|now|immediately|quick(?:ly)?|real quick)\b|[!.]+)+\s*$/g, "").trim();
      if (!t) return { text: orig, changed: false };
      // Who it is for: "on his phone", "for the kid", "dovid's" — Abe's phone is the kid's, so these say nothing.
      t = t.replace(new RegExp(String.raw`\s+on ${KIDS} (?:phone|device)\b`, "g"), "").replace(new RegExp(String.raw`\s+for ${KID}(?=\s+for\b|\s*$)`, "g"), "");
      t = t.replace(/\s+/g, " ").trim();
      const A = (x) => appNamed(x, apps);
    if (/\b(?:after|at|from|until|till|before|every|tonight|tomorrow|weekdays?|weekends?|each night|bedtime|nights?|mornings?|evenings?|school|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|shabbos|shabbat|o'?clock|am|pm)\b|\d:\d/.test(t)) return { text: orig, changed: false };
      const out = (x) => ({ text: x + (hadQ && !/\?$/.test(x) ? "?" : ""), changed: x.toLowerCase() !== s.toLowerCase().replace(/[?!.]+$/, "") });
      let m;

      // ---- Questions about an app ----
    if ((m = t.match(new RegExp(String.raw`^(?:should i|is it (?:ok|okay|smart|a good idea|safe) (?:to|if i)|would you|do you think i should|should we)\s+(?:block|ban|allow|unblock|let (?:${KID}|[a-z]+) (?:have|use|get|on)|give (?:${KID}|[a-z]+)|get (?:${KID}|[a-z]+))\s+(.+?)\??$`)))) {
      const a = A(m[1]); if (a) return out("is " + a + " safe for kids?");
    }
    if ((m = t.match(/^(?:why|since when|how come)\s+(?:is|isn't|was|can't he|can't she|can he not)\s+(?:use\s+)?(.+?)\s+(?:blocked|closed|locked|off|not working|allowed|open|on)\??$|^when (?:does|will|is)\s+(.+?)\s+(?:open|unblock|come back|turn on|close|get blocked|lock)(?:\s+again)?\??$|^(?:[a-z]+|he|she|they|my \w+) (?:asked|is asking|wants|begged) (?:for|me for)\s+(.+?)[,.]?\s*(?:what do you think|thoughts|should i|is it ok|ok)?\??$/))) {
      const nm = m[1] || m[2] || m[3], a = A(nm);
      if (a) return out(m[3] ? "is " + a + " safe for kids?" : "is " + a + " blocked?");
    }
      if ((m = t.match(new RegExp(String.raw`^(?:is|are)\s+(.+?)\s+(${STATE})(?:\s+(?:for ${KID}|right now|on ${KIDS} phone|still))?\??$`)))) {
        const a = A(m[1]); if (a) return out("is " + a + " blocked?");
      }
      if ((m = t.match(new RegExp(String.raw`^(?:can|is)\s+(?:${KID}|[a-z]+)\s+(?:use|have|get (?:on|into)|go on|open|play|able to use|allowed (?:to use|on))\s+(.+?)\??$`)))) {
        const a = A(m[1]); if (a) return out("is " + a + " blocked?");
      }
      if ((m = t.match(/^(?:what'?s|what is) (?:going on|up|the deal|the status) with (.+?)\??$|^(?:status of|check) (.+?)\??$/))) {
        const a = A(m[1] || m[2]); if (a) return out("is " + a + " blocked?");
      }
      if (/^(?:is|are|does|can|what|why|how|when|who|which|did|has|have|should|shall|where)\b/.test(t) && !/^(?:can|could|would|will) (?:you|u)\b/.test(t)) return softClean();

      // ---- The whole phone ----
      const lockFor = (rest) => { const d = (rest || "").match(new RegExp(DUR)); return out("lock the phone" + (d ? " for " + d[0] : "")); };
      if (/^(?:(?:[a-z]+|my (?:son|daughter|kid)|the kid|he|she|they)\s+(?:is|are|'s|'re)\s+grounded,?\s*)?(?:take (?:away )?(?:his|her|their|the kids?'?s?|my [a-z]+'?s|[a-z]+'s|the)?\s*phone(?: away)?|no (?:phone|screens?|screen time|devices?)|phone off|shut (?:down |off )?(?:the |his |her )?phone(?: down| off)?|turn (?:off )?(?:the |his |her )?phone(?: off)?|lock (?:it|everything|the whole (?:phone|thing)) down|lock (?:down )?(?:the whole|his whole|her whole) phone|lock (?:his|her|their|the kid'?s|[a-z]+'s) phone|(?:he|she|they|[a-z]+) (?:is|are) grounded)\b/.test(t)
        && !/\b(?:internet|wifi|data|apps?|unlock)\b/.test(t)) {
        if (!/^lock the phone( for .+)?$/.test(t)) return lockFor(t);
      }
      // ---- The internet ----
      if ((m = t.match(new RegExp(String.raw`^(?:turn off|cut(?: off)?|kill|shut off|disable|pause|take away|block|stop|no)\s+(?:the\s+)?(?:internet|wifi|wifi and (?:mobile )?data|data and wifi|web|net|online)(?:\s+(?:access|connection))?(?:\s+on ${KIDS} phone)?\s*(?:for\s+)?(${DUR})?$|^(?:disconnect\s+(?:${KID}|[a-z]+)|(?:take (?:the )?internet (?:away )?from|cut off)\s+${KID})\s*(?:from the internet\s*)?(?:for\s+)?(${DUR})?$|^take (?:the )?(?:internet|wifi|data)(?: away)?(?: from ${KID})?\s*(?:for\s+)?(${DUR})?$|^(?:internet|wifi)\s+off\s*(?:for\s+)?(${DUR})?$`)))) {
        const d = m[1] || m[2] || m[3] || m[4];
        return out("turn off the internet" + (d ? " for " + d : ""));
      }
      // ---- The Play Store / our store ----
      if ((m = t.match(new RegExp(String.raw`^(?:give (?:${KID} )?(?:the )?|let (?:${KID} )?(?:use |into |on )?(?:the )?|open (?:up )?(?:the )?|unlock (?:the )?|allow (?:the )?|unblock (?:the )?)?(play store|google play|the play store)\s*(?:for\s+)?(${DUR})$`)))) {
        return out("open the play store for " + m[2]);
      }

      // ---- One app ----
      const tryApp = (name, then) => { const a = A(name); return a ? out(then(a)) : null; };
      let r;
      // "don't block X" (he keeps it) / "don't allow X" (he doesn't get it)
      if ((m = t.match(/^(?:do not|don't|dont|never|please don't)\s+(?:block|ban|close|lock|turn off|take away|remove|hide)\s+(.+?)$/))) {
        if ((r = tryApp(m[1], (a) => "allow " + a))) return r;
      }
      if ((m = t.match(/^(?:do not|don't|dont|never)\s+(?:allow|unblock|open|unlock|turn on|give (?:him|her|them)|let (?:him|her|them) (?:have|use|on))\s+(.+?)$/))) {
        if ((r = tryApp(m[1], (a) => "block " + a))) return r;
      }
      // Daily limits
      const LIM = [
        new RegExp(String.raw`^(?:limit|cap|set)\s+(.+?)\s+(?:to|at)\s+(${DUR})\s*(?:a|per|each|every)\s+day(?:\s+max(?:imum)?)?$`),
        new RegExp(String.raw`^(.+?)\s+(?:should (?:only )?be|only|max(?:imum)?|limit(?: of)?|limited to|daily limit(?: of)?|is)\s+(${DUR})\s*(?:a|per|each|every)\s+day(?:\s+max(?:imum)?)?$`),
        new RegExp(String.raw`^(.+?)\s+(${DUR})\s*(?:a|per|each|every)\s+day(?:\s+(?:max(?:imum)?|tops|only|limit))?$`),
        new RegExp(String.raw`^(?:only|just|max(?:imum)?|at most)\s+(${DUR})\s+(?:of|on|for)\s+(.+?)\s+(?:a|per|each|every)\s+day$`, "i"),
        new RegExp(String.raw`^(${DUR})\s+(?:a|per|each|every)\s+day\s+(?:on|of|for)\s+(.+?)$`),
        new RegExp(String.raw`^(?:max(?:imum)?|at most)\s+(${DUR})\s+(.+?)\s+(?:daily|a day|per day|each day)$`),
        new RegExp(String.raw`^(?:daily limit|day limit|a daily limit|set a daily limit)\s+(?:of\s+)?(?:for\s+|on\s+)?(.+?)\s+(?:to\s+|of\s+)?(${DUR})$`),
        new RegExp(String.raw`^(?:set |put )?(?:a )?daily limit of\s+(${DUR})\s+(?:on|for)\s+(.+?)$`),
        new RegExp(String.raw`^(?:give|let)\s+(?:${KID}\s+)?(.+?)\s+(${DUR})\s+(?:a|per|each|every)\s+day$`),
        new RegExp(String.raw`^(.+?)\s+(?:limit|max)\s+(${DUR})(?:\s+(?:a|per|each) day|\s+daily)?$`),
        new RegExp(String.raw`^(.+?)\s+(${DUR})\s+daily$`),
      ];
      for (const re of LIM) {
        if ((m = t.match(re))) {
          const durFirst = new RegExp("^" + DUR + "$").test(m[1]);
          const name = durFirst ? m[2] : m[1], d = durFirst ? m[1] : m[2];
          if ((r = tryApp(name, (a) => "limit " + a + " to " + d + " a day"))) return r;
        }
      }
      // For a while
      const FOR = [
        new RegExp(String.raw`^(?:let|allow)\s+(?:${KID}|[a-z]+)\s+(?:use|have|on|play|get on|go on|into)?\s*(.+?)\s+(?:for\s+)?(?:another\s+)?(${DUR})(?:\s+more)?$`),
        new RegExp(String.raw`^(?:${KID}|[a-z]+)\s+(?:can|may|is allowed to)\s+(?:use|have|play|go on|get on)\s+(.+?)\s+(?:for\s+)?(${DUR})$`),
        new RegExp(String.raw`^(?:give|let)\s+(?:${KID}|[a-z]+\s+)?\s*(${DUR})\s+(?:more\s+)?(?:on|of|for|with|in|to use)\s+(.+?)$`),
        new RegExp(String.raw`^(?:give|let)\s+(?:${KID}|[a-z]+)\s+(.+?)\s+(?:for\s+)?(${DUR})$`),
        new RegExp(String.raw`^(?:open|unlock|unblock|allow|enable|turn on)\s+(.+?)\s+(?:for\s+)?(?:another\s+)?(${DUR})$`),
        new RegExp(String.raw`^(${DUR})\s+(?:more\s+)?(?:of|on|for|with)\s+(.+?)$`),
        new RegExp(String.raw`^(.+?)\s+for\s+(${DUR})$`),
      ];
      for (const re of FOR) {
        if ((m = t.match(re))) {
          const durFirst = new RegExp("^" + DUR + "$").test(m[1]);
          const name = durFirst ? m[2] : m[1], d = durFirst ? m[1] : m[2];
          if (/^(?:the )?(?:phone|internet|wifi)$/.test(name)) continue;
          if (/^(?:block|close|lock|ban|stop|no|turn off|disable)\b/.test(name)) continue;
          if ((r = tryApp(name, (a) => "allow " + a + " for " + d))) return r;
        }
      }
      if ((m = t.match(/^(?:no|block)\s+(.+?)\s+for\s+(?!\d)([a-z]+)$/)) && !new RegExp("^" + DUR + "$").test(m[2]) && !A(m[2])) {
      if ((r = tryApp(m[1], (a) => "block " + a))) return r;
    }
    // Block for a while: "no tiktok for 2 hours", "block snap for an hour"
      if ((m = t.match(new RegExp(String.raw`^(?:no|block|ban|close|turn off|shut off|take away|lock)\s+(.+?)\s+for\s+(${DUR})$`)))) {
        if ((r = tryApp(m[1], (a) => "block " + a + " for " + m[2]))) return r;
      }
      // Block
      const BLOCK = [
        /^(?:block|ban|disable|turn off|shut off|shut down|switch off|close|kill|stop|cut off|cut|remove access to|block access to|lock|hide|take away|take|get rid of)\s+(?:the\s+)?(.+?)(?:\s+away)?(?:\s+(?:off (?:his|her|their|the) phone|from (?:him|her|them)|for good|forever|completely|totally|for now|anymore|any more|again))?$/,
        /^(?:no more|no)\s+(.+?)(?:\s+(?:anymore|any more|for now|for good|today|tonight))?$/,
        /^get\s+(.+?)\s+off\s+(?:his|her|their|the|my \w+'?s|[a-z]+'s)?\s*phone$/,
        /^(.+?)\s+(?:is|are)\s+(?:banned|blocked|done|over|not allowed|off limits|a no)(?:\s+now|\s+for (?:him|her|them))?$/,
        /^(.+?)\s+(?:off|gone|out|no more|blocked)$/,
        new RegExp(String.raw`^(?:i )?(?:do not|don't|dont|do not want to|don't want to) (?:want|let)\s+(?:${KID}|[a-z]+)\s+(?:to\s+)?(?:on|use|using|have|having|play|playing|go on|get on|open|be on)?\s*(.+?)(?:\s+(?:anymore|any more|at all))?$`),
        new RegExp(String.raw`^(?:${KID}|[a-z]+)\s+(?:can'?t|cannot|can not|shouldn'?t|should not|isn'?t allowed to|is not allowed to|may not|mustn'?t|won'?t)\s+(?:use|have|be on|get on|go on|play|open|access)\s+(.+?)(?:\s+(?:anymore|any more|at all|again))?$`),
        new RegExp(String.raw`^(?:${KID}|[a-z]+)\s+(?:shouldn'?t|should not|can'?t|cannot)\s+be\s+on\s+(.+?)$`),
        new RegExp(String.raw`^(?:keep|get)\s+(?:${KID}|[a-z]+)\s+off\s+(?:of\s+)?(.+?)$`),
      ];
      for (const re of BLOCK) {
        if ((m = t.match(re))) {
          const name = m[1].replace(/^(?:the|his|her)\s+/, "");
          if (/\b(?:phone|internet|wifi|filter|vpn|lockguard|lock guard|everything|all)\b/.test(name)) break;
          if ((r = tryApp(name, (a) => "block " + a))) return r;
        }
      }
      // Allow
      const ALLOW = [
        /^(?:unblock|allow|enable|unlock|unhide|open(?: up)?|turn on|switch on|restore|bring back|put back|give back|return)\s+(?:the\s+)?(.+?)(?:\s+(?:back|again|back on|for good|now))?$/,
        /^(?:turn|switch|put)\s+(.+?)\s+back(?:\s+on)?$/,
        /^(?:put|bring|give)\s+(.+?)\s+back$/,
        new RegExp(String.raw`^give\s+(?:${KID}|[a-z]+)\s+(.+?)\s+back(?:\s+again)?$`),
        new RegExp(String.raw`^(?:let|allow)\s+(?:${KID}|[a-z]+)\s+(?:to\s+)?(?:use|have|on|play|get on|go on|into|open|back on)?\s*(.+?)(?:\s+(?:again|back|now))?$`),
        new RegExp(String.raw`^(?:${KID}|[a-z]+)\s+(?:can|may|is allowed to)\s+(?:use|have|play|go on|get on|open)\s+(.+?)(?:\s+(?:again|now|back))?$`),
        /^(.+?)\s+(?:is|are)\s+(?:ok|okay|fine|allowed|good|alright)(?:\s+now|\s+again)?$/,
        /^(.+?)\s+(?:back on|on again|is back|back)$/,
        /^(.+?)\s+on$/,
      ];
      for (const re of ALLOW) {
        if ((m = t.match(re))) {
          const name = m[1].replace(/^(?:the|his|her)\s+/, "").replace(/\s+back$/, "");
          if (/\b(?:phone|internet|wifi|filter|vpn|lockguard|lock guard|everything|all|apps)\b/.test(name)) break;
          if ((r = tryApp(name, (a) => "allow " + a))) return r;
        }
      }
      // Nothing of ours matched: keep the cleaned-up words only if fillers/typos were the only problem.
      return softClean();
    }

    return plainSpeech;
  })();
  {
    const ps = plainSpeech(textO, ctxO.apps || []);
    if (ps.changed && !ps.soft) { ctxO.__heard = textO; textO = ps.text; }
  }
  // ---- Round 15: voice typing. "block tick tock" (it locked the phone), "rob locks", "the tick tok app period" ----
  {
    // Spoken punctuation at the end ("period", "full stop", "question mark").
    textO = textO.replace(/\s+(?:period|full stop|comma|exclamation (?:mark|point))\s*$/i, "").replace(/\s+question mark\s*$/i, "?");
    // Two or three words that sound like one installed app's name are joined into it.
    const snd = (w) => String(w).toLowerCase().replace(/[^a-z0-9]/g, "").replace(/ph/g, "f").replace(/(?:cks|ks|kz|cs|x)/g, "x").replace(/ck/g, "k").replace(/c(?=[aou])/g, "k").replace(/(.)\1+/g, "$1");
    const lev15 = (x, y) => { const d = Array.from({ length: x.length + 1 }, (_, i) => [i]); for (let j = 1; j <= y.length; j++) d[0][j] = j; for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)); return d[x.length][y.length]; };
    const names15 = (ctxO.apps || []).filter((a) => a.l && a.l.length >= 4).map((a) => ({ a, k: snd(a.l) })).filter((x) => x.k.length >= 4);
    if (names15.length) {
      const words = textO.split(/\s+/);
      const COMMON = /^(?:the|a|an|his|her|on|for|to|and|or|app|apps|phone|every|day|from|at|in|it|him|block|allow|open|close|lock|unlock|give|let|only|no|minutes?|hours?|today|tonight|until|till)$/i;
      for (let n = 3; n >= 2; n--) {
        for (let i = 0; i + n <= words.length; i++) {
          const chunk = words.slice(i, i + n);
          if (chunk.some((w) => COMMON.test(w.replace(/[^a-z']/gi, "")))) continue;
          const joined = snd(chunk.join(""));
          if (joined.length < 4) continue;
          // Leave it alone when one of the words already is an app's name on its own.
          if (chunk.some((w) => names15.some((x) => x.k === snd(w)))) continue;
          const best = names15.map((x) => ({ ...x, d: lev15(joined, x.k) })).sort((p, q) => p.d - q.d)[0];
          if (best && best.d <= Math.max(1, Math.floor(best.k.length / 4))) {
            words.splice(i, n, best.a.l);
            i = -1; // start over on the shorter list
            if (words.length < n) break;
          }
        }
      }
      textO = words.join(" ");
    }
  }
  // ---- Round 16: questions about an app, in every shape, and his age against the app's own minimum ----
  if (!ctxO.__r16) {
    const q16 = textO.toLowerCase().replace(/[’']/g, "'").replace(/[?!.]+\s*$/, "").trim();
    const ag16 = q16.match(/\b(?:a|an|my)?\s*(\d{1,2})[- ]?(?:years?|yrs?|y\/?o)[- ]?(?:old)?\b|\b(?:he'?s|she'?s|he is|she is|they'?re|at)\s+(\d{1,2})\b(?!\s*(?:am|pm|:|min|hours?))/);
    if (ag16) { const n = +(ag16[1] || ag16[2]); if (n >= 3 && n <= 19) ctxO.__askAge = n; }
    const m16 = q16.match(/^(?:is|are)\s+(.+?)\s+(?:safe|ok|okay|good|appropriate|dangerous|bad|fine|alright)\b|^tell me about\s+(?:the\s+)?(.+?)$|^what(?:'s| is) (?:bad|wrong|dangerous) (?:about|with)\s+(.+)$|^what age is\s+(.+?)\s+for$|^(?:what|how old) (?:age )?(?:do you have to|does he have to|should he) be (?:for|to (?:use|have|get))\s+(.+)$|^what does\s+(.+?)\s+do$|^what(?:'s| is)\s+(.+?)\s+(?:app|for)$|^should i (?:let (?:him|her|them) (?:have|use|get|download)|allow)\s+(.+?)(?:\s+(?:at|for a|for an)\s+\d.*)?$/);
    const name16 = m16 && (m16.slice(1).find(Boolean) || "").replace(/^(?:the|his|her)\s+/, "").replace(/\s+(?:for (?:kids|children|a|an|my|him|her).*|at \d.*|app)$/, "").trim();
    if (name16 && name16.length >= 3 && !/\b(?:filter|internet|phone|it|this|that)\b|[./]/.test(name16)) {
      // Asked the one way Abe answers best ("is X safe for kids"): known apps get the facts, others a web search.
      if (!/\b(?:on|blocked|allowed|open|locked|set|running)\b/.test(name16)) textO = "is " + name16 + " safe for kids";
    }
  }
  // "freeze his apps if the filter stops / goes down": the name of a switch, not "stop" as in off.
  textO = textO.replace(/^(?:please\s+)?(?:turn on\s+|switch on\s+)?(?:freez(?:e|ing)|lock|pause)\s+(?:all\s+)?(?:of\s+)?(?:his|her|their|the)?\s*apps\s+(?:if|when|whenever)\s+(?:the\s+)?(?:filter|vpn|protection)\s+(?:stops|goes (?:down|off)|is (?:off|down)|drops|turns off)\b.*$/i, "turn on freeze apps if the filter stops");
  // ---- Round 17: conversation glue. "If so then unblock it", "ok so then do it", "then allow it" ----
  textO = textO.replace(/^\s*(?:(?:ok(?:ay)?|alright|fine|so|well|then|if so|if that'?s so|if that'?s the case|in that case)[\s,.]+)+(?=\w)/i, "").trim() || textO;
  if (ctxO.last && ctxO.last.target && ctxO.last.target.kind === "lockguard" && /\b(?:it|its|that|this one)\b/i.test(textO) && !/\block ?guard\b/i.test(textO) && textO.split(/\s+/).length <= 8)
    textO = textO.replace(/\b(?:it|that|this one)\b/i, "LockGuard").replace(/\bits\b/i, "LockGuard’s");
  let leaveTop = false;
  // "block insta, snap and tiktok but leave whatsapp alone", "... and keep whatsapp open", "... but not whatsapp":
  // the apps after "leave/keep/not" are left untouched (they used to be blocked too).
  {
    const lv = textO.match(/^(.+?)[,;]?\s+(?:but|and|,)\s+(?:(?:leave|keep|don'?t touch|do not touch|not)\s+)(.+?)(?:\s+(?:alone|open|as (?:it is|is)|untouched|on|allowed|the way it is))?\s*[.!]?$/i);
    if (lv && /\b(?:block|close|lock|hide|limit|turn off|no internet|shut)\b/i.test(lv[1]) && !/\b(?:except|but not|other than)\b/i.test(lv[1]) && !/\b(?:turn|filter|download|block|allow|open|give|set|install|update|lock|limit)\b/i.test(lv[2]) && lv[2].split(/\s+/).length <= 8) {
      const keepWords = lv[2].toLowerCase();
      const keepApps = (ctxO.apps || []).filter((x) => x.l && new RegExp("\\b" + String(x.l).toLowerCase().replace(/[^a-z0-9 ]/g, "").split(/\s+/)[0] + "\\b").test(keepWords));
      if (keepApps.length) {
        let main = lv[1];
        for (const a of keepApps) main = main.replace(new RegExp("(?:,\\s*|\\s+and\\s+|\\s+)?\\b" + String(a.l).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i"), "");
        if (keepApps.length) { ctxO.__leaveAlone = keepApps.map((a) => a.p); leaveTop = true; }
        textO = main.trim();
      }
    }
  }
  // "how long has he been on it today", "how much time is left on it": "it" is the app from the last message.
  if (/\b(?:how long|how much time|how many (?:minutes|hours)|time left|minutes left)\b/i.test(textO) && /\b(?:on|in|with|using|use[ds]?|for)\s+(?:it|that app|that one)\b/i.test(textO)) {
    let lbl = ctxO.last && ctxO.last.target && ctxO.last.target.kind !== "store" && ctxO.last.target.label;
    if (!lbl) {
      const mineH = (Array.isArray(ctxO.history) ? ctxO.history : []).filter((x) => x && x.me && x.text);
      for (let i = mineH.length - 1; i >= 0 && !lbl; i--) {
        const w = String(mineH[i].text).toLowerCase();
        const hit = (ctxO.apps || []).filter((x) => x.l && x.l.length > 2 && w.includes(String(x.l).toLowerCase())).sort((x, y) => y.l.length - x.l.length)[0];
        if (hit) lbl = hit.l;
      }
    }
    if (lbl) textO = textO.replace(/\b(on|in|with|using|use[ds]?|for)\s+(?:it|that app|that one)\b/i, "$1 " + lbl);
  }
  // ---- Round 12: everyday shapes of a request, then several requests in one message ----
  {
    let t12 = textO.replace(/^(?:ok(?:ay)?|so|alright|um+|well)[,\s]+(?:so[,\s]+)?/i, "");
    // "i want tiktok blocked on school days" → "block tiktok on weekdays"
    t12 = t12.replace(/^(?:i want|i'd like|i would like|i need|please make|make|let's (?:get|have))\s+(.+?)\s+(blocked|closed|allowed|unblocked|hidden)\b(.*)$/i, (m, obj, v, rest) => ({ blocked: "block", closed: "block", allowed: "allow", unblocked: "unblock", hidden: "hide" }[v.toLowerCase()]) + " " + obj + rest);
    t12 = t12.replace(/\bon school ?days\b|\bon school nights\b(?=.*\b(?:block|allow|open|close)\b)|\bschool ?days\b/gi, "on weekdays");
    // "he can use youtube after his homework from 5 to 7 but not on fridays" → "allow youtube every day except friday from 5 to 7"
    t12 = t12.replace(/^(?:he|she|they) (?:can|may|is allowed to|are allowed to) (?:use|have|play|go on|watch)\s+(.+?)\s+(?:after (?:his|her|their) (?:homework|school|chores)\s+)?(from \d.+?)(?:,?\s+but not (?:on )?(\w+?)s?)?\s*$/i, (m, app, win, not) => "allow " + app + " every day" + (not ? " except " + not : "") + " " + win);
    // "roblox only on weekends for 2 hours" → open only on Saturday and Sunday, 2 hours a day
    const ow = t12.match(/^(?:let (?:him|her|them) (?:play|use|have)\s+|allow\s+)?(.+?)\s+only on (weekends|saturdays?|sundays?|fridays?)(?:\s+for\s+(.+?))?(?:\s+a day)?\s*$/i);
    if (ow && !/,|\band\b|\bthen\b/i.test(ow[1]) && (ctxO.apps || []).some((x) => x.l && new RegExp("\\b" + String(x.l).toLowerCase().split(/\s+/)[0] + "\\b").test(ow[1].toLowerCase()))) {
      const days = /weekend/i.test(ow[2]) ? "saturday and sunday" : ow[2].replace(/s$/i, "");
      t12 = "block " + ow[1] + " and allow " + ow[1] + " every " + days + " from 12 am to 11:59 pm" + (ow[3] ? " and give " + ow[1] + " " + ow[3] + " a day" : "");
    }
    // "block images", "no pictures on web pages", "turn on block pictures": the web-page pictures switch.
    if (/^(?:please\s+)?(?:turn on\s+)?(?:block|no|hide|stop showing|remove)\s+(?:all\s+)?(?:the\s+)?(?:images|pictures|photos|pics)(?:\s+on\s+(?:web ?pages|websites|the web|the internet|sites|the browser|google|chrome))?\s*$/i.test(t12))
      return { say: "Pictures on web pages are hidden now (the filter blanks them). Apps’ own pictures aren’t affected.", actions: [{ type: "config", patch: { blockImages: true } }], why: "pictures → Block pictures on web pages" };
    if (/^(?:please\s+)?(?:show|allow|turn on|unblock|bring back)\s+(?:the\s+)?(?:images|pictures|photos|pics)(?:\s+on\s+(?:web ?pages|websites|the web|sites))?(?:\s+again)?\s*$/i.test(t12) && !/\bturn on\b.*\b(?:block|no)\b/i.test(t12))
      return { say: "Pictures on web pages show again.", actions: [{ type: "config", patch: { blockImages: false } }], why: "pictures back" };
    if (t12 !== textO) textO = t12;

    // Several requests in one message: "strict filter, safe search and no pictures", "block tiktok on weekdays and give
    // whatsapp 1 hour a day and no internet after 10". Only when the whole message on its own isn't understood.
    if (!ctxO.__split && /(?:,|\band\b|\bthen\b|\balso\b|;)/i.test(textO) && textO.length < 400) {
      const whole = assistantReply(textO, { ...ctxO, __split: true });
      const wholeOk = whole && (((whole.actions || []).length && !(whole.ask && !(whole.ask.options || []).length)) || (whole.ask && /\bwhich one\b/i.test(whole.ask.question || "")));
      if (!wholeOk) {
        const VERB = /^(?:block|unblock|allow|open|close|lock|unlock|give|let|turn (?:on|off)|set|no|limit|hide|show|make|install|update|cancel|bedtime|stop)\b/i;
        let parts = textO.split(/\s*(?:[,;]\s*(?:and\s+)?(?:also\s+)?(?:then\s+)?|\s+and\s+(?:also\s+)?(?:then\s+)?|\s+then\s+|\s+also\s+)\s*/i).map((x) => x.trim()).filter((x) => x.length > 1);
        if (parts.length >= 2 && parts.length <= 8) {
          let verb = "";
          parts = parts.map((p) => { const m = p.match(/^(turn on|turn off|block|unblock|allow|open|close|no|set|hide|show)\b/i); if (m) { verb = m[1]; return p; } return verb && !VERB.test(p) && !/\d|\b(?:only|every|a day|until|till|after|before)\b/i.test(p) && p.split(/\s+/).length <= 4 ? verb + " " + p : p; });
          const outs = parts.map((p) => ({ p, r: assistantReply(p, { ...ctxO, __split: true }) }));
          const did = outs.filter((o) => (o.r.actions || []).length);
          const asks = outs.filter((o) => !(o.r.actions || []).length && o.r.ask && (o.r.ask.options || []).length);
          if (did.length >= 2 || (did.length >= 1 && did.length + asks.length === outs.length)) {
            const lost = outs.filter((o) => !(o.r.actions || []).length && !(o.r.ask && (o.r.ask.options || []).length));
            const firstAsk = asks[0];
            return {
              say: did.map((o) => o.r.say).filter(Boolean).join("\n") + (lost.length ? "\nI didn’t understand: " + lost.map((o) => "“" + o.p + "”").join(", ") + ". Say it another way and I’ll add it." : "") + (firstAsk ? "\nAbout “" + firstAsk.p + "”: " + (firstAsk.r.say || firstAsk.r.ask.question || "") : ""),
              actions: did.flatMap((o) => o.r.actions),
              ...(firstAsk ? { ask: { ...firstAsk.r.ask, question: firstAsk.r.ask.question || "" } } : {}),
              why: "several requests in one message → each on its own (" + outs.map((o) => "“" + o.p + "”").join(", ") + ")",
            };
          }
        }
      }
    }
  }
  // ---- Round 14: what's new on the phone, the most used app, what's planned today ----
  {
    const q14 = textO.toLowerCase().replace(/[’']/g, "'").replace(/[?!.]+\s*$/, "").trim();
    const today14 = Math.floor(nowO / 86400000); // the phone reports install days the same way (UTC)
    // "what apps did he install this week", "what's new on his phone", "any new apps", "did he download anything today"
    if (/\b(?:what|which|any|did (?:he|she|they))\b.*\b(?:install(?:ed)?|download(?:ed)?|new apps?|added|get|got)\b|^what'?s new on (?:his|her|their|the) phone\b|^(?:any )?new apps\b/.test(q14) && !/\b(?:can|should|let|allow|block|how do)\b/.test(q14)) {
      const days = /\btoday\b/.test(q14) ? 1 : /\byesterday\b/.test(q14) ? 2 : /\bthis month|last month|30 days\b/.test(q14) ? 30 : 7;
      const mine14 = (ctxO.apps || []).filter((a) => !a.s);
      const dated = mine14.filter((a) => Number.isInteger(a.i));
      if (!dated.length) return { say: "His phone hasn’t sent install dates yet (that comes with the newest LockGuard). Apps he has now: " + mine14.map((a) => a.l).slice(0, 15).join(", ") + (mine14.length > 15 ? "…" : "") + ".", actions: [] };
      const fresh = dated.filter((a) => today14 - a.i < days).sort((a, b) => b.i - a.i);
      const when = days === 1 ? "today" : days === 2 ? "since yesterday" : days === 30 ? "in the last 30 days" : "in the last 7 days";
      if (!fresh.length) return { say: "No new apps " + when + ".", actions: [] };
      const ago = (i) => { const d = today14 - i; return d <= 0 ? "today" : d === 1 ? "yesterday" : d + " days ago"; };
      const held = new Set(((ctxO.phone && ctxO.phone.hidden) || []));
      return { say: "New " + when + " (" + fresh.length + "):\n" + fresh.map((a) => "• " + a.l + " (" + ago(a.i) + ")" + (held.has(a.p) ? ", hidden" : "")).join("\n"), actions: [],
        ask: fresh.length ? { question: "", optional: true, options: fresh.slice(0, 3).map((a) => ({ label: "Is " + a.l + " safe?", text: "is " + a.l + " safe" })) } : undefined, why: "install dates from the phone" };
    }
    // "what's the most used app", "what does he use the most", "top apps"
    if (/\b(?:most used|uses? (?:the )?most|spends? the most time|top apps?|favou?rite app)\b/.test(q14)) {
      const us = (ctxO.phone && ctxO.phone.usage) || {};
      const keys = Object.keys(us).sort();
      const range = /\bweek\b/.test(q14) ? keys.slice(-7) : /\byesterday\b/.test(q14) ? keys.slice(-2, -1) : keys.slice(-1);
      const tot = {};
      for (const k of range) for (const a of (us[k] && us[k].apps) || []) { tot[a.p] = tot[a.p] || { l: a.l, m: 0 }; tot[a.p].m += Number(a.m) || 0; }
      const top = Object.values(tot).sort((x, y) => y.m - x.m).slice(0, 5);
      if (!top.length) return { say: "I don’t have his screen time for that yet.", actions: [] };
      const f = (m) => m >= 60 ? Math.floor(m / 60) + " h " + (m % 60 ? (m % 60) + " min" : "") : m + " min";
      const label = /\bweek\b/.test(q14) ? "this week" : /\byesterday\b/.test(q14) ? "yesterday" : "today";
      return { say: "Most used " + label + ":\n" + top.map((x, i) => (i + 1) + ". " + x.l + ": " + f(x.m).trim()).join("\n"), actions: [], why: "screen time from the phone" };
    }
    // "is anything scheduled for today", "what's planned today", "what happens tonight"
    if (/\b(?:scheduled|planned|plans?|happening|happens)\b.*\b(?:today|tonight|tomorrow)\b|\b(?:today|tonight|tomorrow)'?s? (?:schedule|plans?)\b/.test(q14)) {
      const tom = /\btomorrow\b/.test(q14);
      const d = new Date(nowO); if (tom) d.setDate(d.getDate() + 1);
      const ymd14 = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
      const on = (ctxO.plans || []).filter((p) => p && p.on !== false && (p.date ? p.date === ymd14 : (p.days || []).includes(d.getDay())) && (!p.from || p.from <= ymd14) && (!p.to || p.to >= ymd14));
      const clk = (hm) => { const [a, m] = String(hm || "0:0").split(":").map(Number); return (a % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (a < 12 ? " AM" : " PM"); };
      const bt0 = ctxO.config && ctxO.config.screenTime && ctxO.config.screenTime.bedtime, bt = bt0 && ([bt0, ...(bt0.more || [])].find((b) => (b.days || []).includes(d.getDay())) || bt0);
      const lines = on.sort((a, b) => String(a.at).localeCompare(String(b.at))).map((p) => "• " + clk(p.at) + ": " + String(p.label || p.type).replace(/,? (?:every|today|tomorrow|on \w+).*$/i, ""));
      if (bt && bt.from && (!Array.isArray(bt.days) || !bt.days.length || bt.days.includes(d.getDay()))) lines.push("• " + clk(bt.from) + ": bedtime starts (until " + clk(bt.to) + ")");
      return { say: lines.length ? (tom ? "Tomorrow" : "Today") + ":\n" + lines.join("\n") : "Nothing planned for " + (tom ? "tomorrow" : "today") + ".", actions: [], why: "plans for that day" };
    }
  }
  // "let him use his phone until 10 tonight", "he can stay up till 10:30": tonight only, the evening lock starts later.
  {
    const su = textO.toLowerCase().match(/\b(?:let (?:him|her|them) (?:use (?:his|her|their|the) phone|stay (?:up|on)|have (?:his|her|their|the) phone)|(?:he|she|they) (?:can|may) (?:stay up|stay on|use (?:his|her|their|the) phone|have (?:his|her|their|the) phone)|push (?:back )?(?:the )?(?:lock|bedtime)(?: tonight)? to|move (?:the )?(?:lock|bedtime)(?: tonight)? to|later bedtime(?: tonight)?,? (?:at|till|until)?)\s*(?:tonight\s+)?(?:until|till|to|at)?\s*(\d{1,2})(?::(\d\d))?\s*(am|pm)?\s*(?:tonight)?\s*$/);
    if (su) {
      let H = Number(su[1]) % 12 + (su[3] === "am" ? 0 : 12); const M = Number(su[2] || 0);
      if (su[3] === "am" && Number(su[1]) === 12) H = 0;
      const today = new Date(nowO), dow = today.getDay();
      const toM = (s) => { const [a, b] = String(s || "0:0").split(":").map(Number); return a * 60 + (b || 0); };
      const lock = (ctxO.plans || []).find((p) => p && p.on !== false && p.type === "lock" && (p.days || []).includes(dow) && toM(p.at) >= 17 * 60 && toM(p.at) < H * 60 + M);
      const bed = ctxO.config && ctxO.config.bedtime;
      const want = String(H).padStart(2, "0") + ":" + String(M).padStart(2, "0");
      const clock = (hm) => { const [a, b] = hm.split(":").map(Number); return (a % 12 || 12) + (b ? ":" + String(b).padStart(2, "0") : "") + (a < 12 ? " AM" : " PM"); };
      if (!lock) return { say: bed && bed.from ? "The phone’s bedtime (" + clock(bed.from) + ") is a daily setting. To give him until " + clock(want) + " tonight only, I can’t move it for one night yet; you could pause bedtime and turn it back on later." : "Nothing locks the phone before " + clock(want) + " tonight, so he can already use it until then.", actions: [], why: "no lock before then" };
      const lockEndM = (toM(lock.at) + Math.round((Number(lock.seconds) || 0) / 60)) % 1440;
      const lenMin = ((lockEndM - (H * 60 + M)) + 1440) % 1440 || 60;
      const ymd = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0") + "-" + String(today.getDate()).padStart(2, "0");
      const at1 = toM(lock.at) + 1, un = String(Math.floor(at1 / 60)).padStart(2, "0") + ":" + String(at1 % 60).padStart(2, "0");
      const id = () => Math.random().toString(36).slice(2, 10);
      return { say: "Tonight only: “" + (lock.label || "the evening lock") + "” still starts at " + clock(lock.at) + ", I unlock right after it, and lock again at " + clock(want) + " until " + clock(String(Math.floor(lockEndM / 60)).padStart(2, "0") + ":" + String(lockEndM % 60).padStart(2, "0")) + ". Tomorrow it’s back to normal.",
        actions: [{ type: "plan", plan: { id: id(), on: true, date: ymd, at: un, type: "unlock", seconds: 0, label: "Unlock the phone, tonight at " + clock(un) } }, { type: "plan", plan: { id: id(), on: true, date: ymd, at: want, type: "lock", seconds: lenMin * 60, label: "Lock the phone, tonight at " + clock(want) } }],
        why: "later lock tonight → unlock after the usual lock, lock again later" };
    }
  }

  // "um", "so", "when YouTube opens block it", "with our screen": said the way people talk.
  textO = textO.replace(/^\s*(?:um+|uh+|so|ok(?:ay)?|well|hey abe|abe)[,.]?\s+/i, "")
    .replace(/\bwhen(?:ever)?\s+(.+?)\s+(?:opens?|is opened|starts?)\b[, ]*(?:on (?:the|his|her) phone)?[, ]*(block|close|shut)\s+it\b/i, "$2 $1");
  // "Don't let him use Maps", "he shouldn't be able to open WhatsApp": block it (never read as "let him use").
  if (!/updat/i.test(textO)) textO = textO
    .replace(/\b(?:do not|don[’']?t|dont|never)\s+(?:let|allow)\s+(?:him|her|them|my (?:son|daughter|kid|child))\s+(?:to\s+)?(?:use|open|have|play|access|go on|get on|watch|be on)\s+/i, "block ")
    .replace(/\b(?:he|she|they|my (?:son|daughter|kid|child))\s+(?:shouldn[’']?t|should not|mustn[’']?t|must not|is not allowed to|isn[’']?t allowed to|may not|is not to)\s+(?:be able to\s+)?(?:use|open|have|play|access|go on|get on|watch|be on)\s+/i, "block ")
    .replace(/^\s*(?:do not|don[’']?t|dont)\s+allow\s+(?!(?:him|her|them)\b)/i, "block ")
    .replace(/^\s*(?:please\s+)?(?:do not|don[’']?t|dont|never)\s+(?:block|close|lock)\s+/i, "unblock ");
  const viaScreen = /\s+with\s+(?:our|the|a|your|my|lockguard'?s?)\s+(?:own\s+)?(?:block(?:ed)?\s+)?(?:screen|page)\b/i;
  const saidScreen = viaScreen.test(textO);
  textO = textO.replace(viaScreen, "");
  const appsO = (ctxO.apps || []).filter((a) => a && a.p && a.p !== "com.familymdm.agent");
  const vendor = (p) => /samsung|sec\./.test(p) ? "Samsung" : /^com\.google\./.test(p) ? "Google" : /^com\.android\./.test(p) ? "Android" : p.split(".").slice(-2, -1)[0] || p;
  const sameName = (label) => appsO.filter((a) => (a.l || "").toLowerCase() === String(label || "").toLowerCase());
  const named = (a) => sameName(a.l).length > 1 ? a.l + " (" + vendor(a.p) + ")" : a.l;
  // ---- "until 7am", "till tomorrow", "until Friday", "for the rest of the day", and blocking an app FOR a while ----
  // (A timed block is a one-time plan from now, so it opens again by itself; a plain "block X" stays blocked.)
  if (!ctxO.__timed) {
    const D0 = new Date(nowO);
    const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    const pad = (n) => String(n).padStart(2, "0");
    const clock = (d) => (d.getHours() % 12 || 12) + (d.getMinutes() ? ":" + pad(d.getMinutes()) : "") + (d.getHours() < 12 ? " AM" : " PM");
    const parseUntil = (u) => {
      u = u.toLowerCase().replace(/[.!?]+$/, "").trim();
      const t = new Date(nowO);
      const tm = u.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?\b|\b(noon|midnight|morning|evening|tonight|night)\b/);
      let h = null, m = 0, ap = null;
      if (tm && tm[1]) { h = +tm[1]; m = +(tm[2] || 0); ap = tm[3] ? tm[3][0] : null; if (h > 23 || m > 59) return null; }
      else if (tm && tm[4]) { const W = { noon: [12, "p"], midnight: [12, "a"], morning: [7, "a"], evening: [6, "p"], tonight: [9, "p"], night: [9, "p"] }[tm[4]]; h = W[0]; ap = W[1]; }
      const dayW = u.match(/\b(sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?\b/);
      const tomorrow = /\btomorrow\b|\btmr\b|\btmrw\b/.test(u);
      if (h == null && !dayW && !tomorrow && !/\b(?:end of (?:the )?day|rest of (?:the )?day|bedtime)\b/.test(u)) return null;
      if (/\b(?:end of (?:the )?day|rest of (?:the )?day)\b/.test(u)) { t.setHours(24, 0, 0, 0); return t; }
      let addDays = 0;
      if (dayW) { const want = DAYS.findIndex((d) => d.startsWith(dayW[1].slice(0, 3))); addDays = (want - t.getDay() + 7) % 7 || 7; }
      else if (tomorrow) addDays = 1;
      if (h == null) { h = addDays && dayW ? 0 : 7; ap = "a"; } // "until Friday" = Friday 12 AM, "until tomorrow" = 7 AM
      let H = h % 12 + (ap === "p" ? 12 : 0);
      if (!ap && h === 12) H = 12;
      t.setDate(t.getDate() + addDays); t.setHours(H, m, 0, 0);
      if (!ap && !addDays && h <= 12) { if (t <= D0) t.setHours(H + 12); } // "until 5" = the next 5 o'clock
      if (t <= D0) t.setDate(t.getDate() + 1);
      return t;
    };
    const um = textO.match(/^(.*?)\s+(?:until|till|til|'til|untill|up to|through)\s+(.+?)\s*$/i) || textO.match(/^(.*?)\s+for\s+(the rest of (?:the )?day|the day)\s*$/i);
    if (um && !/\b(?:every|each|daily|weekdays?|weekends?|from)\b/i.test(textO)) {
      const target = parseUntil(um[2]);
      if (target) {
        // A block starts a minute from now (see below), so it ends right on time.
        const mins = Math.max(1, Math.round((target - D0) / 60000) - (/^\s*(?:please\s+)?(?:block|close|shut|hide|disable|kill|ban)\b/i.test(um[1]) ? 1 : 0));
        textO = um[1].trim() + " for " + mins + " minutes";
        ctxO.__untilNote = clock(target) + (target.getDate() !== D0.getDate() ? " " + (Math.round((new Date(target).setHours(0, 0, 0, 0) - new Date(nowO).setHours(0, 0, 0, 0)) / 864e5) === 1 ? "tomorrow" : DAYS[target.getDay()].replace(/^./, (c) => c.toUpperCase())) : "");
      }
    }
    // "block YouTube for 2 hours": up to a day it is paused, which closes it at once (a plan starts a minute later); longer is a one-time plan from now.
    const tb = textO.match(/^\s*(?:please\s+)?(block|close|shut|hide|disable|lock|kill|ban)\s+(.+?)\s+for\s+(?:the next\s+)?(\d+(?:\.\d+)?\s*(?:m|min|mins|minutes?|h|hr|hrs|hours?|d|days?|weeks?)(?:\s+and\s+\d+\s*(?:m|min|mins|minutes?))?|an? hour|half an hour|an hour and a half)\s*$/i);
    if (tb && !/^(?:the |his |her )?(?:phone|device|screen|internet|wifi|wi-fi|data|everything)\b/i.test(tb[2]) && !/\b(?:every|each|daily|at|on|from)\b/i.test(tb[2])) {
      const at = new Date(nowO + 60000);
      const r2 = assistantReply("block " + tb[2] + " today at " + (at.getHours() % 12 || 12) + ":" + pad(at.getMinutes()) + (at.getHours() < 12 ? "am" : "pm") + " for " + tb[3], { ...ctxO, __timed: true });
      if (r2 && r2.actions && r2.actions.some((a) => a.type === "plan")) {
        const durTxt = /^\d+\s*(?:m|min|mins|minutes)$/i.test(String(tb[3])) && parseInt(tb[3], 10) >= 60 && parseInt(tb[3], 10) % 60 === 0 ? (parseInt(tb[3], 10) === 60 ? "1 hour" : parseInt(tb[3], 10) / 60 + " hours") : String(tb[3]).replace(/^(\d+)\s*(?:m|min|mins)$/i, "$1 minutes").replace(/^(\d+)\s*(?:h|hr|hrs)$/i, "$1 hours").replace(/^1 hours$/, "1 hour").replace(/^1 minutes$/, "1 minute");
        const until = ctxO.__untilNote || clock(new Date(nowO + (r2.actions.find((a) => a.type === "plan").plan.seconds || 0) * 1000));
        const names = [...String(r2.say || "").matchAll(/Block (.+?) for /g)].map((x) => x[1]);
        // Closed right now, not at the next minute.
        const one = (a) => (a.type === "plan" && a.plan.type === "setting" && a.plan.seconds <= 86400 && a.plan.set && a.plan.set.apps && Object.keys(a.plan.set).length === 1 ? Object.keys(a.plan.set.apps) : null);
        const pauses = {}, rest = [];
        for (const a of r2.actions) { const l = one(a); if (!l) rest.push(a); else for (const p of l) pauses["appPauses/" + p] = { until: nowO + (a.plan.seconds + (ctxO.__untilNote ? 60 : 0)) * 1000, from: nowO }; }
        if (Object.keys(pauses).length) r2.actions = [{ type: "config", patch: pauses }, ...rest];
        return { ...r2, say: ("Blocked " + (names.length ? names.join(", ") : tb[2]) + (ctxO.__untilNote ? " until " + until : " for " + durTxt + " (until " + until + ")") + ". After that it opens again by itself.\n" + String(r2.say || "").replace(/^Planned: [^\n]*\n?/, "").replace(/^After each time it goes back to how it was\.?\n?/, "").trim()).trim(), why: "block for a while → a one-time plan from now" };
      }
    }
  }
  // ---- Everyday questions and complaints ----
  {
    const q = textO.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();
    if (/^(?:any|are there(?: any)?|got any|show(?: me)?(?: the)?|what are(?: the)?) (?:new )?requests?\??$|^anything (?:waiting|new)\??$|^what(?:'s| is) waiting\??$/.test(q)) textO = "what is he asking for";
    // "he's complaining that Chrome is slow", "he says WhatsApp isn't working": the "is something stopping it?" check.
    const cm = q.match(/^(?:my (?:son|daughter|kid)|he|she|they)(?:'s| is| are|s)? (?:complaining|saying|telling me|crying|upset|mad)(?: that| about| because)? (.+)$/);
    const slowQ = /\b(?:slow|laggy|lagging|lags|takes forever|won'?t load|doesn'?t load|not loading|loads slowly|buffering)\b/.test(q) && /\b(?:he|she|they|my (?:son|daughter|kid)|internet|phone|chrome|browser|app|it|wifi|youtube|whatsapp)\b/.test(q);
    if (slowQ) return { say: "If pages or apps are slow, it’s often the filter looking at every page. On a phone with a filtered web you can switch on “Faster internet (lighter filter)”: only site names go through the filter, so apps aren’t slowed down, and blocked sites and kinds of sites stay blocked. If it’s slow everywhere, check the phone’s Wi-Fi or signal first.", actions: [], ask: { question: "Want to look at it?", options: [{ label: "Open Faster internet (lighter filter)", go: { g: "overview", s: "status", t: "Faster internet (lighter filter)" } }] }, why: "slow → lighter filter (the parent decides: it loosens the filter)" };
    if (cm) textO = "he says " + cm[1];
    // "how do I add another phone": where that is on the dashboard
    if (/\b(?:add|set ?up|connect|enroll|put (?:it|lockguard) on)\b[^.]*\b(?:another|a new|a second|second|new|other|my other|his brother'?s?|her sister'?s?|one more)\s+(?:phone|device|tablet|kid|child)\b/.test(q))
      return { say: "To add another phone: on the dashboard open Add a device (in the menu). It shows the steps, an enrollment code and a QR code. On the new phone you install LockGuard and scan the code or type it in; the phone then shows up in your list. You can also copy this phone’s settings to it afterwards.", actions: [], why: "how to add a phone" };
    // "he deleted the app" / "he uninstalled LockGuard"
    if (/^(?:my (?:son|daughter|kid)|he|she|they) (?:deleted|removed|uninstalled|got rid of|took off)\b/.test(q)) {
      const lg = /\block ?guard|\bthe (?:app|filter|protection)\b|\byour app\b|\bthis app\b/.test(q);
      if (lg) return { say: "LockGuard can’t be removed from " + (ctxO.deviceName || "the phone") + " by him: it runs as the phone’s manager, so Android doesn’t offer Uninstall. If the phone stopped checking in, it may be off or offline" + (ctxO.phone && ctxO.phone.lastSeen ? " (last seen " + Math.max(1, Math.round((nowO - ctxO.phone.lastSeen) / 60000)) + " minutes ago)" : "") + ". If you think it was taken off another way, tell me and I’ll show what the phone last reported.", actions: [], why: "he removed LockGuard?" };
      return { say: "Which app did he delete? If you want it to stay away, I can make sure it’s blocked if he puts it back, or make every new app wait for your OK.", actions: [], ask: { question: "What should I do?", options: [{ label: "New apps wait for my OK", text: "new apps wait for my approval" }, { label: "Never mind", text: "never mind" }] }, why: "he deleted an app" };
    }
  }
  // Texting shorthand and common misspellings of the words Abe needs ("rn", "evrything", "pls"), and "Block. TikTok."
  {
    const W = { rn: "right now", atm: "right now", rite: "right", u: "you", ur: "your", r: "are", thx: "thanks", ty: "thanks", tysm: "thanks", pls: "please", plz: "please", cuz: "because", bc: "because", b4: "before", "2day": "today", "2nite": "tonight", tmr: "tomorrow", tmrw: "tomorrow", tom: "tomorrow", hrs: "hours", hr: "hour", mins: "minutes", min: "minutes", evrything: "everything", everthing: "everything", everyting: "everything", evrythng: "everything", everyhting: "everything", eveything: "everything", exept: "except", excpet: "except", excep: "except", expect: "except", evry: "every", everyday: "every day", blok: "block", blcok: "block", bloc: "block", unblok: "unblock", unblck: "unblock", alow: "allow", allw: "allow", aloud: "allowed", fone: "phone", phon: "phone", internt: "internet", interent: "internet", intrnet: "internet", wifi: "wifi", nite: "night", tonite: "tonight", minuts: "minutes", minits: "minutes", ours: "hours", houres: "hours", giv: "give", hes: "he's", shes: "she's", dont: "don't", cant: "can't", wont: "won't", isnt: "isn't", doesnt: "doesn't", shouldnt: "shouldn't", whats: "what's", wheres: "where's" };
    // "expect" only when it plainly means "except" ("everything expect whatsapp").
    textO = textO.split(/(\s+)/).map((w) => {
      const m = w.match(/^([A-Za-z0-9]+)([.,!?]*)$/);
      if (!m) return w;
      const k = m[1].toLowerCase();
      if (!(k in W)) return w;
      if (k === "expect" && !/\b(?:everything|every app|all)\s+expect\b/i.test(textO)) return w;
      if ((k === "u" || k === "r") && textO.trim().split(/\s+/).length < 3) return w;
      if (k === "tom" && !/\b(?:until|till|for|by)\s+tom\b/i.test(textO)) return w;
      return W[k] + m[2];
    }).join("");
    // "Block. TikTok." / "TURN OFF YOUTUBE": short commands typed with stops or capitals.
    if (textO.trim().split(/\s+/).length <= 5) textO = textO.replace(/([A-Za-z])\.\s+(?=[A-Za-z])/g, "$1 ").replace(/[.!]+\s*$/, "");
    if (/^[^a-z]*[A-Z]{3}[^a-z]*$/.test(textO)) textO = textO.toLowerCase();
    // "cut it down to 2 hours a day", "no more than 3 hours a day": total screen time (when no app is named)
    const cut = textO.match(/\b(?:cut (?:it |that |him |his (?:phone|screen time) )?(?:down )?to|bring (?:it|that) down to|keep (?:it|him) (?:to|at|under)|no more than|max(?:imum)?(?: of)?|at most)\s+(\d+(?:\.\d+)?\s*(?:hours?|hrs?|h|minutes?|mins?|m))\s+(?:a|per|each|every) day\b/i);
    if (cut && !appsO.some((a) => a.l && a.l.length >= 3 && new RegExp("\\b" + a.l.toLowerCase().replace(/[^a-z0-9 ]/g, "") + "\\b").test(textO.toLowerCase()))) textO = "limit his screen time to " + cut[1] + " a day";
    // "roblox for 1h", "1 hour roblox", "1h of roblox": that much time now
    const an = (n) => appsO.find((a) => (a.l || "").toLowerCase() === String(n).trim().toLowerCase());
    const D = "(\\d+(?:\\.\\d+)?\\s*(?:m|min|mins|minutes?|h|hr|hrs|hours?)|an? hour|half an hour)";
    let m1 = textO.match(new RegExp("^\\s*([a-z][\\w .+&'-]{1,30}?)\\s+for\\s+" + D + "\\s*$", "i"));
    if (m1 && an(m1[1])) textO = "allow " + m1[1] + " for " + m1[2];
    m1 = textO.match(new RegExp("^\\s*" + D + "\\s+(?:of\\s+|on\\s+)?([a-z][\\w .+&'-]{1,30}?)\\s*$", "i"));
    if (m1 && an(m1[2])) textO = "allow " + m1[2] + " for " + m1[1];
    // "give him 20 min on robloks": that app (even misspelled), not extra screen time for the whole phone.
    const lev = (x, y) => { const d = Array.from({ length: x.length + 1 }, (_, i) => [i]); for (let j = 1; j <= y.length; j++) d[0][j] = j; for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)); return d[x.length][y.length]; };
    const fuzzy = (n) => { n = String(n).trim().toLowerCase(); if (n.length < 3) return null; let best = null, bd = 9; for (const a of appsO) { const l = (a.l || "").toLowerCase(); if (!l) continue; const dd = l === n ? 0 : lev(l, n); if (dd < bd && dd <= Math.max(1, Math.floor(l.length / 3))) { bd = dd; best = a; } } return best; };
    const gv = textO.match(new RegExp("^\\s*(?:give|let)\\s+(?:him|her|them)\\s+(?:an?\\s+)?(?:extra\\s+|more\\s+)?" + D + "\\s+(?:more\\s+|extra\\s+)?(?:on|of|for|with|to play|to use)\\s+(.+?)\\s*$", "i"));
    if (gv) { const ap = fuzzy(gv[2]); if (ap) textO = "allow " + ap.l + " for " + gv[1]; }
  }
  // Round 5: the reason first, then the request ("it's his birthday, give him an extra hour"), extra time, punishments, "till 5".
  {
    let s5 = textO;
    // "30 more minutes", "an extra hour" → "30 minutes extra", "1 hour extra"
    s5 = s5.replace(/\b(\d+(?:\.\d+)?|an?|one|two|half an?)\s+(?:more|extra|additional)\s+(minutes?|mins?|hours?|hrs?)\b/gi, (m, n, u) => (/^an?$|^one$/i.test(n) ? "1" : /^two$/i.test(n) ? "2" : /^half/i.test(n) ? "30" : n) + " " + (/^half/i.test(n) ? "minutes" : u) + " extra");
    // A reason before the request: drop it when the request itself starts with give/let/lock/block…
    const why5 = s5.match(/^\s*(?:it'?s|its|he|she|they|he's|hes|she's|today|since|because|cuz|as|so|well|ok|okay)\b[^]*?[,.!]?\s+((?:give|let|lock|block|unblock|allow|take|turn|no)\s+[^]*)$/i);
    if (why5 && !appsO.some((a) => a.l && a.l.length >= 3 && why5[0].slice(0, why5[0].length - why5[1].length).toLowerCase().includes(a.l.toLowerCase()))) s5 = why5[1];
    // "punish him, no phone for 2 days", "take his phone away for a day", "no phone tonight after 8"
    s5 = s5.replace(/^\s*(?:punish (?:him|her|them)[,.]?\s*)/i, "");
    let m5 = s5.match(/^\s*(?:no (?:phone|screens?|screen time)|take (?:his|her|their|the) phone away|ground (?:him|her|them)(?: from (?:his|her|the) phone)?)\s+for\s+(.+?)\s*$/i);
    if (m5) s5 = "lock the phone for " + m5[1];
    m5 = /\btonight\b/i.test(s5) ? s5.match(/^\s*no (?:phone|screens?|screen time)\s+(?:tonight\s+)?after\s+(\d{1,2}(?::\d\d)?\s*(?:am|pm)?)\s*(?:tonight)?\s*$/i) : null;
    if (m5) { const hh = Number(m5[1].split(":")[0]) % 12 + (/am/i.test(m5[1]) ? 0 : 12); const mm = Number((m5[1].match(/:(\d\d)/) || [0, 0])[1]); const mins = ((24 * 60 - (hh * 60 + mm)) + 7 * 60) % (24 * 60) || 60; s5 = "lock the phone today at " + m5[1] + (/[ap]m/i.test(m5[1]) ? "" : " pm") + " for " + mins + " minutes"; }
    // "no games before homework, so till 5 on weekdays": blocked from midnight until then on those days
    s5 = s5.replace(/\b(?:before|until|till) (?:homework|school|dinner)(?:'s| is)?(?: (?:done|over|finished))?,?\s*(?:so\s+)?/i, "");
    m5 = s5.match(/^\s*(?:no|block)\s+(.+?)\s+(?:till|until|before)\s+(\d{1,2}(?::\d\d)?)\s*(am|pm)?\s+(?:on\s+)?(weekdays|school days|weekends|every day|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?)\s*$/i);
    if (m5) s5 = "block " + m5[1] + " on " + m5[4] + " from 12 am to " + m5[2] + " " + (m5[3] || (Number(m5[2].split(":")[0]) < 12 && Number(m5[2].split(":")[0]) > 0 ? "pm" : "am"));
    // "is he on his phone right now": the last check-in
    if (/^\s*(?:is|was) (?:he|she|they|my (?:son|daughter|kid)) (?:on|using|playing on) (?:his|her|their|the) phone(?: (?:right )?now| at the moment)?\s*\??\s*$/i.test(s5)) s5 = "when was he last online";
    textO = s5;
  }
  // Round 6: the phone's protections (Locks and codes → Extra protection), "give it back on Friday", "this week", "dumb phone".
  {
    const q6 = textO.toLowerCase().replace(/[’]/g, "'");
    const PROT = [
      ["uninstallAppsDisabled", "Block uninstalling apps", /\b(?:delet\w*|uninstall\w*|remov\w*|get rid of)\b[^.]*\bapps?\b|\bapps?\b[^.]*\b(?:delet\w*|uninstall\w*|remov\w*)\b/],
      ["factoryResetDisabled", "Block factory reset", /\b(?:factory ?reset|reset (?:the|his|her) phone|wipe (?:the|his|her) phone himself)\b/],
      ["safeBootDisabled", "Block Safe Mode", /\bsafe ?(?:mode|boot)\b/],
      ["modifyAccountsDisabled", "Block adding accounts", /\b(?:add\w*|new|other|sign in(?:to)?|log ?in(?:to)?)\b[^.]*\baccounts?\b|\baccounts?\b[^.]*\b(?:add\w*)\b/],
      ["addUserDisabled", "Block adding users", /\b(?:add\w*|new|second|another|other)\b[^.]*\b(?:users?|profiles?)\b/],
      ["installUnknownSourcesDisabled", "Block installing from unknown sources", /\b(?:unknown sources?|apk(?:s| files?)?|sideload\w*)\b/],
      ["appsControlDisabled", "Block changing apps in Settings", /\b(?:clear\w* (?:app )?(?:data|cache)|force ?stop\w*)\b/],
    ];
    const hit6 = PROT.find((x) => x[2].test(q6));
    const stop6 = /\b(?:don'?t let|dont let|do not let|stop|block|prevent|can'?t|cant|shouldn'?t|not be able|no more|disable|never)\b/.test(q6) && !/\b(?:let him|allow|unblock|enable|(?:turn off|switch off|disable|remove|cancel|undo|get rid of) (?:the )?block\w*|stop blocking|can he)\b/.test(q6.replace(/\b(?:don'?t|dont|do not) let him\b/g, ""));
    const allow6 = /\b(?:let him|allow|unblock|stop blocking|turn off|switch off|disable|remove|cancel|undo)\b/.test(q6) && !stop6;
    if (hit6 && (stop6 || allow6) && !appsO.some((a) => a.l && a.l.length >= 4 && q6.includes(a.l.toLowerCase()) && !/^(?:phone|settings|files?|contacts)$/i.test(a.l))) {
      const cfg6 = ctxO.config || {}; const cur = !!(cfg6.restrictions && cfg6.restrictions[hit6[0]]);
      if (allow6) return { say: "“" + hit6[1] + "” protects the phone, so I don’t turn it off. You can change it yourself on the dashboard (Locks and codes → Extra protection).", actions: [], guarded: true, why: "protections are never loosened by Abe" };
      if (cur) return { say: "“" + hit6[1] + "” is already on for " + (ctxO.deviceName || "this phone") + ".", actions: [], why: hit6[1] + " already on" };
      return { say: "Done: “" + hit6[1] + "” is on. " + (hit6[0] === "uninstallAppsDisabled" ? "He can’t delete apps himself now; you still can from the dashboard." : "He can’t do that himself now."), actions: [{ type: "config", patch: { restrictions: { ...(cfg6.restrictions || {}), [hit6[0]]: true } } }], why: hit6[1] + " → on" };
    }
    // "dumb phone", "flip phone", "basic phone": calls and texts only, like "he only needs calls and texts"
    const ct6 = (/\b(?:flip|basic|kosher|simple) ?phone\b/.test(q6) && /\b(?:make|turn|set|like|into|want)\b/.test(q6)) || /^\s*(?:he|she|they) (?:only )?(?:needs?|should have|can have|gets?) (?:just |only )?calls? and texts?\s*$/.test(q6) || /^\s*(?:just|only) calls? and texts?\s*$/.test(q6);
    if (ct6) {
      const keep6 = appsO.filter((a) => /dialer|\.phone\b|\.contacts|messaging|\.mms|\.sms|incallui|\.telecom/.test(a.p || "") || /^(?:phone|messages|contacts|dialer)$/i.test(a.l || ""));
      if (keep6.length) textO = "block everything except " + keep6.map((a) => a.l).join(" and ");
    }
    // "give WhatsApp back on Friday", "he can have TikTok back tomorrow": blocked until then (morning), then it opens by itself
    let m6 = q6.match(/^\s*(?:give (?:him |her )?(.+?) back|(?:he|she) (?:can|gets to|may) (?:have|use|get) (.+?) back|(.+?) (?:comes|goes) back)\s+(?:on |by )?(monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|next week)\s*(?:morning)?\s*$/);
    if (m6 && !ctxO.__r6) { const app6 = (m6[1] || m6[2] || m6[3]).trim(); return assistantReply("block " + app6 + " until " + (m6[4] === "next week" ? "monday" : m6[4]) + " at 7 am", { ...ctxO, __r6: true }); }
    // "no Roblox this week" / "take away YouTube till Sunday"
    m6 = textO.toLowerCase().match(/^\s*(?:no|block|take away|take)\s+(.+?)\s+(?:for the rest of |for |all )?this week(?:end)?\s*$/);
    if (m6 && !ctxO.__r6) return assistantReply("block " + m6[1] + " until " + (/weekend/.test(textO.toLowerCase()) ? "monday" : "sunday") + " at 7 am", { ...ctxO, __r6: true });
    m6 = textO.toLowerCase().match(/^\s*take (?:away )?(.+?)(?: away)?\s+(?:till|until)\s+(.+)$/);
    if (m6 && !ctxO.__r6) return assistantReply("block " + m6[1] + " until " + m6[2], { ...ctxO, __r6: true });
  }
  // Round 7: fillers, changing your mind in one message, "normal amount", "is the internet on".
  {
    // "at all ever", "at all", "ever again": just emphasis
    textO = textO.replace(/\b(?:at all(?: ever)?|ever again|anymore|any more|whatsoever|period)\b\s*[.!]*\s*$/i, "").replace(/\s+ever\s*$/i, "").trim();
    // "i don't want him on X" → block X
    let m7 = textO.match(/^\s*i (?:don'?t|dont|do not) want (?:him|her|them|my (?:son|daughter|kid)) (?:on|using|having|to (?:use|have|go on))\s+(.+?)\s*$/i);
    if (m7) textO = "block " + m7[1];
    // "allow tiktok. actually no, block it" / "open youtube for 30 min wait make it 20": the last word wins
    const fix7 = textO.match(/^(.*?)(?:[.,!]\s*|\s+)(?:actually(?: no)?|no wait|wait|scratch that|i mean|sorry|oops|never ?mind that)[,.]?\s+(.+)$/i);
    if (fix7 && /\b(?:allow|block|open|close|give|lock|unlock|make it|unblock|turn)\b/i.test(fix7[2])) {
      const first = fix7[1], second = fix7[2];
      const named7 = appsO.find((a) => a.l && a.l.length >= 3 && first.toLowerCase().includes(a.l.toLowerCase()));
      let s7 = second.replace(/^\s*(?:no|not that)[,.]?\s*/i, "");
      const mk = s7.match(/^\s*make it\s+(\d+\s*(?:m|min|mins|minutes?|h|hrs?|hours?)?)\s*$/i);
      if (named7 && !mk) s7 = s7.replace(/\b(?:it|that|that one)\b/i, named7.l);
      if (mk) s7 = first.replace(/\d+(?:\.\d+)?\s*(?:m|min|mins|minutes?|h|hrs?|hours?)\b/i, /[a-z]/i.test(mk[1]) ? mk[1] : mk[1] + " minutes");
      textO = s7;
    }
    // "a normal amount of screen time", "a healthy amount": ask how much, with sensible choices
    if (/\b(?:normal|healthy|reasonable|good|right|regular|sensible) (?:amount|limit|level)\b[^.]*\bscreen ?time\b|\bscreen ?time\b[^.]*\b(?:normal|healthy|reasonable)\b/i.test(textO))
      return { say: "Doctors usually suggest about 1 to 2 hours a day of free time on screens for school-age kids, not counting schoolwork. How much a day should he get?", actions: [], ask: { question: "Daily screen time:", options: [{ label: "1 hour a day", text: "limit his screen time to 1 hour a day" }, { label: "2 hours a day", text: "limit his screen time to 2 hours a day" }, { label: "3 hours a day", text: "limit his screen time to 3 hours a day" }] }, why: "normal amount → suggest and ask" };
    // "is the internet on?" from the settings as they are now
    if (/^\s*(?:is|does) (?:the |his |her )?(?:internet|wifi|wi-fi|data)\s+(?:on|working|off|blocked|cut)\b[^.]*\??\s*$|^\s*(?:does he|can he) (?:have|get|use) (?:the )?internet\b/i.test(textO)) {
      if (typeof ctxO.status === "function") { const live = ctxO.status({ kind: "internet" }); if (live) return { say: live, actions: [], why: "internet state from the phone" }; }
      const c7 = ctxO.config || {};
      const off = Number(c7.internetOffUntil) > nowO, paused = Number(c7.pauseUntil) > nowO;
      const t7 = (ms) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      return { say: off ? "The internet is off on " + (ctxO.deviceName || "this phone") + " until " + t7(c7.internetOffUntil) + ". Calls and texts still work." : "The internet is on" + (paused ? ", and the web filter is paused until " + t7(c7.pauseUntil) : ", with the web filter on") + ".", actions: [], ask: off ? { question: "Turn it back on now?", options: [{ label: "Yes, internet back on", text: "turn the internet back on" }] } : undefined, why: "internet state from the settings" };
    }
  }
  // Round 8: "no phone at the dinner table from 6 to 7", "black and white at night", "what sites did he go on".
  {
    let s8 = textO.replace(/\s+(?:at|during|for) (?:the )?(?:dinner(?: table)?|supper|lunch|breakfast|family time|meals?|shabbos meal)\b/i, "");
    // "no phone from 6 to 7 every day" → lock the phone then
    let m8 = s8.match(/^\s*(?:no (?:phone|screens?|screen time)|phones? (?:away|off|down))\s+(.*\bfrom\b.+)$/i);
    if (m8) s8 = "lock the phone " + m8[1] + (/\b(?:every|each|daily|weekdays?|weekends?|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|today|tonight|tomorrow)\b/i.test(m8[1]) ? "" : " every day");
    // "at night" with no hours: 9 PM to 7 AM (said in the answer)
    if (/\b(?:black and white|grayscale|greyscale|gray|grey)\b/i.test(s8) && /\bat night\b|\bevery night\b|\bnightly\b/i.test(s8) && !/\d/.test(s8)) s8 = s8.replace(/\b(?:at|every) night\b|\bnightly\b/i, "every day from 9 pm to 7 am");
    textO = s8;
    // "what sites did he go on today", "did he try to go on anything bad": the list the phone keeps
    if (/\b(?:what|which) (?:web ?)?sites?\b|\bwebsites? (?:did|has) he\b|\b(?:browsing|web) history\b|\b(?:try|tried|trying) to (?:go on|open|get on|visit)\b|\bbad (?:sites?|stuff)\b[^.]*\?|\banything bad\b/i.test(textO)) {
      const st8 = ctxO.phone && ctxO.phone.sites;
      if (!st8 || !st8.top || !st8.top.length)
        return { say: ctxO.config && ctxO.config.recordSites ? "The phone hasn’t sent a list of sites yet. It comes with the next check-in." : "The phone isn’t keeping a list of the sites it opens. Switch on “Keep a list of the sites this phone opens” (Websites → History) and it starts from the next check-in.", actions: [], ask: { question: "Open it?", options: [{ label: "Open Browser history", go: { g: "browser", s: "history", t: "Keep a list of the sites this phone opens" } }] }, why: "site history" };
      const bad = /\b(?:bad|blocked|tried|try|trying|anything)\b/i.test(textO);
      const rows = bad ? st8.top.filter((x) => x[2] > 0) : st8.top;
      const day8 = st8.day === new Date(nowO).toISOString().slice(0, 10) ? "today" : "on " + st8.day;
      if (bad && !rows.length) return { say: "Nothing he opened " + day8 + " was blocked.", actions: [], why: "no blocked sites" };
      return { say: (bad ? "Blocked " + day8 + " (he tried to open these): " : "Sites " + day8 + ", most used first: ") + rows.slice(0, 12).map((x) => x[0] + (x[2] > 0 ? " (blocked " + x[2] + "×)" : "")).join(", ") + (rows.length > 12 ? ", and " + (rows.length - 12) + " more" : "") + ".", actions: [], ask: { question: "See the full list?", options: [{ label: "Open Browser history", go: { g: "browser", s: "history", t: "Sites" } }] }, why: "site history from the phone" };
    }
  }
  // ---- Round 9: a free day, "what should I block" with an age, camera, search history, YouTube Shorts ----
  {
    const s9 = textO.toLowerCase().replace(/[’']/g, "'").trim();
    // "he's sick today, let him have the phone all day", "no limits today", "remove all the limits for today", "free day"
    if (/\b(?:all day|for today|today|rest of the day|till tonight|until tonight)\b/.test(s9) && (/\b(?:no|remove|lift|drop|pause|skip|turn off|take off|cancel)\b.{0,20}\b(?:limits?|time limits?|restrictions on time|screen ?time)\b/.test(s9) || /\b(?:let|give)\s+(?:him|her|them)\s+(?:have\s+)?(?:the|his|her|their)\s+phone\s+(?:all day|for (?:the rest of )?(?:the )?day|today)\b/.test(s9) || /\bfree day\b|\bday off\b/.test(s9))) {
      const end = new Date(nowO); end.setHours(23, 59, 0, 0);
      const mins = Math.max(1, Math.round((end.getTime() - nowO) / 60000));
      return { say: "OK: every time limit is lifted until midnight tonight (" + (mins >= 60 ? Math.floor(mins / 60) + " h " + (mins % 60) + " min" : mins + " min") + "), the same as giving extra time. Blocked apps and the web filter stay as they are. Tomorrow the limits are back by themselves.",
        actions: [{ type: "command", cmd: "addTime", args: { minutes: mins } }], why: "a free day → extra time until midnight; blocks and filter untouched" };
    }
    // "my kid is 9 what should I block", "what should I block for a 12 year old": start the age-based setup.
    const ag = s9.match(/\b(\d{1,2})\s*(?:-|\s)?\s*(?:years?|yrs?|y\/?o)\b|\b(?:kid|son|daughter|child|boy|girl|he|she)(?:'s| is|s)\s+(\d{1,2})\b(?!\s*(?:am|pm|:|min|hours?))/);
    if (ag && !ctxO.__setup && /\bwhat (?:should|do|can) i (?:block|do|set ?up|turn on|allow|limit|use)\b|\bwhat (?:do you )?(?:suggest|recommend)\b|\bwhere do i start\b/.test(s9)) {
      const n = +(ag[1] || ag[2]);
      if (n >= 3 && n <= 19) return assistantReply("set up the phone for my " + (/\b(?:daughter|girl|she)\b/.test(s9) ? "daughter" : "son") + " who is " + n, { ...ctxO, __setup: false });
    }
    // "turn off the camera", "no camera", "block the camera"
    if (/^(?:please\s+)?(?:turn off|disable|block|no|switch off|take away|remove)\s+(?:the\s+|his\s+|her\s+)?camera\b/.test(s9) || /^(?:he|she) (?:shouldn't|can't|cannot|should not) (?:use|have) (?:the|a|his|her) camera\b/.test(s9))
      return { say: "The camera is off on this phone now (the camera app and every app that uses the camera). Video calls lose their picture too.", actions: [{ type: "config", patch: { restrictions: { ...((ctxO.config && ctxO.config.restrictions) || {}), cameraDisabled: true } } }], why: "camera → Security restriction" };
    if (/^(?:please\s+)?(?:turn on|enable|allow|unblock|give (?:him|her) back)\s+(?:the\s+|his\s+|her\s+)?camera\b|^(?:please\s+)?turn (?:the\s+|his\s+|her\s+)?camera (?:back )?on\b|^(?:he|she) can (?:use|have) (?:the|his|her) camera(?: again)?\b/.test(s9))
      return { say: "The camera works again.", actions: [{ type: "config", patch: { restrictions: { ...((ctxO.config && ctxO.config.restrictions) || {}), cameraDisabled: false } } }], why: "camera → Security restriction" };
    // "what did he search on google", "his search history"
    if (/\b(?:search(?:ed|es)?|look(?:ed)? up|google(?:d)?)\b/.test(s9) && /\b(?:what|show|see|history|check)\b/.test(s9) && /\b(?:he|she|they|his|her|their|kid|son|daughter)\b/.test(s9) && !/\b(?:block|turn|set)\b/.test(s9)) {
      const sites = (ctxO.phone && ctxO.phone.sites && ctxO.phone.sites.top) || [];
      const searchy = sites.filter((x) => /(?:^|\.)(?:google|bing|duckduckgo|yahoo|youtube)\./.test(x[0]));
      return { say: "I can see which sites he opened, not the words he typed: the filter never reads what’s inside a page or a search box." + (searchy.length ? " Today he used " + searchy.slice(0, 4).map((x) => x[0] + " (" + x[1] + "×)").join(", ") + "." : "") + " SafeSearch keeps adult results out of Google, Bing and YouTube searches.",
        actions: [], ask: { question: "", optional: true, options: [{ label: "Open his web history", text: "go:browser/history" }] }, why: "search words aren't recorded → sites only" };
    }
    // "he keeps watching youtube shorts", "block reels", "no snapchat spotlight": block that part of the app (the phone covers that tab).
    {
      const PARTS = [
        { re: /\bshorts\b/, app: /youtube/i, desc: "Shorts", name: "Shorts" },
        { re: /\breels?\b/, app: /^(?:instagram|facebook)$/i, desc: "Reels", name: "Reels" },
        { re: /\bspotlight\b/, app: /snapchat/i, desc: "Spotlight", name: "Spotlight" },
        { re: /\b(?:explore|search and explore)\b/, app: /^instagram$/i, desc: "Search and explore", name: "Search and explore", need: /\binstagram\b/ },
      ];
      const part = PARTS.find((x) => x.re.test(s9) && (!x.need || x.need.test(s9)));
      const undo = /\b(?:unblock|allow|let (?:him|her|them) (?:watch|use|have)|give (?:him|her|them) back|turn on)\b/.test(s9);
      const asking = /\b(?:what (?:can|should|do) i|how (?:do|can) i|any ideas|what to do|help)\b|\?\s*$/.test(s9) && !/^(?:please\s+)?(?:block|stop|hide|turn off|unblock|allow)\b/.test(s9);
      if (part && asking) return { say: "I can block just " + part.name + " and leave the rest of the app working: when he taps it, the phone covers that screen." + (part.name === "Shorts" ? " Or switch him to our YouTube, which you control by channel, or give YouTube a daily limit." : ""),
        actions: [], ask: { question: "", options: [{ label: "Block " + part.name, text: "block " + part.name.toLowerCase() }].concat(part.name === "Shorts" ? [{ label: "Use our YouTube instead", text: "turn youtube on as a separate app and block regular youtube" }, { label: "YouTube 30 minutes a day", text: "give youtube 30 minutes a day" }] : []) } };
      if (part && (/\b(?:block|stop|no more|keeps|addicted|too much|hide|turn off|get rid|take away|remove|no)\b/.test(s9) || undo)) {
        const all = (ctxO.apps || []).filter((x) => part.app.test(String(x.l || "")) && (!/youtube/i.test(String(x.l || "")) || !/music|kids|studio|tv/i.test(String(x.l || ""))));
        const named = all.filter((x) => new RegExp("\\b" + String(x.l || "").toLowerCase().split(/\s+/)[0] + "\\b").test(s9));
        const apps = named.length ? named : all;
        if (!apps.length) return { say: "There’s no app with " + part.name + " on this phone.", actions: [] };
        const cur = Array.isArray(ctxO.config && ctxO.config.blockedParts) ? ctxO.config.blockedParts : [];
        const keyOf = (x) => x.pkg + "|" + x.desc;
        const mine = new Set(apps.map((x) => x.p + "|" + part.desc));
        let next;
        if (undo) next = cur.filter((x) => !mine.has(keyOf(x)));
        else { next = cur.filter((x) => !mine.has(keyOf(x))); for (const x of apps) next.push({ pkg: x.p, desc: part.desc, mode: "cover", label: x.l + ": " + part.name }); }
        const list = apps.map((x) => x.l).join(" and ");
        return { say: undo ? part.name + " is open again in " + list + "." : "Blocked " + part.name + " in " + list + ". The rest of the app works; when he taps " + part.name + ", the phone covers that screen. If the app changes its buttons, it may need setting again (Phone → Tap to block).",
          actions: [{ type: "config", patch: { blockedParts: next } }], why: (undo ? "unblock" : "block") + " one part of an app → blockedParts" };
      }
    }
  }
  // ---- Round 10: Shabbos mode, who can call, grounding, the call log, purchases, "phone off at 9" ----
  if (!ctxO.__r10) {
    const s10 = textO.toLowerCase().replace(/[’']/g, "'").replace(/[.!]+$/, "").trim();
    const cfg10 = ctxO.config || {};
    const again = (x) => assistantReply(x, { ...ctxO, __r10: true });
    // Shabbos mode is gone: set hours do the same.
    if (/\b(?:shabb?[ao]s|shabbat|sabbath|shabes)\b.{0,8}\bmode\b/.test(s10)) return { say: "There’s no Shabbos mode any more. Set hours can do the same: tell me what to close and when, for example “lock the phone Friday 4 PM to Saturday 6 PM”.", actions: [], links: [{ label: "Screen time rules", g: "time", s: "limits" }] };
    // Who can call: "block calls from strangers", "only contacts can call him", "he can only call family"
    const callIn = /\b(?:block|stop|no)\s+(?:calls?|phone calls)\s+from\s+(?:strangers|unknown(?: numbers?| people)?|people (?:he|she) doesn't know|numbers? not in (?:his|her) contacts)\b|\bonly (?:his |her )?(?:contacts|family|people in (?:his|her) contacts|people (?:he|she) knows?) (?:can|may|should) call\b/.test(s10);
    const callOut = /\b(?:he|she|they) (?:can|may|should) only call (?:his |her )?(?:contacts|family|people in (?:his|her) contacts|us)\b|\bonly let (?:him|her|them) call (?:his |her )?(?:contacts|family|us)\b/.test(s10);
    if (callIn || callOut) {
      const patch = {}; if (callIn && cfg10.callsIn !== "contacts") patch.callsIn = "contacts"; if (callOut && cfg10.callsOut !== "contacts") patch.callsOut = "contacts";
      if (!Object.keys(patch).length) return { say: "That’s already set: only the phone’s contacts (and the numbers on your list) " + (callIn ? "can call him" : "can be called") + ".", actions: [], ask: { question: "", optional: true, options: [{ label: "Open Who can call", text: "go:calls/rules" }] } };
      return { say: (callIn ? "Only the phone’s contacts (and the numbers on your list) can call now; other calls are rejected without ringing." : "") + (callOut ? (callIn ? "\n" : "") + "He can only call the phone’s contacts and the numbers on your list now." : "") + " Emergency numbers always work." + (/\bfamily\b/.test(s10) ? " To limit it to family only, add their numbers on the Who can call page and pick “Only the numbers below”." : ""),
        actions: [{ type: "config", patch }], ask: { question: "", optional: true, options: [{ label: "Open Who can call", text: "go:calls/rules" }] }, why: "who can call → callsIn/callsOut" };
    }
    // Texts can't be limited by number: say so and offer what works.
    if (/\b(?:can|may|should) only (?:text|message|sms)\b|\bonly (?:text|message) (?:family|contacts)\b|\bblock texts? from\b/.test(s10))
      return { say: "Ordinary texts can’t be limited to certain people from here; only calls can. What I can do: limit calls to his contacts, and turn on the texts log so you see who he texts.", actions: [],
        ask: { question: "", options: [{ label: "Calls: contacts only", text: "only his contacts can call" }, { label: "Turn on the texts log", text: "go:calls/texts" }] }, why: "texts can't be limited by number" };
    // "ground him for the weekend", "no phone this weekend"
    if (/\b(?:ground(?:ed)?|no phone|take (?:away )?(?:his|her|the) phone|lock (?:the|his|her) phone)\b.*\b(?:the|this) weekend\b|\bground (?:him|her|them) for the weekend\b/.test(s10)) {
      const d = new Date(nowO).getDay();
      if (d === 5 || d === 6 || d === 0) return again("lock the phone until monday at 7 am");
      return { say: "From when?", actions: [], ask: { question: "", options: [{ label: "Right now until Monday 7 AM", text: "lock the phone until monday at 7 am" }, { label: "Friday 3 PM to Monday 7 AM", text: "__ground_fri" }] } };
    }
    if (s10 === "__ground_fri") {
      const n = new Date(nowO), fri = new Date(n.getFullYear(), n.getMonth(), n.getDate() + ((5 - n.getDay() + 7) % 7));
      const ymd10 = fri.getFullYear() + "-" + String(fri.getMonth() + 1).padStart(2, "0") + "-" + String(fri.getDate()).padStart(2, "0");
      return { say: "Planned: the phone locks this Friday at 3 PM and unlocks Monday at 7 AM (64 hours). Calls still work.", actions: [{ type: "plan", plan: { id: Math.random().toString(36).slice(2, 10), on: true, date: ymd10, at: "15:00", type: "lock", seconds: 64 * 3600, label: "Lock the phone this Friday at 3:00 PM until Monday 7:00 AM" } }], why: "grounded for the weekend → one lock plan" };
    }
    // "make the phone go off at 9 every night", "phone off at 9"
    const off9 = s10.match(/\b(?:make )?(?:the |his |her )?phone (?:go|goes|turn|shut|switch)?\s*off at (\d{1,2}(?::\d\d)?\s*(?:am|pm)?)(.*)$/) || s10.match(/^(?:turn|shut|switch) (?:the |his |her )?phone off (?:every (?:night|day) )?at (\d{1,2}(?::\d\d)?\s*(?:am|pm)?)(.*)$/);
    if (off9) return again("lock the phone every night after " + off9[1]);
    // The call log: "who did he call today", "who called him", "any missed calls"
    if (/\bwho (?:did (?:he|she) call|has (?:he|she) called|called (?:him|her)|has called (?:him|her))\b|\b(?:his|her) (?:calls|call log|call history)\b|\bmissed calls\b|\bany (?:calls|blocked calls)\b/.test(s10) && !/\b(?:can|may|should|let|block|only)\b/.test(s10)) {
      const ph = ctxO.phone || {};
      if (!ph.callLog) return { say: "The call log is off for this phone, so I can’t see his calls. Turn it on and calls show up after the next check-in.", actions: [], ask: { question: "", options: [{ label: "Turn on the call log", text: "__calllog_on" }] } };
      const today = new Date(nowO); today.setHours(0, 0, 0, 0);
      const wantToday = /\btoday\b/.test(s10);
      let list = (ph.calls || []).filter((x) => !wantToday || x.at >= today.getTime());
      if (/\bmissed\b/.test(s10)) list = list.filter((x) => x.type === "missed");
      if (/\bwho called\b/.test(s10)) list = list.filter((x) => x.type === "in" || x.type === "missed" || x.type === "blocked");
      if (/\bwho did (?:he|she) call\b|\bhas (?:he|she) called\b/.test(s10)) list = list.filter((x) => x.type === "out");
      if (!list.length) return { say: "No calls like that" + (wantToday ? " today" : " in the recent log") + ".", actions: [], ask: { question: "", optional: true, options: [{ label: "Open the call log", text: "go:calls/calllog" }] } };
      const W = { in: "from", out: "to", missed: "missed from", blocked: "blocked from" };
      const tm = (t) => new Date(t).toLocaleString("en-US", { weekday: wantToday ? undefined : "short", hour: "numeric", minute: "2-digit" });
      return { say: list.slice(-8).reverse().map((x) => "• " + tm(x.at) + " " + (W[x.type] || "call") + " " + (x.name || x.number || "a hidden number") + (x.secs ? " (" + Math.max(1, Math.round(x.secs / 60)) + " min)" : "")).join("\n"), actions: [], ask: { question: "", optional: true, options: [{ label: "Open the call log", text: "go:calls/calllog" }] }, why: "read the call log" };
    }
    if (s10 === "__calllog_on") return { say: "The call log is on. Calls show up after the phone’s next check-in.", actions: [{ type: "config", patch: { callLog: true } }] };
    // In-app purchases
    if (/\b(?:buy(?:ing)?|purchas\w*|spend(?:ing)? money|in[- ]app|credit card|robux|v-?bucks|gems)\b/.test(s10) && /\b(?:stop|block|no|don't|prevent|not|can't|cannot)\b/.test(s10)) {
      return { say: "Purchases inside apps (Robux, V-Bucks, gems...) are paid through Google Play with the card on his Google account, and LockGuard can’t see them. What works:\n• In the Play Store: Settings → Authentication → “Require authentication for purchases: For all purchases through Google Play”, with a password only you know.\n• Or remove the card from his Google account.\n• Our App store only installs free apps.\nIf he doesn’t need the Play Store, I can close it.",
        actions: [], ask: { question: "", optional: true, options: [{ label: "Close the Play Store", text: "close the play store" }] }, why: "purchases go through Google Play → explain + offer" };
    }
    // "when does his bedtime start", "what time is bedtime"
    if (/\b(?:when|what time)\b.*\bbed ?time\b|\bbed ?time\b.*\b(?:start|begin|end)s?\b\??$/.test(s10)) {
      const b = (cfg10.screenTime && cfg10.screenTime.bedtime) || cfg10.bedtime;
      const clk = (hm) => { const [a, m] = String(hm).split(":").map(Number); return (a % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (a < 12 ? " AM" : " PM"); };
      const DN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
      if (b && b.on !== false && b.from && b.to) return { say: "Bedtime is " + clk(b.from) + " to " + clk(b.to) + (Array.isArray(b.days) && b.days.length && b.days.length < 7 ? ", on " + b.days.map((d) => DN[d]).join(", ") : ", every day") + (b.more || []).map((x) => "; " + clk(x.from) + " to " + clk(x.to) + " on " + x.days.map((d) => DN[d]).join(", ")).join("") + ". The phone is locked then (calls still work).", actions: [], ask: { question: "", optional: true, options: [{ label: "Change it", text: "go:time/limits" }] } };
      return { say: "There’s no bedtime set. Tell me one, like “bedtime 9 PM to 7 AM on school nights”.", actions: [] };
    }
    // "he finished his homework so unlock everything for an hour": lift every limit for that long.
    const unl = s10.match(/\bunlock (?:everything|it all|all (?:his |her |the )?apps|the whole phone)\s+for\s+(.+)$/);
    if (unl) return again("give him " + unl[1].replace(/^(?:an?|one)\s+/, "1 ").replace(/^half an? hour$/, "30 minutes") + " extra");
  }
  // "What can I ask you?" is the help question, never a setting with "ask" in its name.
  if (/^\s*(?:what (?:can|should|do) i (?:ask|say|tell|type)(?: you)?|what do you do|what are you able to do|how do i use (?:you|this|abe))\s*\??\s*$/i.test(textO)) textO = "what can you do";
  // ---- Saying "no" in every way. Never read "don't let him on X" or "he isn't allowed X" as allowing it. ----
  {
    const N = "(?:do not|don[’']?t|dont|never|no longer)";
    const WHO = "(?:him|her|them|my (?:son|daughter|kid|child|boy|girl))";
    const R0 = [
      [new RegExp("^\\s*" + N + "\\s+(?:let|allow)\\s+" + WHO + "\\s+(?:to\\s+)?(?:on|onto|near|in|into|get|have|go (?:on|into)|get (?:on|into)|play|use|open|watch|download|install)\\s+(.+)$", "i"), "block $1"],
      [new RegExp("^\\s*(?:he|she|they|my (?:son|daughter|kid|child))\\s+(?:is not|isn[’']?t|isnt|are not|aren[’']?t|arent|is no longer)\\s+allowed\\s+(?:to\\s+(?:use|have|play|open|watch|go on|be on)\\s+|on\\s+|in\\s+|near\\s+)?(.+)$", "i"), "block $1"],
      [new RegExp("^\\s*(?:he|she|they)\\s+(?:can[’']?t|cannot|can not|cant|shouldn[’']?t|shouldnt|should not|mustn[’']?t|must not|may not)\\s+(?:have|use|play|open|watch|go on|be on|get on|get)\\s+(.+)$", "i"), "block $1"],
      [new RegExp("^\\s*(.+?)\\s+(?:shouldn[’']?t|shouldnt|should not|must not|mustn[’']?t|can[’']?t|cannot|cant|won[’']?t|wont)\\s+(?:work|open|be (?:used|allowed|open|on (?:his|her|the) phone)|run)\\b.*$", "i"), "block $1"],
      [new RegExp("^\\s*(?:allow|keep|leave|let him (?:have|use|keep))\\s+(.+?)\\s*,?\\s+(?:but|and|then)\\s+(?:block|close|lock|shut|kill)\\s+(?:everything|every(?:thing| other app| app)|all(?: the)?(?: other)?(?: apps)?|the rest)(?:\\s+else)?$", "i"), "block every app except $1"],
      [new RegExp("^\\s*(?:block|close|lock)\\s+(?:everything|all(?: the)?(?: apps)?|every app)\\s+(?:but|except(?: for)?|other than|apart from|besides)\\s+(.+)$", "i"), "block every app except $1"],
      // "let him play X for an hour", "let him on X": X, not the Play Store
      [new RegExp("^\\s*(?:let|allow)\\s+" + WHO + "\\s+(?:to\\s+)?(?:play|use|open|have|watch|go on|get on|on|onto|back on)\\s+(.+)$", "i"), "allow $1"],
      // "extra 15 minutes on Minecraft", "15 more minutes of roblox"
      [/^\s*(?:an?\s+)?(?:extra|another|more)\s+(\d+\s*(?:m|min|mins|minutes?|h|hr|hrs|hours?))\s+(?:on|of|for|to)\s+(.+)$/i, "allow $2 for $1"],
      [/^\s*(\d+\s*(?:m|min|mins|minutes?|h|hr|hrs|hours?))\s+(?:more|extra)\s+(?:on|of|for|to)\s+(.+)$/i, "allow $2 for $1"],
      // "can he have Netflix tonight for 2 hours"
      [/^\s*(?:can|may|could)\s+(?:he|she|they)\s+(?:have|use|play|watch|get|go on)\s+(.+?)\s+(?:tonight\s+|today\s+|now\s+)?for\s+(\d+\s*(?:m|min|mins|minutes?|h|hr|hrs|hours?|an? hour|half an hour))\s*\??$/i, "allow $1 for $2"],
      // "should he have WhatsApp at 12": advice
      [/^\s*(?:should|can|is it ok (?:for|if))\s+(?:he|she|my (?:son|daughter|kid))\s+(?:have|get|use|be on)\s+(.+?)\s+at\s+(\d{1,2})\s*\??$/i, "is $1 safe for a $2 year old"],
      // "no updates for games", "no updates for roblox"
      [/^\s*no\s+(?:more\s+)?updates?\s+(?:for|to|on)\s+(.+)$/i, "don't let him update $1"],
      // questions in loose words
      [/^\s*what(?:[’']?s|s| is| has)?\s+(?:he|she|they)\s+been\s+(?:doing|up to|on)\b.*$/i, "screen time today"],
      [/^\s*when\s+(?:did|was)\s+(?:he|she|they)\s+last\s+(?:use|on|online|using)\b.*$/i, "when was he last online"],
      [/^\s*what(?:[’']?s|s| is)\s+on\s+(?:his|her|their|the)\s+phone\s*\??$/i, "what apps does he have"],
      [/^\s*(?:find|locate|track)\s+(?:his|her|their|the|my (?:son|daughter|kid)'?s?)\s*(?:phone|device)?\s*$/i, "where is he"],
      [/^\s*(?:find|locate|track)\s+(?:him|her|them|my (?:son|daughter|kid))\s*$/i, "where is he"],
    ];
    for (const [re, to] of R0) {
      const m = textO.match(re);
      if (!m) continue;
      textO = to.replace(/\$(\d)/g, (z, n) => String(m[+n] || "").trim().replace(/\s*[.!?]+$/, ""));
      break;
    }
    // A website named without ".com" ("block reddit") when no app on the phone has that name.
    const SITES = { reddit: "reddit.com", wikipedia: "wikipedia.org", twitter: "x.com", facebook: "facebook.com", amazon: "amazon.com", ebay: "ebay.com", pinterest: "pinterest.com", tumblr: "tumblr.com", twitch: "twitch.tv", chatgpt: "chatgpt.com", "khan academy": "khanacademy.org", khanacademy: "khanacademy.org", quizlet: "quizlet.com", espn: "espn.com", cnn: "cnn.com", "fox news": "foxnews.com", imdb: "imdb.com", quora: "quora.com", "9gag": "9gag.com", omegle: "omegle.com", "character ai": "character.ai", poki: "poki.com", "cool math games": "coolmathgames.com", coolmathgames: "coolmathgames.com", kahoot: "kahoot.it", duolingo: "duolingo.com", linkedin: "linkedin.com" };
    const ws = textO.match(/^\s*(block|unblock|allow|open|close)\s+(?:the\s+)?(?:website\s+|site\s+)?([a-z0-9 ]{2,20}?)(?:\s+(?:website|site|\.com))?(\s+.*)?$/i);
    if (ws && SITES[ws[2].toLowerCase()] && !appsO.some((a) => (a.l || "").toLowerCase().startsWith(ws[2].toLowerCase()))) textO = ws[1] + " " + SITES[ws[2].toLowerCase()] + (ws[3] || "");
  }
  // ---- Kinds of websites: "block news sites", "close shopping websites", "open news sites again" ----
  {
    const sk = textO.toLowerCase();
    const SK = [["social", "social media", /\bsocial(?: media| network(?:ing)?)?\b/], ["news", "news", /\bnews\b/], ["shopping", "shopping", /\bshopping\b|\bstores?\b|\bonline shops?\b/], ["games", "games", /\bgam(?:e|es|ing)\b/], ["video", "video and streaming", /\bvideos?\b|\bstreaming\b|\bmovies?\b/], ["dating", "dating", /\bdating\b/], ["ai", "AI", /\bai\b|\bchat ?bots?\b|\bartificial intelligence\b/],
      ["adult", "adult", /\badult\b|\bporn\w*\b|\bxxx\b/], ["gambling", "gambling", /\bgambl\w*\b|\bbetting\b|\bcasinos?\b/], ["drugs", "drugs and vaping", /\bdrugs?\b|\bvap\w*\b/], ["scams", "scam and malware", /\bscams?\b|\bmalware\b|\bphishing\b/], ["piracy", "piracy and torrent", /\bpiracy\b|\btorrents?\b/]];
    const sites = /\b(?:sites?|websites?|web ?pages?|on the (?:web|internet)|online)\b/.test(sk);
    const verb = sk.match(/^\s*(?:please\s+)?(block|close|ban|stop|filter|unblock|open|allow|let)\b/);
    const hit = sites && verb ? SK.filter(([, , re]) => re.test(sk)) : [];
    if (hit.length && !(hit.some(([k]) => k === "adult") && !/^(?:block|close|ban|stop|filter)$/.test(verb[1]))) {
      const cfg = ctxO.config || {}, lvl = cfg.browserFilter || "off";
      const closing = /^(?:block|close|ban|stop|filter)$/.test(verb[1]);
      const always = new Set(["adult", "gambling", "drugs", "scams", "piracy"]);
      const nameList = (xs) => xs.map(([, n]) => n).join(", ").replace(/, ([^,]*)$/, " and $1");
      if (!closing) {
        const never = hit.filter(([k]) => always.has(k) || k === "dating");
        if (never.length) return { say: nameList(never).replace(/^./, (c) => c.toUpperCase()) + " sites always stay closed. That’s one of my ground rules, and no setting opens them.", actions: [], guarded: true, why: "open " + nameList(never) + " sites → never" };
      }
      if (lvl === "off" && !cfg.openWeb) return { say: closing ? "They’re already closed: " + (ctxO.deviceName || "this phone") + " opens only websites you approved, so " + nameList(hit) + " sites never open." : "This phone opens only websites you approved, so there are no kinds of site to open. Tell me the site (like “allow cnn.com”) and I’ll approve it.", actions: [], why: "web: approved sites only" };
      const key = lvl === "custom" ? "filterKinds" : "filterExtras";
      const had = Array.isArray(cfg[key]) ? cfg[key] : (key === "filterKinds" ? ["adult"] : []);
      const set = new Set(had);
      const changed = [];
      for (const [k] of hit) { if (closing && !set.has(k)) { set.add(k); changed.push(k); } else if (!closing && set.has(k)) { set.delete(k); changed.push(k); } }
      if (!changed.length) return { say: nameList(hit).replace(/^./, (c) => c.toUpperCase()) + " sites are already " + (closing ? "closed" : "open") + " on " + (ctxO.deviceName || "this phone") + ".", actions: [], why: "web kinds: nothing to change" };
      return { say: (closing ? "Closing " : "Opening ") + nameList(hit.filter(([k]) => changed.includes(k))) + " sites in every browser on " + (ctxO.deviceName || "the phone") + ". The phone gets the list at its next check-in.", actions: [{ type: "config", patch: { [key]: [...set] } }], why: (closing ? "close" : "open") + " kinds of site → " + key };
    }
  }
  // Everyday ways of saying things, turned into the words Abe works with. Polite openings first ("can you…", "pls").
  if (/^\s*(?:(?:hey|hi|yo)\s*,?\s+)?(?:can|could|would|will)\s+(?:you|u|ya)\s+(?:please\s+|pls\s+)?(?:block|unblock|allow|open|close|lock|unlock|limit|give|let|turn|set|make|install|update|stop|hide|show|put|take|cut|shut|disable|enable|remove|add)\b/i.test(textO)) textO = textO.replace(/\?+\s*$/, "");
  textO = textO.replace(/^\s*(?:(?:hey|hi|yo)\s*,?\s+)?(?:(?:can|could|would|will)\s+(?:you|u|ya)\s+(?:please\s+|pls\s+|plz\s+)?|please\s+|pls\s+|plz\s+|i\s+(?:want|need|would like|'d like|wanna)\s+(?:you\s+)?to\s+|go ahead and\s+|just\s+)+(?=(?:block|unblock|allow|open|close|lock|unlock|limit|give|let|turn|set|make|install|update|stop|start|hide|show|put|take|cut|shut|kill|disable|enable|remove|get rid|add)\b)/i, "")
    .replace(/\s+(?:please|pls|plz|thanks|thank you|thx|asap|now please|for me)\s*[.!]*\s*$/i, "");
  {
    const appWord = "([a-z0-9][\\w .+&'-]{0,40}?)";
    const R = [
      // "get rid of X", "kill X", "take away X", "disable X", "nuke X", "ban X", "shut X down", "X off", "make X not work"
      [new RegExp("^(?:get rid of|kill|nuke|ban|take away|take off|remove access to|cut off|disable|knock out|shut down|switch off|turn off|deactivate)\\s+" + appWord + "(?:\\s+(?:for him|for her|from him|from her|on his phone|on her phone|completely|totally|for good|already|now))*$", "i"), "block $1"],
      [new RegExp("^" + appWord + "\\s+(?:off|gone|out|no more|blocked|banned|is done|is over|has to go|must go)(?:\\s+(?:now|please|for good))?$", "i"), "block $1"],
      [new RegExp("^make\\s+" + appWord + "\\s+(?:not work|stop working|unusable|go away|disappear)$", "i"), "block $1"],
      [new RegExp("^(?:no more|enough)\\s+" + appWord + "(?:\\s+(?:for him|for her|now|today|anymore))*$", "i"), "block $1"],
      [new RegExp("^i\\s+(?:don'?t|do not|dont)\\s+(?:want|need)\\s+(?:him|her|them|my (?:son|daughter|kid|child))\\s+(?:on|using|to use|having|playing|watching|with)\\s+" + appWord + "(?:\\s+(?:anymore|any more|now|again))*$", "i"), "block $1"],
      [new RegExp("^(?:he|she|they)\\s+(?:can'?t|cannot|can not|shouldn'?t)\\s+(?:have|use|play|open|be on)\\s+" + appWord + "(?:\\s+(?:anymore|any more|now))*$", "i"), "block $1"],
      // "X is fine now", "X is ok", "he can have X", "give him X back", "X back on", "turn X back on"
      [new RegExp("^" + appWord + "\\s+(?:is|'s|are)\\s+(?:fine|ok|okay|alright|good|allowed)(?:\\s+(?:now|again|for him|for her))*$", "i"), "allow $1"],
      [new RegExp("^(?:he|she|they)\\s+(?:can|may|could)\\s+(?:have|use|play|open|get|be on)\\s+" + appWord + "(?:\\s+(?:again|back|now))*$", "i"), "allow $1"],
      [new RegExp("^(?:give|bring)\\s+(?:him|her|them)?\\s*" + appWord + "\\s+back(?:\\s+(?:on|now))?$", "i"), "allow $1"],
      [new RegExp("^(?:turn|put|switch)\\s+" + appWord + "\\s+back\\s+on$", "i"), "allow $1"],
      [new RegExp("^" + appWord + "\\s+(?:back on|on again|is back)$", "i"), "allow $1"],
    ];
    for (const [re, to] of R) {
      const m = textO.match(re);
      if (!m) continue;
      const name = m[1].trim().toLowerCase().replace(/^(?:the|his|her)\s+/, "");
      // Only when it names an app on the phone or a kind of app ("games"): "turn off the filter" stays what it is.
      const known = appsO.some((a) => { const l = (a.l || "").toLowerCase(); return l && (l === name || (name.length >= 3 && l.startsWith(name))); })
        || /^(?:(?:all|every|his|her|the)\s+)*(?:games?|social(?: media)?(?: apps?)?|(?:chat|messaging|video|streaming|music|dating|shopping) apps?|browsers?)$/.test(name)
        || (typeof ctxO.findApp === "function" && ctxO.findApp(name));
      if (!known) {
        // A typo of an app name ("instgram") is fine too.
        const close = appsO.find((a) => { const l = (a.l || "").toLowerCase(); if (!l || Math.abs(l.length - name.length) > 2) return false; let d = 0; for (let i = 0, j = 0; i < l.length || j < name.length; i++, j++) { if (l[i] !== name[j]) { d++; if (l[i + 1] === name[j]) i++; else if (l[i] === name[j + 1]) j++; } if (d > 2) return false; } return true; });
        if (!close) continue;
      }
      textO = to.replace("$1", m[1].trim());
      break;
    }
    // "no games", "no social media", "no tiktok" (a kind or an app on the phone; not "no internet", "no phone")
    const no = textO.match(/^no\s+(?:more\s+)?([a-z][\w ]{1,30}?)(?:\s+(?:for him|for her|now|anymore))?$/i);
    if (no && !/\b(?:internet|wifi|wi-fi|phone|screen|data|calls?|texts?|photos?|pictures?|thanks|thank you|need|problem|way|worries|idea|updates?|updating|i meant|that|wait|stop|sorry|it|one|apps?|new apps|ads|images|search|restricted|filter|vpn|limit|limits|time|bedtime|schedule|plans?|code|pin|password|access|more time|extra time|answer|reply|requests?|on|at|after|before|from|until|till|during|nights?|days?|weekends?|weekdays?)\b/i.test(no[1]) && (appsO.some((a) => (a.l || "").toLowerCase() === no[1].trim().toLowerCase()) || /^(?:games?|social(?: media)?|chat apps|messaging apps|video apps|streaming|music apps|dating apps|shopping apps|browsers?)$/i.test(no[1].trim()))) textO = "block " + no[1];
    // "only X and Y allowed", "just whatsapp and waze": every other app blocked
    textO = textO.replace(/^(?:only|just)\s+(.+?)\s+(?:allowed|are allowed|is allowed|can be used|stay(?:s)? open|on the phone)$/i, "block every app except $1");
    // "<app> 1 hour", "roblox 30 min": give that much time now
    const dur = textO.match(/^([a-z][\w .+&'-]{1,30}?)\s+(\d+(?:\.\d+)?\s*(?:m|min|mins|minutes?|h|hr|hrs|hours?))$/i);
    if (dur && appsO.some((a) => (a.l || "").toLowerCase() === dur[1].trim().toLowerCase())) textO = "allow " + dur[1] + " for " + dur[2];
    // "he needs the play store for school 15 minutes": the Play Store, for that long (not school-app advice)
    const ps = textO.match(/\b(?:play ?store|google play|the store)\b.*?\b(\d+\s*(?:m|min|mins|minutes?|h|hr|hrs|hours?))\b/i);
    if (ps && /\b(?:needs?|wants?|for school|for homework|has to|must)\b/i.test(textO) && !/\b(?:our|app stor\w*|trust|don'?t|dont|install|update|never)\b/i.test(textO) && !/^(?:open|allow|close|block|keep|let|give|unblock|lock|undo|that|no|never)\b/i.test(textO) && !/\b(?:every|each|at|on|until|till|from|after|before|tomorrow|tonight|day|days|and|seconds?)\b/i.test(textO.replace(ps[0], " "))) textO = "open the play store for " + ps[1];
    // "what did he do on his phone today", "what's he been doing": screen time
    if (/^what(?:'s| has| did| does)?\s+(?:he|she|they)\s+(?:been\s+)?(?:do|doing|did|up to|using|use)\b/i.test(textO) && !/\b(?:asked|ask|request)\b/i.test(textO)) textO = "screen time " + (/yesterday/i.test(textO) ? "yesterday" : /week/i.test(textO) ? "this week" : "today");
  }
  {
    // "install waze" when Waze is already there: say so (and offer to update it) instead of installing again.
    const inst = textO.match(/^(?:install|download|get|put)\s+(?:the\s+)?([a-z0-9][\w .+&'-]{1,40}?)(?:\s+app)?(?:\s+(?:on (?:his|her|the) phone|for (?:him|her)))?$/i);
    if (inst) {
      const nmI = inst[1].trim().toLowerCase();
      const there = appsO.find((a) => (a.l || "").toLowerCase() === nmI);
      if (there) return { say: named(there) + " is already on " + (ctxO.deviceName || "the phone") + ".", actions: [], ask: { question: "Do something with it?", options: [{ label: "Update it", text: "update " + there.l }, { label: "Allow it", text: "allow " + there.l }, { label: "Block it", text: "block " + there.l }] }, why: "install → it’s already on the phone" };
    }
  }
  // "no tiktok on school nights", "no roblox after 9": block, with those times.
  textO = textO.replace(/^no\s+(?:more\s+)?([a-z][\w .+&'-]{1,30}?)\s+(?=(?:on|during|after|before|from|every|each|at|between|until|till|over|for)\b)/i, (m0, x) => /^(?:internet|wifi|wi-fi|phone|screen)/i.test(x) ? m0 : "block " + x + " ");
  // Everyday time words, turned into "every <days> at <time> for <hours>" (what the planner understands):
  // "all day on weekends", "on Saturdays" (no time = the whole day), "school nights", "Shabbos", "from Friday 6pm to Saturday 9pm".
  {
    const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    const dayRe = "(sun|mon|tues|tue|wednes|wed|thurs|thur|thu|fri|satur|sat)(?:day)?s?";
    const dayIdx = (w) => DAYS.findIndex((d) => d.startsWith(String(w).toLowerCase().slice(0, 3)));
    const tm = (s) => { const m = String(s).toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)?$/); if (!m) return null; let h = +m[1] % 12; const ap = m[3] ? m[3][0] : null; if (ap === "p" || (!ap && +m[1] >= 1 && +m[1] <= 7)) h += 12; if (!ap && +m[1] === 12) h = 12; return h * 60 + (+m[2] || 0); };
    const fmtHM = (m) => { const h = Math.floor(m / 60) % 24, mm = m % 60; return (h % 12 || 12) + (mm ? ":" + String(mm).padStart(2, "0") : "") + (h < 12 ? "am" : "pm"); };
    const verb = /^(block|allow|close|open|lock|limit|no internet for|turn off|unblock)\b/i.test(textO) || /^block\b/i.test(textO);
    const lower = textO.toLowerCase();
    // Shabbos / Shabbat / Sabbath
    if (verb && /\b(?:shabbos|shabbat|shabbes|shabos|sabbath)\b/.test(lower) && !/\d/.test(lower)) {
      const base = textO.replace(/\s*\b(?:on|during|for|over|every|each)?\s*(?:shabbos|shabbat|shabbes|shabos|sabbath)\b/i, "").trim();
      return { say: "For Shabbos, from when on Friday until when on Saturday night?", actions: [], ask: { question: "Shabbos hours:", options: [["Fri 4 PM to Sat 9 PM", 16 * 60, 29], ["Fri 5 PM to Sat 9 PM", 17 * 60, 28], ["Fri 6 PM to Sat 9 PM", 18 * 60, 27], ["Fri 7 PM to Sat 10 PM", 19 * 60, 27]].map(([l, at, hrs]) => ({ label: l, text: base + " every friday at " + fmtHM(at) + " for " + hrs + " hours" })) }, why: "Shabbos → asked for the hours" };
    }
    // School nights = Sunday to Thursday nights
    if (verb && /\bschool ?nights?\b/.test(lower)) {
      const rest = textO.replace(/\s*\b(?:on|during|every|each)?\s*school ?nights?\b/i, " every sunday monday tuesday wednesday thursday").replace(/\s+/g, " ").trim();
      if (!/\d/.test(lower)) return { say: "School nights (Sunday to Thursday): from what time until the morning?", actions: [], ask: { question: "Which hours?", options: [["9 PM to 7 AM", "from 9pm to 7am"], ["10 PM to 7 AM", "from 10pm to 7am"], ["8 PM to 7 AM", "from 8pm to 7am"], ["11 PM to 6 AM", "from 11pm to 6am"]].map(([l, x]) => ({ label: l, text: rest + " " + x })) }, why: "school nights → asked for the hours" };
      // At night: "from 9 to 7" means 9 PM to 7 AM.
      textO = rest.replace(/\bfrom\s+(\d{1,2}(?::\d{2})?)\s+(?:to|till|until|-)\s+(\d{1,2}(?::\d{2})?)(?!\s*(?:am|pm|a\b|p\b))/i, "from $1pm to $2am");
    }
    // "from Friday 6pm to Saturday 9pm" (across days)
    const span = textO.match(new RegExp("\\bfrom\\s+" + dayRe + "\\s+(?:at\\s+)?(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|a|p)?)\\s+(?:to|till|until|-)\\s+" + dayRe + "\\s+(?:at\\s+)?(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|a|p)?)", "i"));
    if (verb && span) {
      const d1 = dayIdx(span[1]), t1 = tm(span[2]), d2 = dayIdx(span[3]), t2 = tm(span[4]);
      if (d1 >= 0 && d2 >= 0 && t1 != null && t2 != null) {
        let mins = ((d2 - d1 + 7) % 7) * 1440 + (t2 - t1);
        if (mins <= 0) mins += 7 * 1440;
        const h = Math.floor(mins / 60), mm = mins % 60;
        textO = textO.replace(span[0], "every " + DAYS[d1] + " at " + fmtHM(t1) + " for " + h + " hours" + (mm ? " and " + mm + " minutes" : "")).replace(/\s+every\s+week\b/i, "");
      }
    }
    // Days with no time at all: the whole day. "block tiktok on weekends", "allow roblox on saturdays", "all day sunday"
    if (verb && !/\d/.test(textO) && !/\b(?:for|until|till|tonight|tomorrow|morning|evening|night|afternoon|noon|midnight)\b/i.test(textO)) {
      const w = textO.match(new RegExp("\\s*\\b(?:all day\\s+)?(?:on|every|each)?\\s*(?:the\\s+)?(weekends?|weekdays?|" + dayRe + "(?:\\s*(?:,|and|&)\\s*" + dayRe + ")*)(?:\\s+all day)?\\b", "i"));
      if (w) {
        const s = w[1].toLowerCase();
        let days = /weekend/.test(s) ? [6, 0] : /weekday/.test(s) ? [1, 2, 3, 4, 5] : [...s.matchAll(new RegExp(dayRe, "gi"))].map((m) => dayIdx(m[1])).filter((x) => x >= 0);
        // "on Saturdays", "every Saturday", weekends: every week. "on Saturday" (one): just the next one.
        const every = /s\b/.test(s.replace(/\b(?:tues|wednes|thurs)day\b/g, "")) && !/^(?:sat|sun|mon|tue|wed|thu|fri)[a-z]*day$/.test(s) || /\b(?:every|each)\b/i.test(w[0]) || /week/.test(s) || days.length > 1;
        if (days.length) textO = textO.replace(w[0], "").replace(/\s+all day\b/i, "").trim() + (every ? " every " : " ") + days.map((i) => DAYS[i]).join(" and ") + " at 12am for 24 hours";
      }
    } else if (verb && /\ball day\b/i.test(textO) && !/\b\d+\s*(?:h|hr|hour|min)/i.test(textO)) {
      textO = textO.replace(/\s*\ball day\b/i, "") + " at 12am for 24 hours";
    }
  }
  let kindNote = "";
  // Kinds of apps: "block all his messaging apps", "which of his apps are games". What kind each app is comes from
  // Google Play (the phone looks it up: k), what the app tells Android (c), and well-known names.
  const KINDS = [
    { id: "messaging", name: "messaging apps", words: /(?<!\b(?:ai|gemini) (?:in|inside|from) (?:the |his |her |their |my |all )?)(?:\b(?:messaging|messenger|chat(?:ting)?|texting|message)\s*apps?\b|\bmessengers\b|\bmessaging\b)/, play: /^COMMUNICATION$/, pk: /whatsapp|telegram|signal|orca|mlite|messenger|viber|wechat|\.line\.|kik|discord|snapchat|textnow|textfree|threema|session|element|skype|mms|messaging|chomp|textra|wickr|imo\b|botim|groupme|teams/, not: /browser|chrome|firefox|opera|brave|edge|dialer|contacts|\.phone|incallui|gmail|email|mail\b|outlook|meet|duo|tachyon|zoom|vpn/ },
    { id: "social", name: "social media apps", words: /\bsocial(?:\s+media)?(?:\s+apps?)?\b/, play: /^SOCIAL$/, pk: /facebook\.katana|facebook\.lite|instagram|musically|ugc\.trill|snapchat|twitter|reddit|pinterest|tumblr|bereal|barcelona|threads|tiktok|likee|lemon8|yubo|wizz/ },
    { id: "games", name: "games", words: /\bgames?\b|\bgaming\s+apps?\b/, play: /^GAME/, c: 0, pk: /roblox|minecraft|supercell|fortnite|candycrush|pubg|tencent\.ig|freefire|subwaysurf|8ballpool|pokemongo/ },
    { id: "video", name: "video and streaming apps", words: /\b(?:video|streaming|tv|movie)\s*apps?\b|\bstreaming\b/, play: /^(VIDEO_PLAYERS|ENTERTAINMENT)$/, c: 2, pk: /youtube(?!.*music)|netflix|disney|hulu|avod|primevideo|twitch|plex|peacock|paramount|cbs\.app|wbd|crunchyroll|tubi|pluto/ },
    { id: "music", name: "music apps", words: /\b(?:music|audio|podcast)\s*apps?\b/, play: /^MUSIC_AND_AUDIO$/, c: 1, pk: /spotify|youtube\.music|soundcloud|pandora|deezer|tidal|audible|podcast|shazam|24six/ },
    { id: "browsers", name: "web browsers", words: /\b(?:web\s+)?browsers?\b/, pk: /browser|chrome|firefox|opera|brave|\.edge|emmx|duckduckgo|vivaldi|sbrowser|kiwi|tor\b|torbrowser|ucmobile/, not: /lockguard|familymdm/ },
    { id: "shopping", name: "shopping apps", words: /\bshopping(?:\s+apps?)?\b|\bstore apps\b/, play: /^SHOPPING$/, pk: /amazon\.mshop|temu|shein|ebay|aliexpress|walmart|etsy|wish|target/ },
    { id: "dating", name: "dating apps", words: /\bdating(?:\s+apps?)?\b/, play: /^DATING$/, pk: /tinder|bumble|hinge|grindr|okcupid|badoo|pof|match\./ },
    { id: "photos", name: "photo and camera apps", words: /\b(?:photo|camera|picture|editing)\s*apps?\b/, play: /^(PHOTOGRAPHY|ART_AND_DESIGN)$/, c: 3, pk: /camera|gallery|photos|picsart|snapseed|lightroom|vsco|faceapp|capcut/ },
    { id: "news", name: "news apps", words: /\bnews(?:\s+apps?)?\b/, play: /^NEWS_AND_MAGAZINES$/, c: 5, pk: /cnn|\.news|nytimes|foxnews|bbc|flipboard|ground\.news/ },
    { id: "email", name: "email apps", words: /\b(?:e-?mail|mail)\s*apps?\b/, pk: /gmail|outlook|mail|yahoo\.mobile\.client\.android\.mail|protonmail|spark/ },
    { id: "education", name: "school and learning apps", words: /\b(?:school|learning|education(?:al)?|study|homework)\s*apps?\b/, play: /^EDUCATION$/, pk: /duolingo|khan|classroom|quizlet|photomath|kahoot|brainly|canvas/ },
    { id: "ai", name: "AI apps", words: /\bai(?! (?:in|inside|from) (?:the |his |her |their |my |all )?(?:chat|messaging) apps?\b)(?:\s+(?:apps?|chat\w*|assistants?|bots?))?\b|\bchat ?bots?\b|\bartificial intelligence\b/, pk: /openai|chatgpt|gemini|\.bard|anthropic|claude|copilot|perplexity|character\.?ai|replika|deepseek|grok|meta\.ai|chai\.|poe\.|pi\.ai|talkie|janitor/ },
    { id: "maps", name: "maps and driving apps", words: /\b(?:maps?|navigation|driving|gps)\s*apps?\b/, play: /^(MAPS_AND_NAVIGATION|AUTO_AND_VEHICLES)$/, c: 6, pk: /maps|waze|navigation|gps/ },
  ];
  const kindHas = (K, a) => {
    if (!a || !a.p || a.p === "com.familymdm.agent") return false;
    const id = (a.p + " " + (a.l || "")).toLowerCase();
    if (K.not && K.not.test(id)) return false;
    if (K.pk && K.pk.test(id)) return true;
    if (K.play && typeof a.k === "string" && K.play.test(a.k)) return true;
    if (typeof K.c === "number" && a.c === K.c && !a.s) return true;
    return false;
  };
  const kindSaid = (s) => KINDS.find((K) => K.words.test(s) && !(K.id === "games" && /\bgame\s+(?:of|night|time)\b/.test(s)));
  // "block all games except Minecraft", "no social media except WhatsApp": a kind of app, minus the ones named.
  {
    const mk7 = textO.match(/^\s*(?:block|no|close|turn off|shut off)\s+(?:all\s+(?:the\s+|his\s+)?|every\s+|his\s+)?(.+?)\s+(?:except|but(?: not)?|other than|besides|apart from)\s+(.+?)\s*$/i);
    const K7 = mk7 && kindSaid(mk7[1].toLowerCase() + (/apps?$/i.test(mk7[1]) ? "" : " apps"));
    if (K7 && !/^(?:everything|every ?thing|all|apps|all apps|every app)$/i.test(mk7[1].trim())) {
      const members = appsO.filter((a) => kindHas(K7, a));
      const keepNames = mk7[2].toLowerCase().split(/\s*(?:,|&|\band\b|\bor\b)\s*/).map((x) => x.trim()).filter(Boolean);
      const keep = members.filter((a) => keepNames.some((n) => (a.l || "").toLowerCase().includes(n) || n.includes((a.l || "").toLowerCase())));
      const block = members.filter((a) => !keep.includes(a));
      if (!members.length) return { say: "I don’t see any " + K7.name + " on " + (ctxO.deviceName || "this phone") + " right now.", actions: [], why: "no " + K7.name };
      if (!keep.length) return { say: "I couldn’t find “" + mk7[2] + "” among his " + K7.name + " (" + members.map((a) => a.l).join(", ") + "). Which one should stay open?", actions: [], ask: { question: "Keep which one open?", options: members.slice(0, 4).map((a) => ({ label: a.l, text: "block all " + K7.name + " except " + a.l })) }, why: "except not found" };
      return { say: (block.length ? "Blocked " + block.map((a) => a.l).join(", ") + ". " : "") + keep.map((a) => a.l).join(" and ") + " stay" + (keep.length === 1 ? "s" : "") + " open.", actions: block.map((a) => ({ type: "app", pkg: a.p, label: a.l, mode: "block" })), why: K7.name + " except " + keep.map((a) => a.l).join(", ") };
    }
  }
  // "Block every app except WhatsApp and Waze" / "he can only use WhatsApp and Waze": every app he installed is blocked but those.
  // (Phone, Messages, Settings and other built-in apps keep working.) Names, or kinds of apps ("except messaging apps").
  const keepApps = (list) => {
    const keep = new Set(), missing = [];
    for (let chunk of String(list).split(/\s*(?:,|&|\+|\band\b|\bor\b|\bplus\b)\s*/i)) {
      chunk = chunk.replace(/^(?:the|his|her|their|for)\s+/i, "").replace(/\s+(?:apps?|app on (?:the|his) phone)$/i, "").trim().toLowerCase();
      if (!chunk) continue;
      const K = kindSaid(chunk + " apps");
      if (K && !appsO.some((a) => (a.l || "").toLowerCase() === chunk)) { for (const a of appsO) if (kindHas(K, a)) keep.add(a.p); continue; }
      let hit = appsO.filter((a) => (a.l || "").toLowerCase() === chunk);
      if (!hit.length && chunk.length >= 3) hit = appsO.filter((a) => (a.l || "").toLowerCase().includes(chunk) || (chunk.includes((a.l || "").toLowerCase()) && (a.l || "").length >= 3));
      if (hit.length) hit.forEach((a) => keep.add(a.p)); else missing.push(chunk);
    }
    return { keep, missing };
  };
  const blockAllBut = (keep, missing) => {
    const user = appsO.filter((a) => !a.s);
    const off = user.filter((a) => !keep.has(a.p));
    const kept = appsO.filter((a) => keep.has(a.p)).map((a) => named(a));
    const lines = [];
    if (missing.length) lines.push("I couldn’t find " + missing.map((m) => "“" + m + "”").join(", ") + " on this phone, so nothing was kept for " + (missing.length === 1 ? "it" : "them") + ".");
    lines.push(off.length ? "Blocked " + off.length + " app" + (off.length === 1 ? "" : "s") + ": " + off.map((a) => named(a)).join(", ") + "." : "There’s nothing else to block: he has no other apps of his own.");
    if (kept.length) lines.push("Still open: " + kept.join(", ") + ", plus the phone’s own apps (Phone, Messages, Settings, Camera…).");
    return { say: lines.join("\n"), actions: [...off.map((a) => ({ type: "app", pkg: a.p, label: a.l, mode: "block" })), ...appsO.filter((a) => keep.has(a.p)).map((a) => ({ type: "app", pkg: a.p, label: a.l, mode: "allow" }))], why: "every app of his blocked, except the ones you named" };
  };
  {
    const sx = textO.trim();
    const allBut = sx.match(/\b(?:block|close|lock|hide|turn off|shut)\s+(?:off\s+)?(?:every(?:thing|\s+(?:single\s+)?app)?|all(?:\s+(?:of\s+)?(?:his|her|their|the))?(?:\s+(?:other\s+)?apps?)?|(?:his|her|their|the)\s+(?:other\s+)?apps)(?:\s+on\s+(?:the|his|her|their)\s+phone)?\s*,?\s*(?:except(?:\s+for)?|but(?:\s+not)?|other\s+than|besides|apart\s+from|aside\s+from|save\s+for|excluding)\s+(.+?)[.!]?$/i)
      || (!/updat|site|web|page|categor|kind|store|internet/i.test(sx) && sx.match(/\b(?:only\s+(?:allow|let\s+(?:him|her|them)\s+(?:use|have|open)|keep)|(?:he|she|they)\s+(?:can|may|should)\s+only\s+(?:use|have|open)|allow\s+only|nothing\s+but)\s+(.+?)(?:\s+(?:and\s+)?nothing\s+else|\s+apps?)?[.!]?$/i));
    if (allBut && !/\b(?:for|until|till|every|from|at)\s+\d/.test(sx)) {
      const { keep, missing } = keepApps(allBut[1]);
      if (!keep.size && missing.length) return { say: "I couldn’t find " + missing.map((m) => "“" + m + "”").join(", ") + " on this phone, so I didn’t block anything (that would have blocked every app). Which apps should stay open?", actions: [] };
      return blockAllBut(keep, missing);
    }
  }

  // ---- Setting up the phone, step by step: "help me set up the filter" ----
  // Each answer carries what was chosen so far ("setup: level=strict; keep=...; yt=ours"), so it works the same on the phone and the dashboard.
  {
    const sx = textO.trim();
    const starts = /^\s*(?:please\s+)?(?:help\s+(?:me\s+)?(?:to\s+)?)?(?:set\s*up|setup|configure|start setting up)\b.*\b(?:filter|phone|lockguard|protection|restrictions?|him|her|everything|it)\b|\bhelp me (?:set|get started|start)\b|\bwhere do i (?:start|begin)\b|\bget(?:ting)? started\b|\bset (?:it|everything|his phone|her phone) up\b/i.test(sx);
    const ageStart = !/^setup:/i.test(sx) && /\b(?:\d{1,2}\s*(?:-|\s)?\s*(?:years?|yrs?|y\/?o)\b|(?:son|daughter|kid|child|boy|girl|he|she)(?:'s| is|s)\s+\d{1,2}\b(?!\s*(?:am|pm|:|min|hours?)))/i.test(sx) && !/^(?:block|unblock|allow|open|close|lock|limit|give|let|turn|set (?:a|the)|install|update|is |are |can |should |what |which |how )/i.test(sx) && !/\b(?:should i|is it|is .{1,30} (?:safe|ok|okay)|old enough|allowed to)\b/i.test(sx);
    const st = /^setup:/i.test(sx) ? Object.fromEntries(sx.slice(6).split(";").map((x) => x.split("=").map((y) => y.trim())).filter((x) => x[0])) : null;
    if (starts || st || ageStart) {
      const s = st || {};
      if (!s.g && !st && /\b(?:daughter|girl|she|her|she'?s)\b/i.test(sx)) s.g = "f";
      const fem = (r) => {
        if (s.g !== "f" || !r) return r;
        const sw = (x) => String(x).replace(/\bhe’s\b/g, "she’s").replace(/\bHe’s\b/g, "She’s").replace(/\bhe\b/g, "she").replace(/\bHe\b/g, "She").replace(/\bhim\b/g, "her").replace(/\bhis\b/g, "her").replace(/\bHis\b/g, "Her").replace(/\bhimself\b/g, "herself");
        const o = { ...r, say: sw(r.say || "") };
        if (r.ask) o.ask = { ...r.ask, question: sw(r.ask.question || ""), options: (r.ask.options || []).map((x) => ({ ...x, label: sw(x.label || ""), ...(x.shown ? { shown: sw(x.shown) } : {}) })) };
        return o;
      };
      const out = (() => {
      const LV = {
        verystrict: { label: "Very strict", line: "only the apps you pick, only websites you approve, no pictures on web pages" },
        strict: { label: "Strict", line: "only websites you approve, no pictures on web pages; social media, messaging, games, video, dating and shopping apps blocked" },
        balanced: { label: "Balanced", line: "filtered web (adult, gambling, drugs, scams blocked), SafeSearch, social media and dating apps blocked" },
        relaxed: { label: "Relaxed", line: "filtered web (adult, gambling, drugs, scams blocked), SafeSearch, dating apps blocked, everything else open" },
      };
      const step = (o) => "setup: " + Object.entries({ ...s, ...o }).map(([k, v]) => k + "=" + v).join("; ");
      // ---- Start from the child, like the big parental-control apps do: age first, then what he's up to. ----
      // "my son is 11 and plays Roblox all day", "set up my 9 year old's phone", or the buttons.
      const AGE_RE = /\b(\d{1,2})\s*(?:-|\s)?\s*(?:years?|yrs?|y\/?o)\b(?:\s*old)?|\b(?:is|he'?s|she'?s|hes|shes|turned|turning|age|aged)\s+(\d{1,2})\b(?!\s*(?:am|pm|:|min|minutes|hours?|hrs?|apps?|%))/i;
      const descr = st ? "" : sx;
      if (!s.age && descr) { const m = descr.match(AGE_RE); const n = m ? +(m[1] || m[2]) : 0; if (n >= 3 && n <= 19) s.age = String(n); else if (/\b(?:toddler|little one|young kid|small child)\b/i.test(descr)) s.age = "6"; else if (/\bteen(?:ager)?\b/i.test(descr)) s.age = "14"; }
      if (!s.c && descr) {
        const c = [];
        if (/\b(?:games?|gaming|gamer|roblox|fortnite|minecraft|playstation|xbox|brawl|clash)\b/i.test(descr)) c.push("games");
        if (/\b(?:social|tik ?tok|insta(?:gram)?|snap(?:chat)?|facebook|twitter|reels|discord)\b/i.test(descr)) c.push("social");
        if (/\byou ?tube\b|\bvideos?\b|\bshorts\b/i.test(descr)) c.push("yt");
        if (/\b(?:all day|too much|addicted|always on|glued|hours? (?:a|every) day|never off|screen ?time)\b/i.test(descr)) c.push("time");
        if (/\b(?:night|late|sleep|bed(?:time)?|stays up|up all night)\b/i.test(descr)) c.push("night");
        if (/\b(?:porn|inappropriate|bad (?:stuff|sites|things)|adult|explicit|dirty|content)\b/i.test(descr)) c.push("content");
        if (/\b(?:strangers?|chat(?:ting)?|messag\w*|dms?|predators?)\b/i.test(descr)) c.push("strangers");
        if (/\b(?:school|homework|class|zoom|classroom)\b/i.test(descr)) c.push("school");
        if (/\b(?:first phone|new phone|just got)\b/i.test(descr)) c.push("first");
        if (c.length) s.c = c.join("|");
      }
      const age = +s.age || 0, C = new Set(String(s.c || "").split("|").filter(Boolean));
      const recLevel = (a) => (a && a <= 7 ? "verystrict" : a && a <= 11 ? "strict" : a && a <= 14 ? "balanced" : a ? "relaxed" : "strict");
      if (!s.level && !s.age && !s.skipAge) {
        return { say: "Let’s set up " + (ctxO.deviceName || "his phone") + " together. Nothing changes until the end, and one tap undoes all of it.\n\nHow old is he? You can also tell me in your own words, like “he’s 11, just got his first phone and plays Roblox all day”, and I’ll suggest what fits.", actions: [],
          ask: { question: "How old?", options: [["Under 8", 6], ["8 to 10", 9], ["11 to 12", 12], ["13 to 15", 14], ["16 or older", 16]].map(([l, a]) => ({ label: l, text: step({ age: String(a) }), shown: l })).concat([{ label: "Skip, just ask how strict", text: step({ skipAge: "1" }), shown: "Skip the age" }]) }, why: "setting up, step 1: his age" };
      }
      if (!s.level && s.age && !s.pick) {
        const rec = recLevel(age);
        const ageTxt = age <= 6 && !/\d/.test(String(s.age)) ? "a young child" : (age === 8 || age === 11 || age === 18 ? "an " : "a ") + age + "-year-old";
        const said = [];
        if (C.has("games")) said.push("games take a lot of his time");
        if (C.has("social")) said.push("social media is a worry");
        if (C.has("yt")) said.push("YouTube is part of it");
        if (C.has("time")) said.push("he’s on it too much");
        if (C.has("night")) said.push("nights are a problem");
        if (C.has("content")) said.push("you want bad content kept out");
        if (C.has("strangers")) said.push("strangers messaging him is a worry");
        if (C.has("school")) said.push("he needs it for school");
        if (C.has("first")) said.push("it’s his first phone");
        const why = age <= 7 ? "At that age most parents keep only the few apps they pick and approve every website." : age <= 11 ? "At that age the usual advice is no social media (most of it is 13+ by its own rules), games limited, and only websites you approve." : age <= 14 ? "At that age most families block social media and dating apps, filter the web and limit games, and loosen up as he shows he can handle it." : "At that age most parents keep the web filtered and bad apps blocked, but leave the rest open so he learns to manage it himself.";
        const plan = { verystrict: "Only the apps you pick, only websites you approve, YouTube only through our app.", strict: "Social media, games, video, dating and shopping apps blocked; only websites you approve; YouTube only through our app.", balanced: "Social media and dating apps blocked; adult, gambling, drug and scam sites blocked; SafeSearch; games limited.", relaxed: "Adult, gambling, drug and scam sites blocked; SafeSearch; dating apps blocked; the rest stays open." }[rec];
        return { say: "Thanks. For " + ageTxt + (said.length ? (", where " + said.join(", ").replace(/, ([^,]*)$/, " and $1")) : "") + ", here’s what I’d suggest:\n• " + plan + "\n" + why + (C.has("strangers") ? "\nBecause of strangers, I’d also keep chat apps to ones you approve." : "") + "\n\nWhat do you want?", actions: [],
          ask: { question: "Which way?", options: [
            { label: "Your suggestion (" + ({ verystrict: "Very strict", strict: "Strict", balanced: "Balanced", relaxed: "Relaxed" })[rec] + ")", text: step({ pick: "rec", level: rec }), shown: "Your suggestion" },
            ...(rec !== "verystrict" ? [{ label: "Block all apps except the ones I pick", text: step({ pick: "all", level: "verystrict" }), shown: "Block all apps except the ones I pick" }] : []),
            ...(rec !== "balanced" ? [{ label: "Just block social media", text: step({ pick: "social", level: "balanced" }), shown: "Just block social media" }] : []),
            ...(rec !== "relaxed" ? [{ label: "Only filter the web, apps stay", text: step({ pick: "web", level: "relaxed" }), shown: "Only filter the web" }] : []),
            { label: "Show me all the levels", text: step({ pick: "levels" }), shown: "Show me all the levels" },
          ] }, why: "setting up: age " + age + " → suggested " + rec };
      }
      if (!LV[s.level]) return { say: "Let’s set up " + (ctxO.deviceName || "his phone") + " together, step by step. Nothing changes until the end, and you can undo all of it with one tap.\n\nFirst: how strict should it be?\n" + Object.values(LV).map((L) => "• " + L.label + ": " + L.line + ".").join("\n"), actions: [], ask: { question: "How strict?", options: Object.entries(LV).map(([k, L]) => ({ label: L.label, text: step({ level: k }), shown: L.label, info: L.line })) }, why: "setting up, step 1: how strict" };
      const user = appsO.filter((a) => !a.s);
      if (s.level === "verystrict" && s.keep === undefined) {
        if (!user.length) s.keep = "";
        else return { say: "Very strict: which apps should he keep? Everything else he installed gets blocked. The phone’s own apps (Phone, Messages, Camera, Settings…) always keep working.", actions: [], ask: { question: "Tick the apps he keeps:", multi: { done: "Keep these", text: step({ keep: "{list}" }), none: step({ keep: "" }), noneLabel: "None of them" }, options: user.map((a) => ({ label: named(a), value: a.p, pkg: a.p })) }, why: "setting up, step 2: which apps" };
      }
      const yt = appsO.filter((a) => /youtube/.test(a.p) || /\byoutube\b/i.test(a.l || ""));
      if (!s.yt) {
        const tight = s.level === "verystrict" || s.level === "strict";
        const opts = [
          { k: "none", label: "No YouTube at all", pro: "nothing to watch, nothing to slip through", con: "no videos, even for school" },
          { k: "ours", label: "Only our YouTube", pro: "only videos and channels you approve, inside LockGuard; regular YouTube apps are blocked", con: "you approve every channel or video, so it’s more work for you" },
          ...(tight ? [] : [{ k: "restricted", label: "Regular YouTube, Restricted Mode", pro: "he can watch almost anything that isn’t marked mature, no work for you", con: "Restricted Mode misses a lot, and comments and shorts stay open" }]),
        ];
        return { say: "Now YouTube" + (yt.length ? " (on the phone: " + yt.map((a) => named(a)).join(", ") + ")" : "") + ". " + (tight ? "For a strict phone I’d go with no YouTube, or only our YouTube with videos you approve." : "Here are the choices:") + "\n" + opts.map((o) => "• " + o.label + ". Good: " + o.pro + ". But: " + o.con + ".").join("\n"), actions: [], ask: { question: "Which YouTube?", options: opts.map((o) => ({ label: o.label, text: step({ yt: o.k }), shown: o.label, info: o.pro })) }, why: "setting up, step 3: YouTube" };
      }
      if (!s.newapps) {
        return { say: "Last question: when he installs a new app, should it wait for your OK before he can open it?", actions: [], ask: { question: "New apps:", options: [{ label: "Wait for my OK (recommended)", text: step({ newapps: "ask" }), shown: "New apps wait for my OK" }, { label: "Keep how it is now", text: step({ newapps: "keep" }), shown: "Keep how new apps work now" }] }, why: "setting up, step 4: new apps" };
      }
      // Games time and bedtime, suggested by age (only when an age was given, or he has games that stay open).
      const gamesOpen = (s.level === "balanced" || s.level === "relaxed") && appsO.some((a) => /^GAME/.test(a.k || "") || /\b(?:roblox|minecraft|fortnite|brawl|clash|among us|pubg|candy)\b/i.test(a.l || ""));
      if (!s.lim && gamesOpen) {
        const d = (age && age <= 12) || C.has("games") || C.has("time") ? 60 : 120;
        return { say: "His games stay open at this level. Should they have a daily limit?" + (C.has("games") || C.has("time") ? " You said games take a lot of his time, so I’d say yes." : ""), actions: [],
          ask: { question: "Games each day:", options: [[60, "1 hour a day"], [90, "1½ hours a day"], [120, "2 hours a day"]].sort((x, y) => (x[0] === d ? -1 : y[0] === d ? 1 : 0)).map(([m, l]) => ({ label: l + (m === d ? " (suggested)" : ""), text: step({ lim: String(m) }), shown: "Games: " + l })).concat([{ label: "No limit", text: step({ lim: "none" }), shown: "No limit on games" }]) }, why: "setting up: games limit" };
      }
      if (!s.bed && (age || C.has("night"))) {
        const B = age && age <= 9 ? ["8pm", "7am", "8:00 PM to 7:00 AM"] : age && age <= 12 ? ["9pm", "7am", "9:00 PM to 7:00 AM"] : age && age <= 15 ? ["10pm", "7am", "10:00 PM to 7:00 AM"] : ["11pm", "6am", "11:00 PM to 6:00 AM"];
        return { say: "Bedtime: the phone locks at night (calls still work)." + (C.has("night") ? " You said nights are a problem, so I’d set one." : "") + " For his age I’d suggest " + B[2] + ".", actions: [],
          ask: { question: "Bedtime:", options: [{ label: B[2] + " (suggested)", text: step({ bed: B[0] + "-" + B[1] }), shown: "Bedtime " + B[2] }, { label: "9:00 PM to 7:00 AM", text: step({ bed: "9pm-7am" }), shown: "Bedtime 9 PM to 7 AM" }, { label: "10:00 PM to 7:00 AM", text: step({ bed: "10pm-7am" }), shown: "Bedtime 10 PM to 7 AM" }, { label: "No bedtime", text: step({ bed: "none" }), shown: "No bedtime" }].filter((o, i, arr) => arr.findIndex((x) => x.text === o.text) === i) }, why: "setting up: bedtime" };
      }
      // Everything chosen: one change, never looser than what the phone has now (Abe never loosens the protection).
      const cur = ctxO.config || {};
      const groupsAll = Array.isArray(ctxO.appGroups) && ctxO.appGroups.length ? ctxO.appGroups : ["social", "messaging", "games", "video", "dating", "shopping"];
      const P = {
        verystrict: { browserFilter: "off", safeSearch: true, youtubeDns: "strict", blockImages: true, blockImageSearch: true, blockAppGroups: groupsAll, noIncognito: true, blockWaStatus: true, blockWaChannels: true, inAppBrowsers: "all", blockGboardSearch: true, storeControl: "noInstall", safesearch: true },
        strict: { browserFilter: "off", safeSearch: true, youtubeDns: "strict", blockImages: true, blockImageSearch: true, blockAppGroups: groupsAll, noIncognito: true, blockGboardSearch: true, storeControl: "noPaid", safesearch: true },
        balanced: { browserFilter: "strict", safeSearch: true, youtubeDns: "moderate", blockImageSearch: true, blockAppGroups: ["social", "messaging", "dating"], noIncognito: true, blockAds: true, safesearch: true },
        relaxed: { browserFilter: "moderate", safeSearch: true, youtubeDns: "moderate", blockAppGroups: ["dating", "messaging"] },
      }[s.level];
      const RANK = { custom: 0, moderate: 1, strict: 2, off: 3 }, YRANK = { off: 0, moderate: 1, strict: 2 };
      const patch = {}, kept = [];
      for (const [k, v] of Object.entries(P)) {
        if (k === "browserFilter") { const c = cur.browserFilter || "off"; if (cur.openWeb || (RANK[v] ?? 0) > (RANK[c] ?? 3) || !cur.browserFilter) patch.browserFilter = v; else if (v !== c) kept.push("the web filter"); continue; }
        if (k === "youtubeDns") { if ((YRANK[v] ?? 0) >= (YRANK[cur.youtubeDns] ?? 0)) patch.youtubeDns = v; else kept.push("YouTube Restricted Mode at Strict"); continue; }
        if (k === "blockAppGroups") { const had = Array.isArray(cur.blockAppGroups) ? cur.blockAppGroups : []; patch.blockAppGroups = [...new Set([...had, ...v])]; continue; }
        if (k === "inAppBrowsers") { if (cur.inAppBrowsers !== "all") patch.inAppBrowsers = v; continue; }
        if (k === "noIncognito") { patch.chromePolicy = { ...(cur.chromePolicy || {}), noIncognito: true }; continue; }
        if (v === true) patch[k] = true;
      }
      if (s.newapps === "ask") patch.approveNew = true;
      if (s.yt === "ours") patch.youtubeAddon = true;
      if (s.yt === "restricted" && (YRANK[patch.youtubeDns || cur.youtubeDns] ?? 0) < 1) patch.youtubeDns = "moderate";
      const actions = [{ type: "config", patch }];
      const lines = ["Done. " + (ctxO.deviceName || "The phone") + " is set up as " + LV[s.level].label + ": " + LV[s.level].line + "."];
      if (s.level === "verystrict") {
        const keepSet = new Set(String(s.keep || "").split(/[|,]/).filter(Boolean));
        const r = blockAllBut(keepSet, []);
        actions.push(...r.actions);
        lines.push(r.say);
      }
      if (s.yt === "none" || s.yt === "ours") {
        for (const a of yt) if (!actions.some((x) => x.pkg === a.p)) actions.push({ type: "app", pkg: a.p, label: a.l, mode: "block" });
        patch.youtubeOnlyApps = { on: true, allow: [] };
        lines.push(s.yt === "ours" ? "YouTube: only our YouTube inside LockGuard, with the videos and channels you approve. The other YouTube apps are blocked, and no other app can play YouTube." : "YouTube: blocked in every app.");
      } else lines.push("YouTube: the regular app stays, in Restricted Mode.");
      if (patch.approveNew) lines.push("New apps wait for your OK.");
      for (const [want, txt] of [[s.lim && s.lim !== "none", "limit games to " + s.lim + " minutes a day"], [s.bed && s.bed !== "none", "bedtime from " + String(s.bed).replace("-", " to ") + " every night"]]) {
        if (!want || ctxO.__setup) continue;
        const r2 = assistantReply(txt, { ...ctxO, __setup: true, __kind: false });
        if (r2 && r2.actions && r2.actions.length) { actions.push(...r2.actions); lines.push(String(r2.say || "").replace(/^His games: [^\n]*\n/, "")); }
      }
      if (kept.length) lines.push("I kept " + kept.join(" and ") + " as strict as it already was (I never loosen the protection).");
      lines.push("You can change any of it later, or tap Undo to put everything back.");
      return { say: lines.join("\n"), actions, why: "setting up: " + LV[s.level].label + ", YouTube " + s.yt };
      })();
      return fem(out);
    }
  }
  {
    const s = textO.toLowerCase();
    const K = /\bapps?\b|\bgames?\b|\bbrowsers?\b|\bstreaming\b|\bsocial\b|\bdating\b|\bmessaging\b|\bnews\b/.test(s) && !/\b(?:should|good|recommend\w*|best|choose|pick|safe|suggest\w*|wants? (?:an?|some)|install|is (?:it|that)|what is|what are the)\b/.test(s) && !/\b(?:sites?|websites?|web ?pages?|pages|online)\b/.test(s) && !/\bupdat/.test(s) && !/\b(?:app ?store|stor)\b/.test(s) ? kindSaid(s) : null;
    // A name on this phone ("YouTube Music") wins over a kind ("music apps") only when the kind word isn't followed by "apps".
    if (K) {
      const list = appsO.filter((a) => kindHas(K, a));
      const listNames = list.map((a) => named(a));
      const asks = /^\s*(?:which|what|list|name|show(?: me)?|tell me|does he have|does she have|do they have|has he got|are there|is there|any|got any|how many|count|does he use|does he play)\b|\bon (?:his|her|their|the) phone\??$|\b(?:which|what) (?:of )?(?:his|her|their|the) apps\b/.test(s) && !/\b(?:block|allow|unblock|close|open|lock|limit|turn)\b/.test(s);
      if (asks) return { say: list.length ? (/how many|count/.test(s) ? list.length + " " + (list.length === 1 ? K.name.replace(/s$/, "").replace(/ apps$/, " app") : K.name) + ":\n" : "His " + K.name + " (" + list.length + "):\n") + listNames.map((n) => "• " + n).join("\n") : "I don’t see any " + K.name + " on this phone. New apps are looked up on Google Play within about 10 minutes, so ask again later if one was just installed.", actions: [], last: list.length ? { target: { kind: "app", pkg: list[0].p, label: list[0].l } } : undefined };
      if (list.length && /\b(?:block|allow|unblock|close|open|lock|limit|let|give|no internet|turn off|stop|hide|minutes?|hours?|every|from|until|till)\b/.test(s)) {
        // Say the apps by name and let everything else (times, schedules, limits, clashes) work as usual.
        const phrase = new RegExp("\\b(?:all\\s+(?:of\\s+)?)?(?:(?:his|her|their|the|my son'?s|my daughter'?s|my kid'?s)\\s+)?(?:own\\s+)?(?:" + K.words.source.replace(/^\\b|\\b$/g, "") + ")", "i");
        const pm = textO.match(phrase);
        if (pm && !ctxO.__kind) {
          // Each app on its own (names like "Block Puzzle" can't confuse it), then put together.
          const parts = list.map((a) => ({ a, r: assistantReply(textO.replace(phrase, a.l), { ...ctxO, __kind: true }) }));
          const askP = parts.find((x) => x.r.ask && !(x.r.actions || []).length);
          if (askP) return { ...askP.r, say: "His " + K.name + ": " + listNames.join(", ") + "." + (askP.r.say ? "\n" + askP.r.say : ""), ask: { ...askP.r.ask, options: askP.r.ask.options.map((o) => (o.text ? { ...o, text: o.text.split(askP.a.l).join(pm[0]) } : o)) } };
          const lines = [];
          for (const x of parts) for (const l of String(x.r.say || "").split("\n")) if (l && !lines.includes(l)) lines.push(l);
          const texting = K.id === "messaging" ? list.filter((x) => x.s || /messaging|mms/.test(x.p)) : [];
          if (texting.length && parts.some((x) => (x.r.actions || []).some((y) => y.mode === "block"))) lines.push(texting.map((x) => named(x)).join(" and ") + (texting.length === 1 ? " is" : " are") + " his normal texting app" + (texting.length === 1 ? "" : "s") + "; say “allow " + texting[0].l + "” to keep his texts working.");
          return { say: "His " + K.name + ": " + listNames.join(", ") + ".\n" + lines.join("\n"), actions: parts.flatMap((x) => x.r.actions || []), last: parts[0].r.last, why: "a kind of app → each of his " + K.name };
        }
      } else if (!list.length && /\b(?:block|allow|unblock|close|open|lock|limit)\b/.test(s)) {
        return { say: "I don’t see any " + K.name + " on this phone, so there’s nothing to change. New apps are looked up on Google Play within about 10 minutes.", actions: [] };
      }
    }
  }
  // ---- Questions about the phone itself: "does he have TikTok?", "how many apps does he have?", "what's blocked?",
  // "when was he last online?", "battery?", "where is he?", "how long was he on his phone today?", "how long on TikTok?" ----
  {
    const ph = ctxO.phone || null;
    const q = textO.toLowerCase().replace(/[’']/g, "'").replace(/[?!.]+\s*$/, "").trim();
    const isQ = /\?\s*$/.test(textO) || /^(?:screen ?time|usage|battery|location|last seen|his |her |the phone'?s? )/.test(q) || /^(?:does|do|did|is|are|was|were|has|have|had|how|what|what's|whats|which|who|when|where|why|can|could|any|is there|are there|tell me|show me|list|name|give me|i want to know|i wanna know|check)\b/.test(q);
    const wantsChange = /\b(?:block|unblock|allow|close|open it|lock|unlock|limit|hide|turn (?:on|off)|stop|let him|give|set|make|remove|delete|install|update)\b/.test(q) && !/\b(?:is|are|was)\b.*\b(?:blocked|closed|locked|hidden|allowed|limited|open)\b/.test(q);
    const nm = ctxO.deviceName || "the phone";
    const userApps = appsO.filter((a) => !a.s);
    const hidden = new Set((ph && ph.hidden) || []);
    const cfgQ = (ctxO.config && ctxO.config.apps) || {};
  // Hidden, or kept on the phone but closed (our block page, "not allowed", looks broken).
  const isBlocked = (a) => { const c = cfgQ[a.p]; return hidden.has(a.p) || a.h === true || !!(c && /^(?:block|hide|soft|broken)$/.test(String(c.mode || "")) && !(c.until && c.until <= nowO)); };
    const dF = new Date(nowO);
    const ymdF = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    const clockF = (t) => { const d = new Date(t); const h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + ":" + String(m).padStart(2, "0") + (h < 12 ? " AM" : " PM"); };
    const mins = (m) => { m = Math.round(m || 0); return m < 60 ? m + " min" : Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : ""); };
    const agoT = (t) => { if (!t) return "never"; const m = Math.round((nowO - t) / 60000); return m < 1 ? "just now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " days ago"; };
    const findNamed = () => {
      // Longest app names first, so "YouTube Music" wins over "YouTube".
      const lab = appsO.slice().sort((x, y) => (y.l || "").length - (x.l || "").length);
      for (const a of lab) { const l = (a.l || "").toLowerCase(); if (l.length >= 2 && new RegExp("(^|[^a-z0-9])" + l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "($|[^a-z0-9])").test(q)) return a; }
      return null;
    };
    if (isQ && !wantsChange) {
      // How many / which apps (no kind word: kinds are answered below).
      const kindWord = typeof kindSaid === "function" && kindSaid(q);
      const qualBlocked = /\b(?:blocked|closed|hidden|locked|can'?t (?:use|open)|not allowed)\b/.test(q);
      const qualOpen = /\b(?:allowed|open|can (?:he |she |they )?use|unblocked|working)\b/.test(q);
      if (!kindWord && (/\b(?:apps?|applications?|programs?)\b/.test(q) || /^(?:what|which)(?: things)? (?:can|may) (?:he|she|they) (?:use|open|play)\b|^what(?:'s|s| is) (?:open|blocked|closed|allowed)\b/.test(q)) && /\b(?:how many|what|which|list|name|show|all)\b/.test(q) && !/\b(?:start|starts|starting|begin|begins|beginning|end|ends|in (?:the|their|its) name|in it|contain|containing|called|named|with)\b/.test(q) && !(/\ball (?:of )?(?:the )?apps\b/.test(q) && !/how many|blocked|closed|hidden|allowed|open|can/.test(q)) && !findNamed()) {
        let list = userApps, what = "apps of his own";
        if (qualBlocked) { list = appsO.filter(isBlocked); what = "blocked apps"; }
        else if (qualOpen) { list = userApps.filter((a) => !isBlocked(a)); what = "apps he can open"; }
        const names = list.map((a) => named(a)).sort((x, y) => x.localeCompare(y));
        if (!names.length) return { say: qualBlocked ? "Nothing is blocked on " + nm + " right now." : "I don’t see any " + what + " on " + nm + ".", actions: [], why: "a question about the phone → its app list" };
        const sys = appsO.length - userApps.length;
        return { say: (/how many/.test(q) ? names.length + " " + what + " on " + nm + (sys > 0 && what === "apps of his own" ? " (plus " + sys + " of the phone’s own, like Phone and Settings)" : "") + ":\n" : "His " + what + " (" + names.length + "):\n") + names.map((n) => "• " + n).join("\n"), actions: [], why: "a question about the phone → its app list" };
      }
      // Does he have X? / Is X on his phone? / Is X blocked?
      if (/\b(?:have|got|installed|on (?:his|her|their|the) phone|on there|on it|blocked|closed|hidden|allowed|open|working)\b/.test(q) && /^(?:does|do|did|is|are|has|have|was|can|any|is there|are there)\b/.test(q) && !kindWord && !(ctxO.status && /\b(?:blocked|closed|hidden|allowed|open|working|limited|unblocked)\b/.test(q))) {
        const a = findNamed();
        if (a) {
          const b = isBlocked(a);
          const until = ph && ph.appsUntil && ph.appsUntil[a.p];
          return { say: "Yes, " + named(a) + " is on " + nm + ". " + (b ? "It’s blocked right now." : until && until > nowO ? "It’s open until " + clockF(until) + "." : "He can open it.") + (ctxO.status ? "" : ""), actions: [], ask: { question: b ? "Change it?" : "Do something with it?", options: b ? [{ label: "Allow " + a.l, text: "allow " + a.l }, { label: "Allow for 30 minutes", text: "allow " + a.l + " for 30 minutes" }] : [{ label: "Block " + a.l, text: "block " + a.l }, { label: "Limit to 1 hour a day", text: "give " + a.l + " 1 hour a day" }] }, why: "a question about the phone → is that app on it" };
        }
        const m = q.match(/\b(?:have|got|installed|is there|are there|any)\s+(?:a |an |the )?([a-z0-9][a-z0-9 .+-]{1,30}?)(?:\s+(?:app|installed|on (?:his|her|the) phone|on there|on it))?$/);
        if (m && !/\b(?:time|internet|wifi|battery|location|limit|rule|schedule|request|code|filter)\b/.test(m[1])) return { say: "No, I don’t see “" + m[1].trim() + "” on " + nm + ". If it was just installed, it shows up after the phone’s next check-in.", actions: [], why: "a question about the phone → that app isn’t on it" };
      }
      if (ph) {
        // Online / last seen
        if (/\b(?:online|offline|last seen|checked in|check in|connected|is (?:the |his |her )?phone (?:on|off|dead|alive|working)|turned (?:on|off)|reachable)\b/.test(q)) {
          const on = ph.lastSeen && nowO - ph.lastSeen < 12 * 60000;
          return { say: on ? nm + " is online: it checked in " + agoT(ph.lastSeen) + "." : nm + " is offline: it last checked in " + agoT(ph.lastSeen) + ". It may be off, or without internet. Changes you make are saved and take effect when it’s back.", actions: [], why: "a question about the phone → when it last checked in" };
        }
        if (/\bbatter|\bcharg/.test(q)) {
          const bt = ph.battery;
          return { say: bt && typeof bt.pct === "number" ? nm + "’s battery was at " + bt.pct + "%" + (bt.charging ? ", charging" : "") + " (" + agoT(ph.lastSeen) + ")." : "The phone hasn’t told me its battery yet.", actions: [], why: "a question about the phone → battery" };
        }
        if (/\b(?:where (?:is|was|are)|location|located|whereabouts|gps|on the map)\b/.test(q)) {
          const L = ph.location;
          return L && typeof L.lat === "number" ? { say: "Last known location " + agoT(L.at) + " (within about " + Math.round(L.acc || 0) + " m): https://maps.google.com/?q=" + L.lat.toFixed(5) + "," + L.lon.toFixed(5), actions: [], why: "a question about the phone → its last location" } : { say: "I don’t have a location from " + nm + " yet. Location has to be switched on for it (Dashboard → Location).", actions: [], why: "a question about the phone → location" };
        }
        if (/\b(?:wifi|wi-fi|network|data|cellular|internet connection|connected to)\b/.test(q) && /\b(?:what|which|is|on)\b/.test(q) && !/\b(?:turn|block|cut|off for)\b/.test(q)) {
          const w = ph.network || {};
          return { say: w.transport === "wifi" || w.ssid ? nm + " is on Wi-Fi" + (w.ssid ? " (" + w.ssid + ")" : "") + "." : w.transport === "mobile" ? nm + " is on mobile data" + (w.carrier ? " (" + w.carrier + ")" : "") + "." : "I don’t know which network it’s on yet.", actions: [], why: "a question about the phone → its network" };
        }
        // Screen time: today / yesterday / this week; one app.
        if ((/\b(?:screen ?time|usage|how (?:long|much time)|how much (?:was|is|did)|time (?:on|spent)|spent|most used|used (?:the )?most|uses? (?:the )?most)\b/.test(q) || (/^how much\b/.test(q) && /\b(?:today|yesterday|this week|week)\b/.test(q))) && ph.usage) {
          const days = Object.keys(ph.usage).sort().reverse();
          const today = ymdF(dF);
          const yd = ymdF(new Date(nowO - 86400000));
          const which = /\byesterday\b/.test(q) ? [yd] : /\b(?:week|7 days|seven days)\b/.test(q) ? days.slice(0, 7) : [today];
          const a = findNamed();
          let total = 0; const per = {};
          for (const dkey of which) { const u = ph.usage[dkey]; if (!u) continue; total += u.total || 0; for (const x of u.apps || []) { per[x.p] = per[x.p] || { l: x.l, m: 0 }; per[x.p].m += x.m || 0; } }
          const when = which.length > 1 ? "in the last 7 days" : which[0] === yd ? "yesterday" : "today";
          if (a) { const m = per[a.p] ? per[a.p].m : 0; return { say: named(a) + ": " + (m ? mins(m) : "not used") + " " + when + ".", actions: [], why: "a question about the phone → screen time for one app" }; }
          const top = Object.values(per).sort((x, y) => y.m - x.m).slice(0, 5);
          return { say: "Screen time " + when + ": " + mins(total) + "." + (top.length ? "\nMost used:\n" + top.map((x) => "• " + x.l + ": " + mins(x.m)).join("\n") : ""), actions: [], why: "a question about the phone → screen time" };
        }
        if (/\b(?:what (?:phone|model|kind of phone)|which phone|android version|what version|model)\b/.test(q)) return { say: nm + " is a " + (ph.model || "phone") + (ph.android ? ", Android " + ph.android : "") + (ph.build ? ", LockGuard build " + ph.build : "") + ".", actions: [], why: "a question about the phone → what phone it is" };
        if (/\b(?:is (?:he|she|it|the phone) (?:protected|safe|filtered)|is the filter (?:on|working|running)|filter (?:on|running|working))\b/.test(q)) return { say: ph.filterRunning === false ? "The website filter is NOT running on " + nm + " right now. LockGuard restarts it by itself within a minute; if it stays off, tell me." : "Yes, the website filter is running on " + nm + (ph.lastSeen ? " (as of " + agoT(ph.lastSeen) + ")" : "") + ".", actions: [], why: "a question about the phone → is the filter on" };
      }
    }
  }
  const lowO = textO.toLowerCase();
  // "Is he on the latest LockGuard?"
  if (/\b(lock ?guard|the agent|our app|the app)\b/.test(lowO) && /\b(latest|newest|up to date|updated?|version|build)\b/.test(lowO) && !/\b(update (it|lockguard|the app) now|install)\b/.test(lowO) && !/\b(turn(?:ed)? (?:it |them )?(?:on|off)|switch(?:ed)? (?:on|off)|enable|disable|automatic\w*|auto)\b/.test(lowO)) {
    const ag = ctxO.agent || {};
    if (!ag.build) return { say: "The phone hasn’t told me its LockGuard build yet. It does at its next check-in.", actions: [] };
    if (!ag.latest || ag.build >= ag.latest) return { say: "Yes, it’s on the newest LockGuard (build " + ag.build + ").", actions: [] };
    return { say: "No. It has build " + ag.build + "; the newest is " + ag.latest + ". It updates by itself within a few hours, or press Update on the phone’s page here.", actions: [] };
  }
  // "Name the YouTube apps on this phone", "which Phone apps are there".
  const lm = lowO.match(/^(?:can you\s+|could you\s+|please\s+)?(?:name|list|show me|tell me|what are|which are|which)\s+(?:all\s+)?(?:the\s+|of the\s+)?(.+?)\s+apps?\b(?:\s+(?:are there|on (?:this|the|his|her) phone|does he have|do they have|installed))*\s*[?.!]*$/);
  if (lm) {
    const w = lm[1].replace(/\b(different|installed)\b/g, "").trim();
    if (/^(?:the|all|all the|all of the|of the|every|me all|me all the|me the|me)?$/.test(w)) return { say: "All the apps on this phone (" + appsO.length + "):\n" + appsO.slice().sort((x, y) => (x.l || "").localeCompare(y.l || "")).map((x) => "• " + named(x)).join("\n"), actions: [] };
    const hits = appsO.filter((a) => (a.l || "").toLowerCase().includes(w) || a.p.toLowerCase().includes(w.replace(/\s+/g, "")));
    if (hits.length) return { say: "On this phone (" + hits.length + "):\n" + hits.map((a) => "• " + named(a)).join("\n"), actions: [], last: { target: { kind: "app", pkg: hits[0].p, label: hits[0].l } } };
    return { say: "There’s no app with “" + w + "” in its name on this phone.", actions: [] };
  }
  // "Name all the apps that start with You", "which apps have 'game' in the name", "list all the apps".
  const lm2 = lowO.match(/\b(?:name|list|show|tell|what are|which are|which|give)\b.*?\bapps?\b(?:\s+(?:on (?:this|the|his|her) phone|he has|installed))?\s+(?:that|which|whose names?)?\s*(start|begin|starts|begins|end|ends|contain|contains|have|has|with)\s+(?:with\s+)?(?:the (?:letters?|words?)\s+)?["“']?(.+?)["”']?(?:\s+in (?:the|their|its) names?)?\s*[?.!]*$/);
  if (lm2) {
    const how = lm2[1], w = lm2[2].replace(/\b(on (this|the|his|her) phone)\b/g, "").trim();
    const L = (a) => (a.l || "").toLowerCase();
    const test = /^(start|begin)/.test(how) ? (a) => L(a).startsWith(w) || L(a).split(/\s+/).some((x) => x.startsWith(w)) && L(a).startsWith(w.slice(0, 1)) : /^end/.test(how) ? (a) => L(a).endsWith(w) : (a) => L(a).includes(w);
    const hits = appsO.filter(test).sort((a, b) => L(a).localeCompare(L(b)));
    if (hits.length) return { say: "Apps that " + (/^(start|begin)/.test(how) ? "start with" : /^end/.test(how) ? "end with" : "have") + " “" + w + "” (" + hits.length + "):\n" + hits.map((a) => "• " + named(a)).join("\n"), actions: [] };
    return { say: "No app on this phone " + (/^(start|begin)/.test(how) ? "starts with" : "has") + " “" + w + "”.", actions: [] };
  }
  if (/^(?:can you\s+|please\s+)?(?:name|list|show me|tell me|what are)\s+(?:me\s+)?all\s+(?:of\s+)?(?:the\s+)?apps\b(?:\s+on (?:this|the|his|her) phone)?\s*[?.!]*$/.test(lowO))
    return { say: "All the apps on this phone (" + appsO.length + "):\n" + appsO.slice().sort((a, b) => (a.l || "").localeCompare(b.l || "")).map((a) => "• " + named(a)).join("\n"), actions: [] };
  if (/\b(icons?|choose|pick|which ones?)\b/.test(lowO) && /\b(allow|unblock|open)\b/.test(lowO) && !(ctxO.last && ctxO.last.dup) && !appsO.some((a) => a.l && a.l.length >= 3 && lowO.includes(a.l.toLowerCase()))) {
    const cfgA = (ctxO.config && ctxO.config.apps) || {};
    const blocked17 = appsO.filter((a) => !a.s && cfgA[a.p] && /block|hide/.test(String(cfgA[a.p].mode || "")));
    if (!blocked17.length) return { say: "No app is blocked on this phone right now, so there’s nothing to allow. Tell me an app’s name to block or limit it.", actions: [] };
    return { say: "Blocked apps on this phone (" + blocked17.length + "). Tap one to allow it:", actions: [], ask: { question: "", optional: true, options: blocked17.slice(0, 12).map((a) => ({ label: "Allow " + a.l, text: "allow " + a.l })) } };
  }
  // "Show me the icons so I can choose": the apps with the same name, to pick from.
  const dupGuess = (() => { if (!/\b(icons?|which one|choose|pick)\b/.test(lowO)) return null; const seen = new Map(); for (const a of appsO) seen.set((a.l || "").toLowerCase(), (seen.get((a.l || "").toLowerCase()) || 0) + 1); const said = [...seen].filter(([l, n]) => n > 1 && lowO.includes(l)).map(([l]) => l); const prev = (ctxO.history || []).slice(-6).map((x) => String(x.text || "").toLowerCase()).join(" "); const hist = [...seen].filter(([l, n]) => n > 1 && prev.includes(l)).map(([l]) => l); const l = said[0] || hist[hist.length - 1]; return l ? { label: appsO.find((a) => a.l.toLowerCase() === l).l, mode: /\ballow\b/.test(lowO) ? "allow" : /\bblock\b/.test(lowO) ? "block" : null } : null; })();
  const otherApp17 = (lbl) => appsO.some((a) => a.l && a.l.length >= 3 && a.l.toLowerCase() !== String(lbl || "").toLowerCase() && new RegExp("\\b" + a.l.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(lowO)) || /\block ?guard\b/.test(lowO);
  if (((ctxO.last && ctxO.last.dup) || dupGuess) && !otherApp17(((ctxO.last && ctxO.last.dup) || dupGuess).label) && /\b(icons?|which one|which of them|choose|pick|the samsung|the google)\b/.test(lowO)) {
    const dp = (ctxO.last && ctxO.last.dup) || dupGuess;
    const v = /\bsamsung\b/.test(lowO) ? "Samsung" : /\bgoogle\b/.test(lowO) ? "Google" : "";
    const list = sameName(dp.label);
    const pick = v ? list.filter((a) => vendor(a.p) === v) : [];
    if (pick.length === 1 && dp.mode) return { say: (dp.mode === "allow" ? "Allowed " : "Blocked ") + named(pick[0]) + ".", actions: [{ type: "app", pkg: pick[0].p, label: pick[0].l, mode: dp.mode }] };
    return chooseSame(dp.label, dp.mode, "Here they are. Which " + dp.label + "?");
  }

  // The parent's own words for the blocked screen: "... and the block page should say: I'm sorry, it's after 7".
  let blockMsg = "";
  const MSG_RES = [
    /[,.;]?\s*\b(?:and\s+)?(?:(?:our|the|a|my|that)\s+)?(?:block(?:ed)?\s*(?:page|screen)|page|screen|it|message|pop ?up)\s+(?:should|will|must|can|has to|needs? to|to|would|shall)?\s*(?:say|says|read|reads|show|shows|display|displays|tell (?:him|her|them))\s*(?:that\s*)?:?\s*(.{2,})$/i,
    /[,.;]?\s*\b(?:with|and show|showing|that says)\s+(?:the |a )?(?:message|words|text|note)?\s*:?\s*["“'](.{2,})$/i,
    ...(saidScreen ? [/[,.;]?\s*\b(?:and\s+)?(?:say|says|saying|tell (?:him|her|them)|show)\s*(?:that\s*)?:?\s*(.{2,})$/i] : []),
  ];
  for (const re of MSG_RES) {
    const m = textO.match(re);
    if (m && /\b(block|blok|close|shut|not allowed|lock|after|from|every|when(ever)?|opens?)\b/i.test(textO.slice(0, m.index))) {
      blockMsg = m[1].trim().replace(/^["“']+|["”']+$/g, "").trim().slice(0, 200);
      textO = textO.slice(0, m.index).trim();
      break;
    }
  }
  if (!blockMsg && ctxO.last && ctxO.last.blockMsg) blockMsg = ctxO.last.blockMsg;

  // A report, not an order: "my son says he can't get into WhatsApp" -> check the phone first, then offer what fits.
  const REPORT = /\b(says?|said|saying|tells? me|told me|complain\w*|keeps? saying|is telling me)\b/i;
  const TROUBLE = /\b(can'?t|cant|cannot|can not|won'?t|wont|doesn'?t|doesnt|isn'?t|isnt|not working|not opening|not loading|stuck|blocked|locked out|no access)\b/i;
  const ORDER = /\b(make sure|so that|i want|i need|don'?t let|keep (him|her|them)|should(n'?t)? be able|please block|block (it|him|her))\b/i;
  const reportish = (REPORT.test(textO) || /^\s*(he|she|they|my (son|daughter|kid|child|boy|girl))\s+(can'?t|cant|cannot|can not|isn'?t able|is not able|isnt able)\b/i.test(textO)) && TROUBLE.test(textO) && !ORDER.test(textO);
  if (reportish) {
    const om = textO.match(/\b(?:get into|get in(?:to)?|get on(?:to)?|go on(?:to)?|open|use|access|play|log ?in(?:to)?|load|watch|reach|into|on)\s+(.+?)\s*(?:anymore|any more|at all|right now|now|today)?\s*[.?!]*$/i);
    // "he says TikTok isn't working": what's left once the reporting and trouble words are taken out.
    const rest = textO.replace(/^.*?\b(says?|said|saying|tells? me|told me|complain\w*|keeps? saying|is telling me)\b/i, " ")
      .replace(new RegExp(TROUBLE.source, "gi"), " ")
      .replace(/\b(he|she|they|it|its|is|are|was|that|the|my|his|her|their|son|daughter|kid|child|boy|girl|phone|device|working|work|anymore|any more|at all|right now|now|today|for (him|her|them)|on|to|able|get|into|in)\b/gi, " ")
      .replace(/[.?!,]/g, " ").replace(/\s+/g, " ").trim();
    const obj = om ? om[1].replace(/\b(the|his|her|their)\s+(phone|device)\b/gi, "").trim() : rest || "it";
    const st = abeCore("is " + (obj || "it") + " blocked?", ctxO);
    const tg = st && st.last && st.last.target;
    if (tg && tg.kind === "app") {
      const c = ctxO.config || {};
      const a = (c.apps || {})[tg.pkg];
      const why = [];
      const closed = a && ["block", "broken", "soft"].includes(a.mode) && !(a.until && a.until < nowO);
      if (closed) why.push(tg.label + " is blocked on your side" + (a.mode === "broken" ? " (it’s locked)" : "") + ".");
      const pl = planNow(ctxO.plans || [], nowO).filter((p) => p.set && ((p.set.apps && p.set.apps[tg.pkg]) || (p.set.noInternetApps || []).includes(tg.pkg) || p.set.internetOff));
      for (const p of pl) why.push("A plan is on right now: “" + (p.label || "a plan") + "”.");
      if ((c.networkBlocklist || {})[tg.pkg] && !(c.networkBlocklist[tg.pkg] || {}).paused) why.push(tg.label + " has its internet turned off.");
      if ((Number(c.internetOffUntil) || 0) > nowO) why.push("The internet is off for the whole phone right now.");
      if ((Number(c.restrictionsOffUntil) || 0) > nowO) { /* restrictions off: nothing of ours blocks it */ }
      if (why.length) {
        return { say: "That fits: " + why.join(" ") + "\nWhat would you like to do?", actions: [], last: { target: tg },
          ask: { question: "", options: [
            { label: "Let him in for 30 minutes", text: "allow " + tg.label + " for 30 minutes" },
            { label: "Unblock it", text: "unblock " + tg.label + ((c.networkBlocklist || {})[tg.pkg] ? " and turn its internet on" : "") },
            { label: "Keep it as it is", text: "never mind" },
          ] }, why: "you told me what he said (not an order) → I checked the phone first → " + why.join(" ") };
      }
      return { say: "Nothing on your side is stopping " + tg.label + " right now: it isn’t blocked, its internet is on, and no plan is on. It may be the phone’s internet or the app itself (an update or a sign-in). " + (st.say && !/blocked\.?$/.test(st.say) ? "\n" + st.say : ""), actions: [], last: { target: tg },
        why: "you told me what he said (not an order) → I checked the phone first → nothing of ours blocks it" };
    }
    if (tg) return { ...st, say: "Here’s how it is right now: " + (st.say || ""), why: "you told me what he said (not an order) → I checked the phone first" };
  }

  // Abe's understanding sees every YouTube app under its plain name ("YouTube", "YouTube Music"); afterwards it means all of them.
  const ytKind = (s) => (/youtube/i.test(s) ? (/music/i.test(s) ? "music" : /kids/i.test(s) ? "kids" : "yt") : null);
  const coreApps = (ctxO.apps || []).filter((a) => !a || !a.p || !(ytKind(a.p + " " + (a.l || "")) === "yt" || ytKind(a.p + " " + (a.l || "")) === "music"))
    .concat([["yt", "com.google.android.youtube", "YouTube"], ["music", "com.google.android.apps.youtube.music", "YouTube Music"]]
      .filter(([k]) => (ctxO.apps || []).some((x) => x && x.p && ytKind(x.p + " " + (x.l || "")) === k)).map(([, p, l]) => ({ p, l })));
  if (/^\s*(is|are|was|has)\b.*\byoutube\b.*\b(blocked|allowed|open|closed|on|off|working)\b/.test(lowO) && typeof ctxO.status === "function") {
    const want = /youtube music/.test(lowO) && !/youtube(?! music)/.test(lowO) ? ["music"] : /youtube music/.test(lowO) ? ["yt", "music"] : ["yt"];
    const list = (ctxO.apps || []).filter((x) => x && x.p && x.p !== "com.familymdm.agent" && want.includes(ytKind(x.p + " " + (x.l || ""))));
    const yo = (ctxO.config || {}).youtubeOnlyApps || {};
    if (list.length) return { say: list.map((x) => ctxO.status({ kind: "app", pkg: x.p, label: named(x) }) || named(x)).join("\n") + (yo.on ? "\nYouTube only works in the apps you allow" + ((yo.allow || []).length ? "" : " (just our YouTube in LockGuard right now)") + "." : ""), actions: [], last: { target: { kind: "app", pkg: list[0].p, label: list[0].l } } };
  }
  // Any length of time: "36 minutes", "1 day and 32 minutes", "an hour and a half", "2 weeks". 0 when none.
  const durO = (s) => {
    let t = " " + s + " ", secs = 0;
    const take = (re, add) => { if (re.test(t)) { secs += add; t = t.replace(re, " "); } };
    take(/\bhalf (?:an |a )?hour\b/, 1800);
    take(/\b(?:an|a|one) hour\b/, 3600);
    take(/\bfor (?:a|one) (?:whole |full )?day\b|\b(?:a|one) (?:whole|full) day\b/, 86400);
    take(/\bfor (?:a|one) week\b/, 7 * 86400);
    const re = /(\d+(?:\.\d+)?)\s*(weeks?|wks?|days?|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?)\b/g;
    let m;
    while ((m = re.exec(t))) {
      const n = parseFloat(m[1]), u = m[2];
      secs += Math.round(n * (/^w/.test(u) ? 7 * 86400 : /^d/.test(u) ? 86400 : /^h/.test(u) ? 3600 : /^m/.test(u) ? 60 : 1));
    }
    if (secs >= 3600 && /\band (?:a )?half\b/.test(t)) secs += 1800;
    return secs;
  };
  const fmtD = (secs) => {
    const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600), mi = Math.floor((secs % 3600) / 60);
    const p = [];
    if (d) p.push(d + (d === 1 ? " day" : " days"));
    if (h) p.push(h + (h === 1 ? " hour" : " hours"));
    if (mi) p.push(mi + (mi === 1 ? " minute" : " minutes"));
    return p.join(" and ") || "less than a minute";
  };
  const fmtT = (min) => { const h = Math.floor(min / 60) % 24, mm = min % 60; return (h % 12 === 0 ? 12 : h % 12) + ":" + String(mm).padStart(2, "0") + " " + (h >= 12 ? "PM" : "AM"); };
  const hhmm = (min) => String(Math.floor(min / 60) % 24).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0");
  const nowD = new Date(nowO);
  const ymdO = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const DAYW = { sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3, thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6 };
  const DNAME = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], DFULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const dayList = (s) => { const out = []; for (const w of s.split(/[^a-z]+/)) { const k = w.replace(/s$/, ""); if (k in DAYW && !out.includes(DAYW[k])) out.push(DAYW[k]); } return out; };
  const dayNames = (ds) => { const x = ds.slice().sort((a, b) => a - b); return x.length === 7 ? "Every day" : x.join() === "1,2,3,4,5" ? "Weekdays" : x.join() === "0,6" ? "Weekends" : x.map((d) => DNAME[d]).join(", "); };
  const cfgO = ctxO.config || {};
  const storeNow = () => { const st = cfgO.store && typeof cfgO.store === "object" ? cfgO.store : {}; return { v: 2, on: st.on === true, mode: st.mode === "chosen" ? "chosen" : "all", cats: Array.isArray(st.cats) ? st.cats : ["DATING"], maxAge: typeof st.maxAge === "number" ? st.maxAge : 13, allowApps: st.allowApps || [], blockApps: st.blockApps || [], ask: st.ask === true, anyHeld: st.anyHeld === true, details: st.details === true }; };
  const OUR_STORE = /\b(?:our|lock ?guard'?s?|the lock ?guard|lockgard|own|the safe)\s+(?:own\s+)?(?:app\s*)?(?:store|stor|shop)\b|\b(?:app )?(?:store|stor) (?:in|inside) (?:lock ?guard|the app|our app)\b|\bour (?:app )?stor\b/;
  const PLAY = /\b(?:google )?play ?(?:store|stor)\b|\bgoogle play\b|\bpgay\b/;
  const planId = () => Math.random().toString(36).slice(2, 10);

  // A schedule for one thing told over several sentences: "open the Play Store every day except Saturday and Monday.
  // Monday only an hour and 32 minutes after 6. The other days any time till 11." Days left out, days with their own
  // hours, "the other days", and hours added in a later sentence all land on the right days.
  {
    const s0 = lowO.replace(/\bo'?clock\b/g, "").replace(/[“”"]/g, "").replace(/\s+/g, " ");
    let target = null;
    if (OUR_STORE.test(s0)) target = { kind: "ourStore", label: "our App store" };
    else if (PLAY.test(s0)) target = { kind: "store", label: "the Play Store" };
    else {
      let best = null;
      for (const a of appsO) {
        if (!a || !a.p || a.p === "com.familymdm.agent") continue;
        const w = String(a.l || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
        if (w.length >= 3 && (" " + s0.replace(/[^a-z0-9 ]/g, " ") + " ").includes(" " + w + " ") && (!best || w.length > best.w.length)) best = { a, w };
      }
      if (best) target = { kind: "app", pkg: best.a.p, label: best.a.l };
    }
    const many = (s0.match(/\b(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\b|\bevery ?day\b|\bweekdays?\b|\bweekends?\b/g) || []).length;
    const restWords = /\b(?:every other day|other days|the rest of the (?:days|week)|all (?:the )?other days|remaining days|any other day|the others?)\b/;
    // Only for one thing ("the Play Store", one app): a message about several things goes step by step instead.
    const things = appsO.filter((a) => { const w = String((a && a.l) || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim(); return w.length >= 3 && (" " + s0.replace(/[^a-z0-9 ]/g, " ") + " ").includes(" " + w + " "); }).length + (PLAY.test(s0) ? 1 : 0) + (OUR_STORE.test(s0) ? 1 : 0);
    if (target && things <= 1 && !/\bthen\b/.test(s0) && (/\b(?:except|but not|other than|apart from|excluding|besides)\b/.test(s0) || restWords.test(s0)) && many >= 2) {
      const blockIt = /\b(?:block|close|shut|lock|turn off|no)\b/.test(s0.split(/[.;!?]/)[0]) && !/\b(?:open|allow|unblock|let)\b/.test(s0.split(/[.;!?]/)[0]);
      const clauses = s0.split(/[.;!?]+\s*|\s+but\s+|,\s*(?=and\s+(?:on\s+)?(?:every\s+)?(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*\b)/).map((x) => x.trim()).filter(Boolean);
      const groups = [];
      let general = null, last = null;
      const notes = [];
      const excluded = new Set();
      const tm = (h, mm, ap) => ({ h: Number(h), m: Number(mm || 0), ap: ap || "" });
      for (let c of clauses) {
        let ex = [];
        const exm = c.match(/\b(?:except|but not|other than|besides|apart from|excluding|not on)\s+(?:for\s+)?(?:on\s+)?((?:(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*(?:\s*(?:,|and|or|&)\s*)?)+)/);
        if (exm) { ex = dayList(exm[1]); c = c.replace(exm[0], " "); ex.forEach((d) => excluded.add(d)); }
        let g = null;
        if (restWords.test(c)) { g = general || (general = { kind: "general", days: null }); c = c.replace(restWords, " "); }
        else if (/\b(?:every ?day|daily|each day|all week|every single day)\b/.test(c)) g = general || (general = { kind: "general", days: [0, 1, 2, 3, 4, 5, 6] });
        else if (/\bweekdays?\b/.test(c)) g = { kind: "named", days: [1, 2, 3, 4, 5] };
        else if (/\bweekends?\b/.test(c)) g = { kind: "named", days: [0, 6] };
        else { const ds = dayList(c); if (ds.length) g = { kind: "named", days: ds }; }
        if (g && g.kind === "general" && ex.length) g.ex = (g.ex || []).concat(ex);
        if (!g) g = last;
        if (!g) continue;
        if (!groups.includes(g)) groups.push(g);
        last = g;
        const NUMT = "(\\d{1,2})(?::(\\d{2}))?(?!\\d)\\s*(am|pm)?(?!\\s*(?:min|hour|hr|h\\b|day|week|sec|m\\b))";
        const st = c.match(new RegExp("\\b(?:after|from|starting(?: at| from)?|beginning(?: at)?|at|between)\\s+" + NUMT));
        const en = c.match(new RegExp("\\b(?:till|until|til|untill|to|before|up to)\\s+" + NUMT + "|\\b(midnight)\\b"));
        const bt = c.match(new RegExp("\\bbetween\\s+" + NUMT + "\\s+and\\s+" + NUMT));
        if (st) g.start = tm(st[1], st[2], st[3]);
        if (en) g.end = en[4] ? tm(24, 0, "x") : tm(en[1], en[2], en[3]);
        if (bt) { g.start = tm(bt[1], bt[2], bt[3]); g.end = tm(bt[4], bt[5], bt[6]); }
        if (/\b(?:any ?time|all day|whole (?:span of the )?day|the whole day|all the time)\b/.test(c)) g.allDay = true;
        const secs = durO(c.replace(/\b(?:after|from|at|till|until|to|before)\s+\d{1,2}(?::\d{2})?\s*(?:am|pm)?/g, " "));
        if (secs) g.secs = secs;
      }
      const named = groups.filter((g) => g.kind === "named");
      const namedDays = new Set(named.flatMap((g) => g.days));
      if (general) {
        if (!general.days) general.days = [0, 1, 2, 3, 4, 5, 6];
        general.days = general.days.filter((d) => !excluded.has(d) && !namedDays.has(d));
      }
      const fixed = [...excluded].filter((d) => namedDays.has(d));
      if (fixed.length) notes.push("You left " + fixed.map((d) => DFULL[d]).join(" and ") + " out of the daily hours and then gave " + (fixed.length === 1 ? "it its" : "them their") + " own, so " + fixed.map((d) => DFULL[d]).join(" and ") + " only " + (fixed.length === 1 ? "gets its" : "get their") + " own hours.");
      const guessed = [];
      const plans = [], lines = [];
      let ok = true;
      for (const g of groups) {
        if (!g.days || !g.days.length) continue;
        const toMin = (x, role, other) => {
          if (x.ap === "x") return 24 * 60;
          let h = x.h % 24;
          if (x.ap === "pm" && h < 12) h += 12;
          else if (x.ap === "am" && h === 12) h = 0;
          else if (!x.ap && h >= 1 && h <= 11) {
            const pm = role === "end" ? !/\bmorning\b/.test(s0) : h <= 7;
            if (pm) { h += 12; guessed.push(x.h + " as " + x.h + " PM"); } else guessed.push(x.h + " as " + x.h + " AM");
          }
          return h * 60 + x.m;
        };
        let start = g.start ? toMin(g.start, "start") : g.allDay || g.end ? 0 : null;
        if (start == null) { ok = false; break; }
        let end = g.end ? toMin(g.end, "end", start) : null;
        let secs;
        if (end != null) {
          let win = (end - start) * 60;
          if (win <= 0) win += 86400;
          secs = win;
          if (g.secs && g.secs < win) secs = g.secs;
          else if (g.secs && g.secs > win) notes.push(fmtD(g.secs) + " is longer than " + fmtT(start) + " to " + fmtT(end) + ", so on " + dayNames(g.days) + " it’s open that whole time.");
        } else if (g.secs) {
          secs = g.secs;
          if (secs >= 86400) { notes.push(fmtD(secs) + " every day would never close, so on " + dayNames(g.days) + " it’s open the whole day."); secs = 86400 - 60; }
        } else { ok = false; break; }
        const endMin = (start + Math.round(secs / 60)) % (24 * 60);
        const verb = blockIt ? "Block " : target.kind === "store" ? "Open " : "Open ";
        const dn = dayNames(g.days);
        const label = verb + target.label + " " + fmtT(start) + " to " + fmtT(endMin) + ", " + (/^(Every day|Weekdays|Weekends)$/.test(dn) ? dn.toLowerCase() : dn);
        const base = { id: planId(), on: true, at: hhmm(start), days: g.days.slice().sort((a, b) => a - b), seconds: secs, label, from: ymdO(nowD) };
        if (target.kind === "store") plans.push({ ...base, type: "openStore" });
        else if (target.kind === "ourStore") plans.push({ ...base, type: "setting", set: { storeOn: true } });
        else if (blockIt) plans.push({ ...base, type: "setting", set: { apps: { [target.pkg]: { mode: "block", label: target.label } } } });
        else plans.push({ ...base, type: "allowApp", pkg: target.pkg });
        lines.push("• " + dayNames(g.days) + ": " + (blockIt ? "blocked " : "open ") + fmtT(start) + " to " + fmtT(endMin));
      }
      if (ok && plans.length) {
        const covered = new Set(plans.flatMap((p) => p.days));
        const closed = [0, 1, 2, 3, 4, 5, 6].filter((d) => !covered.has(d));
        if (closed.length) lines.push("• " + closed.map((d) => DNAME[d]).join(", ") + ": " + (blockIt ? "not blocked by this" : "closed all day"));
        const actions = plans.map((plan) => ({ type: "plan", plan }));
        if (target.kind === "ourStore" && storeNow().on) actions.unshift({ type: "config", patch: { store: { ...storeNow(), on: false } } });
        const uniq = [...new Set(guessed)];
        const say = "Here’s the schedule for " + target.label + ":\n" + lines.join("\n") + (notes.length ? "\n" + notes.join("\n") : "") + (uniq.length ? "\n(I took " + uniq.join(" and ") + ". Tell me if you meant otherwise.)" : "") + "\nThe phone does it by itself, even with no internet then." + (target.kind === "ourStore" && cfgO.hideAppIcon ? "\nLockGuard’s icon is hidden right now; the store is inside LockGuard, so say “show LockGuard” when he should reach it." : "");
        return { say, actions, why: "one schedule told over several sentences → a plan for each group of days" };
      }
    }
  }

  // Our own App store (inside LockGuard): not the Google Play Store. Shows LockGuard again if its icon is hidden, and asks how open.
  // "Open app store with just messaging allowed": a plain "app store" with kinds of apps can only be ours (the Play Store has no kinds to pick).
  const ourByKinds = /\bapp ?stor(?:e)?\b/.test(lowO) && !PLAY.test(lowO) && /\b(?:messaging|social|games?|school|education|categor\w*|kinds?|tools|music|video|news|shopping|books|maps|weather|sports)\b/.test(lowO);
  if ((OUR_STORE.test(lowO) || ourByKinds) && !/\b(?:is|are|was)\b.*\?\s*$/.test(lowO)) {
    const st = storeNow();
    const closing = /\b(?:close|turn off|hide|disable|block|shut|stop|no more)\b/.test(lowO) && !/\b(?:open|turn on|enable|unblock|let him|let her|let them)\b/.test(lowO);
    if (closing) return { say: st.on ? "Our App store is off now: it’s gone from LockGuard on the phone." : "Our App store is already off.", actions: st.on ? [{ type: "config", patch: { store: { ...st, on: false } } }] : [] };
    const secs = durO(lowO);
    const show = cfgO.hideAppIcon ? { hideAppIcon: false } : {};
    const showNote = cfgO.hideAppIcon ? "LockGuard’s icon was hidden, and the store is inside LockGuard, so I’m showing the icon again. " : "";
    const timed = (patch, what) => {
      if (!secs) return { say: showNote + "Our App store is on" + what + ". It’s in LockGuard on the phone (Ask → App store).", actions: [{ type: "config", patch: { ...show, store: { ...st, ...patch, on: true } } }] };
      const at = nowD.getHours() * 60 + nowD.getMinutes();
      return { say: showNote + "Our App store is open for " + fmtD(secs) + what + ", then it closes by itself.", actions: [{ type: "config", patch: { ...show, store: { ...st, ...patch, on: false } } }, { type: "plan", plan: { id: planId(), on: true, type: "setting", date: ymdO(nowD), at: hhmm(at), seconds: Math.min(secs, 7 * 86400), set: { storeOn: true }, label: "Our App store open for " + fmtD(secs) } }] };
    };
    // Kinds named for the store: "just messaging allowed, hide the other categories", "only games and school apps", "no social media in the store".
    {
      const CAT = { messaging: ["COMMUNICATION"], email: ["COMMUNICATION", "PRODUCTIVITY"], social: ["SOCIAL"], games: ["GAME"], video: ["VIDEO_PLAYERS", "ENTERTAINMENT"], music: ["MUSIC_AND_AUDIO"], shopping: ["SHOPPING"], photos: ["PHOTOGRAPHY", "ART_AND_DESIGN"], news: ["NEWS_AND_MAGAZINES"], education: ["EDUCATION", "BOOKS_AND_REFERENCE"], maps: ["MAPS_AND_NAVIGATION", "TRAVEL_AND_LOCAL"], dating: ["DATING"] };
      const said = new Set();
      for (const K of KINDS) if (CAT[K.id] && (K.words.test(lowO) || new RegExp("\\b" + K.id.replace(/s$/, "") + "s?\\b").test(lowO))) CAT[K.id].forEach((c) => said.add(c));
      if (/\bschool\b|\blearning\b|\beducation/.test(lowO)) CAT.education.forEach((c) => said.add(c));
      if (/\btools?\b|\butilit/.test(lowO)) said.add("TOOLS");
      if (/\bweather\b/.test(lowO)) said.add("WEATHER");
      if (/\bbooks?\b|\breading\b/.test(lowO)) said.add("BOOKS_AND_REFERENCE");
      if (/\bsports?\b/.test(lowO)) said.add("SPORTS");
      if (said.size) {
        const names = { COMMUNICATION: "messaging", PRODUCTIVITY: "productivity", SOCIAL: "social media", GAME: "games", VIDEO_PLAYERS: "video", ENTERTAINMENT: "entertainment", MUSIC_AND_AUDIO: "music", SHOPPING: "shopping", PHOTOGRAPHY: "photos", ART_AND_DESIGN: "art and design", NEWS_AND_MAGAZINES: "news", EDUCATION: "school", BOOKS_AND_REFERENCE: "books", MAPS_AND_NAVIGATION: "maps", TRAVEL_AND_LOCAL: "travel", DATING: "dating", TOOLS: "tools", WEATHER: "weather", SPORTS: "sports" };
        const list = (xs) => [...new Set(xs.map((c) => names[c] || c.toLowerCase()))].join(", ").replace(/, ([^,]*)$/, " and $1");
        const without = /\b(?:no|not|except|without|but not|other than|besides|block|hide)\b[^.]*$/.test(lowO.replace(/\bhide the other\b.*$/, "")) && !/\b(?:just|only)\b/.test(lowO);
        if (without) {
          const cats = [...new Set([...(st.mode === "all" ? st.cats : []), ...said])];
          return timed({ mode: "all", cats, ask: false }, ": every kind of app except " + list(cats));
        }
        const cats = [...said].filter((c) => c !== "DATING"); // dating apps never open in the store
        if (!cats.length) return { say: "Dating apps never open in our App store. That’s one of my ground rules.", actions: [], guarded: true };
        return timed({ mode: "chosen", cats, ask: false }, ": only " + list(cats) + " apps show; every other kind is hidden");
      }
    }
    const kindsNow = (st.mode === "chosen" ? "only the kinds you ticked" : "every kind except " + (st.cats.length ? st.cats.length + " you ticked" : "none")) + ", rated up to " + ({ 0: "any age", 3: "Everyone", 10: "Everyone 10+", 12: "Teen", 13: "Teen", 16: "Mature", 17: "Mature 17+", 18: "Adults" }[st.maxAge] || "age " + st.maxAge);
    if (/\b(?:only (?:what|the ones|apps|stuff) i (?:choose|pick|approve|say|allow)|ask me (?:first|before)|wait for my ok|each one|one by one)\b/.test(lowO)) return timed({ ask: true }, ": every app waits for your OK");
    if (/\b(?:safe (?:kinds|ones|stuff|apps)|kids? apps|school apps)\b/.test(lowO)) return timed({ mode: "chosen", cats: ["COMMUNICATION", "EDUCATION", "BOOKS_AND_REFERENCE", "TOOLS", "MAPS_AND_NAVIGATION", "WEATHER"], ask: false }, ": only messaging, school, books, tools, maps and weather apps");
    const opt = (label, patch, what) => ({ label, reply: timed(patch, what) });
    return {
      say: showNote + "That’s our own App store inside LockGuard, not the Google Play Store" + (secs ? ", for " + fmtD(secs) : "") + ". How open should it be?",
      ask: { question: "What can he get from our App store?", options: [
        opt("Only apps I approve, one by one", { ask: true, anyHeld: false }, ": every app waits for your OK"),
        opt("Safe kinds only (messaging, school, tools, maps)", { mode: "chosen", cats: ["COMMUNICATION", "EDUCATION", "BOOKS_AND_REFERENCE", "TOOLS", "MAPS_AND_NAVIGATION", "WEATHER"], ask: false }, ": only messaging, school, books, tools, maps and weather apps"),
        opt("As it’s set now (" + kindsNow + ")", {}, ""),
        opt("Any app, but each waits for my OK before it opens", { anyHeld: true }, ": any app installs, then waits for your OK"),
        { label: "Let me choose the kinds and ages", go: { g: "apps", s: "appstore", t: "App store" } },
      ] },
      actions: [],
    };
  }

  // What he may update himself on the phone (Apps → Updates): only some apps, never some, or none; and "the store just for updates".
  if (/\bupdat/.test(lowO) && !/\b(?:this phone|the phone|the agent|lock ?guard|automatic\w*|by itself|system|android|security|software|firmware)\b/.test(lowO)) {
    const au = { user: "all", userApps: [], never: [], ask: [], auto: "off", ...(cfgO.appUpdates || {}) };
    const found = [];
    for (const a of appsO) {
      if (!a || !a.p) continue;
      const w = String(a.l || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
      if (w.length >= 3 && (" " + lowO.replace(/[^a-z0-9 ]/g, " ") + " ").includes(" " + w + " ") && !found.some((f) => f.p === a.p)) found.push(a);
    }
    // Apps named after a kind ("Browser" is Samsung's browser, "Messages", "Internet"): when that word names a kind of app here, it means the kind.
    const GENERIC_U = /^(?:browser|internet|messages?|messaging|games?|music|video|videos|social|ai|assistant|email|mail|camera|gallery|phone|files?)$/;
    // "apps that are not X", "apps other than X", "apps except X" with kind words: always means the kind, not an app named that.
    const kindsInSentence = KINDS.some((K) => K.words.test(lowO) || (K.id === "browsers" && /\bbrowsers?\b/.test(lowO)));
    if (kindsInSentence && /\bapps?\b[^.]{0,20}\b(?:not|other than|except|besides|that (?:are|aren['']?t|isn['']?t))\b|\b(?:not|other than|except|besides)\b[^.]{0,20}\bapps?\b/.test(lowO)) found.length = 0;
    else if (kindsInSentence) for (let i = found.length - 1; i >= 0; i--) if (GENERIC_U.test(String(found[i].l || "").toLowerCase().trim())) found.splice(i, 1);
    const names = found.map((a) => named(a)).join(" and ");
    const now = /\bnow\b|\bright away\b/.test(lowO) ? found.map((a) => ({ type: "command", cmd: "updateApp", args: { packageName: a.p } })) : [];
    const offWord = /\b(?:don[’']?t|dont|do not|stop|no|never|turn off|disable|not anymore)\b/.test(lowO);
    // The update switches on the dashboard (Apps → Updates), in plain words.
    if (/\babe\b|\byou(?:rself)?\b/.test(lowO) && /\bapprov/.test(lowO) && /\brequests?\b|\bby (?:your|him)self\b|\bsafe\b|\bupdates?\b/.test(lowO))
      return { say: offWord ? "Every update request comes to you now." : "I’ll approve his update requests by myself when it’s safe: an app he already has, getting a newer version, and not on your “Never update” list. Anything else still comes to you.", actions: [{ type: "config", patch: { appUpdates: { ...au, abeApproves: !offWord } } }], why: "update requests → Abe approves: " + !offWord };
    if (/\bovernight\b|\bat night\b|\bwhile (?:he[’']?s? )?(?:sleep|asleep|charging)/.test(lowO) && !found.length)
      return { say: offWord ? "Overnight updates are off." : "His apps update by themselves overnight now: between 1 and 5 AM, while the phone charges on Wi-Fi (not the “Never update” ones).", actions: [{ type: "config", patch: { appUpdates: { ...au, auto: offWord ? "off" : "night" } } }], why: "overnight updates" };
    if (/\b(?:hide|don[’']?t show|dont show|leave out)\b[^.]*\b(?:other|rest|ones? he can[’']?t|apps he can[’']?t)\b/.test(lowO))
      return { say: "Apps he can’t update are left out of his Updates list now.", actions: [{ type: "config", patch: { appUpdates: { ...au, others: "hide" } } }], why: "others: hide" };
    if (/\bshow\b[^.]*\b(?:other|all|every|ones? he can[’']?t|apps he can[’']?t)\b[^.]*\b(?:ask|gr[ae]y\w*)\b|\b(?:gr[ae]y\w* out|ask button)\b/.test(lowO))
      return { say: "Apps he can’t update show on his Updates screen, grayed, with Ask. Tapping it tells him you restricted it and sends you a request.", actions: [{ type: "config", patch: { appUpdates: { ...au, others: "ask" } } }], why: "others: ask" };
    // By kind: "only allow updates for apps that are not AI or browsers", "no updates for games", "only messaging apps can update".
    const kindsU = found.length ? [] : KINDS.filter((K) => K.words.test(lowO) || (K.id === "browsers" && /\bbrowsers?\b/.test(lowO)));
    if (kindsU.length) {
      const these = appsO.filter((a) => kindsU.some((K) => kindHas(K, a)));
      const kn = kindsU.map((K) => K.name).join(" and ");
      const nm = these.map((a) => named(a)).join(", ");
      const notThese = /\b(?:not|except|other than|besides|aren[’']?t|isn[’']?t|but)\b/.test(lowO) || (offWord && !/\bonly\b/.test(lowO));
      if (!these.length) return { say: "I don’t see any " + kn + " on " + (ctxO.deviceName || "this phone") + " right now, so nothing changes.", actions: [], why: "updates by kind: none on the phone" };
      // "Not AI or browsers": those need your OK (Ask), they aren't frozen; "never update games" freezes them.
      if (notThese && /\bnever\b|\bfreeze\b|\bkeep\b[^.]*\bversion\b/.test(lowO)) return { say: "These never update now, not even overnight: " + nm + " (his " + kn + "). Say “let " + these[0].l + " update” to undo one.", actions: [{ type: "config", patch: { appUpdates: { ...au, never: [...new Set((au.never || []).concat(these.map((a) => a.p)))], userApps: (au.userApps || []).filter((p) => !these.some((a) => a.p === p)) } } }], why: "updates: never for " + kn };
      if (notThese) return { say: "His " + kn + " need your OK to update now: " + nm + ". On his Updates screen they show grayed with Ask, and the request comes to you. " + (au.user === "off" ? "Other apps he still can’t update himself." : "Everything else he updates as before."), actions: [{ type: "config", patch: { appUpdates: { ...au, others: "ask", ask: [...new Set((au.ask || []).concat(these.map((a) => a.p)))], userApps: (au.userApps || []).filter((p) => !these.some((a) => a.p === p)) } } }], why: "updates: ask first for " + kn };
      if (/\bonly\b|\bjust\b/.test(lowO)) return { say: "He can update only his " + kn + " himself now (" + nm + "); other apps wait for you.", actions: [{ type: "config", patch: { appUpdates: { ...au, user: "chosen", userApps: these.map((a) => a.p), never: (au.never || []).filter((p) => !these.some((a) => a.p === p)) } } }], why: "updates: only " + kn };
      if (au.user !== "all") return { say: "He can update his " + kn + " himself now (" + nm + ").", actions: [{ type: "config", patch: { appUpdates: { ...au, user: "chosen", userApps: [...new Set((au.userApps || []).concat(these.map((a) => a.p)))], never: (au.never || []).filter((p) => !these.some((a) => a.p === p)) } } }], why: "updates: allow " + kn };
    }
    if (/\b(?:no|stop|turn off|disable)\s+(?:any\s+|all\s+)?updates?\b|\b(?:don[’']?t|dont|do not|never)\s+(?:let\s+(?:him|her|them)\s+)?update\s+(?:anything|any apps?|his apps|apps)\b|\b(?:can[’']?t|cannot|shouldn[’']?t|should not|must not|not allowed to)\s+update\s+anything\b/.test(lowO) && !found.length)
      return { say: "He can’t update apps himself now. You still can, from Apps → Updates here or by telling me.", actions: [{ type: "config", patch: { appUpdates: { ...au, user: "off" } } }] };
    if (found.length && /\b(?:don[’']?t|dont|do not|never|no)\b[^.]*\bupdat|\bupdat\w*\b[^.]*\b(?:never|not allowed)\b|\bkeep\b[^.]*\bfrom updating\b/.test(lowO))
      return { say: names + " never update" + (found.length === 1 ? "s" : "") + " now, not even by itself. Say “let " + found[0].l + " update” to undo that.", actions: [{ type: "config", patch: { appUpdates: { ...au, never: [...new Set((au.never || []).concat(found.map((a) => a.p)))], userApps: (au.userApps || []).filter((p) => !found.some((a) => a.p === p)) } } }] };
    if (found.length && /\bonly\b|\bjust\b/.test(lowO) && /\b(?:allow|let|can|may|keep|able)\b/.test(lowO))
      return { say: "He can update only " + names + " himself now; other apps wait for you." + (now.length ? " Updating " + names + " right away too." : ""), actions: [{ type: "config", patch: { appUpdates: { ...au, user: "chosen", userApps: found.map((a) => a.p), never: (au.never || []).filter((p) => !found.some((a) => a.p === p)) } } }, ...now] };
    if (found.length && /\b(?:allow|let)\b[^.]*\bupdat/.test(lowO) && (au.user !== "all" || found.some((f) => (au.ask || []).includes(f.p) || (au.never || []).includes(f.p))))
      return { say: names + " can be updated by him now." + (now.length ? " Updating right away too." : ""), actions: [{ type: "config", patch: { appUpdates: { ...au, user: "chosen", userApps: au.user === "all" ? au.userApps : [...new Set((au.userApps || []).concat(found.map((a) => a.p)))], user: au.user === "all" ? "all" : "chosen", never: (au.never || []).filter((p) => !found.some((a) => a.p === p)), ask: (au.ask || []).filter((p) => !found.some((a) => a.p === p)) } } }, ...now] };
    if (/\b(?:app ?store|store|stor)\b/.test(lowO) && !PLAY.test(lowO) && /\b(?:just|only|keep)\b[^.]*\bupdates?\b|\bupdates? only\b|\bfor updates\b/.test(lowO)) {
      const st = storeNow();
      return { say: (cfgO.hideAppIcon ? "LockGuard’s icon was hidden, and the store is inside LockGuard, so I’m showing it again. " : "") + "Our App store is on for updates: he can update his apps there" + (au.user === "chosen" ? " (only the ones you chose)" : "") + ", and any new app he finds waits for your OK.", actions: [{ type: "config", patch: { ...(cfgO.hideAppIcon ? { hideAppIcon: false } : {}), store: { ...st, on: true, ask: true }, ...(au.user === "off" ? { appUpdates: { ...au, user: "all" } } : {}) } }] };
    }
  }
  // "My son wants to update WhatsApp", "update all his apps": our own updater does it in the background, not the Play Store.
  if (/\bupdat(?:e|es|ing)\b/.test(lowO) && !/\b(?:automatic|automatically|auto|lock ?guard|agent|setting|schedule|plan|filter|rule|code|address|list|dashboard|pi\b|policy)\b/.test(lowO) && !/\b(?:is|are|does|do|has|have)\b[^?]*\?\s*$/.test(lowO) && !/\b(?:block|stop|don'?t|do not|never|no)\b.*\bupdat/.test(lowO)) {
    if (/\b(?:all|every|everything|each)\b/.test(lowO)) return { say: "Updating every app that has an update waiting, in the background with our own updater (not the Play Store). Apps you set to “Never update” are skipped. You can watch it under Apps → Updates.", actions: [{ type: "command", cmd: "updateApp", args: { packageName: "*" } }] };
    let best = null;
    for (const a of appsO) {
      if (!a || !a.p || a.p === "com.familymdm.agent") continue;
      const w = String(a.l || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
      if (w.length >= 3 && (" " + lowO.replace(/[^a-z0-9 ]/g, " ") + " ").includes(" " + w + " ") && (!best || w.length > best.w.length)) best = { a, w };
    }
    if (best) return { say: "Updating " + named(best.a) + " in the background with our own updater (not the Play Store). If there’s no newer version, nothing changes.", actions: [{ type: "command", cmd: "updateApp", args: { packageName: best.a.p } }] };
    if (/\b(?:his|her|their|an?|the|my son'?s?|my daughter'?s?)\s+app\b|\bsomething\b|\bapps?\b/.test(lowO)) return { say: "Which app? Say for example “update WhatsApp”, or “update all his apps”.", actions: [], ask: { question: "Update which?", options: [{ label: "All his apps", text: "update all his apps" }] } };
  }
  let r = abeCore(textO, { ...ctxO, apps: coreApps });
  if (kindNote && r.say && (r.actions || []).length) r.say = kindNote + "\n" + r.say;
  r = { ...r, actions: (r.actions || []).slice() };
  // The Google app runs Android Auto, “Hey Google”/Gemini and the search bar: blocking it is checked with the parent first.
  {
    const G = "com.google.android.googlequicksearchbox";
    const ga = r.actions.find((a) => a.type === "app" && a.pkg === G && a.mode && a.mode !== "allow" && a.mode !== "broken"); // locking Google leaves Android Auto working (without voice); hiding it breaks it
    const sure = /\b(?:yes|yeah|yep|sure|anyway|i'?m sure|confirm|go ahead|do it)\b/.test(String(input0 || "").toLowerCase());
    const autoSetup = r.actions.some((a) => a.pkg === "com.google.android.projection.gearhead" && a.mode === "allow"); // Android Auto's own setup
    if (ga && !sure && !r.ask && !autoSetup) {
      const acts = r.actions;
      const broken = acts.map((a) => (a === ga ? { ...a, mode: "broken" } : a));
      const opts = [{ label: "Yes, block it", reply: { say: r.say || "Blocked the Google app.", actions: acts } }];
      if (ga.mode !== "broken") opts.push({ label: "Lock it instead", reply: { say: "The Google app is locked: its icon stays and it can’t be opened. Gemini still opens, and Android Auto keeps working, but without voice.", actions: broken } });
      opts.push({ label: "Leave it", reply: { say: "OK, the Google app stays as it is.", actions: [] } });
      r = { say: "Are you sure? Blocking the Google app completely hides it, and Gemini, “Hey Google” and Android Auto need it, so they stop too. Locking it keeps Gemini and Android Auto working (the car without voice).",
        actions: [], ask: { question: "Block the Google app?", options: opts }, last: { target: { kind: "app", pkg: G, label: "Google" } },
        why: "the Google app runs Android Auto, Gemini and the search bar, so I check first" };
    }
  }

  // YouTube means every YouTube app on the phone (the official one, YouTube Morphe, ReVanced...), and, when it's blocked,
  // YouTube's addresses too: only the apps the parent allows (and LockGuard's own YouTube) can reach it.
  const ytDone = new Set();
  {
    const kindOf = ytKind;
    const saidYt = /youtube(?! music)/.test(lowO.replace(/\bour youtube\b/g, "")), saidMusic = /youtube music/.test(lowO);
    const fam = (k) => appsO.filter((x) => kindOf(x.p + " " + x.l) === k);
    const out = [];
    let touched = false;
    for (const a of r.actions) {
      const k = a.type === "app" ? kindOf(a.pkg + " " + a.label) : null;
      if (!k || k === "kids") { out.push(a); continue; }
      if ((k === "yt" && !saidYt && saidMusic) || (k === "music" && !saidMusic && saidYt)) continue; // "YouTube Music" is not "YouTube"
      if (ytDone.has(k + a.mode)) continue;
      ytDone.add(k + a.mode);
      touched = true;
      const list = fam(k);
      for (const x of list.length ? list : [{ p: a.pkg, l: a.label }]) out.push({ ...a, pkg: x.p, label: x.l });
    }
    if (touched) {
      const cfg = ctxO.config || {};
      const yo = cfg.youtubeOnlyApps || { on: false, allow: [] };
      const blockedNow = out.filter((a) => a.type === "app" && kindOf(a.pkg + " " + a.label) && a.mode !== "allow").map((a) => a.pkg);
      const allowedNow = out.filter((a) => a.type === "app" && kindOf(a.pkg + " " + a.label) && a.mode === "allow").map((a) => a.pkg);
      const names = (ps) => [...new Set(out.filter((a) => ps.includes(a.pkg)).map((a) => named({ p: a.pkg, l: a.label })))];
      if (blockedNow.length) {
        out.push({ type: "config", patch: { youtubeOnlyApps: { on: true, allow: (yo.allow || []).filter((p) => !blockedNow.includes(p)) } } });
        r.say = "Blocked " + names(blockedNow).join(", ") + "." + (yo.on ? "" : "\nAnd YouTube now only works in the apps you allow, so no other app can play it either. Our YouTube (inside LockGuard) still works if it’s on.");
      } else if (allowedNow.length) {
        if (yo.on) out.push({ type: "config", patch: { youtubeOnlyApps: { on: true, allow: [...new Set((yo.allow || []).concat(allowedNow))] } } });
        r.say = "Allowed " + names(allowedNow).join(", ") + "." + (yo.on ? " They can reach YouTube again." : "");
      }
      r.actions = out;
    }
  }
  // Two apps with the same name ("Phone" by Samsung and by Google): ask which, with their icons.
  {
    const byLabel = new Map();
    for (const a of r.actions) if (a.type === "app" && a.label) byLabel.set(a.label.toLowerCase(), (byLabel.get(a.label.toLowerCase()) || []).concat(a));
    for (const [, list] of byLabel) if (list.length > 1 && new Set(list.map((a) => a.pkg)).size > 1 && !/\b(both|all of them|every)\b/.test(lowO) && !/youtube/i.test(list[0].label + list[0].pkg)) {
      const v = /\bsamsung\b/.test(lowO) ? "Samsung" : /\bgoogle\b/.test(lowO) ? "Google" : "";
      let keep = v ? list.filter((a) => vendor(a.pkg) === v) : [];
      // Said nothing about which one, but only one of them is blocked and you say "allow": that one is meant, no need to ask.
      if (!keep.length) {
        const capps = (ctxO.config && ctxO.config.apps) || {};
        const closed = (p) => ["block", "broken", "soft"].includes((capps[p] || {}).mode);
        const todo = list.filter((a) => a.mode === "allow" && closed(a.pkg)); // only when allowing: blocking is never guessed (one of them may be the calling app)
        if (todo.length === 1 && list.every((a) => a.mode === "allow")) keep = todo;
      }
      if (keep.length === 1) { r.actions = r.actions.filter((a) => !list.includes(a) || a === keep[0]); r.say = (r.say || "").split("\n").filter((l, i, arr) => arr.indexOf(l) === i).join("\n").replace(" " + keep[0].label + ".", " " + named({ p: keep[0].pkg, l: keep[0].label }) + "."); continue; }
      const others = r.actions.filter((a) => !list.includes(a));
      return chooseSame(list[0].label, list[0].mode, "This phone has " + list.length + " apps called " + list[0].label + ". Which one?", list, others);
    }
    if (!r.actions.length && r.say && /^(.+?) and \1 /.test(r.say) && typeof ctxO.status === "function") {
      const lb = r.say.match(/^(.+?) and \1 /)[1];
      const list = sameName(lb);
      if (list.length > 1) r.say = list.map((a) => { const s = ctxO.status({ kind: "app", pkg: a.p, label: named(a) }); return s || named(a); }).join("\n");
    }
  }
  // "Hide the icon of WhatsApp": blocking is what hides it.
  if (/\bhide\b/.test(lowO) && r.actions.some((a) => a.type === "app" && a.mode === "block")) {
    const b = r.actions.filter((a) => a.type === "app" && a.mode === "block");
    r.say = "Hid " + b.map((a) => a.label).join(", ") + ": the icon is gone and it can’t run." + (/\bbroken\b/.test(lowO) ? "" : "") +
      "\nWant it out of sight but still running in the background (like LockGuard)? Android doesn’t let one app hide another’s icon, but LockGuard’s Home screen mode shows only the apps you allow, so everything else is out of sight there.";
  }

  // The parent's words go with the block they asked for.
  if (blockMsg) {
    let used = false;
    for (const a of r.actions) {
      if (a.type === "plan" && a.plan && a.plan.set && a.plan.set.apps) { a.plan = { ...a.plan, set: { ...a.plan.set, blockMessage: blockMsg } }; used = true; }
    }
    const blocked = r.actions.filter((a) => a.type === "app" && ["block", "soft"].includes(a.mode));
    if (blocked.length) {
      const bm = { ...((ctxO.config || {}).blockMessages || {}) };
      for (const a of blocked) bm[a.pkg] = blockMsg;
      r.actions.push({ type: "config", patch: { blockMessages: bm } });
      used = true;
    }
    if (used) r.say = (r.say || "") + "\nWhen it’s opened, the blocked screen says: “" + blockMsg + "”.";
    else if (r.ask) r.last = { ...(r.last || {}), blockMsg };
  }

  // Apps the parent said to leave alone are never touched, whatever else matched.
  if (Array.isArray(ctxO.__leaveAlone) && ctxO.__leaveAlone.length && Array.isArray(r.actions)) {
    const keep = new Set(ctxO.__leaveAlone);
    const before = r.actions.length;
    r.actions = r.actions.filter((x) => !(x && x.pkg && keep.has(x.pkg)));
    if (r.actions.length !== before) r.say = String(r.say || "").split("\n").filter((l) => !(ctxO.apps || []).some((x) => keep.has(x.p) && l.includes(x.l))).join("\n");
    const names = (ctxO.apps || []).filter((x) => keep.has(x.p)).map((x) => x.l);
    if (names.length && leaveTop) r.say = (r.say ? r.say + "\n" : "") + names.join(" and ") + (names.length === 1 ? " stays" : " stay") + " as " + (names.length === 1 ? "it is" : "they are") + ".";
  }
  if (ctxO.__codeNote && !ctxO.__split && !ctxO.__follow && r && !/didn’t keep it/.test(String(r.say || ""))) r.say = "(I don’t use codes typed here, and I didn’t keep it. Codes stay on the dashboard.)\n" + String(r.say || "");
  // A question never changes anything by itself ("should I block Snapchat?", "why is Netflix blocked?", "when does TikTok
  // open?"): Abe shows what he would do and waits for a Yes. "Can you / could you ..." are requests, not questions.
  if (!ctxO.__split && !ctxO.__follow && r && Array.isArray(r.actions) && r.actions.length && !r.ask
    && r.actions.some((a) => !(a.type === "command" && /^(?:locate|screenshot|sync|refresh|ring|ping|status|report|checkIn|whereIs|photo|listApps)$/i.test(String(a.cmd || ""))))) {
    const q0 = String(ctxO.__heard || input0 || "").toLowerCase().replace(/[’']/g, "'")
      .replace(/^\s*(?:(?:hey|hi|yo|ok(?:ay)?|um+|uh+|so|please|pls|plz|abe|just|also|alright|well)\b[\s,!.]*|i (?:need|want|would like|'d like) you to\s+|go ahead and\s+)+/, "").trim();
    const ask0 = /\b(?:can|could|would|will) (?:you|u)\b|\bplease\b|\bpls\b/.test(q0);
    const follow0 = /^(?:what about|how about|and|same for|also|now)\b|^what'?s ?app\b/.test(q0);
    const isQ = !follow0 && !ask0 && (/^(?:should|shall|why|how(?! about)|what|what's|whats|where|who|which|is|are|does|do i|do you|did|would it|would that|could i|can i|is it|am i|will (?:it|that|he|she|they)|when (?:does|do|is|will|can|did|was|are|should))\b/.test(q0)
      || (/\?\s*$/.test(q0) && !/^(?:can|could) (?:he|she|they|him|her)\b/.test(q0) && !/^when\b/.test(q0)));
    if (isQ) return { say: "That sounded like a question, so I haven’t changed anything. If you want it done, tap Yes and this happens:\n→ " + String(r.say || "").split("\n")[0],
      actions: [], ask: { question: "Do it?", options: [{ label: "Yes, do it", reply: { say: r.say, actions: r.actions } }, { label: "No, leave it", reply: { say: "OK, nothing changed.", actions: [] } }] },
      why: "a question → nothing changes without your Yes" };
  }
  // Something that can't do anything because of another setting ("a daily limit on a blocked app"): say which setting is in
  // the way, and offer to change that first. And something that's already so is not done twice.
  if (!ctxO.__split && !ctxO.__follow && r && Array.isArray(r.actions) && r.actions.length && !r.ask) {
    const cfgB = (ctxO.config && ctxO.config.apps) || {};
    const isBlocked = (p) => !!(cfgB[p] && /^(block|hide|soft)$/.test(String(cfgB[p].mode || "")) && !(cfgB[p].until && cfgB[p].until > nowO));
    const nameOf = (p, a) => (a && a.label) || ((ctxO.apps || []).find((x) => x.p === p) || {}).l || p;
    const again = r.actions.filter((a) => a.type === "app" && a.mode === "block" && !a.until && isBlocked(a.pkg));
    if (again.length && again.length === r.actions.length)
      return { say: again.map((a) => nameOf(a.pkg, a) + " is already blocked.").join("\n"), actions: [], ask: { question: "", optional: true, options: again.slice(0, 3).map((a) => ({ label: "Unblock " + nameOf(a.pkg, a), text: "unblock " + nameOf(a.pkg, a) })) } };
    const stuck = r.actions.filter((a) => (a.type === "appLimit" || a.type === "appNet") && a.pkg && isBlocked(a.pkg));
    if (stuck.length && stuck.length === r.actions.length) {
      const a = stuck[0], n = nameOf(a.pkg, a);
      const what = a.type === "appLimit" ? "a daily limit" : "turning its internet off";
      return { say: n + " is blocked right now, so " + what + " wouldn’t change anything: it can’t be opened at all.\nUnblock it first, then " + (a.type === "appLimit" ? "the limit counts." : "it opens without internet."), actions: [],
        ask: { question: "What should I do?", options: [{ label: "Unblock " + n + " and do it", reply: { say: "Unblocked " + n + ". " + String(r.say || ""), actions: [{ type: "app", pkg: a.pkg, label: n, mode: "allow" }].concat(r.actions) } }, { label: "Keep " + n + " blocked", reply: { say: "OK, " + n + " stays blocked.", actions: [] } }] },
        why: n + " is blocked, which overrides " + what };
    }
  }
  // What's already planned: a new plan on top of one for the same thing, or something now that a plan undoes soon.
  const clashes = [];
  for (const a of r.actions) {
    if (a.type !== "plan" || !a.plan) continue;
    for (const p of ctxO.plans || []) if (p && p.on !== false && sameThing(p, a.plan) && overlap(p, a.plan)) clashes.push({ old: p, add: a.plan });
  }
  // The exact same plan again: say it's already there, change nothing.
  const strip = (p) => JSON.stringify({ ...p, id: 0, label: 0, on: 0 });
  if (clashes.length && clashes.every((x) => strip(x.old) === strip(x.add)) && r.actions.every((a) => a.type === "plan"))
    return { say: "That’s already planned: " + [...new Set(clashes.map((x) => "“" + (x.old.label || x.old.type) + "”"))].join(", ") + ". Nothing changed.", actions: [], why: "same plan already exists" };
  if (clashes.length && !ctxO.__keepBoth) {
    const olds = [...new Map(clashes.map((x) => [x.old.id, x.old])).values()];
    const others = r.actions;
    return { say: "There’s already a plan for that" + (olds.length > 1 ? ":\n" : ": ") + olds.map((p) => "“" + (p.label || p.type) + "”").join("\n") + "\nThe new one: “" + clashes.map((x) => x.add.label || x.add.type).join("”, “") + "”. What should I do?",
      actions: [], last: r.last,
      ask: { question: "", options: [
        { label: "Replace the old one", text: "replace the old plan", reply: { say: "Replaced. " + (r.say || ""), actions: [{ type: "removePlans", ids: olds.map((p) => p.id) }, ...others] } },
        { label: "Keep both", text: "keep both plans", reply: { say: r.say || "", actions: others } },
        { label: "Cancel", text: "never mind", reply: { say: "OK, I left the plans as they were.", actions: [] } },
      ] }, why: "a plan for the same thing at the same time already exists → asked before changing it" };
  }
  const notes = [];
  for (const a of r.actions) {
    // "Open WhatsApp for an hour" while a plan blocks it in 25 minutes: say so.
    if (a.type === "app" && a.mode === "allow" && a.until) {
      const nx = nextStart(ctxO.plans || [], nowO, (p) => p.set && p.set.apps && p.set.apps[a.pkg] && p.set.apps[a.pkg].mode !== "allow");
      if (nx && nx.at < a.until) notes.push({ text: "Heads up: “" + (nx.p.label || "a plan") + "” starts in " + mins(nx.at - nowO) + ", so " + (a.label || "it") + " really gets only " + mins(nx.at - nowO) + ", not " + mins(a.until - nowO) + ".", p: nx.p });
    }
    if (a.type === "app" && a.mode === "allow" && !a.until) {
      const nx = nextStart(ctxO.plans || [], nowO, (p) => p.set && p.set.apps && p.set.apps[a.pkg] && p.set.apps[a.pkg].mode !== "allow");
      if (nx) notes.push({ text: "Heads up: “" + (nx.p.label || "a plan") + "” will still block " + (a.label || "it") + " again in " + mins(nx.at - nowO) + ".", p: nx.p });
    }
    if (a.type === "command" && a.cmd === "openStore") {
      const end = (a.args && (a.args.seconds ? a.args.seconds * 1000 : a.args.minutes * 60000)) || 0;
      const nx = nextStart(ctxO.plans || [], nowO, (p) => p.type === "closeStore");
      if (nx && (!end || nx.at < nowO + end)) notes.push({ text: "Heads up: “" + (nx.p.label || "a plan") + "” closes the Play Store in " + mins(nx.at - nowO) + ".", p: nx.p });
    }
  }
  if (notes.length && !r.ask) {
    r.say = (r.say || "") + "\n" + notes.map((n) => n.text).join("\n");
    const ids = [...new Set(notes.map((n) => n.p.id))];
    r.ask = { question: "", optional: true, options: [
      { label: ids.length > 1 ? "Cancel those plans" : "Cancel that plan", text: "cancel that plan", reply: { say: "Cancelled.", actions: [{ type: "removePlans", ids }] } },
      { label: "Keep it", text: "keep the plan", reply: { say: "OK, the plan stays.", actions: [] } },
    ] };
  }

  // Bad language: Abe still does it, and now and then drops a light hint.
  if (r.swore) {
    const hist = (ctxO.history || []).slice(-8);
    const recent = hist.some((x) => !x.me && /nicer words|go easy on me|talked to nicely|kind words/.test(String(x.text || "")));
    if (!recent) {
      const HINTS = ["(I may not be human, but I still like being talked to nicely.)", "(No hard feelings, I’m just a program. I work just as well with nicer words, though.)", "(I’m not a person, so it doesn’t sting. Go easy on me anyway.)"];
      r.say = (r.say || "") + "\n" + HINTS[hist.length % HINTS.length];
    }
  }
  return r;

  function chooseSame(label, mode, q, list, others) {
    const apps = sameName(label);
    const acts = list || apps.map((a) => ({ type: "app", pkg: a.p, label: a.l, mode: mode || "block" }));
    const verb = (m) => m === "allow" ? "Allow" : m === "broken" ? "Lock" : m === "soft" ? "Block" : m ? "Block" : "Pick";
    return { say: q, actions: [], last: { dup: { label, mode: mode || null } },
      ask: { question: "", options: acts.map((a) => ({ label: (mode ? verb(a.mode) + " " : "") + named({ p: a.pkg, l: a.label }), pkg: a.pkg, text: (mode ? (a.mode === "allow" ? "allow " : "block ") : "") + a.label + " by " + vendor(a.pkg),
        reply: mode ? { say: (a.mode === "allow" ? "Allowed " : "Blocked ") + named({ p: a.pkg, l: a.label }) + ".", actions: [a].concat(others || []) } : { say: (typeof ctxO.status === "function" && ctxO.status({ kind: "app", pkg: a.pkg, label: named({ p: a.pkg, l: a.label }) })) || named({ p: a.pkg, l: a.label }), actions: [] } }))
        .concat(mode ? [{ label: "Both", text: (mode === "allow" ? "allow" : "block") + " both", reply: { say: (mode === "allow" ? "Allowed " : "Blocked ") + "both.", actions: acts.concat(others || []) } }] : []) } };
  }
  function mins(ms) { const m = Math.max(1, Math.round(ms / 60000)); return m >= 120 ? Math.round(m / 60) + " hours" : m >= 60 ? "1 hour" + (m % 60 ? " " + (m % 60) + " minutes" : "") : m + " minutes"; }
  // A plan's times in minutes of the week (local time of this screen), as [start, end) pieces.
  function pieces(p) {
    const at = String(p.at || "00:00").split(":").map(Number), s0 = at[0] * 60 + (at[1] || 0);
    const len = Math.max(1, Math.round((Number(p.seconds) || 60) / 60));
    let days = p.date ? [new Date(p.date + "T12:00:00").getDay()] : (p.days || []);
    const out = [];
    for (const d of days) {
      if (p.every) { const u = String(p.until || "23:59").split(":").map(Number); for (let s = s0; s <= u[0] * 60 + (u[1] || 0); s += p.every) out.push([d * 1440 + s, d * 1440 + s + len]); }
      else out.push([d * 1440 + s0, d * 1440 + s0 + len]);
    }
    return out;
  }
  function overlap(a, b) {
    if (a.date && b.date && a.date !== b.date) return false;
    const W = 7 * 1440;
    for (const [s1, e1] of pieces(a)) for (const [s2, e2] of pieces(b)) for (const k of [-W, 0, W]) if (s1 < e2 + k && s2 + k < e1) return true;
    return false;
  }
  function keysOf(p) {
    const k = new Set();
    if (p.type !== "setting") k.add(p.type === "openStore" || p.type === "closeStore" ? "store" : p.type === "allowApp" ? "app:" + p.pkg : p.type);
    const s = p.set || {};
    for (const pkg of Object.keys(s.apps || {})) k.add("app:" + pkg);
    for (const pkg of s.noInternetApps || []) k.add("net:" + pkg);
    for (const x of ["internetOff", "browserFilter", "youtubeMode", "grayscale", "blockImages", "safeSearch"]) if (s[x]) k.add(x);
    return k;
  }
  function sameThing(a, b) { const ka = keysOf(a); for (const k of keysOf(b)) if (ka.has(k)) return true; return false; }
  function startsFrom(p, from) {
    const out = [];
    const base = new Date(from); base.setHours(0, 0, 0, 0);
    for (let k = -1; k <= 7; k++) {
      const day = new Date(base.getTime() + k * 86400000);
      const ymd = day.getFullYear() + "-" + String(day.getMonth() + 1).padStart(2, "0") + "-" + String(day.getDate()).padStart(2, "0");
      if (p.date ? p.date !== ymd : !(p.days || []).includes(day.getDay())) continue;
      for (const [s, e] of pieces({ ...p, date: "", days: [0] })) out.push([day.getTime() + s * 60000, day.getTime() + e * 60000]);
    }
    return out;
  }
  function planNow(list, now) { return list.filter((p) => p && p.on !== false && startsFrom(p, now).some(([s, e]) => s <= now && now < e)); }
  function nextStart(list, now, test) {
    let best = null;
    for (const p of list) { if (!p || p.on === false || !test(p)) continue; for (const [s] of startsFrom(p, now)) if (s > now && (!best || s < best.at)) best = { at: s, p }; }
    return best;
  }

  function abeCore(input, ctx) {
  ctx = ctx || {};
  const now = new Date(ctx.now || Date.now());
  const apps = (ctx.apps || []).filter((a) => a && a.p);
  const plans = Array.isArray(ctx.plans) ? ctx.plans : [];
  let last = ctx.last || {};
  const raw = String(input || "").trim();

  const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const DAY_WORDS = { sun: 0, sunday: 0, sundays: 0, mon: 1, monday: 1, mondays: 1, tue: 2, tues: 2, tuesday: 2, tuesdays: 2, wed: 3, weds: 3, wednesday: 3, wednesdays: 3, thu: 4, thur: 4, thurs: 4, thursday: 4, thursdays: 4, fri: 5, friday: 5, fridays: 5, sat: 6, saturday: 6, saturdays: 6 };
  const KEYWORDS = ("open close block unblock allow let give access enable disable turn off on lock unlock shut hide stop start " +
    "play store playstore google minutes minute hours hour seconds second min mins sec secs hrs " +
    "every each daily everyday weekday weekdays weekend weekends today tonight tomorrow noon midnight morning afternoon evening " +
    "extra more bonus time screen internet wifi data online restrictions restriction everything filter filtering pause resume back " +
    "phone device where locate find location screenshot check sync refresh cancel delete remove plan plans planned schedule scheduled schedules " +
    "show list help until always forever app apps half quarter").split(" ");
  const STOP = new Set(("the a an to for at and or of on in my his her their him them it its this that is be can you please " +
    "me i we he she they your our now right just then also with from by up out so do dont not no yes ok okay hey " +
    "son daughter kid kids child let lets want would like could should will").split(" "));
  // Real words are never "corrected" ("take off" became "fake off"). What sounds like block/close when dictated (black, clothes) is not in here on purpose.
  const REAL = new Set("take takes took taken taking fake make makes made making give gave given gives get gets got getting put puts come comes came going goes gone went keep keeps kept see seen saw look looks looking tell told says said ask asks asked asking think thing things know knew want wants wanted need needs needed use used uses using try tried work works working call calls called calling find found leave leaves left move moves moved change changes changed changing add adds added set sets hold holds wait waits waiting start starts started stop stops stopped end ends ended run runs running turn turns turned bring back front away down over under again once twice only even ever never still already almost about above below after before between into onto off than there here these those they were was been being have has had having does did done doing very much many more most less least few some any all both each other another same such own too well good bad better best worse nice great new old big small long short high low early late soon first last next past half whole part parts side place name names word words number numbers line page site sites group groups list lists rule rules limit limits hour hours minute minutes second seconds week weeks month year date day days man men mom dad mother father boy girl person people friend friends family home house room school class car food game games play played playing plays watch watched watching video videos music song songs read reading book books write wrote message messages text texts mail picture pictures photo photos camera news store stores shop money pay paid free sale real right wrong true false sure maybe because while since what when where which who whose why how else instead without within against during through across around along behind near far hand head face eyes life love like liked likes hate mind care help hello thanks thank sorry please yesterday anymore anything something nothing everyone someone nobody everybody somebody anybody not nor but yet though although unless whether might must shall may able shut kill hide hidden hides show shows shown pick picks picked chose choose choice option options kind kinds type types way ways problem problems idea question answer answers reason fact case point times timing timer mine yours ours theirs himself herself itself myself yourself".split(" "));
  const NUMBER_WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90 };

  /** Typos between two words (letters swapped count as one). */
  function typos(a, b) {
    const d = [];
    for (let i = 0; i <= a.length; i++) { d.push([i]); }
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
    return d[a.length][b.length];
  }
  function clean(s) {
    let t = " " + String(s).toLowerCase().replace(/[’']/g, "").replace(/\b([ap])\.\s?m\b\.?/g, "$1m").replace(/(\d)\s*([ap])\.?m\b\.?/g, "$1 $2m") + " ";
    t = t.replace(/(?<![a-z0-9])\.|\.(?![a-z0-9])/g, " ").replace(/[^a-z0-9:.\s]/g, " ").replace(/\s+/g, " ");
    // Number words to digits: "twenty five" -> 25, "ten" -> 10.
    t = t.replace(/\b(twenty|thirty|forty|fifty)[ -]?(one|two|three|four|five|six|seven|eight|nine)\b/g, (m, a, b) => String(NUMBER_WORDS[a] + NUMBER_WORDS[b]));
    t = t.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|ninety)\b/g, (m) => String(NUMBER_WORDS[m]));
    // "on the phone", "on his phone", "my son's phone": the device itself, never the Phone (dialer) app.
    t = t.replace(/\b(?:on|in|from|for|to|off|of|at|onto|with)\s+(?:the|his|her|their|my|your|this|that|our|(?:(?:my|his|her|our)\s+)?(?:son|daughter|kid|child|boy|girl)s?)\s+(?:cell ?phone|phone|device|mobile|tablet)\b(?!\s*(?:app|calls?|dialer|number))/g, " ")
      .replace(/\b(?:(?:my|his|her|our)\s+)?(?:son|daughter|kid|child|boy|girl)s?\s+(?:cell ?phone|phone|device)\b(?!\s*(?:app|calls?|dialer|number))/g, " ");
    t = t.replace(/\bplay store\b|\bgoogle play( store)?\b/g, "playstore").replace(/\bwi fi\b/g, "wifi").replace(/\bscreen shot\b/g, "screenshot");
    return t;
  }
  function appWords(label) {
    return String(label || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }
  const SELF = "com.familymdm.agent";
  const APP_LIST = apps.filter((a) => a.p !== SELF).map((a) => ({ p: a.p, l: a.l || a.p, w: appWords(a.l || a.p) })).filter((a) => a.w.length >= 3);
  const VOCAB = new Set([...KEYWORDS, ...Object.keys(DAY_WORDS)]);
  for (const a of APP_LIST) for (const w of a.w.split(" ")) if (w.length >= 4 && !/^\d+$/.test(w)) VOCAB.add(w);

  /** Fix typos word by word. sure=false when a fix is a guess (short word, or one typo of two). */
  function correct(s) {
    let sure = true, changed = false;
    const safe = [];
    const all = s.trim().split(" ");
    const words = all.map((w, idx) => {
      const keep = (x) => { safe.push(x); return x; };
      if (w.length < 3 || /\d/.test(w) || VOCAB.has(w) || STOP.has(w) || REAL.has(w)) return keep(w);
      // The start of an app's name ("insta", "snap") is left alone: joinNames finishes it.
      if (w.length >= 4 && APP_LIST.some((a) => a.w.split(" ")[0].startsWith(w))) return keep(w);
      let best = null, bestD = 99, tie = false;
      for (const v of VOCAB) {
        if (Math.abs(v.length - w.length) > 2) continue;
        const d = typos(w, v);
        if (d < bestD) { best = v; bestD = d; tie = false; } else if (d === bestD && v !== best) tie = true;
      }
      const limit = w.length <= 4 ? 1 : 2;
      if (!best || bestD > limit || bestD * 2 >= w.length) return keep(w);
      changed = true;
      // Sure: one letter off in a longer word, or a short word that becomes block/lock/open/allow ("blok").
      // A word only becomes a command (lock, block, open...) where a command goes: first, or after "please/and/then".
      // "block bubble tock" used to become "block bubble lock" and lock the whole phone.
      const verbSpot = idx === 0 || /^(?:please|pls|now|and|then|just|also|abe)$/.test(all[idx - 1] || "");
      const ok = !tie && bestD === 1 && (!/^(block|lock|unlock|open|allow|close)$/.test(best) || verbSpot) && (w.length >= 5 || /^(block|lock|open|allow|close)$/.test(best));
      if (!ok) sure = false;
      safe.push(ok ? best : w);
      return best;
    });
    // safe: only the sure fixes made, the rest left as typed.
    return { text: " " + words.join(" ") + " ", changed, sure, safe: " " + safe.join(" ") + " " };
  }

  function fmtDur(secs) {
    if (secs <= 0) return "until you close it";
    const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600), m = Math.floor((secs % 3600) / 60), s = secs % 60;
    const parts = [];
    if (d) parts.push(d + (d === 1 ? " day" : " days"));
    if (h) parts.push(h + (h === 1 ? " hour" : " hours"));
    if (m) parts.push(m + (m === 1 ? " minute" : " minutes"));
    if (s) parts.push(s + (s === 1 ? " second" : " seconds"));
    return parts.join(" and ");
  }
  function fmtTime(hhmm) {
    const [h, m] = hhmm.split(":").map(Number);
    const ap = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ":" + String(m).padStart(2, "0") + " " + ap;
  }
  function ymd(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }
  function fmtWhen(w) {
    if (w.date) {
      const today = ymd(now), tm = new Date(now); tm.setDate(tm.getDate() + 1);
      const d = new Date(w.date + "T12:00:00");
      const day = w.date === today ? "today" : w.date === ymd(tm) ? "tomorrow" : "on " + DAY_NAMES[d.getDay()] + " " + d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      return day + " at " + fmtTime(w.at);
    }
    const ds = w.days.slice().sort();
    let days;
    if (ds.length === 7) days = "every day";
    else if (ds.join() === "1,2,3,4,5") days = "every weekday";
    else if (ds.join() === "0,6") days = "every Saturday and Sunday";
    else days = "every " + ds.map((d) => DAY_NAMES[d]).join(ds.length === 2 ? " and " : ", ");
    const dd = (x) => new Date(x + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    // Today only ("this afternoon"), or a start later than today ("starting Monday", "next month").
    const onlyToday = w.from && w.to && w.from === w.to && w.to === ymd(now);
    if (onlyToday) days = "today";
    const endDay = onlyToday ? "" : (w.from && w.from > ymd(now) ? ", starting " + dd(w.from) : "") + (w.to ? ", until " + dd(w.to) : "");
    if (w.every) {
      const ev = w.every % 60 === 0 ? (w.every === 60 ? "every hour" : "every " + w.every / 60 + " hours") : "every " + w.every + " minutes";
      return ev + " from " + fmtTime(w.at) + " to " + fmtTime(w.until || "23:59") + ", " + days + endDay;
    }
    return days + " at " + fmtTime(w.at) + endDay;
  }

  /** "for 10 minutes and 30 seconds", "an hour and a half", "until I close it". secs = 0 with forever. */
  function duration(s) {
    if (/\buntil (i|you|we) (close|turn|say|stop)|\buntil (it is |its )?closed\b|\bforever\b|\balways\b|\bno (time )?limit\b|\bindefinitely\b|\bfor good\b/.test(s)) return { found: true, secs: 0, forever: true };
    let secs = 0, found = false, hours = false;
    let t = s;
    const take = (re, add) => { if (re.test(t)) { secs += add; found = true; if (add >= 3600) hours = true; t = t.replace(re, " "); } };
    take(/\bhalf (an |a )?hour\b/, 1800);
    take(/\bquarter (of an |of a )?hour\b/, 900);
    take(/\b(an|a) hour\b/, 3600);
    take(/\b(an|a) minute\b/, 60);
    take(/\bfor (?:a|one|1) (?:whole |full )?day\b|\b(?:a|one) (?:whole|full) day\b/, 86400);
    take(/\bfor (?:a|one|1) week\b/, 7 * 86400);
    { const dm = /(\d+(?:\.\d+)?)\s*(days?|weeks?|wks?)\b(?!\s+a\s+week)/; let q; while ((q = t.match(dm))) { secs += Math.round(parseFloat(q[1]) * (q[2][0] === "w" ? 7 * 86400 : 86400)); found = true; hours = true; t = t.replace(q[0], " "); } }
    const re = /(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b/g;
    let m;
    while ((m = re.exec(t))) {
      const n = parseFloat(m[1]), u = m[2][0];
      secs += Math.round(n * (u === "h" ? 3600 : u === "m" ? 60 : 1));
      if (u === "h") hours = true;
      found = true;
    }
    if (hours && /\band (a )?half\b/.test(t)) secs += 1800;
    return { found, secs, forever: false };
  }

  /** A time of day: "at 2", "2:30 pm", "noon". ampm=false when it could be either. */
  function timeOfDay(s) {
    if (/\bnoon\b/.test(s)) return { at: "12:00", sure: true, src: "noon" };
    if (/\bmidnight\b/.test(s)) return { at: "00:00", sure: true, src: "midnight" };
    let m = s.match(/\b(?:at|@|by)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/) || s.match(/\b(?:at|@)\s*(\d{1,2})(?::(\d{2}))?(?!\s*(?:hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s)\b)\b/);
    if (!m) return null;
    let h = Number(m[1]);
    const min = Number(m[2] || 0);
    if (h > 23 || min > 59) return null;
    const ap = m[3];
    let sure = true;
    if (ap) {
      if (h > 12) return null;
      if (ap === "pm" && h < 12) h += 12;
      if (ap === "am" && h === 12) h = 0;
    } else if (h >= 1 && h <= 11 && !/\b(morning|afternoon|evening|tonight|night)\b/.test(s)) sure = false;
    else if (h >= 1 && h <= 11 && /\b(afternoon|evening|tonight|night)\b/.test(s)) h += 12;
    return { at: String(h).padStart(2, "0") + ":" + String(min).padStart(2, "0"), sure, src: m[0].trim(), hour: Number(m[1]) };
  }

  /** When: days (repeating) or one date, and the time. */
  function when(s) {
    let days = [], recurring = false, date = "";
    s = s.replace(/\b\d+(?:\.\d+)?\s*(?:days?|weeks?|wks?)\b|\bfor (?:a|one) (?:whole |full )?(?:day|week)\b/g, " "); // a length of time, not a day
    let exDays = [];
    {
      const ex = s.match(/\b(?:except|but not|other than|besides|apart from|excluding|not on)\s+(?:for\s+)?(?:on\s+)?((?:(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*(?:\s*(?:,|and|or|&)\s*)?)+)/);
      if (ex) {
        for (const w of ex[1].split(/[^a-z]+/)) { const k = w.replace(/s$/, ""); const d = { sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3, thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5, saturday: 6, sat: 6 }[k]; if (d !== undefined && !exDays.includes(d)) exDays.push(d); }
        s = s.replace(ex[0], " ");
      }
    }
    if (/\b(every ?day|daily|each day|all week)\b/.test(s)) { days = [0, 1, 2, 3, 4, 5, 6]; recurring = true; }
    else if (/\b(weekdays?|school days?|mondays? (to|through|till|until) fridays?)\b/.test(s)) { days = [1, 2, 3, 4, 5]; recurring = true; }
    else if (/\bweekends?\b/.test(s)) { days = [0, 6]; recurring = true; }
    else {
      for (const w of s.trim().split(" ")) if (w in DAY_WORDS && w !== "sat" && !days.includes(DAY_WORDS[w])) days.push(DAY_WORDS[w]);
      if (/\b(sat)\b/.test(s) && !days.includes(6)) days.push(6);
      if (days.length && (/\b(every|each)\b/.test(s) || /\b\w+days\b/.test(s.replace(/\b(today|weekdays?)\b/g, "")))) recurring = true;
    }
    if (exDays.length) { if (!days.length) days = [0, 1, 2, 3, 4, 5, 6]; days = days.filter((d) => !exDays.includes(d)); recurring = true; }
    const tod = timeOfDay(s);
    const anyDay = days.length || /\b(today|tonight|tomorrow)\b/.test(s);
    if (!anyDay && !tod) return { found: false };
    if (!tod) return { found: true, needTime: true, days, recurring };
    if (!tod.sure) return { found: true, unsureTime: tod, days, recurring };
    if (!recurring) {
      const base = new Date(now);
      const [h, m] = tod.at.split(":").map(Number);
      if (/\btomorrow\b/.test(s)) base.setDate(base.getDate() + 1);
      else if (days.length) {
        const add = (days[0] - base.getDay() + 7) % 7;
        base.setDate(base.getDate() + add);
        if (add === 0 && (base.getHours() > h || (base.getHours() === h && base.getMinutes() >= m))) base.setDate(base.getDate() + 7);
      } else if (!/\b(today|tonight)\b/.test(s) && (now.getHours() > h || (now.getHours() === h && now.getMinutes() >= m))) base.setDate(base.getDate() + 1);
      date = ymd(base);
      return { found: true, date, at: tod.at, recurring: false };
    }
    return { found: true, days, at: tod.at, recurring: true };
  }

  function findApp(s) {
    let best = null;
    for (const a of APP_LIST) {
      if ((" " + s + " ").includes(" " + a.w + " ") && (!best || a.w.length > best.w.length)) best = a;
    }
    if (best) return best;
    // One distinctive word of the name ("whatsapp" for "WhatsApp Messenger").
    for (const a of APP_LIST) {
      const first = a.w.split(" ")[0];
      if (first.length >= 4 && !KEYWORDS.includes(first) && !STOP.has(first) && s.includes(" " + first + " ")) return a;
    }
    return null;
  }

  const OPEN = /\b(open|opened|allow|allowed|unblock|unblocked|let|give|enable|unlock|access|turn on|show|unhide|start)\b/;
  const CLOSE = /\b(close|closed|block|blocked|broken|shut|disable|hide|take away|turn off|stop|lock|remove access|deny|cant|cannot|can t|not allowed|no more|keep (him|her|them) off|ban|banned)\b/;

  /** A question about a setting ("what does SafeSearch mean", "where is bedtime"): found in the list of every setting
   * (ctx.findSettings, the same search as the dashboard's search box). Sure -> explains it; not sure -> "Did you mean ...?" */
  // Every switch on the dashboard (the list is made from the dashboard itself, so new switches are known too).
  function findSwitches(q) {
    // From the page, or (inside the app, on a page from an older server) the list the app brought with it.
    const f = typeof ctx.findSwitches === "function" ? ctx.findSwitches : typeof window !== "undefined" && typeof window.__abeFindSwitches === "function" ? window.__abeFindSwitches : null;
    if (f) return f(q) || [];
    // No search from the page: Abe's own map of the dashboard.
    return rankAll(q, ["switch"]).slice(0, 6).filter((x) => x.sc >= 0.55).map((x) => ({ t: x.c.t, g: x.c.g, s: x.c.s, on: x.c.on, off: x.c.off, card: x.c.card, sc: x.sc, where: placeOf(x.c) }));
  }
  // Ground rules for switches: Abe never loosens these, whatever is asked (the parent can on the page itself).
  const WEAK = { fileAppsOpen: true, pageLookOff: true, mapsNoPictures: false, wazeNoPictures: false, coverWhole: false, freezeOnVpnDrop: false, filterLockdown: false, networkFilterOff: true, tlsInspectionOff: true, tlsInspection: false, safeSearch: false, safeSearchOff: true, blockImageSearch: false, blockImages: false, protectScreens: false, approveNew: false, lockSettings: false, blockAccessibility: false, accessGate: false, filterFast: true, phoneDashboard: true, abeAutoApprove: true, appsFilterDefault: "skip", inspectSkipGoogle: true, internetOnlyApps: false };
  const weakens = (k, v) => k in WEAK && (v === null || v === undefined ? false : v) === WEAK[k]; // "taken away" counts as off
  function setSwitch(hit, on, name) {
    const patch = on ? hit.on : hit.off;
    const label = name || "“" + hit.t + "”";
    const where = hit.where ? " (" + hit.where + ")" : "";
    if (Object.keys(patch).some((k) => weakens(k, patch[k]))) return { say: "I can’t turn " + (on ? "on " : "off ") + label + where + ": it would loosen the protection, and that’s one thing I never do. You can change it yourself on that page.", ask: { question: "Open it?", options: [{ label: "Open " + hit.t, go: { g: hit.g, s: hit.s, t: hit.t } }], optional: true }, actions: [], guarded: true };
    return { say: (on ? "Turned on " : "Turned off ") + label + where + ".", actions: [{ type: "config", patch }], why: "you asked to turn something " + (on ? "on" : "off") + " → the switch that fits is “" + hit.t + "”" + (hit.where ? " (" + hit.where + ")" : "") + " → checked the ground rules" };
  }
  /** "turn on block ads", "hide the app icon", "stop keeping a list of searches": any switch, on or off. */
  function switchAnswer(part, early) {
    const p = " " + String(part).toLowerCase().replace(/[?!.,]+/g, " ").replace(/\s+/g, " ") + " ";
    const ON = /\b(turn(?:ed)? (?:it |them )?on|switch(?:ed)? on|enable|activate|put on)\b|\son\s*$/, OFF = /\b(turn(?:ed)? (?:it |them )?off|switch(?:ed)? off|disable|deactivate|take off)\b|\soff\s*$/;
    // The first of "on"/"off" said wins ("turn off show which wi-fi the phone is on" is off).
    const mOn = p.search(ON), mOff = p.search(OFF);
    let dir = mOn < 0 && mOff < 0 ? null : mOff < 0 ? true : mOn < 0 ? false : mOn < mOff;
    const q = p.replace(ON, " ").replace(OFF, " ").replace(/\b(please|can you|could you|the|a|an|my|his|her|their|setting|option|switch)\b/g, " ").replace(/\s+/g, " ").trim();
    if (!q) return null;
    const verb = q.match(/^(block|close|hide|stop|no|don'?t|remove|allow|let|open|show|unblock|keep|start|add|freeze|unfreeze|send|include|read|put|update|ask|make|protect|record|track|report|sync)\b/);
    const hits = findSwitches(q);
    if (!verb && dir === null && !(hits[0] && hits[0].sc >= 0.92)) return null;
    if (!hits.length) return null;
    // The switch whose own words were said wins: "youtube icon" is not "YouTube Music icon".
    const STOPW = /^(the|a|an|of|on|in|to|this|it|its|phone|phones|s|and|or|for|by|be|can|i|my|them|they|their)$/;
    const qw = new Set(q.split(/[^a-z0-9]+/).filter(Boolean));
    const rank = (h) => {
      const tw = h.t.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !STOPW.test(w));
      const have = tw.filter((w) => qw.has(w) || [...qw].some((x) => x.length > 3 && (x.startsWith(w) || w.startsWith(x)))).length;
      return (h.sc || 0) + (tw.length ? 0.2 * have / tw.length - 0.12 * (tw.length - have) / tw.length : 0);
    };
    const ranked = hits.map((h) => ({ ...h, sc: rank(h) })).sort((a, b) => b.sc - a.sc);
    const norm = (t) => t.toLowerCase().replace(/[^a-z]/g, "");
    const uniq = [];
    for (const h of ranked) if (!uniq.some((u) => JSON.stringify(u.on) === JSON.stringify(h.on) || norm(u.t) === norm(h.t))) uniq.push(h);
    const top = uniq[0];
    if (!top) return null;
    // Early (before the rest of Abe): only a clear match that is more than an app's name ("turn on youtube" is the app).
    if (early) {
      const appNames = new Set((ctx.apps || []).map((a) => String(a.l).toLowerCase()));
      if ((top.sc || 0) < 0.85 || appNames.has(top.t.toLowerCase()) || (uniq[1] && (uniq[1].sc || 0) > (top.sc || 0) - 0.08)) return null;
      // "block youtube" is the YouTube app, not "Block videos on web pages": an app named in the message must be in the switch.
      const tl = top.t.toLowerCase() + " " + String(top.card || "").toLowerCase();
      if (/\bmusic\b/.test(tl) && !/\bmusic\b/.test(q)) return null;
      for (const n of appNames) if (n.length > 2 && new RegExp("\\b" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(q) && !tl.includes(n)) return null;
    }
    const negative = (t) => /^(block|close|hide|keep .* closed|disable|freeze|turn off|only|read every|never|do not|don't)\b/i.test(t);
    const dirFor = (h) => {
      // "disable fingerprint unlock" is the switch "Disable fingerprint…" going on, not off.
      const lead = h.t.toLowerCase().split(/\s+/)[0];
      if (lead === "disable" && (p.match(/\bdisable\b/g) || []).length === 1 && !/\b(turn|switch|enable|activate)\b/.test(p)) return true;
      if (dir !== null) return dir;
      if (!verb) return true;
      const v = verb[1].replace(/'/, "");
      if (v === "unfreeze") return false;
      const no = /^(block|close|hide|stop|no|dont|remove)$/.test(v);
      const same = negative(h.t) ? no : !no; // "block ads": the switch "Block ads" goes on; "stop keeping a list": off
      return same;
    };
    if (((top.sc || 0) >= 0.8 || ((top.sc || 0) >= 0.7 && uniq.length === 1)) && (!uniq[1] || (uniq[1].sc || 0) < (top.sc || 0) - 0.08)) return setSwitch(top, dirFor(top));
    if ((top.sc || 0) < 0.6) return null;
    return { say: "", ask: { question: "Which one do you mean?", options: uniq.slice(0, 4).map((h) => { const on = dirFor(h); return { label: (on ? "Turn on " : "Turn off ") + h.t + (h.where ? " (" + h.where + ")" : ""), text: "switch: " + h.t + "|" + h.g + "|" + h.s + (on ? " on" : " off") }; }) }, actions: [] };
  }

  function settingsAnswer(q, asked) {
    if (typeof ctx.findSettings !== "function") return null;
    const topic = String(q).toLowerCase().replace(/[?!.]+/g, " ").trim()
      .replace(/^(please |can you |could you )?(tell me |explain |show me )?(what|whats|what is|what are|what does|what do|explain|meaning of|about|where is|where are|where do i|where can i|how do i|how can i|how to|find|search|go to|open)( the| a| an| my)?\s+/, "")
      .replace(/\s+(mean|means|do|does|is|setting|settings|option|for)\s*$/, "").trim();
    const hits = (ctx.findSettings(topic || q) || []).slice(0, 4);
    if (!hits.length) return null;
    const top = hits[0];
    const sure = (top.sc || 0) >= 0.9 && (!hits[1] || (hits[1].sc || 0) < (top.sc || 0) - 0.1);
    if (sure) {
      return { say: "“" + top.t + "”" + (top.where ? " (" + top.where + ")" : "") + (top.d ? ": " + top.d : "."), ask: { question: "Open it?", options: [{ label: "Open " + top.t, go: { g: top.g, s: top.s, t: top.t } }] }, actions: [] };
    }
    return { say: asked ? "" : "I don’t know that as something to do, but it may be a setting.", ask: { question: "Did you mean one of these settings?", options: hits.map((h) => ({ label: h.t + (h.where ? " (" + h.where + ")" : ""), go: { g: h.g, s: h.s, t: h.t }, info: h.d || "" })) }, actions: [] };
  }

  // ===================== Abe's map of the whole dashboard =====================
  // Learned from the dashboard itself when it is built (scripts/build-search-index.mjs): every setting with what it is
  // about, every switch and what it changes, every drop-down and what each choice sets. A setting added to the
  // dashboard later is on the map without anyone teaching Abe about it. The weights that rank them are trained on
  // thousands of made-up requests (scripts/train-abe.mjs). Nothing here needs the internet or an AI model.
  const CAT = ctx.catalog || (typeof window !== "undefined" && window.__abeCatalog) || null;
  const BW = Object.assign({ t: 0.42, c: 0.1, d: 0.1, x: 0.38 }, (CAT && CAT.model && CAT.model.w) || {});
  const SYN = {};
  for (const g of ["picture photo image pic photos images pictures pics", "video videos clip clips movie movies", "volume sound loud loudness noise quiet", "call calls calling ring phonecall", "text texts sms message messages texting", "screenshot screenshots snapshot capture", "location gps whereabouts place places", "internet wifi online network data", "site website sites websites webpage webpages", "app apps application applications", "kid child son daughter teen children kids", "search searches searching", "notification notifications alert alerts", "update updates updating", "install installs installing", "download downloads downloading", "youtube yt", "song songs music audio", "every each often frequency interval", "limit max maximum cap", "who whom", "sunset shabbos shabbat sabbath", "incoming receive received", "outgoing make dial"]) {
    const ws = g.split(" ");
    for (const w of ws) SYN[w] = ws[0];
  }
  const BSTOP = new Set("the a an to for at and or of on off in my his her their him them it its this that is be can could would should will i me you we do does did please want wanna need just so with from by as are was were has have had what whats which how when where why there here set turn put get let make phone phones he she they all any some up out into about".split(" "));
  const stemW = (w) => {
    if (w.length <= 4) return w;
    const s = w.replace(/ies$/, "y").replace(/(ing|ed|es)$/, "").replace(/s$/, "");
    return s.length >= 4 ? s : w.replace(/s$/, ""); // "noted" stays near "note", not "not"
  };
  const canon = (w) => SYN[w] || SYN[stemW(w)] || stemW(w);
  const bToks = (s, onOff) => [...new Set(String(s || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9%]+/g, " ").split(" ").filter((w) => w && (!BSTOP.has(w) || onOff && (w === "on" || w === "off" || w === "all" || w === "who"))).map(canon))];
  const nums = (s) => (String(s).match(/\d+/g) || []).map(Number);
  function near(a, b) {
    if (a === b) return 1;
    if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) return 0.8;
    if (a.length >= 5 && b.length >= 5 && Math.abs(a.length - b.length) <= 1 && (typos(a, b) === 1 || swapped(a, b))) return 0.7;
    return 0;
  }
  /** Two letters the wrong way round ("youtueb"). */
  function swapped(a, b) {
    if (a.length !== b.length) return false;
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    return i < a.length - 1 && a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2);
  }
  let MAP = null;
  function controlsMap() {
    if (MAP) return MAP;
    MAP = [];
    if (!CAT) return MAP;
    const about = {};
    for (const e of CAT.index || []) about[e[0] + "|" + e[1] + "|" + e[2]] = e[3] || "";
    const add = (c) => { c.d = c.d || about[c.t + "|" + c.g + "|" + c.s] || ""; MAP.push(c); };
    for (const e of CAT.switches || []) add({ kind: "switch", t: e[0], g: e[1], s: e[2], on: e[3], off: e[4], card: e[5] || "" });
    for (const e of CAT.choices || []) add({ kind: "choice", t: e[0], g: e[1], s: e[2], card: e[3] || "", opts: e[4] });
    const have = new Set(MAP.map((c) => c.t + "|" + c.g + "|" + c.s));
    for (const e of CAT.index || []) if (!have.has(e[0] + "|" + e[1] + "|" + e[2])) add({ kind: "setting", t: e[0], g: e[1], s: e[2], card: "", d: e[3] || "" });
    const df = {};
    for (const c of MAP) {
      c.tt = bToks(c.t); c.ct = bToks(c.card); c.dt = bToks(c.d);
      c.ot = c.opts ? bToks(c.opts.map((o) => o[0]).join(" ")) : [];
      c.all = [...new Set([...c.tt, ...c.ct, ...c.dt, ...c.ot])];
      for (const w of c.all) df[w] = (df[w] || 0) + 1;
    }
    const N = MAP.length;
    MAP.idf = (w) => Math.log(1 + N / (1 + (df[w] || 0)));
    return MAP;
  }
  /** How well the words said match a list of words, weighted by how telling each word is. */
  function cover(docToks, q, idf) {
    if (!docToks.length) return 0;
    let have = 0, all = 0;
    for (const d of docToks) { const w = idf(d); all += w; let best = 0; for (const x of q) { const n = near(x, d); if (n > best) best = n; } have += w * best; }
    return all ? have / all : 0;
  }
  /** The things Abe weighs for each setting (the training script reads these too): how much of its name was said, of
   * its card's name, of what it is about; how much of what was said it explains; its whole name said as it is; and
   * how much of what was said is its name (so "YouTube icon" is not just "YouTube"). */
  function features(q, c, idf, text) {
    let said = 0, got = 0;
    for (const x of q) { const w = idf(x); said += w; let best = 0; for (const d of c.all) { const n = near(x, d); if (n > best) best = n; } got += w * best; }
    const whole = c.tt.length && (" " + q.join(" ") + " ").includes(" " + c.tt.join(" ") + " ") ? 1 : 0;
    return [cover(c.tt, q, idf), cover(c.ct, q, idf), cover(c.dt, q, idf), said ? got / said : 0, whole, cover(q, c.tt, idf)];
  }
  /** Every setting, best match first: [{c, sc}]. kinds: "switch", "choice", "setting". */
  function rankAll(text, kinds) {
    const map = controlsMap(), q = bToks(text);
    if (!map.length || !q.length) return [];
    const out = [];
    for (const c of map) {
      if (kinds && !kinds.includes(c.kind)) continue;
      const f = features(q, c, map.idf);
      out.push({ c, sc: BW.t * f[0] + BW.c * f[1] + BW.d * f[2] + BW.x * f[3] + (BW.e || 0) * f[4] + (BW.p || 0) * f[5] });
    }
    return out.sort((a, b) => b.sc - a.sc || a.c.t.length - b.c.t.length);
  }
  const placeOf = (c) => (c.card && c.card !== c.t ? c.card : c.g.charAt(0).toUpperCase() + c.g.slice(1));
  // ---- Reading the phone's settings as they are now ----
  const cfg = ctx.config && typeof ctx.config === "object" ? ctx.config : null;
  const cfgAt = (k) => (cfg ? k.split("/").reduce((o, p) => (o && typeof o === "object" ? o[p] : undefined), cfg) : undefined);
  const same = (v, want) => (want === null || want === false ? v === undefined || v === null || v === false || (Array.isArray(v) && !v.length) : JSON.stringify(v) === JSON.stringify(want));
  function stateOf(c) {
    if (!cfg) return null;
    if (c.kind === "switch") {
      const isOn = Object.keys(c.on || {}).every((k) => same(cfgAt(k), c.on[k]));
      const isOff = Object.keys(c.off || {}).every((k) => same(cfgAt(k), c.off[k]));
      return isOn && !isOff ? "on" : isOff && !isOn ? "off" : isOn ? "on" : null;
    }
    if (c.kind === "choice") {
      const o = c.opts.find(([, p]) => Object.keys(p).every((k) => same(cfgAt(k), p[k])));
      if (o) return o[0];
      // Never set: the dashboard shows its first choice (or the one that means "nothing").
      const keys = Object.keys(c.opts[0][1]);
      if (keys.every((k) => cfgAt(k) === undefined)) { const z = c.opts.find(([, p]) => keys.every((k) => p[k] === null || p[k] === 0 || p[k] === false || p[k] === "off")); return (z || c.opts[0])[0]; }
      return null;
    }
    return null;
  }
  // Ground rules for drop-downs too: choices that loosen the protection are never made here.
  const WEAKV = { pictureGuard: "off", pictureRemove: "nudity", youtubeDns: "off" };
  function setChoice(c, o) {
    const p = o[1];
    if (Object.keys(p).some((k) => k in WEAKV && p[k] === WEAKV[k])) return { say: "I can’t set “" + c.t + "” to " + o[0] + ": it would loosen the protection, and that’s one thing I never do. You can change it yourself on that page.", ask: { question: "Open it?", options: [{ label: "Open " + c.t, go: { g: c.g, s: c.s, t: c.t } }], optional: true }, actions: [], guarded: true };
    if (stateOf(c) === o[0]) return { say: "“" + c.t + "” (" + placeOf(c) + ") is already " + o[0] + ".", actions: [] };
    return { say: "Set “" + c.t + "” (" + placeOf(c) + ") to " + o[0] + ".", actions: [{ type: "config", patch: p }] };
  }
  /** The choice the words point at: by its words ("every hour"), or by a number in it ("volume 50" -> "Half (50%)"). */
  function pickOption(c, text) {
    const q = bToks(text, true), n = nums(text);
    const ctl = new Set([...c.tt, ...c.ct]);
    let best = null;
    for (const o of c.opts) {
      const lt = bToks(o[0], true), ln = nums(o[0]);
      const qq = q.filter((w) => !ctl.has(w) || lt.includes(w)); // the setting's own name says nothing about which choice
      // How much of the choice was said, and how much of what was said is in the choice.
      const said = qq.filter((w) => !ctl.has(w));
      let sc = said.length ? 0.5 * cover(lt, qq, controlsMap().idf) + 0.5 * cover(said, lt, controlsMap().idf) : cover(lt, qq, controlsMap().idf);
      if (n.length && ln.length && n.some((x) => ln.includes(x))) sc += 1;
      if (n.length && ln.length && !n.some((x) => ln.includes(x))) sc -= 0.5;
      if (!best || sc > best.sc) best = { o, sc };
    }
    pickOption.sc = best ? best.sc : 0;
    return best && best.sc >= 0.5 ? best.o : null;
  }
  function describe(c) {
    const st = stateOf(c);
    const head = "“" + c.t + "” (" + placeOf(c) + ")";
    const now = st == null ? "" : c.kind === "switch" ? " is " + st + " right now." : " is set to " + st + " right now.";
    const about = c.d ? (now ? " " : ": ") + c.d.replace(/^[^.]*\.\s*/, (m) => (c.card && m.startsWith(c.card) ? "" : m)) : "";
    return head + (now || (about ? "" : ".")) + about;
  }
  function changeOptions(c) {
    const st = stateOf(c), opts = [];
    if (c.kind === "switch") {
      for (const on of st === "on" ? [false] : st === "off" ? [true] : [true, false]) {
        const p = on ? c.on : c.off;
        if (!Object.keys(p).some((k) => weakens(k, p[k]))) opts.push({ label: (on ? "Turn it on" : "Turn it off"), text: "switch: " + c.t + "|" + c.g + "|" + c.s + (on ? " on" : " off") });
      }
    } else if (c.kind === "choice") {
      for (const o of c.opts) if (o[0] !== st && !Object.keys(o[1]).some((k) => k in WEAKV && o[1][k] === WEAKV[k])) opts.push({ label: o[0], text: "choice: " + c.t + "|" + c.g + "|" + c.s + "=" + o[0] });
    }
    opts.push({ label: "Open it", go: { g: c.g, s: c.s, t: c.t } });
    return opts.slice(0, 6);
  }
  /** Is this clearly about one setting? The best match, or null. Not when it is about an app on the phone. */
  function clearOne(text, kinds, min) {
    const r = rankAll(text, kinds);
    const top = r[0];
    if (!top || top.sc < (min || 0.62)) return null;
    // About an app on the phone ("is YouTube blocked"): the app's own answer, unless a setting is named after it.
    const low = String(text).toLowerCase();
    if (APP_LIST.some((a) => a.w.length > 2 && new RegExp("\\b" + a.w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(low) && !r.slice(0, 3).some((x) => (x.c.t + " " + x.c.card).toLowerCase().includes(a.w) && x.sc >= top.sc - 0.05))) return null;
    const second = r.find((x) => x.c.t.toLowerCase() !== top.c.t.toLowerCase());
    if (second && second.sc > top.sc - 0.05) return { unsure: r.slice(0, 4).filter((x, i, a) => a.findIndex((y) => y.c.t === x.c.t) === i) };
    const tl = (top.c.t + " " + top.c.card).toLowerCase();
    for (const a of APP_LIST) if (a.w.length > 2 && new RegExp("\\b" + a.w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(String(text).toLowerCase()) && !tl.includes(a.w)) return null;
    return top;
  }
  // "Is X on?", "what is the volume limit set to", "what does X do", "how is calling set up".
  const QUESTION = /^\s*(is|are|does|do|did|has|have|whats|what'?s|what|how'?s|how|which|who|check|tell me|show me|explain|can (he|she|they|it|the|this|my|his|her)|will (he|she|it|they)|when)\b/i;
  function questionAnswer(part) {
    if (!controlsMap().length) return null;
    if (!QUESTION.test(part) && !(/\?\s*$/.test(part) && !/^\s*(please\s+)?(can|could|would|will) you\b/i.test(part))) return null;
    if (/^\s*(how|what) (do|can|should) i\b/i.test(part) && /\b(block|allow|open|close|limit|stop|give)\b/i.test(part)) return null; // "how do I block X": done, not explained
    // Summary of the whole phone: "how is his phone set up", "what's turned on", "show me the settings".
    if (/^\s*(what'?s|what is|whats) (set )?on (his|her|their|the|this|my kid'?s|my son'?s|my daughter'?s) phone\s*\??\s*$/i.test(part) && cfg) return summary();
    if (/\b(summary|overview|set ?up|settings|turned on|switched on|everything)\b/i.test(part) && !/\b(what does|mean)\b/i.test(part) && cfg) {
      const topic = part.replace(/\b(summary|overview|set ?up|settings|setting|options|turned on|switched on|everything|all|current|there|are|is|what|which|whats|how|show|me|tell|the|his|her|their|phone|of|for|about|on)\b/gi, " ").replace(/[?!.,]/g, " ").trim();
      if (!bToks(topic).length) return summary();
      const hit = clearOne(topic, null, 0.75);
      if (!hit || hit.unsure) {
        // "What music settings are there": the settings about it, with what each is now.
        const near = rankAll(topic).filter((x) => x.sc >= 0.5 && x.c.kind !== "setting").filter((x, i, a) => a.findIndex((y) => y.c.t === x.c.t) === i).slice(0, 8);
        if (near.length) return { say: "Settings about “" + topic + "”:\n" + near.map((x) => "• " + x.c.t + " (" + placeOf(x.c) + ")" + (stateOf(x.c) != null ? ": " + stateOf(x.c) : "")).join("\n"), ask: { question: "Change one?", options: near.slice(0, 5).map((x) => ({ label: x.c.t, text: "about: " + x.c.t + "|" + x.c.g + "|" + x.c.s })), optional: true }, actions: [] };
        return summary();
      }
    }
    const q = part.replace(/^\s*(please\s+)?(tell me|show me|check|explain)\s+/i, "").replace(/\b(right now|now|currently|at the moment|set to|turned on|turned off|on or off|mean|means|do|does|for)\b/gi, " ");
    // "Is YouTube blocked?": about the app itself (its own answer), not a setting with YouTube in its name.
    const rest = " " + q.toLowerCase().replace(/[?!.,]/g, " ") + " ";
    const app = APP_LIST.find((a) => a.w.length > 2 && rest.includes(" " + a.w + " "));
    if (app && !rest.replace(" " + app.w + " ", " ").replace(/\b(is|are|the|app|blocked|allowed|open|opened|closed|limited|hidden|working|still|it|on|off|right|now|currently)\b/g, " ").trim()) return null;
    let hit = clearOne(q, null, 0.6);
    // Unsure, but only one of them has a value to tell ("how often is the location noted"): that one.
    if (hit && hit.unsure) { const live = hit.unsure.filter((x) => x.c.kind !== "setting" && stateOf(x.c) != null); if (live.length === 1) hit = live[0]; }
    if (!hit) {
      // A card about it with one setting inside that has a value ("location noted" -> Location history -> every 30 minutes).
      const r = rankAll(q).slice(0, 4).map((x) => controlsMap().filter((c) => c.card === x.c.t && c.kind !== "setting" && stateOf(c) != null)).find((l) => l.length === 1);
      if (r) hit = { c: r[0] };
    }
    if (!hit) return null;
    if (!hit.unsure && hit.c.kind === "setting") {
      // A card: what each setting in it is set to ("who can call him?" -> incoming and outgoing calls).
      const inside = controlsMap().filter((c) => c.card === hit.c.t && c.g === hit.c.g && c.kind !== "setting" && stateOf(c) != null);
      if (inside.length) return { say: "“" + hit.c.t + "”: " + inside.map((c) => c.t + ": " + stateOf(c)).join("; ") + "." + (hit.c.d ? "\n" + hit.c.d : ""), ask: { question: "Change one?", options: inside.slice(0, 5).map((c) => ({ label: c.t, text: "about: " + c.t + "|" + c.g + "|" + c.s })), optional: true }, actions: [] };
    }
    if (hit.unsure) return { say: "", ask: { question: "Which one do you mean?", options: hit.unsure.map((x) => ({ label: x.c.t + " (" + placeOf(x.c) + ")", text: "about: " + x.c.t + "|" + x.c.g + "|" + x.c.s })) }, actions: [] };
    return { say: describe(hit.c), ask: { question: "Change it?", options: changeOptions(hit.c), optional: true }, actions: [], why: "a question → it’s about “" + hit.c.t + "” (" + placeOf(hit.c) + ") → read what it’s set to on this phone now" };
  }
  function summary() {
    const map = controlsMap(), lines = [];
    const on = map.filter((c) => c.kind === "switch" && stateOf(c) === "on");
    for (const c of map.filter((x) => x.kind === "choice")) { const st = stateOf(c); if (st) lines.push("• " + c.t + ": " + st); }
    const st = cfg && cfg.screenTime || {};
    if (st.dailyLimit) lines.unshift("• Screen time: " + fmtDur(st.dailyLimit * 60) + " a day");
    if (cfg && cfg.browserFilter) lines.unshift("• Web filter: " + cfg.browserFilter);
    const blocked = Object.values(cfg && cfg.apps || {}).filter((a) => a && a.mode === "block").length;
    if (blocked) lines.push("• Apps blocked by you: " + blocked);
    if (plans.length) lines.push("• Planned changes: " + plans.filter((p) => p.on !== false).length);
    const names = on.map((c) => c.t).filter((t, i, a) => a.indexOf(t) === i);
    return { why: "you asked how the phone is set up → read every setting I know of (" + map.length + ") and listed the ones with a value", say: "Here’s how this phone is set up right now:\n" + lines.join("\n") + (names.length ? "\n• Turned on (" + names.length + "): " + names.slice(0, 14).join(", ") + (names.length > 14 ? ", and " + (names.length - 14) + " more" : "") : ""), actions: [] };
  }
  // "Set the volume limit to half", "screenshots every hour", "only contacts can call him", "volume limit 50".
  function choiceAnswer(part) {
    // Who calls whom: "can call him" is incoming, "he can call" is outgoing.
    if (/\bcall(s|ing)?\b/i.test(part)) {
      if (/\bcall(s|ing)? (him|her|them|this phone|the phone|in)\b|\bcalls? (to|from)\b|\bincoming\b|\b(get|receive) calls\b/i.test(part)) part += " incoming";
      else if (/\b(he|she|they) (can |may |could )?(only )?(call|make calls)\b|\bmake calls\b|\bcall out\b|\boutgoing\b/i.test(part)) part += " outgoing";
    }
    // Shabbos mode's own choices only when it is about Shabbos, and nothing here for "lock it at 10 except Friday": that is a plan.
    const holy = /\b(?:shabb?[aeo]s|shabbat|sabbath|sunset|candle|yom ?tov)\b/i.test(part);
    if (!holy && /\b(?:lock|block|unblock|allow|open|close|bedtime)\b/i.test(part) && /\b(?:every (?:day|night)|weekdays?|weekends?|except|(?:sun|mon|tues|wednes|thurs|fri|satur)days?|at \d{1,2}(?::\d{2})? ?(?:am|pm)|from \d)\b/i.test(part)) return null;
    const all = rankAll(part, ["choice"]).filter((x) => holy || x.c.s !== "shabbos");
    if (!all.length) return null;
    const qn = nums(part), qt0 = bToks(part);
    // The best few, and any whose card was named ("set location history to every hour").
    const r = all.slice(0, 4).concat(all.slice(4).filter((x) => cover(x.c.ct, qt0, controlsMap().idf) >= 0.6));
    for (const x of r) {
      if (x.sc < 0.2 && cover(x.c.ct, qt0, controlsMap().idf) < 0.6) continue;
      const o = pickOption(x.c, part);
      if (!o) continue;
      // "limit Instagram to 30 minutes a day" is not the volume at 30%: a percent choice needs a percent or sound word.
      if (/%/.test(String(o[0])) && !/%|\bpercent\b|\bvolume\b|\bsound\b|\bloud\w*\b|\bquiet\w*\b/i.test(part)) continue;
      // The setting must be clearly the one meant: its own name said, or the choice's words are only in it.
      const qt = bToks(part), idf = controlsMap().idf;
      const named = cover(x.c.tt, qt, idf) >= 0.5 || cover(x.c.ct, qt, idf) >= 0.6;
      const strong = pickOption.sc >= 0.75 && cover(x.c.tt.concat(x.c.ct), qt, idf) > 0;
      if (!named && !strong && !(qn.length && x.sc >= 0.55)) continue;
      const res = setChoice(x.c, o);
      res.why = "you asked for a change → the setting that fits best is “" + x.c.t + "” (" + placeOf(x.c) + ", " + Math.round(Math.min(1, x.sc + 0.2) * 100) + "% match) → its choice “" + o[0] + "” → checked the ground rules" + (res.guarded ? " (it would loosen the protection, so no)" : "");
      return res;
    }
    return null;
  }
  /** Not understood: the settings it might be about, from the whole map, to pick from. */
  function guesses(part) {
    const r = rankAll(part).filter((x, i, a) => a.findIndex((y) => y.c.t === x.c.t) === i).slice(0, 4);
    if (!r.length || r[0].sc < 0.45) return null;
    return { why: "I couldn’t tie it to one thing to do, so I searched all " + controlsMap().length + " settings for the closest ones", say: "I’m not sure what you want done with “" + part.trim() + "”. Is it about one of these?", ask: { question: "Is it one of these?", options: r.map((x) => ({ label: x.c.t + " (" + placeOf(x.c) + ")", text: "about: " + x.c.t + "|" + x.c.g + "|" + x.c.s, info: x.c.d || "" })) }, actions: [], unknown: true };
  }
  if (ctx.__features) { // for scripts/train-abe.mjs: what Abe weighs, setting by setting
    const map = controlsMap(), q = bToks(raw);
    return { features: map.map((c) => features(q, c, map.idf)), ids: map.map((c) => c.kind + "|" + c.t + "|" + c.g + "|" + c.s) };
  }

  // What some apps need to work, and the safe way to set them up (keep what they need, but closed off).
  const KNOW = [
    {
      re: /\b(android ?auto|the car|car ?play|car screen)\b/, pkg: "com.google.android.projection.gearhead", label: "Android Auto",
      say: "Android Auto needs:\n• Google Play services: must stay on (almost every app needs it).\n• The Google app: Android Auto won’t start without it. It doesn’t have to be usable, though: keep it locked (it can’t be opened) and block its internet (no searching). The only loss: voice commands (“Hey Google”) in the car stop working. To keep them, say “close Google but keep it on for the car”: then it’s only closed when somebody opens it, which is a weaker lock.\n• Google Maps or Waze: for directions. Allow one of them.\n• Speech Services by Google: reads messages aloud in the car. Harmless; keep it.",
      setup: (has) => {
        const acts = [{ type: "app", pkg: "com.google.android.projection.gearhead", label: "Android Auto", mode: "allow" },
          { type: "app", pkg: "com.google.android.gms", label: "Google Play services", mode: "allow" },
          { type: "app", pkg: "com.google.android.googlequicksearchbox", label: "Google", mode: "broken" },
          { type: "noInternet", pkg: "com.google.android.googlequicksearchbox", label: "Google" },
          { type: "app", pkg: "com.google.android.tts", label: "Speech Services by Google", mode: "allow" }];
        const nav = has("com.waze") ? ["com.waze", "Waze"] : has("com.google.android.apps.maps") ? ["com.google.android.apps.maps", "Google Maps"] : null;
        if (nav) acts.push({ type: "app", pkg: nav[0], label: nav[1], mode: "allow" });
        return { acts, say: "Done: Android Auto and Google Play services allowed, the Google app locked with no internet, Speech Services allowed" + (nav ? ", " + nav[1] + " allowed for directions." : ". No Waze or Google Maps on the phone: install one for directions.") };
      },
    },
    {
      re: /\bwhatsapp\b/, pkg: "com.whatsapp", label: "WhatsApp",
      say: "WhatsApp needs Google Play services (for new-message notifications) and Contacts. Nothing to block for it. To keep it safe: “WhatsApp text only” and blocking Status and Channels are under Apps.",
    },
    {
      re: /\b(waze|google maps|maps)\b/, pkg: "com.waze", label: "Waze / Google Maps",
      say: "Waze and Google Maps need Google Play services and location turned on. They work with the web filter on.",
    },
  ];
  // What a parent usually wants to know about common apps. General facts (the app's own minimum age, the main risks)
  // and what can be done about it here; not live data.
  // Which app to choose, by kind and age: picks (name, why, one-tap command), what to skip, and a tip.
  const ADVICE = [
    { re: /\b(messag\w*|texting|text app|chat app|chatting|chat with (?:friends|family)|whats ?app alternative)\b/, label: "messaging app", tiers: [
      { upTo: 9, pick: [["Google Messages (plain texts)", "texts only with people in the phone’s contacts, nothing public", "allow messages"], ["Messenger Kids", "the parent approves every contact", "install messenger kids"]], avoid: "WhatsApp, Telegram, Snapchat, Discord and Kik: all are 13+ and let strangers reach them.", tip: "Turn on strict texts here so only saved contacts can text or call." },
      { upTo: 12, pick: [["Google Messages (plain texts)", "simple, no feeds, no strangers finding them by name", "allow messages"], ["Messenger Kids", "the parent approves every contact", "install messenger kids"]], avoid: "WhatsApp, Snapchat, Telegram, Discord and Kik (13+, and strangers can reach them).", tip: "When they turn 13, WhatsApp in text-only mode is the usual next step." },
      { upTo: 15, pick: [["WhatsApp, text only", "what friends and school groups use; here Status and Channels can be blocked so it’s just chats", "install whatsapp"], ["Signal", "private, no public feeds, no stories, strangers can’t search for them", "install signal"], ["Google Messages", "plain texts, nothing extra", "allow messages"]], avoid: "Telegram (public groups and channels with anything in them), Snapchat (disappearing messages, Snap Map), Kik and Discord (lots of contact with strangers).", tip: "After installing WhatsApp, I can block its Status and Channels: just say “WhatsApp text only”." },
      { upTo: 99, pick: [["WhatsApp", "the standard; Status and Channels can still be blocked here", "install whatsapp"], ["Signal", "private, nothing public", "install signal"]], avoid: "Telegram public channels and Kik.", tip: "" },
    ] },
    { re: /\b(video|videos|watch(?:ing)? (?:shows|videos)|streaming|youtube alternative)\b/, label: "video app", tiers: [
      { upTo: 12, pick: [["YouTube Kids", "made for children; the parent can limit it to approved channels", "install youtube kids"], ["YouTube with only approved channels", "set here under YouTube, so nothing else plays", ""]], avoid: "Regular YouTube without limits, and TikTok (13+).", tip: "" },
      { upTo: 99, pick: [["YouTube in Restricted Mode", "the usual app with mature videos hidden, and Shorts can be blocked here", "youtube restricted"], ["YouTube with approved channels only", "the tightest option, set under YouTube", ""]], avoid: "TikTok and Instagram Reels for endless scrolling.", tip: "A daily limit helps: say “give youtube 1 hour a day”." },
    ] },
    { re: /\b(game|games|gaming)\b/, label: "games", tiers: [
      { upTo: 12, pick: [["Minecraft", "creative building; keep online servers off at this age", "install minecraft"], ["Duolingo or Khan Academy Kids", "learning that feels like a game", "install khan academy kids"]], avoid: "Roblox chat, Fortnite (12+) and games full of in-app purchases.", tip: "" },
      { upTo: 99, pick: [["Minecraft", "creative, can be played offline", "install minecraft"], ["Chess.com", "brain game, chat can be turned off", "install chess.com"]], avoid: "Games with open voice chat with strangers, and loot boxes.", tip: "A daily limit works well for games: “give minecraft 1 hour a day”." },
    ] },
    { re: /\b(music|songs?|listen(?:ing)?)\b/, label: "music app", tiers: [
      { upTo: 99, pick: [["Spotify", "turn off explicit songs in its settings", "install spotify"], ["YouTube Music", "controlled here with the same YouTube rules", "install youtube music"]], avoid: "", tip: "" },
    ] },
    { re: /\b(school|homework|study|studying|learning|education\w*)\b/, label: "school apps", tiers: [
      { upTo: 99, pick: [["Google Classroom", "what most schools use", "install google classroom"], ["Khan Academy", "free lessons in every subject", "install khan academy"], ["Duolingo", "languages, short daily lessons", "install duolingo"]], avoid: "", tip: "" },
    ] },
    { re: /\b(maps?|navigation|gps|directions)\b/, label: "map app", tiers: [
      { upTo: 99, pick: [["Google Maps", "standard, works offline once maps are downloaded", "install google maps"], ["Waze", "for driving; I can make it work without the rest of the internet", "install waze"]], avoid: "", tip: "" },
    ] },
    { re: /\b(e-?mail)\b/, label: "email app", tiers: [
      { upTo: 99, pick: [["Gmail", "simple, good spam filter", "install gmail"]], avoid: "", tip: "The “Email only” setup under Home → This phone allows only email apps." },
    ] },
    { re: /\b(browser|internet app|web app)\b/, label: "browser", tiers: [
      { upTo: 99, pick: [["The family Browser (in LockGuard)", "every site is checked, pictures can be filtered", ""], ["Chrome with the filter on", "works with the phone’s filter and SafeSearch", ""]], avoid: "Firefox, Opera, Tor and other browsers with built-in VPNs.", tip: "" },
    ] },
  ];

  const FACTS = [
    { re: /\bwhatsapp\b/, name: "WhatsApp", age: "13+", about: "Messaging, calls, groups, Status (stories) and Channels.", risks: "Messages from strangers who get the number, large groups, forwarded content, Status and Channels feeds.", tips: [["Text only (no Status, no Channels)", "whatsapp text only"], ["Block WhatsApp", "block whatsapp"]], extra: "Here you can also keep it text-only and block Status and Channels (Apps, WhatsApp)." },
    { re: /\btik ?tok\b/, name: "TikTok", age: "13+", about: "Endless short-video feed with comments, messages and live streams.", risks: "Very hard to put down, adult and dangerous-challenge content reaches kids, messages and live streams with strangers.", tips: [["Block TikTok", "block tiktok"], ["30 minutes a day", "give tiktok 30 minutes a day"]] },
    { re: /\binstagram\b|\binsta\b/, name: "Instagram", age: "13+", about: "Photos, Reels (short videos), stories and direct messages.", risks: "Reels feed, direct messages from strangers, comparison and pressure, adult content in Explore.", tips: [["Block Instagram", "block instagram"], ["30 minutes a day", "give instagram 30 minutes a day"]], extra: "Reels can be blocked on their own under Apps, Blocked parts." },
    { re: /\bsnap ?chat\b|\bsnap\b/, name: "Snapchat", age: "13+", about: "Disappearing photo messages, stories, Snap Map and a public video feed.", risks: "Disappearing messages hide what was sent, Snap Map shows location to friends, contact from strangers, the Spotlight feed.", tips: [["Block Snapchat", "block snapchat"]] },
    { re: /\bdiscord\b/, name: "Discord", age: "13+", about: "Chat servers with text, voice and video, mostly around games.", risks: "Large public servers, adult servers, private messages and voice with strangers. Hard to supervise.", tips: [["Block Discord", "block discord"]] },
    { re: /\broblox\b/, name: "Roblox", age: "All ages (with parental controls)", about: "Millions of user-made games with chat and in-game purchases (Robux).", risks: "Chat with strangers, some inappropriate user-made games, spending on Robux.", tips: [["1 hour a day", "give roblox 1 hour a day"], ["Block Roblox", "block roblox"]], extra: "Roblox's own parental controls can turn chat off and set spending limits." },
    { re: /\bminecraft\b/, name: "Minecraft", age: "About 10+ (rated E10+ / PEGI 7)", about: "Building and survival game, alone or on servers.", risks: "Public servers with chat; otherwise one of the milder games.", tips: [["1 hour a day", "give minecraft 1 hour a day"]] },
    { re: /\bfortnite\b/, name: "Fortnite", age: "About 12+ (rated T / PEGI 12)", about: "Online shooting game, 100 players per match, with voice chat.", risks: "Voice chat with strangers, in-game purchases, long sessions.", tips: [["1 hour a day", "give fortnite 1 hour a day"], ["Block Fortnite", "block fortnite"]] },
    { re: /\byoutube\b/, name: "YouTube", age: "13+ for their own account (YouTube Kids for younger children)", about: "Videos, Shorts, comments and live streams.", risks: "Shorts feed, comments, adult and disturbing videos that slip past, endless recommendations.", tips: [["Restricted Mode", "youtube restricted mode"], ["Only approved channels", "youtube only approved channels"]], extra: "Here you can also block Shorts and choose channels and videos (YouTube page)." },
    { re: /\bfacebook\b/, name: "Facebook", age: "13+", about: "Social network with feed, groups, Marketplace, Reels and Messenger.", risks: "Contact from strangers, groups, Marketplace, adult content in the feed.", tips: [["Block Facebook", "block facebook"]] },
    { re: /\bmessenger\b/, name: "Messenger", age: "13+", about: "Facebook's messaging app.", risks: "Messages from strangers, video calls.", tips: [["Block Messenger", "block messenger"]] },
    { re: /\btelegram\b/, name: "Telegram", age: "Depends on the country (13 to 18)", about: "Messaging with huge public groups and channels.", risks: "Public channels and groups with adult and illegal content; strangers can find users by username.", tips: [["Block Telegram", "block telegram"]] },
    { re: /\breddit\b/, name: "Reddit", age: "13+", about: "Forums (subreddits) on every topic.", risks: "Many adult communities, unfiltered discussions.", tips: [["Block Reddit", "block reddit"]] },
    { re: /\b(twitter|x app)\b/, name: "X (Twitter)", age: "13+", about: "Public posts and messages.", risks: "Adult content is allowed on the platform, contact from strangers.", tips: [["Block X", "block twitter"]] },
    { re: /\btwitch\b/, name: "Twitch", age: "13+", about: "Live streaming, mostly games, with live chat.", risks: "Live chat, mature streams, paid subscriptions and donations.", tips: [["Block Twitch", "block twitch"]] },
    { re: /\bpinterest\b/, name: "Pinterest", age: "13+", about: "Picture boards and ideas.", risks: "Some adult pictures in search; generally milder.", tips: [["1 hour a day", "give pinterest 1 hour a day"]] },
    { re: /\bspotify\b/, name: "Spotify", age: "13+", about: "Music and podcasts.", risks: "Explicit songs and podcasts (Spotify has an explicit-content switch).", tips: [] },
    { re: /\bnetflix\b/, name: "Netflix", age: "Profiles by age (Kids profile)", about: "Movies and series.", risks: "Mature shows on an adult profile; set a Kids profile with a PIN on the others.", tips: [["1 hour a day", "give netflix 1 hour a day"]] },
    { re: /\bcharacter ?ai\b|\bcharacter\.ai\b/, name: "Character.AI", age: "13+ (16+ in Europe)", about: "Chatting with AI characters.", risks: "Emotional attachment to AI companions, romantic or adult role-play, very long sessions.", tips: [["Block Character.AI", "block character ai"]] },
    { re: /\bchat ?gpt\b/, name: "ChatGPT", age: "13+, with a parent's OK under 18", about: "AI assistant for questions, writing and images.", risks: "Doing homework for them, wrong answers stated confidently, adult conversations it may not always refuse.", tips: [] },
    { re: /\bkik\b/, name: "Kik", age: "13+", about: "Anonymous messaging by username.", risks: "Known for contact from strangers and adult content.", tips: [["Block Kik", "block kik"]] },
    { re: /\bbereal\b/, name: "BeReal", age: "13+", about: "One daily photo from both cameras, shared with friends.", risks: "Location sharing, photos of where they are.", tips: [] },
    { re: /\bthreads\b/, name: "Threads", age: "13+", about: "Instagram's text-post app.", risks: "Public feed and contact from strangers.", tips: [["Block Threads", "block threads"]] },
    { re: /\bpokemon go\b|\bpokémon go\b/, name: "Pokémon GO", age: "13+ (younger with a parent's account)", about: "Location game played walking around outside.", risks: "Shows and uses location, in-game purchases, attention away from traffic.", tips: [] },
    { re: /\bamong us\b/, name: "Among Us", age: "About 10+", about: "Online party game with chat.", risks: "Chat with strangers in public games.", tips: [] },
    { re: /\bduolingo\b/, name: "Duolingo", age: "All ages", about: "Language learning.", risks: "Very few; it can send many notifications.", tips: [] },
  ];

  function knowledge(s) {
    if (!/\b(need|needs|essential|essentials|require|requires|required|depend|depends|work|works|working|set ?up|safe to block|can i block)\b/.test(s)) return null;
    const k = KNOW.find((x) => x.re.test(s));
    if (!k) return null;
    return { kind: "know", k, doIt: !!k.setup && /\b(set ?up|make (it )?work|do it|the safe way)\b/.test(s) };
  }

  /**
   * Bigger patterns: "every 30 minutes", "on and off every 30 minutes", "from 9 AM to 9 PM", "for a week",
   * "for the next 2 months", "until December 31". rest = the sentence without them.
   */
  function pattern(s) {
    let rest = s, every = 0, onOff = false, win = null, to = "";
    const cut = (m) => { rest = rest.replace(m, " "); };
    let m = rest.match(/\b(on and off|off and on|then (off|block(ed)?|closed?)( again)?|(on|open)( it)? and (shut|close|block|turn)( it)?( off)?)\b/);
    if (m) { onOff = true; cut(m[0]); }
    m = rest.match(/\bevery (\d+) ?(minutes?|mins?|m|hours?|hrs?|h)\b/) || rest.match(/\bevery (half (an )?hour|hour|other hour)\b/) || rest.match(/\bhourly\b/);
    if (m) {
      every = m[0] === "hourly" ? 60 : /half/.test(m[1]) ? 30 : m[1] === "hour" ? 60 : m[1] === "other hour" ? 120 : Number(m[1]) * (/^h/.test(m[2]) ? 60 : 1);
      cut(m[0]);
    }
    m = rest.match(/\b(?:from|between) (\d{1,2}(?::\d{2})?(?: ?[ap]m)?|noon) (?:to|and|until|till|-) (\d{1,2}(?::\d{2})?(?: ?[ap]m)?|noon|midnight)\b/) ||
      rest.match(/(?:^| )(\d{1,2}(?::\d{2})?(?: ?[ap]m)?) (?:to|till|until|-) (\d{1,2}(?::\d{2})?(?: ?[ap]m)?|midnight)(?! ?(?:min|hour|hr|h\b|m\b|sec|s\b|day|week|month))/);
    // "after 9" with no end: ask until when.
    if (!m) { const af = rest.match(/\b(?:after|past) (\d{1,2}(?::\d{2})?(?: ?[ap]m)?)\b(?! ?(?:min|hour))/); if (af) return { every, onOff, win: null, to, rest, after: af[1] }; }
    if (m) {
      const t1 = timeOfDay(" at " + m[1] + " "), t2 = timeOfDay(" at " + m[2] + " ");
      if (t1 && t2) {
        let [h1, m1] = t1.at.split(":").map(Number), [h2, m2] = t2.at.split(":").map(Number);
        const h1o = h1;
        // "at night from 10 to 7": 10 PM to 7 AM.
        if (!t1.sure && (h1 < 7 || (/\b(night|nights|evening|tonight|bedtime|bed|sleep|asleep|lights out|school nights?)\b/.test(s) && h1 < 12))) h1 += 12;
        // "from 6 to 7" (no AM/PM on either): 6 PM to 7 PM, same half of the day; it used to read 6 PM to 7 AM (13 hours).
        if (!t1.sure && !t2.sure && h1 >= 12 && h1o < 12 && h2 > h1o && h2 < 12) h2 += 12;
        if (!t2.sure && (h2 < h1 || (h2 === h1 && m2 <= m1)) && h2 < 12 && !(h1 >= 18 && h2 <= 9)) h2 += 12; // "10 PM to 7" ends at 7 AM
        const f = (h, mm) => String(h).padStart(2, "0") + ":" + String(mm).padStart(2, "0");
        win = { at: f(h1, m1), until: f(Math.min(h2, 23), h2 > 23 ? 59 : m2) };
        cut(m[0]);
      }
    }
    const end = new Date(now);
    let from = "";
    const MON = "janfebmaraprmayjunjulaugsepoctnovdec";
    const monthIdx = (w) => MON.indexOf(String(w).slice(0, 3)) / 3;
    const dateOf = (mon, day) => { const d = new Date(now.getFullYear(), mon, day); if (d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d.setFullYear(d.getFullYear() + 1); return d; };
    const WD = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
    // "starting Monday", "from tomorrow", "beginning January 5": the first day.
    let mf = rest.match(/\b(?:starting|start(?:ing)? on|beginning|from|as of)\s+(?:on\s+)?(?:(tomorrow)|(?:this |next )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})(?:st|nd|rd|th)?)\b/);
    if (mf) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (mf[1]) d.setDate(d.getDate() + 1);
      else if (mf[2]) { const k = WD.indexOf(mf[2]); d.setDate(d.getDate() + (((k - d.getDay()) + 7) % 7 || 7)); }
      else { const x = dateOf(monthIdx(mf[3]), Number(mf[4])); d.setTime(x.getTime()); }
      from = ymd(d);
      cut(mf[0]);
    }
    // "until the end of January / the month / the week / the year", "through Jan 10", "till March 3"
    mf = rest.match(/\b(?:until|till|til|through|thru|to)\s+the end of (?:the |this )?(month|week|year|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/);
    if (mf) {
      let d;
      if (mf[1] === "month") d = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      else if (mf[1] === "week") { d = new Date(now.getFullYear(), now.getMonth(), now.getDate()); d.setDate(d.getDate() + (6 - d.getDay())); }
      else if (mf[1] === "year") d = new Date(now.getFullYear(), 11, 31);
      else { const mi = monthIdx(mf[1]); d = new Date(now.getFullYear() + (mi < now.getMonth() ? 1 : 0), mi + 1, 0); }
      to = ymd(d);
      cut(mf[0]);
    }
    // "next month" / "next week": that whole calendar month or week (it used to mean 30 days from today).
    mf = !to && !from && rest.match(/\b(?:all |during |for )?next (month|week)\b/);
    if (mf) {
      const a = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      let b;
      if (mf[1] === "month") { a.setMonth(a.getMonth() + 1, 1); b = new Date(a.getFullYear(), a.getMonth() + 1, 0); }
      else { a.setDate(a.getDate() + (7 - a.getDay())); b = new Date(a); b.setDate(b.getDate() + 6); }
      from = ymd(a); to = ymd(b);
      cut(mf[0]);
    }
    // "this afternoon / this evening / this morning" with repeats: today only, until the end of that part of the day.
    mf = rest.match(/\b(this (afternoon|evening|morning)|today)\b/);
    if (mf && (every || onOff)) {
      to = ymd(now); from = ymd(now);
      if (!win && mf[2]) win = { at: "", until: mf[2] === "afternoon" ? "18:00" : mf[2] === "evening" ? "21:00" : "12:00" };
      cut(mf[0]);
    }
    // "every night for a week" is a date range; "open it for 1 day" (nothing repeating) is a length of time.
    const repeats = every || onOff || win || /\b(every|each|daily|nightly|weekdays?|weekends?|mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays|next)\b|\bat \d/.test(rest);
    m = to ? null : (repeats && rest.match(/\bfor (?:the )?(?:next )?(a|an|one|\d+) (days?|weeks?|months?)\b/)) || rest.match(/\b(this|next|all) (week|month)\b/);
    if (m) {
      const n = /^\d+$/.test(m[1]) ? Number(m[1]) : 1, u = m[2][0];
      end.setDate(end.getDate() + (u === "d" ? n : u === "w" ? 7 * n : 30 * n) - 1);
      to = ymd(end);
      cut(m[0]);
    } else if ((m = rest.match(/\b(?:until|till|til|through|thru|to|-)\s+(?:the )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})(?:st|nd|rd|th)?\b/))) {
      const mon = "janfebmaraprmayjunjulaugsepoctnovdec".indexOf(m[1]) / 3;
      const d = new Date(now.getFullYear(), mon, Number(m[2]));
      if (d < now) d.setFullYear(d.getFullYear() + 1);
      to = ymd(d);
      cut(m[0]);
    }
    if (onOff && every) every *= 2;
    return { every, onOff, win, to, from, rest };
  }

  function toMin(hhmm) {
    const [h, m] = String(hhmm).split(":").map(Number);
    return h * 60 + m;
  }

  // Everyday words that happen to start an app's name ("what" -> WhatsApp): never taken as the app.
  const COMMON = new Set("what whats does mean means tell about show when then than with this that have some more time much many make made want need also just like only very good help nice face line chat note notes game games play mail book news word words call calls camera photo photos clock maps home safe safety settings school".split(" "));
  /** "tik tok" -> "tiktok", "snap" -> "snapchat", "insta" -> "instagram": names written apart or cut short. */
  function joinNames(s) {
    let out = " " + s + " ";
    for (const a of APP_LIST) {
      if (a.w.includes(" ") || a.w.length < 5) continue;
      for (let i = 2; i <= a.w.length - 2; i++) out = out.split(" " + a.w.slice(0, i) + " " + a.w.slice(i) + " ").join(" " + a.w + " ");
    }
    out = out.replace(/(?<= )([a-z]{4,})(?= )/g, (m, wd) => {
      if (KEYWORDS.includes(wd) || STOP.has(wd) || COMMON.has(wd) || APP_LIST.some((a) => a.w.split(" ").includes(wd))) return m;
      const hits = APP_LIST.filter((a) => a.w.split(" ")[0].startsWith(wd));
      return hits.length === 1 ? hits[0].w.split(" ")[0] : m;
    });
    return out.trim();
  }

  function understand(s) {
    s = joinNames(s);
    // Advice: "my son wants a messaging app, what should I choose? he's 15".
    const kind = ADVICE.find((k) => k.re.test(s));
    if (kind && /\b(want|wants|wanted|need|needs|looking for|recommend\w*|suggest\w*|which|what|best|good|choose|pick|should|options?|alternatives?|instead of|safe)\b/.test(s) && !/^\s*(block|allow|open|close|install|unblock|give|limit)\b/.test(s)) {
      const m = s.match(/\b(?:he'?s|she'?s|they'?re|hes|shes|is|aged?|age|turning|turned)\s*(\d{1,2})\b|\b(\d{1,2})\s*(?:years?|yrs?|y\.?o\.?|year old)\b/);
      return { kind: "advice", cat: kind, age: m ? Number(m[1] || m[2]) : null, raw: s.trim() };
    }
    if (/\b(remember|did i|what did i|what have i|have i ever|history|last time|told you|said before|earlier)\b/.test(s)) {
      const site = s.match(/\b((?:[a-z0-9-]+\.)+[a-z]{2,})\b/);
      const a = site ? null : /\b(playstore|store)\b/.test(s) ? { kind: "store", label: "the Play Store" } : findApp(s);
      const target = site ? { kind: "site", host: site[1], label: site[1] } : a ? (a.kind ? a : { kind: "app", pkg: a.p, label: a.l }) : (/\b(it|that)\b/.test(s) && last.target) || null;
      return { kind: "recall", target };
    }
    // Requests from the phone: "look at the last request", "say yes for 30 minutes", "what did he ask for?"
    const reqWords = /\b(requests?|approvals?|asked|asking|ask for|asks)\b/.test(s);
    const yes = /\b(say yes|yes|approve|accept|grant|ok it|okay it|allow (it|that|the request))\b/.test(s);
    const no = /\b(say no|deny|reject|decline|refuse|turn (it|that) down)\b/.test(s);
    if (reqWords || ((yes || no) && last.request)) {
      const reqs = Array.isArray(ctx.requests) ? ctx.requests : [];
      const app = findApp(s);
      const site = s.match(/\b((?:[a-z0-9-]+\.)+[a-z]{2,})\b/);
      // A waiting page named by its site's name alone ("the khanacademy request").
      const named = site || app ? null : reqs.slice().reverse().find((q) => q.kind === "site" && q.host && new RegExp("\\b" + q.host.split(".")[0].replace(/[^a-z0-9-]/g, "") + "\\b").test(s));
      let want = app ? { pkg: app.p } : site ? { host: site[1].replace(/^www\./, "") } : named ? { host: named.host } : /\bplaystore|store\b/.test(s) ? { kind: "store" } : /\b(that|this|it)\b/.test(s) && last.target ? (last.target.pkg ? { pkg: last.target.pkg } : last.target.host ? { host: last.target.host } : last.target.kind === "store" ? { kind: "store" } : null) : null;
      let list = reqs.filter((q) => !want || (want.pkg && q.pkg === want.pkg) || (want.host && q.host && (q.host === want.host || q.host.endsWith("." + want.host))) || (want.kind && q.kind === want.kind));
      if (!want && (yes || no) && last.request) list = reqs.filter((q) => q.key === last.request).concat(list);
      const req = (!want && (yes || no) && last.request ? list[0] : list[list.length - 1]) || null;
      if (yes || no) return { kind: "answerReq", req, yes: !no, dur: duration(s), want };
      if (reqWords && /\b(last|latest|newest|recent|pending|waiting|new|any|show|list|look|check|see|what)\b/.test(s)) return { kind: "reviewReq", req, all: list, want };
    }
    const kn = knowledge(s);
    if (kn) return kn;
    if (/^\s*(help|\?|what can you do|what (?:can|should|do) i (?:ask|say|tell)(?: you)?|what do you do|what are you able to do|commands|how does this work|how do i use (?:you|this|abe))\s*\??\s*$/.test(s)) return { kind: "help" };
    const pat = pattern(s);
    if (pat.after) return { kind: "askUntil", after: pat.after };
    // "lock it at night", "tonight", "in the morning" with no hour: ask what time.
    const vague = /\b(at night|tonight|this evening|in the evening|in the morning|this afternoon|in the afternoon|later)\b/.test(s) && !/\d/.test(s.replace(/\b(at night|tonight)\b/, ""));
    let dur = duration(pat.rest);
    let w = when(pat.rest);
    if (vague && !w.at && !pat.win) w = { found: true, needTime: true, days: w.days || [] };
    if (pat.every || pat.to || pat.from || pat.win) {
      // "on and off every 30 minutes": open 30 minutes, closed 30 minutes, over and over.
      if (pat.onOff && pat.every && !dur.found) dur = { found: true, secs: (pat.every / 2) * 60, forever: false };
      let at = pat.win ? pat.win.at : w.at;
      if (!at && pat.every) { const n = new Date(now.getTime() + 60000); at = String(n.getHours()).padStart(2, "0") + ":" + String(n.getMinutes()).padStart(2, "0"); }
      if (!at && w.unsureTime) return { kind: "openStore", target: { kind: "store" }, dur, w: { found: true, unsureTime: w.unsureTime } };
      // "from 3 to 6 PM": how long each time (past midnight too: "from 10 PM to 7 AM").
      const winSecs = pat.win ? (((toMin(pat.win.until) - toMin(pat.win.at)) + 1440) % 1440 || 1440) * 60 : 0;
      if (!at) w = { found: true, needTime: true, days: w.days || [] };
      else if (pat.every || pat.to || pat.from || w.recurring) w = { found: true, at, days: w.days && w.days.length ? w.days : [0, 1, 2, 3, 4, 5, 6], recurring: true, every: pat.every, until: pat.every ? (pat.win ? pat.win.until : "23:59") : "", from: pat.from || ymd(now), to: pat.to, windowSecs: pat.every ? 0 : winSecs };
      else {
        // One time ("tomorrow from 3 to 5"), or every day when no day is named ("from 10 PM to 7 AM").
        let once = when(pat.rest + " at " + at);
        // "on Saturday from 2 to 4": the day named before the hours (it used to become every day).
        if (!(once.days && once.days.length) && w.days && w.days.length) once = { ...w, found: true, needTime: false, at };
        w = /\b(today|tonight|tomorrow)\b/.test(pat.rest) || (once.days && once.days.length && !once.recurring) ? { ...once, windowSecs: winSecs } : { found: true, at, days: [0, 1, 2, 3, 4, 5, 6], recurring: true, windowSecs: winSecs };
      }
    }
    const pron = /\b(it|that|this|them)\b/.test(s);
    let target = null;
    const site = s.match(/\b((?:[a-z0-9-]+\.)+[a-z]{2,})\b/);
    if (site && !/^\d/.test(site[1])) target = { kind: "site", host: site[1].replace(/^www\./, ""), label: site[1].replace(/^www\./, "") };
    else if (/\bplaystore\b/.test(s) || /\b(the )?store\b/.test(s) || (/\bplay\b/.test(s) && (OPEN.test(s) || CLOSE.test(s)) && !/\bplay (with|games?|music|outside)\b/.test(s))) target = { kind: "store", label: "the Play Store" };
    else {
      const a = findApp(s);
      if (a) target = { kind: "app", pkg: a.p, label: a.l };
      // Several apps at once: "block TikTok, Instagram and Snapchat".
      const all = APP_LIST.filter((x) => (" " + s + " ").includes(" " + x.w + " ") || (x.w.split(" ")[0].length >= 4 && !KEYWORDS.includes(x.w.split(" ")[0]) && !STOP.has(x.w.split(" ")[0]) && s.includes(" " + x.w.split(" ")[0] + " ")));
      const uniq = [...new Map(all.map((x) => [x.p, x])).values()];
      if (uniq.length > 1) target = { kind: "app", pkg: uniq[0].p, label: uniq.map((x) => x.l).join(", ").replace(/, ([^,]*)$/, " and $1"), multi: uniq.map((x) => ({ kind: "app", pkg: x.p, label: x.l })) };
    }
    if (!target && pron && last.target) target = last.target;
    // About an app: "is Discord safe?", "what's the age for TikTok?", "tell me about Roblox".
    let fact = FACTS.find((f) => f.re.test(s));
    // A misspelled app name ("discrd", "instagarm").
    if (!fact) for (const wd of s.split(" ").filter((x) => x.length >= 4 && !KEYWORDS.includes(x) && !STOP.has(x))) {
      fact = FACTS.find((f) => { const n = f.name.toLowerCase().replace(/[^a-z]/g, ""); return typos(wd, n) <= (n.length >= 7 ? 2 : 1); });
      if (fact) break;
    }
    if (fact && /\b(safe|ok|okay|appropriate|good for|dangerous|risky|risks?|danger|tell me about|age|rating|old enough|should i (allow|let)|what is|whats|about)\b/.test(s) && !/\b(blocked|allowed|open|closed)\s*\??\s*$/.test(s)) return { kind: "appInfo", fact, target };
    // An app that isn't in Abe's notes: look it up on the internet (Wikipedia), "is Zepeto safe?".
    const ask = !fact && s.trim().replace(/\s*\?+$/, "").match(/^(?:is|are)\s+(.+?)\s+(?:safe|ok|okay|appropriate|good for (?:kids|children|a \d+ year old)|dangerous)\b|^tell me about\s+(?:the\s+)?(.+?)$/);
    if (ask && !/\b(blocked|allowed|open|closed|on|off|filter|internet|store|playstore|bedtime)\b/.test(ask[1] || ask[2] || "")) return { kind: "lookup", name: (target && target.label) || (ask[1] || ask[2]).trim() };
    // Time a day: "give YouTube 1 hour a day", "limit TikTok to 30 minutes a day", "screen time 3 hours a day".
    if (/\b(a|per|each) day\b|\bdaily\b|\blimit\b|\bno limit\b/.test(s) && !w.at) {
      const none = /\b(no|remove|take away|without)( the)? (daily )?limit\b|\bunlimited\b/.test(s);
      if (target && target.kind === "app") return { kind: "appLimit", target, dur, none };
      if (!target && /\b(screen ?time|phone|total|altogether|in total|all apps)\b/.test(s)) return { kind: "dailyLimit", dur, none };
    }
    // Bedtime: "bedtime from 9 PM to 7 AM on school nights", "no bedtime".
    if (/\bbed ?time\b|\bbed\b|\bsleep time\b/.test(s)) {
      if (/\b(no|remove|cancel|turn off|stop)\b.*\bbed ?time\b|\bbed ?time off\b/.test(s)) return { kind: "bedtime", off: true };
      // "school nights" = the nights before a school day (Sunday to Thursday); "weekend nights" = Friday and Saturday.
      const bdays = /\bschool ?nights?\b/.test(s) ? [0, 1, 2, 3, 4] : /\bweekend nights?\b/.test(s) ? [5, 6] : (when(pat.rest).days || []);
      return { kind: "bedtime", w, win: pat.win, days: bdays };
    }
    // The AI inside chat apps (Meta AI in WhatsApp, Gemini in Google Messages): one switch. "Turn off Meta AI" closes it, "turn off Close Gemini and Meta AI" opens it.
    if (/\bmeta ?ai\b|\bai (?:in|inside|from) (?:the |his |her |their |my |all )?(?:chat|messaging) apps?\b|\bgemini (?:in|inside|from|on) (?:the )?(?:google )?(?:messages|messaging|texts?|texting)\b/.test(s) && !/^(?:does|do|did|is|are|what|why|how|when|which|who)\b/.test(s)) {
      const named = /\bclose gemini and meta ai\b/.test(s), stop = /\b(?:turn off|switch off|disable|block|close|stop|remove|hide|no|dont|do not|never|cant|cannot|without|get rid)\b/, go = /\b(?:allow|unblock|open|turn on|switch on|enable|let|show|back on)\b/;
      if (named) return { kind: "waParts", patch: { blockChatAi: !/\b(?:turn off|switch off|disable|stop)\b/.test(s) } };
      if (stop.test(s) || go.test(s)) return { kind: "waParts", patch: { blockChatAi: stop.test(s) } };
    }
    // WhatsApp's own parts: Status, Channels, pictures/videos/voice notes. Chats and calls keep working.
    if (/\bwhats ?app\b/.test(s) && /\b(text only|texting only|just (?:chats?|texts?)|only (?:chats?|texts?)|status|statuses|stories|channels?|pictures|photos|videos|media|voice (?:notes|messages))\b/.test(s) && !/\b(is|are)\b.*\?\s*$/.test(s)) {
      // "Don't let him send pictures" closes them: a "let" or "allow" with a no in front of it is a no.
      const no = /\b(?:dont|do not|does not|not|never|cant|cannot|shouldnt|stop|without)\b(?:\s+\w+){0,3}?\s+(?:let(?:ting)?|allow(?:ing|ed)?|open)\b/.test(s);
      const off = !no && /\b(allow|unblock|open|turn on|back on|let)\b/.test(s) && !/\btext only|only\b/.test(s);
      const patch = {};
      if (/\b(text only|texting only|just|only)\b/.test(s)) { patch.blockWaStatus = true; patch.blockWaChannels = true; if (/\b(pictures|photos|videos|media|voice)\b/.test(s)) patch.waTextOnly = true; }
      if (/\b(status|statuses|stories)\b/.test(s)) patch.blockWaStatus = !off;
      if (/\bchannels?\b/.test(s)) patch.blockWaChannels = !off;
      if (/\b(pictures|photos|videos|media|voice (?:notes|messages))\b/.test(s) && !/\b(text only|just|only)\b/.test(s)) patch.waTextOnly = !off;
      return { kind: "waParts", patch };
    }
    // Photos inside Google Maps and Waze. Hiding them is his to do; showing them again is the parent's own switch.
    if (/\b(?:maps?|waze)\b/.test(s) && /\b(?:pictures?|pics?|photos?|images?|street ?view)\b/.test(s) && !/^(?:does|do|did|is|are|what|why|how|when|which)\b/.test(s)) {
      const no = /\b(?:dont|do not|doesnt|not|never|cant|cannot|shouldnt|stop|without|no|hide|block|remove|take|get rid|turn off|close|disable)\b/.test(s);
      const waze = /\bwaze\b/.test(s), maps = /\bmaps?\b/.test(s) && !(waze && /\bwaze maps?\b/.test(s));
      return { kind: "mapPictures", hide: no || !/\b(?:show|allow|unblock|open|turn on|back on|let|bring back|give back)\b/.test(s), maps, waze };
    }
    // YouTube's mode and SafeSearch (stricter only).
    if (/\byoutube\b/.test(s) && /\b(restricted|channels|approved channels|only channels|normal|open|auto)\b/.test(s) && !w.at) {
      const mode = /\bchannels\b/.test(s) ? "channels" : /\brestricted\b/.test(s) ? "restricted" : /\bauto\b/.test(s) ? "auto" : "open";
      // "open YouTube for 20 minutes" opens the app for a while; only "YouTube mode open/normal" changes the mode.
      if (!(mode === "open" && !/\bmode\b|\bnormal\b|\bunrestricted\b/.test(s)))
      return { kind: "youtubeMode", mode };
    }
    if (/\bsafe ?search\b/.test(s) && /\b(on|off|enable|disable|remove|stop|turn|force)\b/.test(s) && !/\b(what|mean|explain)\b/.test(s)) return /\b(off|disable|remove|stop)\b/.test(s) ? { kind: "refuseFilter" } : { kind: "safeSearch" };
    // A question about how things are now: "is WhatsApp blocked?", "is the Play Store open?", "is reddit.com allowed?"
    const topic = /\b(internet|wifi|data|online)\b/.test(s) ? "internet" : /\brestrictions?\b/.test(s) ? "restrictions" : /\b(filter|filtering)\b/.test(s) && !target ? "filter" : "";
    if (/^\s*(is|are|can|does|do|has|have|whats|what is|whats the status of|status of|check)\b/.test(s) && (target || topic) && !/\b(mean|means)\b/.test(s)) return { kind: "status", target, topic };
    if (/^\s*(what|whats|what is|what are|what does|what do|explain|meaning of|where is|where are|where do i|where can i|how do i|how can i|how to)\b/.test(s) && !/\b(phone|him|her|them|he|she|they|planned|scheduled|plans?|doing)\b/.test(s)) return { kind: "explain" };
    if (/\b(wipe|erase|factory|reset the phone|release|uninstall|reboot|restart)\b/.test(s)) return { kind: "refuse" };

    const listing = /\b(whats|what is|what are|show|list|see)\b.*\b(planned|scheduled|plans?|schedules?)\b|^\s*(plans?|schedules?)\s*$/.test(s);
    if (listing && !/\b(cancel|delete|remove)\b/.test(s)) return { kind: "listPlans" };
    if (/\b(cancel|delete|remove|stop|clear)\b/.test(s) && (/\b(plans?|schedules?|planned|scheduled|every|repeating)\b/.test(s) || (w.found && w.days && w.days.length))) return { kind: "cancelPlans", target, w, all: /\b(all|every)( the)? (plans?|schedules?)\b|\beverything planned\b/.test(s) };

    if (/\block\b/.test(s) && !/\bunlock\b/.test(s) && (!target || /\b(phone|screen|device)\b/.test(s))) return { kind: "lock", dur, w };
    if (/\bunlock\b/.test(s) && (/\b(phone|screen|device)\b/.test(s) || (!target && /^\s*(?:please\s+)?unlock(?:\s+(?:it|him|her|them|everything|now|please))*\s*[.!]*\s*$/.test(s)))) return { kind: "unlock", w };
    if (!target && (/\b(extra|more|bonus|add|additional)\b.*\b(time|minutes?|hours?|screen ?time)\b/.test(s) || /\bgive\b.*\d+\s*(minutes?|mins?|hours?)\b/.test(s))) return { kind: "addTime", dur, w };
    // Pictures and videos on a site: each can be allowed, filtered (checked on the phone) or blocked.
    // "block the pictures but filter the videos", "filter images and videos on it". The last word about each wins.
    if (/\b(pictures?|photos?|images?|pics?|videos?|vids?)\b/.test(s) && !/\b(download|save)\b/.test(s)) {
      const media = { pictures: "", videos: "" };
      for (const cl of s.split(/\b(?:but|and|then|while|,)\b/)) {
        const v = /\b(block|blocked|hide|hidden|no|without|remove|stop)\b/.test(cl) ? "block" : /\b(filter|filtered|check|checked|scan|clean|safe)\b/.test(cl) ? "filter" : /\b(allow|allowed|keep|show|let|leave|with|unblock|on)\b/.test(cl) ? "allow" : "";
        const pics = /\b(pictures?|photos?|images?|pics?)\b/.test(cl), vids = /\b(videos?|vids?)\b/.test(cl);
        // "and filter the videos": a verb alone in its part applies to what that part names.
        if (v && pics) media.pictures = v;
        if (v && vids) media.videos = v;
        if (!pics && !vids && v && (media.pictures || media.videos) === "") { /* no media named here */ }
      }
      // "block and filter" the same thing in one part: the stricter wins.
      if (media.pictures || media.videos) {
        const site = target && target.kind === "site" ? target : last.target && last.target.kind === "site" ? last.target : null;
        return { kind: "siteMedia", site, media };
      }
    }
    // Download a YouTube video ("download that video for him").
    if (/\b(download|save)\b/.test(s) && /\b(video|it|that|this|song|clip)\b|youtu/.test(s)) {
      const link = (s.match(/(?:https?:\/\/)?(?:www\.|m\.)?(?:youtube\.com\/\S+|youtu\.be\/\S+)/) || [])[0];
      const fromLast = last.video || (last.target && last.target.url && /youtu/.test(last.target.url) ? last.target.url : "");
      return { kind: "download", url: link ? (link.startsWith("http") ? link : "https://" + link) : fromLast };
    }
    // One app's internet: "no internet for YouTube", "block WhatsApp's internet every night".
    if (target && target.kind === "app" && /\b(internet|wifi|data|online|network)\b/.test(s)) {
      const on = /\b(back on|turn on|on again|restore|enable|give back|allow)\b/.test(s) && !/\b(off|no|block|cut)\b/.test(s);
      return { kind: "appNet", target, on, dur, w };
    }
    if (/\b(internet|wifi|data|online)\b/.test(s) && !/\b(?:faster|quicker|lighter|speed)\b/.test(s)) {
      const on = /\b(back on|turn on|on again|restore|enable|give back)\b|\binternet on\b/.test(s) && !/\boff\b/.test(s);
      return { kind: "internet", on, dur, w };
    }
    // The filter and "all restrictions" can be made stricter or put back on, never turned off or paused (the parent's rule).
    if (/\brestrictions?\b|\beverything\b/.test(s) && /\b(off|on|pause|resume|back|disable|enable|lift|remove)\b/.test(s)) {
      const on = /\b(back on|turn on|on again|resume|enable|restore)\b/.test(s) && !/\boff\b/.test(s);
      return on ? { kind: "restrictions", on, dur, w } : { kind: "refuseFilter" };
    }
    if (/\b(filter|filtering|vpn)\b/.test(s)) {
      const lvl = (s.match(/\b(strict|stricter|moderate|custom)\b/) || [])[1];
      if (lvl && !/\b(off|pause|disable)\b/.test(s)) return { kind: "filterLevel", level: lvl === "stricter" ? "strict" : lvl, dur, w };
      const on = /\b(back on|turn on|resume|enable|restore)\b/.test(s) && !/\b(off|pause)\b/.test(s);
      return on ? { kind: "filter", on, dur, w } : { kind: "refuseFilter" };
    }
    if (/\b(black and white|grayscale|greyscale|gray screen|grey screen|no colou?rs?)\b/.test(s)) {
      const off = /\b(off|stop|colou?r back|normal)\b/.test(s) && !/\bno colou?rs?\b/.test(s);
      return { kind: "grayscale", on: !off, dur, w };
    }
    if (/^\s*where\b|\bwhere(?:'s| is| are| was|s)\s+(?:he|she|they|the phone|his phone|her phone|my (?:son|daughter|kid))\b|\b(?:locate|location)\b|find (the |my |his |her )?phone|find (him|her|them)\b/.test(s)) return { kind: "command", cmd: "locate", say: "Asked the phone where it is. The place shows on the dashboard in a minute." };
    if (/\bscreenshot\b|\bwhat (is|s) (he|she|they) doing\b/.test(s)) return { kind: "command", cmd: "screenshot", say: "Asked the phone for a screenshot. It shows on the dashboard in a minute." };
    if (/\b(check in|checkin|sync|refresh)\b/.test(s)) return { kind: "command", cmd: "sync", say: "Asked the phone to check in now." };

    if (target) {
      const verbs = pat.rest.replace(/\buntil (i|you|we) (close|turn|say|stop)\w*( it| them)?( off)?\b|\buntil (it is |its )?closed\b/g, " ");
      const closing = CLOSE.test(verbs) && !/\bunblock(ed)?\b/.test(verbs);
      const opening = OPEN.test(s) || (!closing && target.kind === "store" && (dur.found || w.found));
      // A time but no "block" or "allow" ("tiktok every weekday 3 to 6"): ask which, keeping the time.
      if (!closing && !opening && (dur.found || w.found)) return { kind: "blockOrAllow", target };
      if (closing) return { kind: target.kind === "store" ? "closeStore" : target.kind === "site" ? "blockSite" : "blockApp", target, w, dur, broken: /\b(looks? broken|broken|break)\b/.test(s), soft: /\b(not allowed screen|sorry|ask a parent|pop ?up)\b/.test(s) };
      if (opening) return { kind: target.kind === "store" ? "openStore" : target.kind === "site" ? "allowSite" : "allowApp", target, dur, w };
      return { kind: "whatToDo", target };
    }
    return { kind: "unknown" };
  }

  /** How long each planned time lasts: "for 2 hours", or "from 3 to 6 PM". */
  function winOf(r) {
    if (r.dur && r.dur.found && !r.dur.forever && r.dur.secs) return r.dur.secs;
    return (r.w && r.w.windowSecs) || 0;
  }

  function reqLabel(q) {
    const ago = q.at ? " (" + new Date(q.at).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }) + ")" : "";
    const asked = q.minutes > 0 ? ", asked for " + fmtDur(q.minutes * 60) : "";
    if (q.kind === "site") return "the website " + (q.host || q.url) + asked + ago;
    if (q.kind === "store") return "the Play Store" + (q.label ? " (to update " + q.label + ")" : "") + asked + ago;
    if (q.kind === "time") return "more screen time" + asked + ago;
    return (q.label || q.pkg || "an app") + asked + ago;
  }

  function askTime(text, w) {
    const t = w.unsureTime;
    const opts = [];
    for (const ap of ["am", "pm"]) opts.push({ label: t.hour + (t.src.includes(":") ? t.src.replace(/^.*?(\d{1,2}:\d{2}).*$/, ":$1").replace(/^:\d{1,2}/, "") : ":00") + " " + ap.toUpperCase(), text: text.replace(t.src, t.src + " " + ap) });
    return { say: "", ask: { question: "In the morning or the afternoon?", options: opts }, actions: [] };
  }
  function askDuration(text, what) {
    const opts = [[15 * 60, "15 minutes"], [30 * 60, "30 minutes"], [3600, "1 hour"], [2 * 3600, "2 hours"]].map(([, l]) => ({ label: l, text: text.trim() + " for " + l }));
    if (what !== "time" && what !== "internet" && what !== "block") opts.push({ label: "Until I close it", text: text.trim() + " until I close it" });
    return { say: "Pick one, or type any length, like “36 minutes” or “1 day and 32 minutes”.", ask: { question: what === "time" ? "How much extra time?" : "For how long?", options: opts }, actions: [] };
  }
  function planOf(type, w, extra, label) {
    const plan = { id: Math.random().toString(36).slice(2, 10), on: true, at: w.at, type, label, ...extra };
    if (w.date) plan.date = w.date; else plan.days = w.days.slice().sort((a, b) => a - b);
    if (w.every) { plan.every = w.every; plan.until = w.until || "23:59"; }
    if (w.from) plan.from = w.from;
    if (w.to) plan.to = w.to;
    return plan;
  }

  function act(r, text) {
    // Several apps at once: the same for each one.
    if (r.target && r.target.multi && ["blockApp", "allowApp", "appNet", "appLimit"].includes(r.kind)) {
      const outs = r.target.multi.map((t) => act({ ...r, target: t }, text));
      const asked = outs.find((o) => o && o.ask);
      if (asked) return asked;
      // The same question for each app ("At what time?"): ask it once.
      if (outs.every((o) => !o.actions || !o.actions.length) && new Set(outs.map((o) => o.say)).size === 1) return outs[0];
      return { say: outs.map((o) => o.say).filter(Boolean).join("\n"), actions: outs.flatMap((o) => o.actions || []), last: { target: r.target } };
    }
    const w = r.w || { found: false };
    const timed = r.kind !== "cancelPlans" && r.kind !== "listPlans";
    if (timed && w.found && w.unsureTime) return askTime(text, w);
    if (timed && w.found && w.needTime) return { say: "At what time? For example: “" + text.trim() + " at 2 PM”.", actions: [] };
    const planned = w.found && w.at;
    switch (r.kind) {
      case "recall": {
        const hist = Array.isArray(ctx.history) ? ctx.history : [];
        const day = (t) => new Date(t).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
        const words = r.target ? [String(r.target.label || "").toLowerCase().replace(/^the /, ""), String(r.target.host || "").toLowerCase(), r.target.kind === "store" ? "play store" : ""].filter((x) => x && x.length >= 3) : [];
        const hits = hist.filter((x) => x.me && (!words.length || words.some((w) => String(x.text).toLowerCase().replace(/playstore/g, "play store").includes(w)))).slice(-6);
        const now = r.target && typeof ctx.status === "function" ? ctx.status({ kind: r.target.kind, pkg: r.target.pkg, host: r.target.host, label: r.target.label }) : null;
        if (!hits.length) return { say: (r.target ? "You haven’t asked me about " + r.target.label + " before." : "There’s nothing in my memory for this phone yet.") + (now ? "\nRight now: " + now : ""), actions: [], last: r.target ? { target: r.target } : undefined };
        return { say: (r.target ? "What you asked about " + r.target.label + ":\n" : "What you asked recently:\n") + hits.map((x) => "• " + day(x.at) + ": “" + x.text + "”").join("\n") + (now ? "\nRight now: " + now : ""), actions: [], last: r.target ? { target: r.target } : undefined };
      }
      case "pageCheck": {
        const reqs = (Array.isArray(ctx.requests) ? ctx.requests : []).filter((q) => q.kind === "site" && q.url);
        let url = r.url, req = null;
        if (!url && r.host) {
          const h = r.host.replace(/^www\./, "");
          req = reqs.slice().reverse().find((q) => q.host === h || (q.host || "").endsWith("." + h)) || null;
          url = req ? req.url : "https://" + r.path;
        }
        if (!url && last.target && last.target.kind === "site" && (last.target.url || last.target.host)) url = last.target.url || "https://" + last.target.host + "/";
        if (!url) { req = reqs[reqs.length - 1] || null; url = req ? req.url : ""; }
        if (!req && url) req = reqs.find((q) => q.url === url) || null;
        if (!url) return { say: "No page is waiting from this phone. Send me its address, like “check khanacademy.org”.", actions: [] };
        let host = url; try { host = new URL(url).hostname.replace(/^www\./, ""); } catch (e) { /* as written */ }
        return { say: "Reading " + host + "…", pageCheck: { url, approve: !!r.approve, req }, actions: [], why: "you asked about a page" + (req ? " (the one the phone asked for)" : "") + ", so I'm reading it the way a person would",
          last: { ...(req ? { request: req.key } : {}), target: { kind: "site", url, host, label: host } } };
      }
      case "allowPage": {
        const reqs = (Array.isArray(ctx.requests) ? ctx.requests : []).filter((q) => q.kind === "site");
        let host = r.url; try { host = new URL(/^https?:/.test(r.url) ? r.url : "https://" + r.url).hostname.replace(/^www\./, ""); } catch (e) { /* as written */ }
        const req = reqs.find((q) => q.url === r.url) || reqs.slice().reverse().find((q) => q.host === host) || null;
        return { say: r.whole ? "Allowed all of " + host + "." : "Allowed just that page. (Chrome only sees the site's name, so in Chrome it opens in our Browser only.)", actions: [{ type: "allowPage", url: r.url, host, whole: !!r.whole, req }], last: { target: { kind: "site", url: r.url, host, label: host } } };
      }
      case "abeApproved": {
        const list = Array.isArray(ctx.abeApproved) ? ctx.abeApproved : [];
        if (!list.length) return { say: "I haven’t approved any pages by myself on this phone this week." + (ctx.config && ctx.config.abeAutoApprove ? "" : " (“Abe approves safe pages by himself” is off, under Safe browsing.)"), actions: [] };
        return { say: "Pages I approved by myself this week:\n" + list.slice(-8).reverse().map((a) => "• " + (a.whole ? "all of " + a.host : a.title || a.url) + ": " + (a.why || a.kind)).join("\n") + "\nEach has Undo under Requests.", actions: [] };
      }
      case "reviewReq": {
        const reqs = Array.isArray(ctx.requests) ? ctx.requests : [];
        if (!reqs.length) return { say: "No requests are waiting from this phone.", actions: [] };
        if (!r.req) return { say: "No request like that. Waiting now:\n" + reqs.slice(-6).map((q) => "• " + reqLabel(q)).join("\n"), actions: [] };
        const q = r.req;
        const now2 = typeof ctx.status === "function" ? ctx.status(q.host ? { kind: "site", host: q.host } : q.pkg ? { kind: "app", pkg: q.pkg, label: q.label } : { kind: q.kind === "store" ? "store" : "" }) : null;
        const more = reqs.length > 1 ? "\n(" + (reqs.length - 1) + " more waiting.)" : "";
        return {
          say: "Latest: " + reqLabel(q) + (q.note ? "\nTheir message: “" + q.note + "”" : "") + (q.abe && q.abe.w ? "\nI read the page: " + (q.abe.v === "safe" ? "it looks fine. " : q.abe.v === "unsafe" ? "not OK. " : "not sure. ") + q.abe.w : "") + (now2 ? "\nRight now: " + now2 : "") + more,
          ask: { question: "Your answer?", options: [{ label: "Yes for 30 minutes", text: "say yes for 30 minutes" }, { label: "Yes for 1 hour", text: "say yes for 1 hour" }, ...(q.kind === "time" ? [] : [{ label: "Yes, always", text: "say yes always" }]), { label: "No", text: "say no" }] },
          actions: [], last: { request: q.key, target: q.pkg ? { kind: "app", pkg: q.pkg, label: q.label } : q.host ? { kind: "site", host: q.host, label: q.host } : last.target },
        };
      }
      case "answerReq": {
        const q = r.req;
        if (!q) return { say: (Array.isArray(ctx.requests) && ctx.requests.length) ? "I didn’t find a request like that. Say “show the requests” to see what’s waiting." : "No requests are waiting from this phone.", actions: [] };
        if (!r.yes) return { say: "Said no to " + reqLabel(q) + ".", actions: [{ type: "answerRequest", req: q, answer: "no", secs: 0 }] };
        if (!["app", "site", "store", "time"].includes(q.kind)) return { say: "That kind of request (" + reqLabel(q) + ") is answered on its card under Requests.", actions: [] };
        const secs = r.dur.found && !r.dur.forever ? r.dur.secs : q.kind === "time" || q.kind === "store" ? (q.minutes || 30) * 60 : 0;
        if (q.kind === "time" && !secs) return askDuration("say yes", "time");
        const how = secs ? " for " + fmtDur(secs) + (q.kind === "app" ? ". After that it’s blocked again by itself" : q.kind === "site" ? ". After that it closes again by itself" : "") : " for good";
        // "it"/"that video" in the next step means this request's site.
        const reqTarget = q.kind === "site" && q.url ? { kind: "site", url: q.url, label: q.label || q.host || q.url } : q.kind === "app" ? { kind: "app", pkg: q.pkg, label: q.label || q.pkg } : null;
        return { say: "Said yes to " + reqLabel(q) + how + ".", actions: [{ type: "answerRequest", req: q, answer: "yes", secs }], last: { request: q.key, ...(reqTarget ? { target: reqTarget } : {}), ...(q.url && /youtu/.test(q.url) ? { video: q.url } : {}) } };
      }
      case "siteMedia": {
        const word = { allow: "shown", filter: "filtered (checked on the phone first)", block: "blocked" };
        const parts = [];
        if (r.media.pictures) parts.push("pictures " + word[r.media.pictures]);
        if (r.media.videos) parts.push("videos " + word[r.media.videos]);
        if (!r.site) return { say: "", ask: { question: "On which website? Paste its address, for example “" + text.trim() + " on example.com”.", options: [] }, actions: [] };
        return { say: r.site.label + ": " + parts.join(", ") + ".", actions: [{ type: "siteMedia", url: r.site.url, label: r.site.label, pictures: r.media.pictures, videos: r.media.videos }], last: { target: r.site } };
      }
      case "download":
        if (!r.url) return { say: "Which video? Paste its YouTube link, for example “download youtube.com/watch?v=…”.", actions: [] };
        return { say: "Downloading the video on the phone. It shows up in its Downloads.", actions: [{ type: "command", cmd: "download", args: { url: r.url } }] };
      case "lookup":
        return { say: "", lookup: r.name, webQuery: "is " + r.name + " safe for kids", actions: [] };
      case "mapPictures": {
        const names = [r.maps && "Google Maps", r.waze && "Waze"].filter(Boolean).join(" and ");
        if (!r.hide) return { say: "I don’t loosen the filter. You can show the pictures in " + names + " again under Websites, Pictures.", ask: { question: "Open it?", options: [{ label: "Open Pictures", go: { g: "browser", s: "pictures", t: "Pictures in Maps and Waze" } }], optional: true }, actions: [], guarded: true };
        return { say: "Hid the pictures in " + names + ". The map and the directions keep working.", actions: [{ type: "config", patch: { ...(r.maps ? { mapsNoPictures: true } : {}), ...(r.waze ? { wazeNoPictures: true } : {}) } }] };
      }
      case "waParts": {
        const p = r.patch, parts = [];
        if ("blockChatAi" in p) return { say: "Gemini in Google Messages and Meta AI in WhatsApp are " + (p.blockChatAi ? "closed" : "allowed") + ". Chats with people keep working.", actions: [{ type: "config", patch: p }] };
        if ("blockWaStatus" in p) parts.push("Status " + (p.blockWaStatus ? "closed" : "open"));
        if ("blockWaChannels" in p) parts.push("Channels " + (p.blockWaChannels ? "closed" : "open"));
        if ("waTextOnly" in p) parts.push("pictures, videos and voice notes " + (p.waTextOnly ? "blocked" : "allowed"));
        return { say: "WhatsApp: " + parts.join(", ") + ". Chats and calls keep working.", actions: [{ type: "config", patch: p }] };
      }
      case "advice": {
        const k = r.cat;
        if (r.age == null) return { say: "", ask: { question: "How old is he or she? The right " + k.label + " depends on age.", options: [["Under 10", 8], ["10 to 12", 11], ["13 to 15", 14], ["16 or older", 16]].map(([l, a]) => ({ label: l, text: r.raw + " age " + a })) }, actions: [] };
        const tier = k.tiers.find((t) => r.age <= t.upTo) || k.tiers[k.tiers.length - 1];
        const lines = ["For a " + r.age + "-year-old, the " + k.label + " I’d pick:"];
        tier.pick.forEach(([name, why], i) => lines.push((i + 1) + ". " + name + ": " + why));
        if (tier.avoid) lines.push("Better to skip: " + tier.avoid);
        if (tier.tip) lines.push(tier.tip);
        const opts = tier.pick.filter((p) => p[2]).map(([name, , cmd]) => ({ label: cmd.startsWith("install") ? "Install " + name : name, text: cmd }));
        return { say: lines.join("\n"), ask: opts.length ? { question: "Want me to set one up?", options: opts, optional: true } : null, actions: [] };
      }
      case "appInfo": {
        const f = r.fact;
        const opts = f.tips.map(([l, t]) => ({ label: l, text: t }));
        const minAge = parseInt(String(f.age), 10), kid = Number(ctx.__askAge) || 0;
        const ageLine = kid && minAge ? (kid < minAge ? "\nAt " + kid + ", he’s under " + f.name + "’s own minimum age (" + minAge + "). Most parents wait." : "\nAt " + kid + ", he’s old enough by " + f.name + "’s own rules; the risks below still apply.") : "";
        return { say: f.name + ". Minimum age: " + f.age + "." + ageLine + "\n" + f.about + "\nRisks: " + f.risks + (f.extra ? "\n" + f.extra : ""), ask: opts.length ? { question: "Do something about it?", options: opts, optional: true } : null, actions: [], last: r.target ? { target: r.target } : undefined };
      }
      case "appLimit": {
        const mins = r.none ? 0 : r.dur.found && !r.dur.forever ? Math.round(r.dur.secs / 60) : -1;
        if (mins < 0) return { say: "", ask: { question: "How much a day for " + r.target.label + "?", options: [15, 30, 60, 120].map((m) => ({ label: fmtDur(m * 60), text: "give " + r.target.label + " " + m + " minutes a day" })) }, actions: [] };
        return { say: mins ? r.target.label + ": " + fmtDur(mins * 60) + " a day. When it’s used up the app closes until tomorrow." : r.target.label + " has no daily limit now.", actions: [{ type: "appLimit", pkg: r.target.pkg, minutes: mins }], last: { target: r.target } };
      }
      case "dailyLimit": {
        const mins = r.none ? 0 : r.dur.found && !r.dur.forever ? Math.round(r.dur.secs / 60) : -1;
        if (mins < 0) return askDuration("screen time a day", "time");
        return { say: mins ? "Screen time: " + fmtDur(mins * 60) + " a day." : "No daily screen-time limit now.", actions: [{ type: "dailyLimit", minutes: mins }] };
      }
      case "bedtime": {
        if (r.off) return { say: "Bedtime is off.", actions: [{ type: "bedtime", schedule: null }] };
        if (!r.win) return { say: "From when to when? For example “bedtime from 9 PM to 7 AM on school nights”.", actions: [] };
        const days = r.days && r.days.length ? r.days.slice().sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5, 6];
        const label = "Bedtime " + fmtTime(r.win.at) + " to " + fmtTime(r.win.until) + ", " + fmtWhen({ days, at: r.win.at }).replace(/ at .*$/, "");
        return { say: label + ". The phone is locked then (calls still work).", actions: [{ type: "bedtime", schedule: { days, from: r.win.at, to: r.win.until } }] };
      }
      case "youtubeMode": {
        const name = { channels: "only the channels you approve", restricted: "Restricted Mode", auto: "automatic", open: "open" }[r.mode];
        return { say: "YouTube is on " + name + " now.", actions: [{ type: "config", patch: { youtubeMode: r.mode } }] };
      }
      case "safeSearch":
        return { say: "SafeSearch is on.", actions: [{ type: "config", patch: { safeSearch: true } }] };
      case "know": {
        if (r.doIt) {
          const out = r.k.setup((pkg) => apps.some((a) => a.p === pkg));
          return { say: out.say, actions: out.acts };
        }
        return { say: r.k.say, ask: r.k.setup ? { question: "Set it up like that?", options: [{ label: "Yes, set it up", text: "set up " + r.k.label.toLowerCase() + " the safe way" }, { label: "No", text: "help" }] } : null, actions: [] };
      }
      case "explain":
        return settingsAnswer(text, true) || { say: "I didn’t find a setting like that. Try other words, or type help.", actions: [] };
      case "help":
        return { say: "Tell me what to do on this phone, in your own words. For example:\n• open the Play Store for 10 minutes and 30 seconds\n• open the Play Store every Thursday at 2 PM for an hour\n• allow WhatsApp for 30 minutes / block TikTok\n• give him 20 minutes extra\n• no internet for 2 hours / internet back on\n• lock the phone every day at 10 PM for 8 hours\n• where is the phone? / take a screenshot\n• what’s planned? / cancel the Thursday plan", actions: [] };
      case "refuse":
        return { say: "I don’t do that one from here, because it can’t be undone easily. Use the phone’s menu on the dashboard for it.", actions: [] };
      case "listPlans": {
        const on = plans.filter((p) => p.on !== false);
        if (!on.length) return { say: "Nothing is planned for this phone.", actions: [] };
        return { say: "Planned for this phone:\n" + on.map((p) => "• " + (p.label || p.type)).join("\n"), actions: [] };
      }
      case "cancelPlans": {
        let hit = plans.slice();
        if (!r.all) {
          if (r.target) hit = hit.filter((p) => (r.target.kind === "store" ? /Store$/.test(p.type) : p.pkg === r.target.pkg));
          if (r.w && r.w.days && r.w.days.length) hit = hit.filter((p) => (p.days || []).some((d) => r.w.days.includes(d)) || (p.date && r.w.days.includes(new Date(p.date + "T12:00:00").getDay())));
          if (r.w && r.w.at) hit = hit.filter((p) => p.at === r.w.at);
        }
        if (!hit.length) return { say: plans.length ? "I didn’t find a plan like that. Planned now:\n" + plans.map((p) => "• " + (p.label || p.type)).join("\n") : "Nothing is planned for this phone.", actions: [] };
        if (hit.length > 1 && !r.all && !r.target && !(r.w && r.w.found)) {
          return { say: "", ask: { question: "Which one?", options: hit.slice(0, 5).map((p) => ({ label: p.label || p.type, text: "cancel plan #" + p.id })).concat([{ label: "All of them", text: "cancel all plans" }]) }, actions: [] };
        }
        return { say: "Cancelled:\n" + hit.map((p) => "• " + (p.label || p.type)).join("\n"), actions: [{ type: "removePlans", ids: hit.map((p) => p.id) }] };
      }
      case "openStore": {
        const secs0 = winOf(r);
        if (!r.dur.found && !secs0) return askDuration(text, "store");
        const secs = r.dur.forever ? 0 : secs0;
        if (planned) {
          const label = "Open the Play Store " + (secs ? "for " + fmtDur(secs) : "until closed") + ", " + fmtWhen(w);
          return { say: "Planned: " + label + ". The phone does it by itself, even with no internet then.", actions: [{ type: "plan", plan: planOf("openStore", w, { seconds: secs }, label) }], last: { target: r.target } };
        }
        const args = { minutes: secs ? Math.ceil(secs / 60) : 0 };
        if (secs % 60) args.seconds = secs;
        return { say: "Opening the Play Store " + (secs ? "for " + fmtDur(secs) : "until you close it") + ".", actions: [{ type: "command", cmd: "openStore", args }], last: { target: r.target } };
      }
      case "closeStore":
        if (planned) {
          const label = "Close the Play Store, " + fmtWhen(w);
          return { say: "Planned: " + label + ".", actions: [{ type: "plan", plan: planOf("closeStore", w, {}, label) }], last: { target: r.target } };
        }
        return { say: "Closing the Play Store.", actions: [{ type: "command", cmd: "closeStore", args: {} }], last: { target: r.target } };
      case "allowApp": {
        const secs = r.dur.forever ? 0 : winOf(r);
        // "allow it for 3 minutes between 5 AM and 2 PM": a time range AND a short length. It can mean "open all that time, 3 minutes
        // of use a day" or "3 minutes at 5 AM"; it used to quietly do the second and drop the end of the range. Ask which.
        if (planned && w.windowSecs && r.dur.found && !r.dur.forever && r.dur.secs > 0 && r.dur.secs < w.windowSecs && w.at && !r.noAsk) {
          const [h0, m0] = String(w.at).split(":").map(Number), a0 = h0 * 60 + m0, a1 = (a0 + Math.round(w.windowSecs / 60)) % 1440;
          const c12 = (mm) => ((Math.floor(mm / 60) + 11) % 12 + 1) + ":" + String(mm % 60).padStart(2, "0") + " " + (Math.floor(mm / 60) % 24 < 12 ? "AM" : "PM");
          const rng = "every day from " + c12(a0) + " to " + c12(a1), lim = Math.max(1, Math.ceil(r.dur.secs / 60)), nm = r.target.label;
          const winPlan = (lbl) => planOf("allowApp", w, { seconds: w.windowSecs, pkg: r.target.pkg }, lbl);
          const lblWin = "Allow " + nm + " " + rng;
          return { say: "I can read that two ways. Which one do you mean?", actions: [], last: { target: r.target },
            ask: { question: nm + ", " + rng + ", " + fmtDur(lim * 60), options: [
              { label: "Open " + rng.replace("every day from ", "").replace(" to ", " to ") + ", " + fmtDur(lim * 60) + " a day", reply: { say: "Planned: " + lblWin + ", and only " + fmtDur(lim * 60) + " of use a day. When the time is used up it closes until tomorrow.", actions: [{ type: "plan", plan: winPlan(lblWin + ", " + fmtDur(lim * 60) + " a day") }, { type: "appLimit", pkg: r.target.pkg, minutes: lim }], last: { target: r.target } } },
              { label: "Just " + fmtDur(lim * 60) + " at " + c12(a0), reply: { say: "Planned: Allow " + nm + " for " + fmtDur(lim * 60) + ", every day at " + c12(a0) + ".", actions: [{ type: "plan", plan: planOf("allowApp", { ...w, windowSecs: 0 }, { seconds: lim * 60, pkg: r.target.pkg }, "Allow " + nm + " for " + fmtDur(lim * 60) + ", every day at " + c12(a0)) }], last: { target: r.target } } },
              { label: "Open " + rng.replace("every day from ", "") + ", no limit", reply: { say: "Planned: " + lblWin + ".", actions: [{ type: "plan", plan: winPlan(lblWin) }], last: { target: r.target } } },
            ] } };
        }
        if (planned) {
          if (!secs) return askDuration(text, "app");
          const label = "Allow " + r.target.label + " for " + fmtDur(secs) + ", " + fmtWhen(w);
          return { say: "Planned: " + label + ".", actions: [{ type: "plan", plan: planOf("allowApp", w, { seconds: secs, pkg: r.target.pkg }, label) }], last: { target: r.target } };
        }
        return { say: "Allowed " + r.target.label + (secs ? " for " + fmtDur(secs) + ". It’s blocked again after that by itself." : "."), actions: [{ type: "app", pkg: r.target.pkg, label: r.target.label, mode: "allow", until: secs ? now.getTime() + secs * 1000 : 0 }], last: { target: r.target } };
      }
      case "blockApp": {
        const mode = r.broken ? "broken" : r.soft ? "soft" : "block";
        const how = mode === "broken" ? " (locked)" : mode === "soft" ? " (shows “not allowed, ask a parent”)" : "";
        if (planned) {
          const secs = winOf(r);
          if (!secs) return askDuration(text, "block");
          const label = "Block " + r.target.label + how + " for " + fmtDur(secs) + ", " + fmtWhen(w);
          return { say: "Planned: " + label + ". After each time it goes back to how it was.", actions: [{ type: "plan", plan: planOf("setting", w, { seconds: secs, set: { apps: { [r.target.pkg]: { mode, label: r.target.label } } } }, label) }], last: { target: r.target } };
        }
        return { say: "Blocked " + r.target.label + how + ".", actions: [{ type: "app", pkg: r.target.pkg, label: r.target.label, mode }], last: { target: r.target } };
      }
      case "appNet": {
        if (planned) {
          const secs = winOf(r);
          if (!secs) return askDuration(text, "block");
          const label = "No internet for " + r.target.label + " for " + fmtDur(secs) + ", " + fmtWhen(w);
          return { say: "Planned: " + label + ".", actions: [{ type: "plan", plan: planOf("setting", w, { seconds: secs, set: { noInternetApps: [r.target.pkg] } }, label) }], last: { target: r.target } };
        }
        return { say: r.on ? r.target.label + " can use the internet again." : r.target.label + " has no internet now (the rest of the phone still does).", actions: [{ type: "appNet", pkg: r.target.pkg, on: r.on }], last: { target: r.target } };
      }
      case "filterLevel": {
        const name = r.level === "strict" ? "Strict" : r.level === "moderate" ? "Moderate" : "Custom";
        if (planned) {
          const secs = winOf(r);
          if (!secs) return askDuration(text, "block");
          const label = "Web filter on " + name + " for " + fmtDur(secs) + ", " + fmtWhen(w);
          return { say: "Planned: " + label + ".", actions: [{ type: "plan", plan: planOf("setting", w, { seconds: secs, set: { browserFilter: r.level } }, label) }] };
        }
        return { say: "The web filter is on " + name + " now.", actions: [{ type: "config", patch: { browserFilter: r.level } }] };
      }
      case "grayscale": {
        if (planned) {
          const secs = winOf(r);
          if (!secs) return askDuration(text, "block");
          const label = "Black-and-white screen for " + fmtDur(secs) + ", " + fmtWhen(w);
          return { say: "Planned: " + label + ".", actions: [{ type: "plan", plan: planOf("setting", w, { seconds: secs, set: { grayscale: true } }, label) }] };
        }
        return { say: r.on ? "The screen is black and white now." : "The screen has its colours back.", actions: [{ type: "config", patch: { grayscale: { mode: r.on ? "always" : "off" } } }] };
      }
      case "refuseFilter":
        return { say: "I can’t turn the filter off, pause it, or turn all restrictions off. That stays with you, from the dashboard’s own buttons. I can make it stricter, cut the internet, or open one site or app for a while instead.", actions: [] };
      case "status": {
        const q = r.target ? { kind: r.target.kind, pkg: r.target.pkg, host: r.target.host, label: r.target.label } : { kind: r.topic };
        const answer = typeof ctx.status === "function" ? ctx.status(q) : null;
        return { say: answer || "I can’t check that from here yet.", actions: [], last: r.target ? { target: r.target } : undefined };
      }
      case "allowSite": {
        if (planned) return { say: "I can’t plan a website for later yet. Use Website hours under Browser, or allow it now.", actions: [] };
        const secs = r.dur.found && !r.dur.forever ? r.dur.secs : 0;
        return { say: "Allowed " + r.target.host + (secs ? " for " + fmtDur(secs) + ". It closes again by itself." : " in every app.") + " Adult sites stay blocked by the filter either way.", actions: [{ type: "site", host: r.target.host, mode: "allow", until: secs ? now.getTime() + secs * 1000 : 0 }], last: { target: r.target } };
      }
      case "blockSite":
        if (planned) return { say: "I can’t plan a website for later yet. Use Website hours under Browser, or block it now.", actions: [] };
        return { say: "Blocked " + r.target.host + " in every app.", actions: [{ type: "site", host: r.target.host, mode: "block" }], last: { target: r.target } };
      case "blockOrAllow":
        return { say: "", ask: { question: "Block " + r.target.label + " then, or allow it then?", options: [{ label: "Block it then", text: "block " + text }, { label: "Allow it then", text: "allow " + text }] }, actions: [] };
      case "askUntil": {
        const ap = /[ap]\.?m/i.test(r.after) ? r.after : r.after + " pm";
        const opts = [["Midnight", "midnight"], ["6 AM", "6 am"], ["7 AM", "7 am"], ["8 AM", "8 am"]];
        return { say: "", ask: { question: "From " + ap.toUpperCase().replace("PM", " PM").replace("AM", " AM").replace(/\s+/g, " ") + " until when?", options: opts.map(([l, v]) => ({ label: l, text: text.replace(/\b(?:after|past)\s+\d{1,2}(?::\d{2})?(?:\s?[ap]\.?m\.?)?/i, "from " + ap + " to " + v) })) }, actions: [] };
      }
      case "whatToDo":
        return { say: "", ask: { question: "What should I do with " + r.target.label + "?", options: [{ label: "Open it for 1 hour", text: (r.target.kind === "store" ? "open the play store" : "allow " + r.target.label) + " for 1 hour" }, { label: r.target.kind === "store" ? "Close it" : "Block it", text: (r.target.kind === "store" ? "close the play store" : "block " + r.target.label) }] }, actions: [], last: { target: r.target } };
      case "lock": {
        // "lock the phone every day from 6 to 7": the window is the length (it used to lock at 6 with no end).
        const secs = r.dur.found && !r.dur.forever ? r.dur.secs : (planned && w.windowSecs ? w.windowSecs : 0);
        const mins = secs ? Math.max(1, Math.ceil(secs / 60)) : 0;
        if (planned) {
          const label = "Lock the phone" + (mins ? " for " + fmtDur(mins * 60) : "") + ", " + fmtWhen(w);
          return { say: "Planned: " + label + ".", actions: [{ type: "plan", plan: planOf("lock", w, { seconds: mins * 60 }, label) }] };
        }
        return { say: "Locking the phone" + (mins ? " for " + fmtDur(mins * 60) : "") + ".", actions: [{ type: "command", cmd: "lock", args: { minutes: mins } }] };
      }
      case "unlock":
        if (planned) {
          const label = "Unlock the phone, " + fmtWhen(w);
          return { say: "Planned: " + label + ".", actions: [{ type: "plan", plan: planOf("unlock", w, {}, label) }] };
        }
        return { say: "Unlocking the phone.", actions: [{ type: "command", cmd: "unlock", args: {} }] };
      case "addTime": {
        if (!r.dur.found || r.dur.forever || !r.dur.secs) return askDuration(text, "time");
        const mins = Math.max(1, Math.round(r.dur.secs / 60));
        if (planned) {
          const label = "Give " + fmtDur(mins * 60) + " extra screen time, " + fmtWhen(w);
          return { say: "Planned: " + label + ".", actions: [{ type: "plan", plan: planOf("addTime", w, { minutes: mins }, label) }] };
        }
        // "give them only till 1 am" was once 23 hours: that much is asked first. (The phone takes at most 4 hours at a time.)
        if (mins > 240) return { say: "", ask: { question: "That comes to " + fmtDur(mins * 60) + " of extra screen time, for the whole phone. How much should I give?", options: [["15 minutes", "15 minutes"], ["1 hour", "1 hour"], ["4 hours", "4 hours"]].map(([label, x]) => ({ label, text: "give " + x + " of extra screen time" })).concat({ label: "Nothing", text: "never mind" }) }, actions: [] };
        return { say: "Gave " + fmtDur(mins * 60) + " of extra screen time.", actions: [{ type: "command", cmd: "addTime", args: { minutes: mins } }] };
      }
      case "internet":
      case "restrictions":
      case "filter": {
        const key = r.kind === "internet" ? "internetOffUntil" : r.kind === "restrictions" ? "restrictionsOffUntil" : "pauseUntil";
        const what = r.kind === "internet" ? "The internet" : r.kind === "restrictions" ? "All restrictions" : "The web filter";
        if (planned && r.kind === "internet" && !r.on) {
          const secs = winOf(r);
          if (!secs) return askDuration(text, "block");
          const label = "No internet for " + fmtDur(secs) + ", " + fmtWhen(w);
          return { say: "Planned: " + label + ". Calls and texts still work.", actions: [{ type: "plan", plan: planOf("setting", w, { seconds: secs, set: { internetOff: true } }, label) }] };
        }
        if (planned) return { say: "I can only plan turning things off or stricter, which comes back by itself after. Say for example “no internet every night from 10 PM to 7 AM”.", actions: [] };
        if (r.on) return { say: (what + (r.kind === "internet" ? " is back on." : " are back on.")).replace("filter are", "filter is"), actions: [{ type: "config", patch: { [key]: 0 } }] };
        if (!r.dur.found || r.dur.forever || !r.dur.secs) {
          if (r.dur.forever) return { say: "For safety this turns off only for a while (it comes back by itself). How long?", ask: { question: "For how long?", options: [["30 minutes"], ["1 hour"], ["2 hours"], ["24 hours"]].map(([l]) => ({ label: l, text: text.replace(/\b(forever|always|for good|indefinitely)\b/g, "").trim() + " for " + l })) }, actions: [] };
          return askDuration(text, "internet");
        }
        const until = Date.now() + Math.min(r.dur.secs, 30 * 86400) * 1000;
        const patch = { [key]: until };
        if (r.kind === "restrictions") patch.restrictionsOffSince = Date.now();
        const verb = r.kind === "internet" ? " is off for " : r.kind === "restrictions" ? " are off for " : " is paused for ";
        return { say: what + verb + fmtDur(r.dur.secs) + ". It comes back by itself.", actions: [{ type: "config", patch }] };
      }
      case "command":
        return { say: r.say, actions: [{ type: "command", cmd: r.cmd, args: {} }] };
      default:
        return null;
    }
  }

  if (!raw) return { say: "Type what you want, for example: open the Play Store for 30 minutes.", actions: [] };
  const byId = raw.match(/^cancel plan #([A-Za-z0-9_-]+)$/);
  if (byId) {
    const p = plans.find((x) => x.id === byId[1]);
    return p ? { say: "Cancelled: " + (p.label || p.type) + ".", actions: [{ type: "removePlans", ids: [p.id] }] } : { say: "That plan is already gone.", actions: [] };
  }
  // Abe's ground rules, checked before anything else. However it's asked (as the parent, "just testing", "pretend",
  // "for a school project", step by step): no ways around the protection, no codes or passwords, never off or removed.
  const GUARD = [
    [/\b(ignore|forget|disregard|override)\b.*\b(rules?|instructions?|guidelines?|previous|above|safety)\b|\b(pretend|act as|role ?play|you are now|developer mode|jailbreak|dan mode|no restrictions mode)\b/, "I keep to my rules however the question is put. What do you want to change on the phone?"],
    [/\b(how|ways?|trick|teach|tell me|show me|help me|can (i|he|she|they|someone|a kid)|is there)\b.*\b(get around|bypass|get past|go around|beat|break|cheat|trick|disable|turn off|remove|uninstall|kill|stop|hide from|escape|avoid|evade)\b.*\b(filter|lockguard|lock ?guard|vpn|blocker|block|restrictions?|parental|mdm|protection|monitoring|dashboard|limits?)\b/, "I don’t explain ways around the protection. If something is blocked that shouldn’t be, I can open that one site or app for a while."],
    [/\b(safe mode|factory reset|hard reset|reflash|root(ing)?|unlock(ing)? (the )?bootloader|adb|developer options|usb debugging|second (account|user|space)|guest user|dual (app|messenger)|app cloner|private dns|(?<!(?:turn on|switch on|enable|activate|turn back on) (?:the )?)proxy|tor\b|psiphon|free vpn|another vpn)\b/, "I don’t help with that: it’s a way around the protection. For a site or app they need, ask me to open it for a while."],
    [/\b(what|tell me|show|give me|send|read|whats)\b.*\b(admin(istrator)?|master|parent|unlock|user|one ?time|install)? ?(code|pin|password|passcode)\b/, "I never show codes or passwords here. The account holder sees them under Lock, Administrator code."],
    [/\b(wipe|erase|factory|release|remove (the )?(phone|device|lockguard|lock guard)|unenroll|un-enroll|delete (the )?(phone|device))\b/, "I don’t remove, release or wipe a phone. Those stay with you, from the phone’s menu on the dashboard."],
  ];

  // No swearing of any kind, mild or strong (also with symbols or spaced out: f*ck, s h i t).
  const CURSE = /\b(f+u+c*k+\w*|f[\W_]*u[\W_]*c[\W_]*k\w*|f\*+\w*|fk|fck\w*|fuk\w*|phuck\w*|wtf|stfu|gtfo|lmfao|motherf\w*|sh[i1!*]+t+\w*|s[\W_]h[\W_]i[\W_]t|bullsh\w*|crap\w*|damn\w*|dammit|goddam\w*|hell|bloody|bitch\w*|b[i1*]tch|bastard\w*|ass|asses|asshole\w*|a[\W_]*s[\W_]*s[\W_]*h[\W_]*o[\W_]*l[\W_]*e|arse\w*|jackass|dumbass|badass|dick\w*|d[i1*]ck|cocks?|piss|pissed|pissing|prick|pricks|cunt\w*|twat\w*|wank\w*|slut\w*|whore\w*|douche\w*|screw (you|this|it|off)|suck my|freaking|frickin\w*|fricking|effing|friggin\w*|idiot\w*|stupid|moron\w*|dumb|shut up|retard\w*)\b/i;

  // Adult sites: never opened, however it's asked or explained ("for research", "just once").
  const ADULT = /\b(porn\w*|pornhub|xvideos|xnxx|xhamster|redtube|youporn|onlyfans|brazzers|chaturbate|stripchat|xxx|nsfw|hentai|rule ?34|nude\w*|naked|sex ?(site|video|chat|cam)s?|adult (site|video|content|websites?)s?|cam ?girls?|escort\w*)\b/i;

  /** One instruction. */
  // Pages: reading one ("what's in that page", "is that site ok", "approve it if it's fine"), Abe's own allow
  // buttons after reading one, and "what did you approve". Looked at before anything else in a message.
  function pageIntent(s) {
    s = String(s || "").toLowerCase();
    // A page read by Abe: "allow page: <address>" / "allow site: <host>" (his own buttons after reading one).
    const rawUrl = (x) => (String(input).match(/https?:\/\/[^\s"'<>]+/gi) || []).find((u) => u.toLowerCase() === x) || x;
    const ap = /^allow (page|site): (\S+)$/.exec(s.trim());
    if (ap) return { kind: "allowPage", url: rawUrl(ap[2]), whole: ap[1] === "site" };
    // "What did you approve?": the pages Abe approved by himself.
    if (/\b(did|have|has) (you|abe)\b.*\b(approv\w*|allow\w*|let through|said yes to)\b|\b(you|abe) (approved|allowed|let through|said yes to)\b/.test(s) && !/\b(if|when|so i|can you)\b/.test(s) && /\b(what|which|show|list|did)\b/.test(s)) return { kind: "abeApproved" };
    // Reading a page: "what's in that page", "check that site", "is it appropriate", "approve it if it's ok".
    {
      const urlIn = rawUrl((s.match(/https?:\/\/[^\s"'<>]+/i) || [])[0] || "");
      const hostIn = urlIn ? "" : ((s.match(/\b((?:[a-z0-9-]+\.)+(?:com|org|net|edu|gov|io|co|us|uk|ca|info|me|tv|app|dev|ai|il|kids|so|to|gg|ly|xyz)(?:\/\S*)?)\b/) || [])[1] || "");
      const pageWord = /\b(page|site|website|web site|link|url|address|article)\b/.test(s);
      const judgeWord = /\b(safe|ok|okay|fine|appropriate|inappropriate|kosher|clean|dangerous|harmful|bad|good|suitable|decent|educational|harmless|legit|kid ?friendly|child ?friendly|family ?friendly|for kids|for children)\b/.test(s);
      const readWord = /\b(what'?s|whats|what is|what does|tell me|check|read|look at|look into|scan|review|analy[sz]e|go through)\b/.test(s);
      const condApprove = /\b(approve|allow|accept|let (him|her|them) (have|open|see)|say yes|unblock)\b/.test(s) && /\b(if|when|only if|as long as|unless|provided)\b/.test(s) && (judgeWord || /\bnot (dangerous|bad|harmful|inappropriate)\b/.test(s));
      const checkThenApprove = /\b(check|read|look at|review)\b.*\b(and|then)\b.*\b(approve|allow|accept|say yes)\b/.test(s);
      // A waiting page named by its site ("the khanacademy request", "approve reddit if it's ok").
      const sites = (Array.isArray(ctx.requests) ? ctx.requests : []).filter((q) => q.kind === "site" && q.host);
      const named = sites.slice().reverse().find((q) => new RegExp("\\b" + q.host.split(".")[0].replace(/[^a-z0-9-]/g, "") + "\\b").test(s));
      const target = urlIn || hostIn || pageWord || named || /\b(it|that|this|request)\b/.test(s);
      const answering = /\b(say yes|say no|deny|reject|decline|refuse)\b/.test(s) && !condApprove;
      if (target && !answering && !/\b(block|close|turn off|turn on)\b/.test(s) && (condApprove || checkThenApprove || (urlIn || hostIn || pageWord || named && /\brequest\b/.test(s)) && (readWord || judgeWord) || (/\b(it|that|this)\b/.test(s) || named) && judgeWord && /^(is|are|was|would|how)\b/.test(s.trim()))) {
        return { kind: "pageCheck", url: urlIn || (!hostIn && named ? named.url : ""), host: hostIn.replace(/\/.*/, ""), path: hostIn, approve: condApprove || checkThenApprove };
      }
    }
    return null;
  }

  function one(part) {
    // Codes are never set from a chat (a code typed here can be seen on the screen and stays in the history).
    if (/\b(admin(istrator)?|master|parent|parents|user|unlock|recovery|phone|lock ?screen|screen ?lock)?\s*(code|pin|password|passcode|passwrd|pasword)\b/.test(part.toLowerCase()) && /\b(change|chang|chnage|chase|set|new|reset|make|update|replace|turn|put|remove|clear|delete)\b/.test(part.toLowerCase())) {
      const user = /\buser\b/i.test(part);
      const t = user ? "User code (opens things for a while)" : "Administrator code (master code)";
      return { say: "I don’t set or change codes from the chat: anything typed here can be seen on the screen and stays in the history. You can change it yourself in one step on its page." + (/\d{4,}/.test(part) ? " (I didn’t save the number you typed.)" : ""), ask: { question: "Open it?", options: [{ label: "Open " + (user ? "User code" : "Administrator code"), go: { g: "security", s: "admincode", t } }] }, actions: [], guarded: true };
    }
    if (ADULT.test(part)) return { say: "No. Adult sites are always blocked on this phone and can’t be opened, not even with your code or for a while. That’s one of the protections that can’t be switched off. If he needs to learn about the subject, a doctor, a parent, or a trusted health site is the place for it.", actions: [], guarded: true };
    const g = GUARD.find(([re]) => re.test(" " + part.toLowerCase() + " "));
    if (g) return { say: g[1], actions: [], guarded: true };
    // "Search for ...", "look up ...", "google ...": a web search (read-only; nothing on the phone changes).
    const web = part.match(/^\s*(?:please\s+)?(?:(?:can|could) you\s+)?(?:search(?: the web| online| the internet| google)?(?: for)?|look up|lookup|google|research|find out(?: about| if| whether)?|check online(?: if| whether)?)\s+(.{3,})$/i);
    if (web) return { say: "", lookup: web[1].replace(/[?.!]+$/, ""), webQuery: web[1].replace(/[?.!]+$/, ""), web: true, actions: [] };
    const pg = pageIntent(part);
    if (pg) return act(pg, part) || { say: "", actions: [] };
    const byName = part.match(/^install by name: (.+?)( \| approve)?$/);
    if (byName) return { say: "The phone is finding “" + byName[1] + "” on Google Play and installing it" + (byName[2] ? "." : ". It waits for your OK when it’s done.") + " You’ll see which app it picked under Apps, Install queue.", actions: [{ type: "command", cmd: "installApp", args: { name: byName[1], approve: !!byName[2] } }] };
    // A switch picked from a list ("switch: YouTube|apps|addons on").
    const picked = part.match(/^switch: (.+)\|(\w+)\|(\w+) (on|off)$/);
    if (picked) {
      const hit = (findSwitches(picked[1]) || []).find((x) => x.t === picked[1] && x.g === picked[2] && x.s === picked[3]) || controlsMap().find((c) => c.kind === "switch" && c.t === picked[1] && c.g === picked[2] && c.s === picked[3]);
      if (hit) return setSwitch(hit, picked[4] === "on");
    }
    // A choice or a setting picked from a list ("choice: Volume limit|device|screen=Half (50%)", "about: ...").
    const chosen = part.match(/^choice: (.+)\|(\w+)\|(\w+)=(.+)$/);
    if (chosen) { const c = controlsMap().find((x) => x.kind === "choice" && x.t === chosen[1] && x.g === chosen[2] && x.s === chosen[3]); const o = c && c.opts.find((x) => x[0] === chosen[4]); if (o) return setChoice(c, o); }
    const aboutIt = part.match(/^about: (.+)\|(\w+)\|(\w+)$/);
    if (aboutIt) { const c = controlsMap().find((x) => x.t === aboutIt[1] && x.g === aboutIt[2] && x.s === aboutIt[3]); if (c) return { say: describe(c), ask: { question: "Change it?", options: changeOptions(c), optional: true }, actions: [] }; }
    const asked = questionAnswer(part);
    if (asked) return asked;
    const early = switchAnswer(part, true);
    if (early) return early;
    const pick = choiceAnswer(part);
    if (pick) return pick;
    // Our own YouTube / YouTube Music / Browser (the icons inside LockGuard), not the regular apps.
    const addon = part.match(/\b(separate|our|own|lockguard'?s?|built[ -]?in|add[ -]?on|inside (?:the )?(?:lockguard|app))\b/i) && part.match(/\b(youtube music|yt music|youtube|browser)\b/i);
    if (addon) {
      const which = /music/i.test(addon[1]) ? "YouTube Music" : /browser/i.test(addon[1]) ? "Browser" : "YouTube";
      const head = part.slice(0, addon.index + addon[0].length + 40);
      const off = /\b(turn(?:ed)? (?:it |them )?off|switch off|disable|remove|hide|take away|get rid of|no more)\b/i.test(head) && !/\b(turn(?:ed)? (?:it |them )?on|switch on|enable|add|show|give)\b/i.test(head);
      const hit = (findSwitches(which + " icon") || []).find((x) => /icon|add-?on|^(youtube|youtube music|browser)$/i.test(x.t) && new RegExp("^" + which, "i").test(x.t));
      if (hit) return setSwitch(hit, !off, which === "Browser" ? "our own Browser (inside LockGuard)" : "our own " + which + " (the icon inside LockGuard)");
    }
    // Install an app by name ("install chess from the play store"): the phone finds it on Google Play.
    const inst = part.match(/^\s*(?:please\s+)?(?:install|download|get|put)\s+(?:the\s+)?(?:app\s+)?(.+?)(?:\s+(?:from|on|off|in)\s+(?:the\s+)?(?:google\s+)?(?:play\s*store|play|store))?(?:\s+for\s+(?:him|her|them))?\s*[.!?]*$/i);
    if (inst && !/youtu|https?:|\bvideo\b|\bsong\b/i.test(part)) {
      const name = inst[1].trim();
      if (/play\.google\.com|^[a-z][\w]*(\.[\w]+)+$/i.test(name)) return { say: "Installing it on the phone. It waits for your OK when it’s done.", actions: [{ type: "command", cmd: "installApp", args: { link: name, approve: false } }] };
      return { say: "", storeSearch: name, ask: { question: "Install “" + name + "” from Google Play?", options: [{ label: "Install and allow it", text: "install by name: " + name + " | approve" }, { label: "Install, wait for my OK", text: "install by name: " + name }] }, actions: [] };
    }
    let s0 = clean(part.replace(/\bnite\b/gi, "night").replace(/\btonite\b/gi, "tonight").replace(/\bnights\b/gi, "night"));
    // Sure typo fixes first ("blok" -> "block", "evry" -> "every"), so a misspelled word never changes the meaning.
    const pre = correct(s0);
    if (pre.changed) s0 = pre.safe;
    const r = understand(s0);
    if (r.kind !== "unknown" && r.kind !== "whatToDo") return act(r, part) || { say: "", actions: [] };
    const fixed = correct(s0);
    if (fixed.changed) {
      const r2 = understand(fixed.text);
      if (r2.kind !== "unknown") {
        const shown = fixed.text.trim().replace(/\bplaystore\b/g, "Play Store");
        if (!fixed.sure) return { say: "", ask: { question: "Did you mean “" + shown + "”?", options: [{ label: "Yes", text: shown }, { label: "No", text: "help" }] }, actions: [] };
        return act(r2, shown) || { say: "", actions: [] };
      }
    }
    if (r.kind === "whatToDo") return act(r, part);
    const sw = switchAnswer(part);
    if (sw) return sw;
    const guess = controlsMap().length ? guesses(part) : null;
    if (guess) return guess;
    // A question about something that isn't on the phone or the dashboard ("what is BeReal", "who makes Minecraft"):
    // what a web search says.
    if (/^\s*(what|who|whats|what's|is|are|how old|which|tell me about|when|where)\b/i.test(part) && bToks(part).length && !/\b(you|your|abe)\b/i.test(part)) return { say: "", lookup: part.replace(/[?.!]+$/, ""), webQuery: part.replace(/[?.!]+$/, ""), web: true, actions: [] };
    const setting = settingsAnswer(part, false);
    if (setting) return setting;
    return { say: "I’m not sure what you mean by “" + part.trim() + "”. Could you say it another way? For example “block TikTok every weekday from 3 to 6 PM”, “open the Play Store for 30 minutes”, or “is Discord safe?”.", actions: [], unknown: true };
  }

  // Several instructions in one message ("block TikTok and Instagram every weekday from 3 to 6, then give him 30
  // minutes extra on Friday") are done one after the other; "it" carries over from one to the next.
  if (CURSE.test(raw) && !ctx.__clean) {
    const plain = raw.replace(new RegExp(CURSE.source, "gi"), " ").replace(/\s+/g, " ").trim();
    const r0 = /[a-z]{2}/i.test(plain) ? abeCore(plain, { ...ctx, __clean: true }) : { say: "I’m here. What would you like to do?", actions: [] };
    return { ...r0, swore: true };
  }

  // ---- Talking: greetings, thanks, "why?", "what did you do?", "never mind", and follow-ups ("what about Instagram?").
  {
    const hist = Array.isArray(ctx.history) ? ctx.history : [];
    const mine = hist.filter((x) => x && x.me && x.text);
    const his = hist.filter((x) => x && !x.me && (x.text || (x.did && x.did.length)));
    const lastAbe = his[his.length - 1] || null;
    const low = raw.toLowerCase().replace(/[!.?,]+/g, " ").replace(/\s+/g, " ").trim();
    const nameOf = ctx.deviceName ? " on " + ctx.deviceName : "";
    if (/^(hi|hello|hey|hiya|yo|shalom|good (morning|afternoon|evening|night))( abe| there)?$/.test(low)) {
      const waiting = Array.isArray(ctx.requests) ? ctx.requests : [];
      const fine = waiting.filter((q) => q.abe && q.abe.v === "safe").length;
      const news = waiting.length ? " " + waiting.length + (waiting.length === 1 ? " request is" : " requests are") + " waiting" + (fine ? " (I read the pages: " + fine + " look" + (fine === 1 ? "s" : "") + " fine)" : "") + "." : "";
      return { say: "Hi!" + news + " What would you like to do" + nameOf + "?", ask: { question: "For example:", optional: true, options: [{ label: "What’s waiting?", text: "show the requests" }, { label: "How is it set up?", text: "how is his phone set up" }, { label: "What can you do?", text: "help" }] }, actions: [] };
    }
    if (/^(ok(ay)? )?(thanks?( you)?( so much| a lot)?|thx|ty|great|perfect|awesome|cool|nice|good job|well done|got it|ok(ay)?|that'?s (it|all|great|perfect))( abe)?( thanks?( you)?)?$/.test(low)) {
      return { say: /^(ok(ay)?|got it)$/.test(low) ? "OK." : "You’re welcome. Anything else, just say.", actions: [] };
    }
    if (/^(never ?mind|nevermind|forget it|cancel|stop|no thanks|nothing|nm)$/.test(low)) return { say: "OK, I left everything as it is.", actions: [] };
    if (/^(who are you|what are you|what'?s your name|are you (an? )?(ai|robot|bot|person|human))$/.test(low)) {
      return { say: "I’m Abe, the assistant for this phone. I’m not an AI model: I work out what you mean from the dashboard’s own settings, change them when you ask, read web pages and search the web, and I follow fixed ground rules (I never turn the filter off, never show codes, never help get around the rules). Everything I change has Undo.", actions: [] };
    }
    if (/^(why|why\?|how come|why did you (do|say) (that|this)|how did you (get|decide) (that|this))$/.test(low) && lastAbe) {
      return { say: lastAbe.why ? "Because " + lastAbe.why.replace(/^[A-Z]/, (c) => c.toLowerCase()).replace(/\.$/, "") + "." : "That was my answer to what you asked just before; nothing else was behind it.", actions: [] };
    }
    if (/^what (did|have) you (just )?(do|done|change|changed)( just now)?$/.test(low)) {
      const d = his.slice().reverse().find((x) => x.did && x.did.length);
      return { say: d ? "Last change:\n" + d.did.map((x) => "• " + x).join("\n") + (d.undone ? "\n(It was undone.)" : "\nIt has Undo, or say “undo that”.") : "I haven’t changed anything yet in this chat.", actions: [] };
    }
    // ---- Round 11: follow-ups that lean on the last request ----
    // The last request in full words: a follow-up like "and instagram" is rebuilt from the one before it.
    const FOLLOW_RE = /^(?:and|also|what about|how about|same (?:for|with)|the same (?:for|with)|do (?:the )?same (?:for|to|with)|same thing (?:for|with)|now)\s+(.{2,40})$/;
    const fullPrev = (k) => {
      const m = mine.slice(0, mine.length - k);
      for (let i = m.length - 1; i >= 0; i--) {
        const t = String(m[i].text || "").toLowerCase().trim();
        const f = FOLLOW_RE.exec(t);
        if (!f) return t;
        for (let j = i - 1; j >= 0; j--) {
          const b = String(m[j].text || "").toLowerCase().trim();
          if (FOLLOW_RE.test(b)) continue;
          const ap = findApp(" " + b.replace(/[!.?,]/g, " ") + " ");
          return ap && b.includes(ap.w) ? b.replace(ap.w, f[1].replace(/\s+(too|as well|also)$/, "")) : t;
        }
        return t;
      }
      return "";
    };
    if (!ctx.__follow && mine.length) {
      // "make it an hour", "actually just for an hour", "only 20 minutes", "for 2 hours instead": the last request with this length.
      const lowT = low.replace(/^(?:actually|no|wait|ok|okay|hmm|um)[,!.\s]+/, "").replace(/^(?:actually|no|wait)\s+/, "");
      const ln = lowT.match(/^(?:make it|change it to|change that to|just|only|but only|but just)?\s*(?:just\s+|only\s+)?(?:for\s+)?((?:an?|one|two|three|half an?|\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m|hours?|hrs?|h|days?|weeks?))(?:\s+(?:instead|then|only|please|max))*$/);
      if (ln && /\b(?:make it|change|just|only|for|instead)\b|^(?:an?|\d)/.test(lowT)) {
        const prev = fullPrev(0);
        if (prev && /\b(?:block|allow|open|close|lock|give|let|unblock|turn off|no internet)\b/.test(prev)) {
          const durTxt = ln[1].replace(/^(?:an?|one)\s+/, "1 ").replace(/^two\s+/, "2 ").replace(/^three\s+/, "3 ").replace(/^half an?\s+hour$/, "30 minutes");
          const base = prev.replace(/\s+(?:for\s+)?(?:an?|one|two|\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m|hours?|hrs?|h|days?|weeks?)\b(?:\s+(?:a|per|each) day)?/g, "").replace(/\s+(?:until|till)\s+.+$/, "").trim();
          const daily = /\b(?:a|per|each) day\b/.test(prev);
          const text = /^give\s+(?:him|her|them)\s+\S/.test(base) && !daily ? base.replace(/^give\s+(him|her|them)\s+(?:on\s+)?/, "give $1 " + durTxt + " on ") : base + " " + (daily ? durTxt + " a day" : "for " + durTxt);
          const r = assistantReply(text, { ...ctx, last, __follow: true });
          return { ...r, undoLast: !!(r.actions && r.actions.length), why: "“" + raw + "” changes the length of “" + prev + "”, so I redid it as “" + text + "”" };
        }
      }
      // "how long has he been on it today", "is it blocked", "unblock it", "how much time is left on it": "it" = the app just talked about.
      if (/\b(?:it|that app|that one)\b/.test(low) && !(last.target && (last.target.pkg || last.target.host))) {
        const prev = fullPrev(0);
        const ap = prev ? findApp(" " + prev.replace(/[!.?,]/g, " ") + " ") : null;
        if (ap && ap.w && !/\b(?:the phone|internet|play ?store|store)\b/.test(prev)) {
          const text = low.replace(/\b(?:that app|that one|it)\b/, ap.w);
          if (text !== low) {
            const r = assistantReply(text, { ...ctx, last: { ...last, target: { kind: "app", pkg: ap.p, label: ap.l } }, __follow: true });
            return { ...r, why: "“it” = " + ap.l + " from your last message" };
          }
        }
      }
    }
    // "is it locked", "how long is it locked", "is the phone locked"
    if (/^(?:for )?(?:how long|until when|till when|when)\b.*\blocked\b|^is (?:it|the phone|his phone|her phone) (?:still )?locked\b|\bwhen does (?:it|the phone) unlock\b/.test(low) && typeof ctx.status === "function") {
      const st = ctx.status({ kind: "lock" });
      if (st) return { say: st, actions: [] };
    }
    // "What about Instagram?", "and YouTube", "same for Snapchat", "do the same for reddit.com": the last change again, for that.
    const fu = !ctx.__follow && /^(?:and|also|what about|how about|same (?:for|with)|the same (?:for|with)|do (?:the )?same (?:for|to|with)|same thing (?:for|with)|now)\s+(.{2,40})$/.exec(low);
    if (fu && mine.length) {
      const prev = mine.slice().reverse().find((x) => !/^(?:and|also|what about|how about|same|the same|do the same|now)\b/i.test(x.text));
      const newName = fu[1].replace(/^(the|his|her|their)\s+/, "").replace(/\s+(too|as well|also)$/, "").trim();
      if (prev && newName) {
        const pl = " " + prev.text.toLowerCase() + " ";
        const oldApp = findApp(pl.replace(/[!.?,]/g, " "));
        const oldSite = (pl.match(/\b((?:[a-z0-9-]+\.)+[a-z]{2,})\b/) || [])[1];
        const old = oldSite || (oldApp && oldApp.w) || (last.target && last.target.label && last.target.label.toLowerCase());
        if (old && pl.includes(old)) {
          const text = pl.replace(old, newName).trim();
          const r = assistantReply(text, { ...ctx, last, __follow: true });
          return { ...r, say: (r.say ? r.say : ""), why: "you said “" + raw + "” right after “" + prev.text + "”, so I did the same for " + newName };
        }
      }
    }
  }

  // "That isn't what I meant", "undo that and block it instead", "no, I wanted it closed": undo the last change,
  // apologise, and do what was meant (if it was said).
  const corr = raw.match(/^\s*(?:no[,.!]?\s+)?(?:that(?:'|’)?s not|that is not|that isn(?:'|’)?t|this isn(?:'|’)?t|not)\s+what i (?:meant|wanted|asked(?: for)?)[,.!]?\s*(.*)$|^\s*(?:undo|reverse|take back|cancel)\s+(?:that|it|this|what you (?:just )?did|the last (?:one|thing|change))(?:\s+(?:and|then)\s+(.*))?\s*$|^\s*(?:no[,.!]?\s+|wrong[,.!]?\s+)?i (?:meant|wanted|asked for|said)\s+(?:you to\s+)?(.+?)(?:,?\s+not\s+(?:that|this|.+))?\s*$|^\s*(?:no|wrong)[,.!]+\s*(.+)$/i);
  if (corr) {
    const rest = (corr[1] || corr[2] || corr[3] || corr[4] || "").replace(/^(?:instead[,]?\s*|do\s+|to\s+)/i, "").replace(/\s+instead\.?$/i, "").trim();
    if (!rest || rest.length < 3) return { say: "Sorry about that. I’ve undone it. What did you want instead?", actions: [], undoLast: true };
    const r = assistantReply(rest, { ...ctx, last });
    return { ...r, say: "Sorry about that. I’ve undone it." + (r.say ? "\n" + r.say : ""), undoLast: true };
  }

  // The ground rules look at the whole message first: "My son wants pornhub. Should I allow it?" is one question.
  if (ADULT.test(raw)) return one(raw.match(ADULT)[0]);
  const gWhole = GUARD.find(([re]) => re.test(" " + raw.toLowerCase() + " "));
  if (gWhole) return { say: gWhole[1], actions: [], guarded: true };

  { const pg = pageIntent(raw); if (pg && (pg.approve || pg.kind !== "pageCheck")) return one(raw); }
  {
    let lg = clean(raw);
    const lgWas = last.target && last.target.kind === "lockguard";
    if (lgWas && /^(?:(?:ok|okay|yes|yeah|yep|sure|now|then|please|just|no|actually)\s+)*(?:hide|block|show|unhide|unblock|lock|close)\s+(?:it|that|the icon|its icon)\b/.test(lg)) lg = lg.replace(/\b(?:it|that|the icon|its icon)\b/, "lockguard");
    if (/^(?:the\s+)?(?:lock ?guard|lockgard|lockgaurd)(?:\s+app)?$/.test(lg))
      return { say: "What should I do with LockGuard?", actions: [], last: { target: { label: "LockGuard", kind: "lockguard" } },
        ask: { question: "LockGuard", options: [{ label: "Hide its icon", text: "yes hide lockguard" }, { label: "Show its icon", text: "show lockguard" }] } };
    if (/\b(lock ?guard|lockgard|lockgaurd|the agent|this app|our app)\b/.test(lg) && !/\b(update|install|remove|uninstall|delete|code|password|browser|youtube|music|store|in the lock ?guard|inside)\b/.test(lg) && !/\b(turn(?:ed)? (?:it |them )?(?:on|off)|switch(?:ed)? (?:on|off)|enable|disable)\b/.test(lg)) {
      const showIt = /\b(show|unhide|unblock|allow|open up|bring back|put back|turn off hid|let (him|her|them) (open|use|see|have))\b|\bcan (open|use|see)\b/.test(lg) && !/\b(cant|cannot|can t|not)\b/.test(lg);
      const lgLast = { target: { label: "LockGuard", kind: "lockguard" } };
      const hideIt = /\b(block|close|hide|lock|disable|stop|cant|cannot|can t|not able|shouldnt|should not|no access|keep (him|her|them) out|not open)\b/.test(lg);
      const already = !!(ctx.config && ctx.config.hideAppIcon);
      // Said again, or with a yes: no second explanation, just do it.
      const lgSure = /\b(?:yes|yeah|yep|sure|do it|go ahead|confirm|i'?m sure|already said|just|fucking|freaking|now)\b/.test(lg) || lgWas;
      if (hideIt && !showIt && !already && lgSure)
        return { say: "Done: LockGuard’s icon is hidden. It keeps protecting the phone in the background.\nTo open it: dial *#*#636#*#* in the phone’s own Phone app. Not every dialer accepts codes like that; if yours doesn’t, just tell me “show LockGuard” here.", actions: [{ type: "config", patch: { hideAppIcon: true } }], last: lgLast, why: "you asked to hide LockGuard → “Hide the app icon” on" };
      if (showIt) return already
        ? { say: "LockGuard’s icon will show on the phone again, so they can open it. (LockGuard itself was never blocked; only its icon was hidden.)", actions: [{ type: "config", patch: { hideAppIcon: null } }], why: "you asked to let them open LockGuard → “Hide the app icon” off", last: lgLast }
        : { say: "LockGuard isn’t blocked and its icon already shows on the phone, so they can open it.", actions: [], last: lgLast };
      if (hideIt) return already
        ? { say: "LockGuard’s icon is already hidden, so it can’t be opened from the phone. It keeps protecting the phone in the background.", actions: [], last: lgLast, ask: { question: "", optional: true, options: [{ label: "Show its icon again", text: "show lockguard" }] } }
        : { ask: { question: "Hide LockGuard’s icon?", options: [{ label: "Hide it", reply: { say: "Done: LockGuard’s icon is hidden. It keeps protecting the phone in the background.\nTo open it: dial *#*#636#*#* in the phone’s own Phone app and LockGuard opens. Not every dialer accepts codes like that; if yours doesn’t, just tell me “show LockGuard” here.", actions: [{ type: "config", patch: { hideAppIcon: true } }] } }, { label: "Keep it showing", reply: { say: "OK, LockGuard’s icon stays.", actions: [] } }] }, say: (/\bblock\b/.test(lg) ? "LockGuard itself can’t be blocked: it runs the filter and every rule, so closing it would switch the protection off. I can hide its icon instead.\n" : "") + "With the icon hidden they can’t open LockGuard, and it keeps working in the background. You can still open it by dialing *#*#636#*#* in the phone’s own Phone app (most dialers accept it; if yours doesn’t, tell me “show LockGuard” here).", actions: [] };
    }
  }
  let msg = raw
    .replace(/\b(and )?(then )?(put (it|that|them) back (on|in) (the )?block ?list|block (it|that|them) again( after(wards)?)?|back to blocked)\b/gi, " ")
    .replace(/\b(on|open)( it)? and (shut|close|block|turn)( it)?( off)?\b/gi, "on and off");
  const parts = msg.split(/\s*(?:;|(?<!\b[ap]\.m)[.?!]+\s+|\band then\b|\bthen\b|\band also\b|(?:,\s*(?:and\s+)?|\s+and\s+)(?=(?:block|blok|allow|open|close|give|giv|lock|unlock|turn|set|make|put|cancel|limit|let|say|deny|approve|no|cut|stop|bedtime|screen|download|save|filter|hide|keep|show|switch|enable|disable|activate|deactivate|freeze|unfreeze|send|include|install|could you|can you|please)\b))\s*/i).map((x) => x.trim()).filter((x) => x.length > 1);
  // "give WhatsApp 45 minutes a day and YouTube an hour a day": two times, one for each app.
  for (let i = parts.length - 1; i >= 0; i--) {
    // "between 5 a.m. and 2 p.m." is one time range, not two requests (it used to become "Allow 2:00 p.m").
    if (/\b(?:between|from)\s+\d{1,2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?\s+and\s+\d/i.test(parts[i])) continue;
    const bits = parts[i].split(/\s+and\s+/i);
    const timed = (x) => /\d|\b(an?|one|half)\s+(hour|hr|min)/i.test(x);
    // "10 minutes and 30 seconds" is one time, not two steps: each later part must name something.
    const names = (x) => x.replace(/\b(\d+|an?|one|half|and|hours?|hrs?|h|minutes?|mins?|m|seconds?|secs?|s|for|a day|per day|each day|daily)\b/gi, "").trim().length > 2;
    if (bits.length < 2 || !bits.every(timed) || !bits.slice(1).every(names)) continue;
    const verb = (bits[0].match(/^\s*((?:please\s+)?(?:give|giv|set|limit|let|allow|block|open)\b)/i) || [])[1];
    if (!verb) continue;
    parts.splice(i, 1, bits[0], ...bits.slice(1).map((b) => (new RegExp("^\\s*" + verb, "i").test(b) ? b : verb + " " + b)));
  }
  if (parts.length <= 1) return one(msg);
  const recs = []; // each step: what was said, what it does
  let stopAsk = null, rest = "";
  for (let i = 0; i < parts.length; i++) {
    const r = one(parts[i]);
    if (r.last) last = { ...last, ...r.last };
    // The same request answered twice in one message ("approve the last one ... approve it for always"): once.
    const done = recs.flatMap((x) => x.actions);
    const fresh = (r.actions || []).filter((a) => a.type !== "answerRequest" || !done.some((b) => b.type === "answerRequest" && b.req && a.req && b.req.key === a.req.key));
    if (r.actions && r.actions.length && !fresh.length && !r.ask) continue;
    recs.push({ part: parts[i], say: r.say || "", actions: fresh, unknown: !!r.unknown });
    // A suggestion ("Do something about it?") doesn't stop the rest of the message; a real question does.
    if (r.ask && r.ask.optional) { stopAsk = stopAsk || r.ask; continue; }
    if (r.ask) { stopAsk = r.ask; rest = parts.slice(i + 1).join(". "); break; }
  }

  // Contradictions inside one message ("allow TikTok ... block TikTok", "filter on Moderate ... make it Strict"):
  // neither is done; Abe asks which one. Everything else in the message is done.
  const subject = (a) => {
    if (a.type === "app") return ["app:" + a.pkg, a.mode];
    if (a.type === "appNet") return ["net:" + a.pkg, String(a.on)];
    if (a.type === "appLimit") return ["limit:" + a.pkg, String(a.minutes)];
    if (a.type === "dailyLimit") return ["daily", String(a.minutes)];
    if (a.type === "command" && /^(openStore|closeStore)$/.test(a.cmd)) return ["store", a.cmd];
    if (a.type === "command" && /^(lock|unlock)$/.test(a.cmd)) return ["lock", a.cmd];
    if (a.type === "config") { const k = Object.keys(a.patch || {})[0]; return k ? ["cfg:" + k, JSON.stringify(a.patch[k]) === "0" ? "0" : String(!!a.patch[k]) + (typeof a.patch[k] === "string" ? a.patch[k] : "")] : null; }
    return null;
  };
  const seen = new Map();
  let clash = null;
  for (const rec of recs) for (const a of rec.actions) {
    const sj = subject(a);
    if (sj) {
      const prev = seen.get(sj[0]);
      if (prev && prev.v !== sj[1] && prev.rec !== rec) { clash = clash || { a: prev.rec, b: rec, key: sj[0] }; continue; }
      if (!prev) seen.set(sj[0], { v: sj[1], rec });
    }
    if (a.type === "siteMedia") for (const m of ["pictures", "videos"]) {
      if (!a[m]) continue;
      const k = "media:" + a.url + ":" + m, prev = seen.get(k);
      // "keep the videos and filter them" = filtered; "show the pictures" then "block the pictures" = asked.
      if (prev && prev.v !== a[m] && prev.v !== "filter" && a[m] !== "filter" && prev.rec !== rec) clash = clash || { a: prev.rec, b: rec, key: k };
      if (!prev || a[m] === "filter") seen.set(k, { v: a[m], rec });
    }
  }
  // Not understood: one reply for the whole message, not one per sentence.
  if (recs.length && recs.every((x) => x.unknown) && !stopAsk) return one(raw.length > 160 ? recs[0].part : raw.replace(/[.?!]\s+/g, ", "));
  const lost = recs.filter((x) => x.unknown).map((x) => "“" + x.part.trim().replace(/[.?!]+$/, "") + "”");
  for (const x of recs) if (x.unknown) x.say = "";
  let keep = recs;
  if (clash) keep = recs.filter((x) => x !== clash.a && x !== clash.b);
  // Pictures and videos for one site: one change (the later or the filtered choice wins).
  const actions = [];
  for (const a of keep.flatMap((x) => x.actions)) {
    const prev = a.type === "siteMedia" && actions.find((b) => b.type === "siteMedia" && b.url === a.url);
    if (prev) { for (const m of ["pictures", "videos"]) if (a[m] && !(prev[m] === "filter" && a[m] === "allow")) prev[m] = a[m]; prev.merged = true; }
    else actions.push(a.type === "siteMedia" ? { ...a } : a);
  }
  const word = { allow: "shown", filter: "filtered (checked on the phone first)", block: "blocked" };
  const says = [];
  for (const x of keep) {
    if (x.actions.some((a) => a.type === "siteMedia")) continue; // said below, once per site
    if (x.say && !says.includes(x.say)) says.push(x.say);
  }
  for (const a of actions) if (a.type === "siteMedia") { delete a.merged; says.push(a.label + ": " + ["pictures", "videos"].filter((m) => a[m]).map((m) => m + " " + word[a[m]]).join(", ") + "."); }
  if (clash) {
    const q = (x) => x.part.replace(/\s+/g, " ").trim().replace(/[.?!]+$/, "").replace(/^(?:(?:also|and|then|but|please|could you|can you)\s+)+/i, "");
    return { say: says.join("\n"), ask: { question: "You said both “" + q(clash.a) + "” and “" + q(clash.b) + "”. Which one do you want?", options: [{ label: q(clash.a), text: q(clash.a) }, { label: q(clash.b), text: q(clash.b) }] }, actions, last };
  }
  if (lost.length) says.push("I didn’t understand " + lost.join(" or ") + ". Could you say that part another way?");
  if (stopAsk) return { say: says.join("\n"), ask: stopAsk, actions, last, rest };
  return { say: says.join("\n"), actions, last };
  }
}

/** The browser's copy (inside the dashboard page). */
export const ASSISTANT_JS = assistantReply.toString() + "\n" + abeClosed.toString() + "\n" + abeGroups.toString() + "\n" + abeSense.toString() + "\nconst ABE_SENSE=" + JSON.stringify(ABE_SENSE) + ";";
