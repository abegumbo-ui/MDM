/**
 * Abe: why an app is closed, and what to do about it. "Allow Chrome", "take off the time limits from Chrome", "why is Chrome closed":
 * a group with hours, hours of its own, minutes a day or a night rule may be what closes it. Abe names the rule and asks: out of it for good,
 * other hours, or open only now. It has to stand on its own (sent to the page as text).
 */
export function abeClosed(input, ctx, groupsOf) {
  const cfg = (ctx && ctx.config) || {}, st = cfg.screenTime || {}, now = Number(ctx && ctx.now) || Date.now(), D = new Date(now), minute = D.getHours() * 60 + D.getMinutes();
  const plain = (s) => String(s || "").toLowerCase().replace(/[’'“”"]/g, "").replace(/[^a-z0-9: ]+/g, " ").replace(/\s+/g, " ").trim();
  const g = plain(input), M = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  const say12 = (t) => { const [h, m] = t.split(":"); return (h % 12 || 12) + ":" + m + (h < 12 ? " AM" : " PM"); }, len = (n) => (n % 60 ? (n > 60 ? Math.floor(n / 60) + " h " + (n % 60) + " min" : n + " minutes") : n === 60 ? "1 hour" : n / 60 + " hours");
  const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], daysOf = (l) => (!l || l.length === 7 ? "every day" : "on " + l.map((i) => DAY[i]).join(", "));
  const none = (say) => ({ say, actions: [] }), links = [{ label: "See the rules", g: "time", s: "limits" }], leave = { label: "Leave it", reply: { say: "OK, nothing changed.", actions: [] } };
  const past = ((ctx && ctx.history) || []).slice().reverse(), before = past.find((e) => !e.me), held = before && before.ask && before.ask.closedHours;

  // ---- "What do you want to do?" was asked, and the answer is typed or said instead of tapped ----
  if (before && before.ask && before.ask.closedAsk && g.split(" ").length <= 9 && !/\d/.test(g)) {
    const which = /\b(?:leave|nothing|never ?mind|cancel|forget it|keep it|dont)\b|^no$/.test(g) ? "Leave" : /\b(?:change|different|other|new|edit|move)\b.*\b(?:hours?|times?|limit|schedule|it)\b|^(?:the )?(?:hours?|times?)$/.test(g) ? "Change"
      : /\b(?:good|permanent|permanently|forever|always|completely)\b|\b(?:take|remove|get)\b.*\bout\b|\bremove (?:it|them)\b/.test(g) ? "Take" : /\b(?:only|just)\b.*\b(?:now|today|once|tonight|time)\b|\b(?:for now|right now|this time|one time|once|until then)\b/.test(g) ? "Only now" : "";
    const o = which && (before.ask.options || []).find((x) => x.label.startsWith(which));
    if (o && o.reply) return JSON.parse(JSON.stringify(o.reply));
    if (/^(?:yes|yeah|yep|ok|okay|sure|do it)$/.test(g)) return { say: "", actions: [], ask: { ...before.ask, question: "Which one?" } };
  }
  // ---- "When should it be closed?" was asked: these are the hours ----
  if (held) {
    const m = /(?:^| )(\d{1,2})(?::([0-5]\d))? ?(am|pm)? ?(?:to|till|til|until|and) ?(\d{1,2})(?::([0-5]\d))? ?(am|pm)?(?: |$)/.exec(g.replace(/\bmidnight\b/g, "12 am").replace(/\bnoon\b/g, "12 pm"));
    if (m && +m[1] <= 23 && +m[4] <= 23 && !/\b(?:block|allow|limit|give|lock)\b/.test(g)) {
      const again = (q) => ({ say: "", actions: [], ask: { question: q, options: [leave], closedHours: held } });
      if ((!m[3] && +m[1] <= 12) || (!m[6] && +m[4] <= 12)) return again("Is that AM or PM? Say it like “10 PM to 7 AM”.");
      const T = (h, mm, half) => String((h % 12) + (half ? (half === "pm" ? 12 : 0) : h >= 12 ? 12 : 0)).padStart(2, "0") + ":" + (mm || "00"), from = T(+m[1], m[2], m[3]), to = T(+m[4], m[5], m[6]);
      if (from === to) return again("Those are the same time. When should it start, and when should it end?");
      if (held.kind === "group") {
        const x = (cfg.appHours || []).find((y) => y.id === held.id);
        if (!x) return none("That group isn’t there any more. Nothing changed.");
        return groupsOf("change the group " + x.name + " to from " + say12(from) + " to " + say12(to), { ...ctx, history: [] });
      }
      if (held.kind === "night" && st.kindHours) return { say: "The night rule closes from " + say12(from) + " to " + say12(to) + " now.", actions: [{ type: "config", patch: { "screenTime/kindHours": { ...st.kindHours, from, to } } }], links };
      const own = (cfg.apps || {})[held.p] || {};
      return { say: held.l + " opens only from " + say12(from) + " to " + say12(to) + " now, " + daysOf((own.schedule || {}).days) + ".", actions: [{ type: "config", patch: { ["apps/" + held.p]: { mode: "allow", label: held.l, schedule: { days: (own.schedule || {}).days || [0, 1, 2, 3, 4, 5, 6], from, to } } } }], links };
    }
  }

  // ---- which apps, and what is asked: nothing else may be left in the sentence ----
  let left = " " + g.replace(/\b(?:on|from|in|off|for) (?:the|his|her|their|my|this) (?:phone|device|tablet)\b/g, " ").replace(/\bgoogle (?=chrome\b)/g, "").replace(/\s+/g, " ") + " ";
  const found = [];
  for (const a of ((ctx && ctx.apps) || []).filter((x) => x && x.p && x.l && x.p !== "com.familymdm.agent" && plain(x.l).length > 1).sort((a, b) => b.l.length - a.l.length)) {
    const w = " " + plain(a.l).replace(/^google (?=chrome$)/, "") + " ";
    if (left.includes(w)) { found.push(a); left = left.replace(w, "  "); }
  }
  if (!found.length || found.length > 6) return null;
  left = left.replace(/\s+/g, " ").trim();
  const forGood = /\b(?:for good|permanently|permanent|forever|completely|entirely|altogether)\b/.test(left), rest = (re) => left.replace(re, " ").replace(/\b(?:for good|permanently|permanent|forever|completely|entirely|altogether|please|pls|can|could|would|you|abe|hey|ok|okay|now|again|just|the|a|an|and|app|apps|of|for|to|on|from|off|him|her|them|his|its|it|is|be|all|any|every|i|want|need|me|my|that|this|there|so|also|then)\b/g, " ").trim();
  const why = /^(?:why|how come|whats closing|what is closing|what closes|what blocks|whats blocking|what is blocking)\b/.test(left) && /\b(?:closed|close|closes|closing|blocked|blocks|blocking|locked|shut|open|opening|work|working)\b/.test(left);
  const CLEAR = /\b(?:take|took|remove|removing|lift|clear|delete|erase|drop|cancel|end|stop|undo|turn|get rid|no more|without|time|times|timing|timer|timers|limits?|limitations?|restrictions?|restricted|rules?|schedules?|hours?|curfews?|set)\b/g;
  const clear = !why && /\b(?:take|took|remove|removing|lift|clear|delete|erase|drop|cancel|end|stop|undo|turn off|turn|get rid|no more|without)\b/.test(left) && /\b(?:times?|timing|timers?|limits?|limitations?|restrictions?|rules?|schedules?|hours?|curfews?)\b/.test(left) && !/\d/.test(left) && !rest(CLEAR);
  const OPEN = /\b(?:allow|open|unblock|unlock|enable|unrestrict|let|use|have|back|up|turn)\b/g;
  const open = !why && !clear && /\b(?:allow|open|unblock|unlock|enable|unrestrict|let|turn on)\b/.test(left) && !rest(OPEN);
  if (!why && !clear && !open) return null;

  // ---- every rule that closes one of them ----
  const rules = [], loose = [];
  for (const a of found) {
    const own = (cfg.apps || {})[a.p] || {}, n0 = rules.length, add = (r) => rules.push({ a, ...r });
    const inside = (from, to) => (minute - M(from) + 1440) % 1440 < (M(to) - M(from) + 1440) % 1440, endOf = (to) => now - (D.getSeconds() * 1000 + D.getMilliseconds()) + (((M(to) - minute + 1440) % 1440) || 1440) * 60000;
    if (own.schedule && own.mode !== "block" && own.mode !== "broken") {
      const s = own.schedule, d = D.getDay(), f = M(s.from), t = M(s.to), has = (x) => (s.days || []).includes((x + 7) % 7), on = f < t ? minute >= f && minute < t && has(d) : minute >= f ? has(d) : minute < t && has(d - 1);
      add({ kind: "own", shut: !on, text: "it only opens from " + say12(s.from) + " to " + say12(s.to) + ", " + daysOf(s.days), short: "its own hours" });
    }
    const x = (cfg.appHours || []).find((y) => (y.apps || []).includes(a.p)) || (cfg.appHours || []).find((y) => ((y.kinds || []).includes(a.kind) || (a.kind === "gambling" && (y.kinds || []).includes("games"))) && !(y.not || []).includes(a.p));
    if (x) add({ kind: "group", id: x.id, shut: inside(x.from, x.to), end: endOf(x.to), text: "your group “" + x.name + "” closes it every day from " + say12(x.from) + " to " + say12(x.to), short: "“" + x.name + "”" });
    const nh = st.kindHours;
    if (nh && !x && !own.schedule && ((nh.kinds || []).includes(a.kind) || (a.kind === "gambling" && (nh.kinds || []).includes("games"))) && !(nh.stay || []).includes(a.p)) add({ kind: "night", shut: inside(nh.from, nh.to), end: endOf(nh.to), text: "the rule “Close some apps at night” closes it from " + say12(nh.from) + " to " + say12(nh.to), short: "the night rule" });
    if ((st.appLimits || {})[a.p] || (st.appDayLimits || {})[a.p]) add({ kind: "limit", text: "it has a limit of " + ((st.appLimits || {})[a.p] ? len(st.appLimits[a.p]) + " a day" : "its own on some days"), short: "the daily limit" });
    const sh = (st.groups || []).find((y) => (y.apps || []).includes(a.p));
    if (sh) add({ kind: "shared", id: sh.id, text: "it shares its daily time with other apps" + (sh.name ? " (“" + sh.name + "”)" : ""), short: "the shared time" });
    if (rules.length === n0) loose.push(a);
  }
  const names = (l) => l.map((a) => a.l).join(" and "), shutBy = (a) => { const o = (cfg.apps || {})[a.p] || {}; return o.mode === "block" || o.mode === "broken" ? "you closed it yourself" : !o.mode && (cfg.blockAppGroups || []).includes(a.kind) ? "every app of its kind is closed" : ""; };
  if (!rules.length) {
    if (open) return null; // nothing special about it: the usual answer
    const shut = found.filter(shutBy), whole = [st.bedtime ? "bedtime" : "", st.schoolTime ? "school time" : "", st.dailyLimit ? "a daily limit" : ""].filter(Boolean);
    const say = (shut.length ? shut.map((a) => a.l + ": " + shutBy(a) + ". No time rule is on it.").join("\n") : names(found) + (found.length === 1 ? " has" : " have") + " no time limit, no hours and no group" + (why ? ", so no time rule is closing " + (found.length === 1 ? "it" : "them") : "") + ". Nothing changed.") + (whole.length ? "\nThe whole phone does have " + whole.join(" and ") + "." : "");
    return { say, actions: [], links, ...(shut.length ? { ask: { question: "Open " + names(shut) + "?", options: [{ label: "Yes, open it", reply: { say: "Allowed " + names(shut) + ".", actions: shut.map((a) => ({ type: "app", pkg: a.p, label: a.l, mode: "allow", until: 0 })) } }, leave] } } : {}) };
  }

  // ---- out of all of them, for good ----
  const patch = {}, acts = [];
  let hours = cfg.appHours || [], share = st.groups || [], stay = ((st.kindHours || {}).stay || []).slice();
  for (const r of rules) {
    const p = r.a.p;
    if (r.kind === "own") patch["apps/" + p] = { mode: "allow", label: r.a.l };
    if (r.kind === "group") { hours = hours.map((y) => (y.id !== r.id ? y : { ...y, apps: y.apps.filter((q) => q !== p), ...((y.kinds || []).length ? { not: [...new Set((y.not || []).concat(p))] } : {}) })).filter((y) => y.apps.length || (y.kinds || []).length || (y.later || []).length); patch.appHours = hours; }
    if (r.kind === "night") { stay = [...new Set(stay.concat(p))]; patch["screenTime/kindHours"] = { ...st.kindHours, stay }; }
    if (r.kind === "limit") { if ((st.appLimits || {})[p]) patch["screenTime/appLimits/" + p] = null; if ((st.appDayLimits || {})[p]) patch["screenTime/appDayLimits/" + p] = null; }
    if (r.kind === "shared") { share = share.map((y) => (y.id !== r.id ? y : { ...y, apps: y.apps.filter((q) => q !== p) })).filter((y) => y.apps.length); patch["screenTime/groups"] = share; }
  }
  acts.push({ type: "config", patch });
  for (const a of found) if (shutBy(a) || (open && ((cfg.apps || {})[a.p] || {}).until)) acts.push({ type: "app", pkg: a.p, label: a.l, mode: "allow", until: 0 });
  const it = found.length === 1 ? "it" : "them", shorts = [...new Set(rules.map((r) => r.short))].join(" and ");
  const out = { say: "Done. " + names([...new Set(rules.map((r) => r.a))]) + (found.length === 1 ? " is" : " are") + " out of " + shorts + " for good.", actions: acts, links };
  if (forGood && !why) return out;

  // ---- say what closes it, and ask ----
  const shut = rules.filter((r) => r.shut), awhile = shut.filter((r) => r.end), r0 = shut[0] || rules[0], opts = [];
  const line = (r) => r.a.l + (r.shut ? " is closed right now: " : ": ") + r.text + ".";
  if (shut.length) {
    const till = (r) => (r.end ? r.end : now + 3600000), clock = (ms) => { const x = new Date(ms); return say12(String(x.getHours()).padStart(2, "0") + ":" + String(x.getMinutes()).padStart(2, "0")); }, one = awhile.length === shut.length && new Set(awhile.map((r) => r.end)).size === 1;
    opts.push({ label: one ? "Only now, until " + clock(awhile[0].end) : "Only now, for 1 hour", reply: { say: names(shut.map((r) => r.a)) + (one ? " is open until " + clock(awhile[0].end) + ". Tomorrow the rule works as usual." : " is open for 1 hour. After that the rule works as usual."), actions: shut.map((r) => ({ type: "app", pkg: r.a.p, label: r.a.l, mode: "allow", until: one ? till(r) : now + 3600000 })), links } });
  }
  opts.push({ label: "Take " + it + " out for good", reply: out });
  if (r0.kind === "limit") opts.push({ label: "Change the limit", reply: { say: "", actions: [], ask: { question: "How much a day for " + r0.a.l + "?", options: ["15 minutes", "30 minutes", "1 hour", "2 hours"].map((t) => ({ label: t, text: "limit " + r0.a.l + " to " + t + " a day" })) } } });
  else if (r0.kind !== "shared") opts.push({ label: "Change the hours", reply: { say: "", actions: [], links, ask: { question: (r0.kind === "own" ? "When should " + r0.a.l + " be open?" : "When should " + (r0.kind === "group" ? r0.short : "it") + " be closed?") + " Type it, like “10 PM to 7 AM”.", options: [leave], closedHours: { kind: r0.kind, id: r0.id || "", p: r0.a.p, l: r0.a.l } } } });
  opts.push(leave);
  return { say: rules.map(line).join("\n") + loose.map((a) => "\n" + a.l + ": " + (shutBy(a) || "no time rule on it") + ".").join(""), actions: [], links, ask: { question: "What do you want to do?", options: opts, closedAsk: true }, why: "a time rule closes it, so I ask which way" };
}
