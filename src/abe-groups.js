/**
 * Abe and the apps on the phone: what is on it, by kind ("what games does he have", "list all the apps"), and groups of apps that close together at set
 * hours ("make a group with Instagram and Facebook from 12:45 AM to 7 AM, he can ask for 15 minutes more"). Null: not about this, the rest of Abe answers.
 * Everything is inside the one function: the browser gets it as it is, next to assistantReply (assistant.js).
 */
export function abeGroups(input, ctx) {
  const cfg = (ctx && ctx.config) || {}, groups = Array.isArray(cfg.appHours) ? cfg.appHours : [], raw = String(input || "");
  const plain = (s) => String(s || "").toLowerCase().replace(/[’'“”"]/g, "").replace(/\b([ap])\.\s?m\b\.?/g, "$1m").replace(/[^a-z0-9: ]+/g, " ").replace(/\s+/g, " ").trim();
  const own = /group-apps:([A-Za-z0-9_.|]+)/.exec(raw), g = plain(raw.replace(/group-apps:\S+/, " "));
  const seen = new Set(), apps = ((ctx && ctx.apps) || []).filter((a) => a && a.p && a.l && a.p !== "com.familymdm.agent" && !seen.has(a.p) && seen.add(a.p));
  const mine = apps.filter((a) => !a.s || (a.kind && a.kind !== "basic")).sort((a, b) => a.l.localeCompare(b.l));
  const kindNames = (ctx && ctx.kindNames) || [], title = (k) => (kindNames.find((x) => x[0] === k) || [k, "Other"])[1];
  const link = [{ label: "See the groups", g: "time", s: "limits" }], none = (s) => ({ say: s, actions: [] });
  const WORDS = { social: "social(?: media| networks?| networking)?", gambling: "(?:gambling|gamble|casinos?|betting|poker)", games: "g[ae]m(?:e|es|ing)", browsers: "(?:web |internet )?browsers?", video: "(?:videos?|tv|streaming)", news: "news", shopping: "shopping", music: "(?:music|audio)",
    messaging: "(?:messag(?:ing|es?)|chat(?:ting)?|texting)", email: "e ?mails?", dating: "dating", ai: "(?:ai|chat ?bots?)", money: "(?:money|bank(?:ing)?|finance)", health: "health", learning: "(?:learning|education(?:al)?|books?)", food: "food", work: "work",
    tools: "tools?", maps: "(?:maps?|travel)", photos: "photos?", stores: "app stores?", around: "(?:vpns?|clones?)", life: "(?:home|hobb(?:y|ies))" };
  const kindsKnown = mine.some((a) => a.kind);
  const kindIn = (s) => Object.keys(WORDS).filter((k) => new RegExp("\\b" + WORDS[k] + "\\b").test(s));
  const appsIn = (s) => { // the longest name first, and its words are used up ("YouTube Music" is not YouTube too)
    const out = []; let left = " " + s.replace(/\b(?:the|this|his|her|their|my|that|a) phones?\b/g, " ") + " "; // "on the phone" is not the app called Phone
    for (const [name, a] of apps.map((a) => [plain(a.l), a]).filter((x) => x[0].length > 1).sort((x, y) => y[0].length - x[0].length)) {
      if (left.includes(" " + name + " ") || out.some((x) => x.name === name)) { out.push({ name, a }); if (!out.some((x) => x.name === name && x.a !== a)) left = left.replace(" " + name + " ", "  "); }
    }
    return out.map((x) => x.a);
  };
  const at = (h, m, half) => { h = Number(h) % 12 + (half === "pm" ? 12 : 0); return String(h).padStart(2, "0") + ":" + (m || "00"); };
  const say12 = (t) => { const [h, m] = t.split(":"); return (h % 12 || 12) + ":" + m + (h < 12 ? " AM" : " PM"); };
  const T = "(midnight|noon|(\\d{1,2})(?::([0-5]\\d))? ?(am|pm)?)";
  const hours = (s) => {
    const m = new RegExp("\\b(?:from |between |at )?" + T + " ?(?:to|until|till|til|and|through) " + T + "(?= |$)").exec(s);
    if (!m) return null;
    const one = (w, h, min, half, night) => (w === "midnight" ? "00:00" : w === "noon" ? "12:00" : Number(h) > 12 ? (Number(h) < 24 ? String(h).padStart(2, "0") + ":" + (min || "00") : null) : Number(h) < 1 ? null : at(h, min, half || night));
    // Without AM or PM these are nights: 9 to 7 is 9 PM to 7 AM, 12:45 to 7 is after midnight.
    const from = one(m[1], m[2], m[3], m[4], Number(m[2]) >= 6 && Number(m[2]) < 12 ? "pm" : "am"), to = one(m[5], m[6], m[7], m[8], "am");
    return from && to && from !== to ? { from, to } : null;
  };
  const save = (next, words) => ({ say: words, actions: [{ type: "config", patch: { appHours: next } }], links: link });
  const askWords = (x) => (!x.ask ? "They can’t ask for more time." : x.auto ? "Once a night they get " + x.ask + " more minutes by just asking; after that it’s up to you." : "They can ask for " + x.ask + " more minutes, and you say yes or no.");

  // ---- a group that is there already ----
  const named = groups.filter((x) => (" " + g + " ").includes(" " + plain(x.name) + " ")).sort((a, b) => b.name.length - a.name.length)[0] || (groups.length === 1 && /\b(?:the|that|this|my) group\b/.test(g) ? groups[0] : null);
  if (/^(?:what|which|show|list|see)\b.*\bgroups?\b/.test(g) && !/\b(?:whatsapp|chats?|text|make|create|status)\b/.test(g)) return {
    say: groups.length ? groups.map((x) => "• " + x.name + " (" + x.apps.length + (x.apps.length === 1 ? " app" : " apps") + "): closed " + say12(x.from) + " to " + say12(x.to)).join("\n") : "No groups yet. Say “make a group”, and I’ll show you the apps to pick from.", actions: [], links: link };
  if (named) {
    const more = /\b(\d{1,3}) ?(?:more )?(?:min|mins|minutes?)\b/.exec(g), span = hours(g), found = appsIn(g).filter((a) => plain(a.l) !== plain(named.name));
    const put = (x) => groups.map((y) => (y.id === named.id ? x : { ...y, apps: y.apps.filter((p) => y.id === x.id || !x.apps.includes(p)) })).filter((y) => y.apps.length);
    if (/^(?:please )?(?:delete|remove|cancel|stop)\b/.test(g) && !found.length) return save(groups.filter((x) => x.id !== named.id), "The group " + named.name + " is gone. Its apps don’t close at those hours any more.");
    if (more && /^(?:please )?(?:give|let|add)\b/.test(g) && !/\bask\b/.test(g)) return { say: named.name + " gets " + more[1] + " more minutes tonight.", actions: [{ type: "hoursMore", id: named.id, name: named.name, minutes: Math.min(240, Math.max(1, +more[1])) }], links: link };
    if (found.length && /^(?:please )?(?:add|put)\b/.test(g)) return save(put({ ...named, apps: [...new Set(named.apps.concat(found.map((a) => a.p)))] }), "Added to " + named.name + ": " + found.map((a) => a.l).join(", ") + ".");
    if (found.length && /^(?:please )?(?:remove|take)\b/.test(g)) { const left = named.apps.filter((p) => !found.some((a) => a.p === p)); return save(left.length ? put({ ...named, apps: left }) : groups.filter((x) => x.id !== named.id), "Out of " + named.name + ": " + found.map((a) => a.l).join(", ") + "."); }
    if (span && !/\b(?:make|create|new)\b.*\bgroup\b/.test(g)) return save(put({ ...named, ...span }), named.name + " closes " + say12(span.from) + " to " + say12(span.to) + " now, every night.");
  }

  // ---- a new group: which apps, when, and whether they may ask for more ----
  const before = ((ctx && ctx.history) || []).slice(-1)[0], waits = before && before.ask && before.ask.groupText;
  const text = waits && hours(g) && !own ? waits + " from " + say12(hours(g).from) + " to " + say12(hours(g).to) : "", full = text ? plain(text.replace(/group-apps:\S+/, " ")) : g, pick = text ? /group-apps:([A-Za-z0-9_.|]+)/.exec(text) : own;
  if (pick || (/\b(?:make|making|create|creating|start|set ?up|new|want|need|build)\b.*\bgroups?\b/.test(full) && !/\b(?:whatsapp|chats?|text|contacts?|phones?|status|videos?|songs?)\b/.test(full.replace(/\bon (?:the|his|her|this|their) phone\b/, "")))) {
    const kinds = kindIn(full.replace(/\b(?:at|every) night\b/g, "")).filter((k) => new RegExp("\\b(?:all|every|with|of|for)\\b[a-z ]*\\b" + WORDS[k] + "\\b").test(full)), found = pick ? apps.filter((a) => pick[1].split("|").includes(a.p)) : [...new Set(appsIn(full).concat(kinds.length ? mine.filter((a) => kinds.includes(a.kind)) : []))];
    const base = text || raw;
    if (!mine.length) return none("The phone hasn’t sent its list of apps yet.");
    if (!found.length) {
      const order = kindNames.map((k) => k[0]), place = (a) => { const i = order.indexOf(a.kind); return i < 0 ? 99 : i; };
      return { say: "", actions: [], asked: raw, ask: { question: "Which apps go in the group? Tick them and press the button.", options: mine.slice().sort((a, b) => place(a) - place(b) || a.l.localeCompare(b.l)).map((a) => ({ label: a.l + (a.kind ? " · " + title(a.kind) : ""), value: a.p, pkg: a.p })), multi: { done: "These apps", text: base.replace(/\s+$/, "") + " group-apps:{list}", none: "never mind", noneLabel: "Cancel" } } };
    }
    const span = hours(full);
    if (!span) {
      const keep = pick ? base : base + " group-apps:" + found.map((a) => a.p).join("|");
      return { say: found.map((a) => a.l).join(", ") + ".", actions: [], asked: raw, ask: { question: "When do they close? Pick one, or type the hours, like “12:45 AM to 7 AM”.", groupText: keep, options: [["10 PM to 7 AM", "10 pm to 7 am"], ["11 PM to 7 AM", "11 pm to 7 am"], ["Midnight to 7 AM", "midnight to 7 am"], ["12:45 AM to 7 AM", "12:45 am to 7 am"], ["1 AM to 6 AM", "1 am to 6 am"]].map(([label, t]) => ({ label, text: keep + " from " + t })) } };
    }
    const more = /\b(\d{1,3}) ?(?:more |extra )?(?:min|mins|minutes?)\b/.exec(full), no = /\b(?:cant|cannot|can not|not allowed to|dont let (?:him|her|them)|no) ask/.test(full), auto = /\b(?:by itself|automatic(?:ally)?|without (?:asking )?me|on its own|no need to ask me)\b/.test(full);
    const said = /\b(?:called|named|name it|call it) ([a-z0-9 ]+?)(?= (?:with|of|from|that|and|for|at|which)\b|$)/.exec(full), used = new Set(groups.map((x) => x.name.toLowerCase()));
    let name = said ? said[1].replace(/\b[a-z]/g, (x) => x.toUpperCase()).slice(0, 40) : kinds.length === 1 ? title(kinds[0]) : "Night apps";
    for (let i = 2, first = name; used.has(name.toLowerCase()); i++) name = first + " " + i;
    const x = { id: "g" + (Number(ctx.now) || Date.now()).toString(36), name, apps: found.map((a) => a.p).slice(0, 100), ...span, ask: no ? 0 : more ? Math.min(120, Math.max(5, +more[1])) : 15, auto: auto && !no };
    const rest = groups.map((y) => ({ ...y, apps: y.apps.filter((p) => !x.apps.includes(p)) })).filter((y) => y.apps.length);
    return save(rest.concat(x), "Done. The group “" + name + "” closes every night from " + say12(span.from) + " to " + say12(span.to) + ": " + found.map((a) => a.l).join(", ") + ". The rest of the phone keeps working. " + askWords(x));
  }

  // ---- gambling: the apps (a kind of their own) and, where the kinds of websites are chosen one by one, the websites too ----
  if (/^(?:please |can you |could you |abe )*(?:block|close|stop|ban|no|shut)\b.*\b(?:gambling|casinos?|betting)\b/.test(g) && !/\b(?:sites?|websites?|pages?|for|until|from|except|but|ask|videos?)\b/.test(g)) {
    const now = cfg.blockAppGroups || [], sites = cfg.browserFilter === "custom" && !/\bapps?\b/.test(g), fk = cfg.filterKinds || ["adult"], l = mine.filter((a) => a.kind === "gambling");
    return { say: "Gambling is closed: " + (l.length ? "the apps " + l.map((a) => a.l).join(", ") : "no gambling app is on this phone now") + ", and any that is installed later" + (sites ? ", and gambling websites" : "") + ".",
      actions: [{ type: "config", patch: { blockAppGroups: [...new Set(now.concat("gambling"))], ...(sites ? { filterKinds: [...new Set(fk.concat("gambling"))] } : {}) } }] };
  }

  // ---- what is on the phone ----
  if (!mine.length || !kindsKnown || /\b(?:block\w*|allow\w*|unblock\w*|install\w*|new|used?|using|most|time|limit\w*|should|safe|good|bad|recommend\w*|suggest\w*|best|update\w*|online|websites?|sites?|pages?|channels?|closed?|open(?:ed)?|hidden|locked|today|yesterday|week|search\w*|watch\w*|played|playing)\b/.test(g)) return null;
  const line = (k, list) => title(k) + " (" + list.length + "): " + list.map((a) => a.l).join(", ");
  const asksList = /^(?:please |can you |could you |abe )*(?:list|show|tell|give|what|which|whats|what are|do|does|how many)\b/.test(g), onPhone = /\b(?:on (?:the|this|his|her|their|my) (?:phone|device|tablet)|on (?:it|there)|(?:does|do|did) (?:he|she|they|it)|(?:he|she|they) (?:has|have|got)|have|installed|apps?)\b/.test(g);
  const kinds = kindIn(g);
  if (asksList && onPhone && kinds.length && !appsIn(g).length) return { say: kinds.map((k) => { const l = mine.filter((a) => a.kind === k); return l.length ? line(k, l) + "." : "No " + title(k).toLowerCase() + " apps on this phone."; }).join("\n"), actions: [], why: "sorted by what kind of app each one is" };
  if (/^(?:please |can you |could you |abe )*(?:list|show|tell|give|what|which|whats|what are)\b/.test(g) && /\b(?:all|every|list|what|which|whats)\b.*\bapps\b/.test(g) && !kinds.length && !appsIn(g).length && /\b(?:all|every|on (?:the|this|his|her|their|my) (?:phone|device|tablet)|(?:he|she|they) (?:has|have|got)|does (?:he|she) have|are there|installed|list)\b/.test(g)) {
    const order = kindNames.map((k) => k[0]), by = order.map((k) => [k, mine.filter((a) => a.kind === k)]).filter((x) => x[1].length), other = mine.filter((a) => !order.includes(a.kind));
    return { say: mine.length + " apps on this phone:\n" + by.map((x) => "• " + line(x[0], x[1])).concat(other.length ? ["• Other (" + other.length + "): " + other.map((a) => a.l).join(", ")] : []).join("\n"), actions: [], ask: { question: "", optional: true, options: [{ label: "Make a group from them", text: "make a group" }] } };
  }
  const is = /^is (.+)$/.exec(g), a = is && appsIn(g)[0];
  if (a && a.kind && kinds.length && new RegExp("\\b(?:a |an |part of |under |in )?" + WORDS[kinds[kinds.length - 1]] + "(?: apps?)?$").test(g)) {
    const k = kinds[kinds.length - 1];
    return none(a.kind === k ? "Yes, " + a.l + " is under " + title(k) + " here." : "Here " + a.l + " is under " + title(a.kind) + ", not " + title(k) + ". Closing " + title(k) + " leaves it open. In a group you can put it with any apps you like.");
  }
  return null;
}
