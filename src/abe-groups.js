/**
 * Abe and the apps on the phone: what is on it, by kind ("what games does he have", "list all the apps"), and groups of apps that close together at set
 * hours ("make a group with Instagram and Facebook from 12:45 AM to 7 AM, he can ask for 15 minutes more"). Null: not about this, the rest of Abe answers.
 *
 * It keeps the thread: "the first 3 of the games you listed", "the second one, what's the name again", "add that to the group", "I really meant 12:45", and a
 * group that waits while something else is asked ("back to the group"). What it needs for that travels in the ask of its answers:
 * groupList (the apps it listed, in order), groupPick (the app just talked about), groupHeld (the request of a group that is not finished), groupMade (its id).
 *
 * guess: the rest of Abe did not understand either; the answer is then "Did you mean one of these?", never nothing.
 * Everything is inside the one function: the browser gets it as it is, next to assistantReply (assistant.js).
 */
export function abeGroups(input, ctx, guess) {
  const cfg = (ctx && ctx.config) || {}, groups = Array.isArray(cfg.appHours) ? cfg.appHours : [];
  // "A 3 minute leeway", "15 minutes grace": the minutes they can ask for on these apps. It was once taken for extra time for the whole phone.
  const SMALL = { one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, fifteen: 15, twenty: 20, thirty: 30 }, NMIN = "(\\d{1,3}|" + Object.keys(SMALL).join("|") + ")[\\s-]*min(?:ute)?s?", EASY = "(?:leeway|lee way|buffer|grace(?: period| time)?|wiggle room|slack)", LEAD = "(?:,|\\s|\\band\\b|\\bbut\\b|\\bwith\\b)*(?:\\b(?:give|allow|let|have|has|get|gets)\\s+(?:(?:him|her|them|it)\\s+)?)?(?:\\ban?\\s+)?";
  const askFor = (all, n) => ", they can ask for " + (SMALL[String(n).toLowerCase()] || n) + " more minutes", said0 = String(input || "");
  // "An hour", "half an hour", "2 hours", next to give, ask for or leeway: in minutes. ("Block it for an hour" is something else and stays.)
  const HOURS = "(half an hour|half hour|(?:an?|one|1) hour and a half|(?:an?|one|two|1|2)[\\s-]*(?:hours?|hrs?)(?: and a half)?)", inMin = (x) => { x = x.toLowerCase(); return (/^half/.test(x) ? 30 : (/^(?:two|2)/.test(x) ? 120 : 60) + (/and a half/.test(x) ? 30 : 0)) + " minutes"; };
  const first0 = said0.replace(new RegExp("\\b((?:give|gives|gets?|allow|let|asks?(?: me)? for|extra|with|have|has|another)\\s+(?:(?:him|her|them|it|the kid)\\s+)?(?:(?:only|just|up to|have|another|a|an extra)\\s+)*)" + HOURS + "\\b", "gi"), (all, a, h) => a.replace(/\ba\s+$/i, "") + inMin(h)).replace(new RegExp("\\b" + HOURS + "(?=(?:\\s+of)?\\s+" + EASY + "\\b)", "gi"), inMin).replace(new RegExp("(\\b" + EASY + "\\s+(?:of|for|is)\\s+)" + HOURS, "gi"), (all, a, h) => a + inMin(h));
  // "Give him an hour if he asks", "an hour leeway": he gets it at once. "He can ask for an hour": the parent answers.
  const instant = !/\b(?:can|may|could|must|should|has to|have to|let (?:him|her|them)) (?:only )?ask me\b|\bi(?:'ll| will)? (?:say|answer|decide|approve|choose)\b|\bto (?:ask|request)\b/i.test(said0) && (new RegExp("\\b" + EASY + "\\b", "i").test(said0) || /\bgive (?:him|her|them|it)\b/i.test(said0) || (/\b(?:if|when|whenever|once|every time) (?:he|she|they)(?:'s| is| are)? (?:asks?|asking|requests?|wants? more|press\w*)\b/i.test(said0) && /\b(?:gives?|gets?|open it|opens|let (?:him|her|them) (?:have|till|until|for)|grant)\b/i.test(said0)));
  const raw = first0.replace(new RegExp(LEAD + "\\b" + NMIN + "(?:\\s+of)?\\s+" + EASY + "\\b(?!\\s+to\\s+(?:ask|request))", "i"), askFor).replace(new RegExp(LEAD + EASY + "\\s+(?:of|for|is)\\s+" + NMIN, "i"), askFor)
    .replace(new RegExp("^(\\s*(?:please\\s+)?(?:block|close|lock|shut|disable|turn off)\\b.*?)(?:,|\\s|\\band\\b|\\bbut\\b)+(?:give|with|allow)\\s+(?:it\\s+)?(?:an?\\s+)?" + NMIN + "\\s*[.!]?\\s*$", "i"), (all, a, n) => a + askFor(all, n)), lee = raw !== first0;
  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const plain = (s) => String(s || "").toLowerCase().replace(/[’'“”"]/g, "").replace(/\b([ap])\.\s?m\b\.?/g, "$1m").replace(/(\d|[ap]m)\s*[-–]\s*(?=\d)/g, "$1 to ").replace(/[^a-z0-9: ]+/g, " ").replace(/\s+/g, " ")
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?= ?(?:o ?clock|am\b|pm\b))/g, (x) => NUM[x]).replace(/\b((?:from|to|til|till|until|at|between|past|after) )(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b(?! (?:apps?|games?|of|more|hours?|min|minutes?|times?))/g, (x, a, n) => a + NUM[n])
    .replace(/\b(1[0-2]|[1-9]) ?([0-5]\d)(?= ?(?:am|pm|to|till|til|until|and)\b)/g, "$1:$2").replace(/\b(to|till|til|until) (1[0-2]|[1-9])(?: )?([0-5]\d)(?= |$)(?! ?(?:min|more|apps?|games?))/g, "$1 $2:$3")
    .replace(/\b(?:a )?quarter to (\d{1,2})\b/g, (x, n) => ((+n + 10) % 12 + 1) + ":45").replace(/\b(?:a )?quarter (?:past|after) (\d{1,2})\b/g, "$1:15").replace(/\bhalf past (\d{1,2})\b/g, "$1:30")
    .replace(/(\d) ?in the morning\b/g, "$1 am").replace(/(\d) ?(?:at night|in the evening)\b/g, (x, n, i, all) => { const h = +(/(\d{1,2})(?::\d\d)?$/.exec(all.slice(0, i + 1)) || [0, 9])[1]; return n + (h === 12 || h < 5 ? " am" : " pm"); }).replace(/(\d) ?in the afternoon\b/g, "$1 pm").replace(/ ?\bo ?clock\b/g, " oclock").trim();
  const own = /group-apps:([A-Za-z0-9_.|]+)/.exec(raw);
  const g = plain(raw.replace(/group-apps:\S+/g, " ")).replace(/\b(?:and )?do a (?:deep |full |real )?search(?: with google| on google| online)?\b/g, " ").replace(/\s+/g, " ").trim();
  const seen = new Set(), apps = ((ctx && ctx.apps) || []).filter((a) => a && a.p && a.l && a.p !== "com.familymdm.agent" && !seen.has(a.p) && seen.add(a.p));
  const mine = apps.filter((a) => !a.s || (a.kind && a.kind !== "basic")).sort((a, b) => a.l.localeCompare(b.l));
  const kindNames = (ctx && ctx.kindNames) || [], title = (k) => (kindNames.find((x) => x[0] === k) || [k, "Other"])[1], byP = (p) => apps.find((a) => a.p === p), names = (l) => l.map((a) => a.l).join(", ");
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
  /** How many letters two words differ: "instgram" is Instagram. */
  const far = (a, b) => { let r = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(r[j] + 1, n[j - 1] + 1, r[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); r = n; } return r[b.length]; };
  const nearest = (w) => { w = plain(w); if (w.length < 5) return null; const l = mine.map((a) => [far(w, plain(a.l)), a]).sort((x, y) => x[0] - y[0])[0]; return l && l[0] <= (w.length > 7 ? 2 : 1) ? l[1] : null; };

  // ---- times ----
  const MIN = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)), gap = (a, b) => (MIN(b) - MIN(a) + 1440) % 1440;
  const say12 = (t) => { const [h, m] = t.split(":"); return (h % 12 || 12) + ":" + m + (h < 12 ? " AM" : " PM"); };
  const clock = (h, m, half) => String((h % 12) + (half === "pm" ? 12 : 0)).padStart(2, "0") + ":" + (m || "00");
  /** The runs of times in a sentence: "12:45 to 1", "11 pm to 6:30 am". A number alone counts only next to to/until/from. */
  const runs = (s) => {
    const allAm = /\b(?:everythings?|everything is|all of (?:it|them)(?: is| are)?|both(?: are| is)?|its all|theyre all) (?:is |are |in )?am\b/.test(s), out = [], re = /\b(midnight|noon|(\d{1,2})(?::([0-5]\d))?)(?: ?(am|pm))?(?: oclock)?(?: ?(am|pm))?(?![\w:])/g;
    let m, last = null;
    while ((m = re.exec(s))) {
      const end = m.index + m[0].length, before = s.slice(0, m.index), h = Number(m[2]), half = m[4] || m[5] || "";
      if (m[2] && (h > 24 || (!m[3] && !half && !/oclock/.test(m[0]) && /^ ?(?:more|extra|min|mins|minutes?|hours?|hrs?|apps?|games?|of|days?|times?|nights?|weeks?|percent)\b/.test(s.slice(end))))) continue;
      const t = { at: m.index, end, h, m: m[3] || "00", half: allAm && half !== "" ? "am" : half || (allAm ? "am" : ""), word: m[2] ? "" : m[1] };
      const sep = last && s.slice(last.end, m.index), joined = last && (/^ (?:to|until|till|til|through|thru) (?:like |about |around )?$/.test(sep) || (/^ and $/.test(sep) && /\b(?:between|from) (?:like |about |around )?$/.test(s.slice(0, last.at))));
      if (joined) out[out.length - 1].t.push(t);
      else if (m[3] || half || t.word || /oclock/.test(m[0]) || /\b(?:from|at|between|till|until|til) $/.test(before) || /^ (?:to|until|till|til) (?:midnight|noon|\d)/.test(s.slice(end))) out.push({ at: m.index, t: [t] });
      else continue;
      last = t;
    }
    for (const r of out) {
      const one = (t, night) => (t.word === "midnight" ? "00:00" : t.word === "noon" ? "12:00" : t.h > 12 ? String(t.h % 24).padStart(2, "0") + ":" + t.m : clock(t.h, t.m, t.half || night));
      const a = r.t[0], b = r.t[r.t.length - 1];
      // "10:55 to 11:55", both without AM or PM and one after the other: the same half of the day, the one that comes first from now.
      const am = a.h * 60 + Number(a.m), bm = b.h * 60 + Number(b.m), plainTwo = r.t.length === 2 && !a.half && !b.half && !a.word && !b.word && a.h >= 6 && a.h < 12 && b.h <= 12 && bm > am, clockNow = new Date(Number(ctx && ctx.now) || Date.now()), nm = clockNow.getHours() * 60 + clockNow.getMinutes();
      const wait = (x) => ((nm - x + 1440) % 1440 < bm - am ? 0 : (x - nm + 1440) % 1440), day = plainTwo && !/\b(?:nights?|tonight|evenings?)\b/.test(s) && wait(am) < wait(am + 720);
      // Without AM or PM these are nights: 9 to 7 is 9 PM to 7 AM, 12:45 to 7 is after midnight.
      r.from = one(a, r.t.length > 1 && b.half === "pm" && r.t.length === 2 && a.h % 12 < b.h % 12 ? "pm" : day ? "am" : a.h >= 6 && a.h < 12 ? "pm" : "am");
      r.to = one(b, a.half === "pm" && r.t.length === 2 && b.h % 12 >= (a.h % 12) + 2 ? "pm" : plainTwo && (b.h === 12) === day ? "pm" : "am");
      r.short = b.half || b.word ? r.to : [clock(b.h, b.m, "am"), clock(b.h, b.m, "pm")].sort((x, y) => gap(r.from, x) - gap(r.from, y))[0]; // "ask from 11 to 11:30"
      r.loose = !b.half && !b.word; r.two = r.t.length > 1 && (r.from !== r.to || r.t.length > 2); r.len = gap(r.from, r.to); r.pre = s.slice(Math.max(0, r.at - 60), r.at); r.post = s.slice(b.end, b.end + 60);
    }
    return out;
  };
  const ASKS = /\b(?:asks?|asking|asked|opens?|opening|option|try|tries|trying|requests?|requested|more time|extra|give|let|allow|wants?|begs?)\b/, LOCKS = /\b(?:lock\w*|clos\w*|shut\w*|(?:go|goes|be|turn\w*|stay\w*) off|off|block\w*|disabl\w*|restrict\w*|freeze|frozen|stop\w*|cut|(?:not|cant|cannot|dont|doesnt|shouldnt|wont|never|no) \w+)\b/, MEANT = /\b(?:i (?:really |actually )?meant|i mean|really mean|no wait|i was wrong|my mistake|scratch that|correction)\b/g;
  /** What the times of a sentence say: {from, to} closed, askTo: until when they may still ask; two: two different closed times were said, and it does not say which. */
  const times = (s) => {
    const rs = runs(s); let fix = -1, m; MEANT.lastIndex = 0;
    while ((m = MEANT.exec(s))) fix = m.index;
    const two = rs.filter((r) => r.two), after = fix < 0 ? [] : two.filter((r) => r.at > fix && r.len > 60);
    const nearAsk = (r) => { if (two.length === 1 && LOCKS.test(r.pre) && !ASKS.test(r.pre)) return false; if (/^ (?:then )?(?:he|she|they|the user) (?:can |could |may |is allowed to |are allowed to |should be able to |will be able to )?(?:ask|request)/.test(r.post)) return true; const w = r.pre.split(" "), i = w.map((x) => ASKS.test(x)).lastIndexOf(true), j = w.map((x) => LOCKS.test(x)).lastIndexOf(true); return i >= 0 && i >= j; };
    const isWin = (r) => nearAsk(r) && r.loose && gap(r.from, r.short) <= 180 && rs.some((y) => y !== r && y.two && y.len > 180);
    const long = two.filter((r) => r.len > 180 && !isWin(r)), locks = long.filter((r) => LOCKS.test(r.pre));
    const shut = after[after.length - 1] || (locks.length ? locks : long)[(locks.length ? locks : long).length - 1] || two.find((r) => !nearAsk(r) && !isWin(r)) || null;
    const others = after.length ? [] : long.filter((r) => shut && (r.from !== shut.from || r.to !== shut.to) && !nearAsk(r));
    const out = { from: shut && shut.from !== shut.to ? shut.from : "", to: shut && shut.from !== shut.to ? shut.to : "", askTo: "", two: others.length && !/\b(?:before|earlier) i said\b/.test(s) ? [{ from: others[0].from, to: others[0].to }, { from: shut.from, to: shut.to }] : null, askFrom: "" };
    const win = two.filter((r) => r !== shut && gap(r.from, r.short) <= 180 && nearAsk(r)).pop(), till = rs.filter((r) => !r.two && /\b(?:till|til|until|to) $/.test(r.pre + "") && /\b(?:open|opens|asks?|asking|asked|only|it|he|she|they|them|him|her|give|let|allow|requests?|extra|more)\b/.test(r.pre)).pop();
    if (win) { out.askTo = win.short; out.askFrom = win.from; }
    else if (till) out.askTo = till.from, out.loose = till.loose;
    const first = /\b(?:first|only (?:for|in|during)(?: the first)?) (\d{1,3}) ?min/.exec(s);
    if (!out.askTo && first && out.from && /\bask/.test(s)) { const n = (MIN(out.from) + Number(first[1])) % 1440; out.askTo = String(Math.floor(n / 60)).padStart(2, "0") + ":" + String(n % 60).padStart(2, "0"); }
    return out;
  };
  /** Hours of the night, or of the day: what a group is called, and "every night" or "every day". */
  const atNight = (x) => MIN(x.from) >= 1080 || MIN(x.from) < 300 || MIN(x.to) <= MIN(x.from), each = (x) => (atNight(x) ? "every night" : "every day");
  /** The asking time, only when it fits these hours ("1:15" after closing at 12:45 AM is 1:15 AM). */
  const fits = (t, x) => { if (!t) return ""; for (const c of [t, String((Number(t.slice(0, 2)) + 12) % 24).padStart(2, "0") + t.slice(2)]) if (gap(x.from, c) > 0 && gap(x.from, c) <= Math.min(180, gap(x.from, x.to))) return c; return ""; };

  const allIn = (x) => x.apps.concat((x.kinds || []).length ? mine.filter((a) => !groups.some((y) => y.apps.includes(a.p)) && (x.kinds.includes(a.kind) || (a.kind === "gambling" && x.kinds.includes("games"))) && !(x.not || []).includes(a.p)).map((a) => a.p) : []);
  // ---- what was talked about before ----
  const past = ((ctx && ctx.history) || []).slice(-14).reverse(), keepG = (y) => y.apps.length || (y.later || []).length || (y.kinds || []).length;
  let list = null, listKind = "", pickP = null, held = "", made = null;
  for (const e of past) { // the newest list
    if (e.me) continue;
    if (e.ask && e.ask.groupList) { list = e.ask.groupList; listKind = e.ask.groupKind || ""; break; }
    if (e.list && e.list.length) break; // another list is newer: not ours
    const numbered = [...String(e.text || "").matchAll(/(?:^|[\s(])(\d{1,3})\. ([^\n,]+?)(?= ✓|[,\n]|\.?$)/gm)].map((x) => apps.find((a) => a.l === x[2].replace(/ \(in .*\)$/, "").replace(/\.$/, "").trim())); // after the page was loaded again
    const old = !numbered.length && /^[^\n:(]+ \(\d+\): (.+)$/m.exec(String(e.text || "")); // "Games (31): Chess, Hole.io": how lists were said before
    if (old) { const l = old[1].replace(/\.$/, "").split(", ").map((x) => apps.find((a) => a.l === x.trim())).filter(Boolean); if (l.length > 1) { list = l.map((a) => a.p); break; } }
    if (numbered.length > 1 && numbered.filter(Boolean).length === numbered.length) { list = numbered.map((a) => a.p); break; }
  }
  for (const e of past.slice(0, 5)) if (e.ask && e.ask.groupPick) { pickP = e.ask.groupPick; break; }
  for (const e of past) { if (e.me ? /^(?:never ?mind|cancel|not now)$/i.test(String(e.text || "").trim()) : false) break; if (e.ask && e.ask.groupHeld) { held = e.ask.groupHeld; break; } if (e.ask && e.ask.groupMade) break; }
  for (const e of past) if (e.ask && e.ask.groupMade) { made = groups.find((x) => x.id === e.ask.groupMade) || null; break; }
  const heldPicks = held ? (/group-apps:([A-Za-z0-9_.|]+)/.exec(held) || ["", ""])[1].split("|").filter(Boolean) : [];
  const remember = (o) => ({ ...(list ? { groupList: list, groupKind: listKind } : {}), ...(pickP ? { groupPick: pickP } : {}), ...(held ? { groupHeld: held } : {}), ...o });
  const backBtn = held ? [{ label: "Back to the group", text: "back to the group" }] : [];
  const ORD = { first: 0, second: 1, third: 2, fourth: 3, fifth: 4, sixth: 5, seventh: 6, eighth: 7, ninth: 8, tenth: 9 }, N = "(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|couple)", num = (x) => (x === "couple" ? 2 : NUM[x] || Number(x));
  /** The apps meant by their place on the list: "the first 3", "the second app", "number 4 and 6", "all of them". */
  const refs = (s) => {
    if (!list || !list.length) return [];
    const out = [], add = (i) => { const a = byP(list[i]); if (a && !out.includes(a)) out.push(a); }, notTime = "(?! ?(?:more |extra )?(?:min|hour|time|night|day|week|half|oclock))";
    let m = new RegExp("\\b(first|top|last) " + N + "\\b" + notTime).exec(s);
    if (m) { const n = num(m[2]); for (let i = 0; i < Math.min(n, list.length); i++) add(m[1] === "last" ? list.length - Math.min(n, list.length) + i : i); return out; }
    m = /\b(?:numbers?|nr|no) (\d{1,2}(?:(?: and| to)? \d{1,2})*)\b/.exec(s);
    if (m) { const r = /^(\d+) to (\d+)$/.exec(m[1]); if (r) for (let i = +r[1]; i <= Math.min(+r[2], list.length); i++) add(i - 1); else for (const x of m[1].match(/\d+/g)) add(x - 1); return out; }
    if (/\b(?:all (?:of )?(?:them|these|those)|all the ones|every one of them)\b/.test(s)) { list.forEach((_, i) => add(i)); return out; }
    for (const x of s.matchAll(new RegExp("\\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\\d{1,2}(?:st|nd|rd|th))\\b" + notTime, "g"))) if (!/\b(?:at|just|for the|only the) $/.test(s.slice(0, x.index)) || /^ (?:app|one|game)/.test(s.slice(x.index + x[0].length))) add(x[1] in ORD ? ORD[x[1]] : parseInt(x[1], 10) - 1);
    if (/\bthe last (?:one|app|game)\b/.test(s)) add(list.length - 1);
    return out;
  };
  const meant = refs(g), THAT = /\b(?:that|this|it|that one|this one|that app|this app|that specific app)\b/;
  const again = held && !own ? (extra) => abeGroups(held + " " + extra, { ...ctx, history: [] }) : null;

  // ---- a page of the dashboard ("open the apps screen"), not something on the phone ----
  const PAGES = [[/^(?:all )?(?:the )?apps?$/, "apps", "main", "Apps"], [/^app rules$/, "apps", "rules", "Apps › Rules"], [/^(?:app )?updates?$/, "apps", "updates", "Apps › Updates"], [/^(?:app )?groups?$/, "time", "limits", "Time › App groups"], [/^(?:screen )?time(?: limits?)?$/, "time", "limits", "Screen time"],
    [/^(?:websites?|sites?|browser)$/, "browser", "main", "Websites"], [/^(?:web |browser |browsing )?history$/, "browser", "history", "Websites › History"], [/^calls?$/, "calls", "rules", "Calls & texts"], [/^call log$/, "calls", "calllog", "Call log"], [/^(?:texts?|text messages)$/, "calls", "texts", "Texts"], [/^contacts?$/, "calls", "contacts", "Contacts"],
    [/^(?:location|map|where he is)$/, "device", "location", "Location"], [/^(?:wi ?fi|internet)$/, "internet", "network", "Internet"], [/^alerts?$/, "safety", "msgalerts", "Alerts"], [/^health(?: check)?$/, "safety", "health", "Health check"], [/^screenshots?$/, "safety", "screenshots", "Screenshots"], [/^restrictions?$/, "security", "restrictions", "Restrictions"], [/^codes?$/, "security", "admincode", "Codes"], [/^(?:activity )?log$/, "overview", "log", "Activity log"]];
  const page = /^(?:please |can you |could you |abe )*(?:open|go to|take me to|bring me to|bring up|pull up|show me|show)(?: up)? (?:the |his |her |my )?(.+?) (?:screen|page|tab|section)(?: please| here| on the dashboard)?$/.exec(g), P = page && PAGES.find((x) => x[0].test(page[1]));
  if (P) return { say: "Here is " + P[3] + ", on the dashboard. If you meant something on the phone itself, say “on his phone”.", actions: [], open: { g: P[1], s: P[2] }, links: [{ label: "Open " + P[3], g: P[1], s: P[2] }] };

  const save = (next, words, extra) => ({ say: words, actions: [{ type: "config", patch: { appHours: next } }], links: link, ...(extra ? { ask: { question: "", optional: true, options: [], ...remember(extra), ...(extra.options ? {} : { options: backBtn }) } } : {}) });
  const lasts = (n) => (n % 60 ? n + (n === 1 ? " minute" : " minutes") : n === 60 ? "1 hour" : n / 60 + " hours");
  const askWords = (x) => (!x.ask ? "They can’t ask for more time." : x.askTo ? (x.auto ? "When they ask between " + say12(x.from) + " and " + say12(x.askTo) + " it opens right away, till " + say12(x.askTo) + ": the closer to " + say12(x.askTo) + ", the fewer minutes. After that there’s no asking." : "Between " + say12(x.from) + " and " + say12(x.askTo) + " they can ask for more time, with one choice: open till " + say12(x.askTo) + ". You say yes or no. After that there’s no asking.")
    : x.auto ? "Once a " + (atNight(x) ? "night" : "day") + " they get " + lasts(x.ask) + " more by just asking; after that it’s up to you." : "They can ask for " + lasts(x.ask) + " more, and you say yes or no.");
  const line1 = (x) => x.name + ": closed " + say12(x.from) + " to " + say12(x.to), later = (l) => (l.length ? " Not on the phone yet: " + l.join(", ") + ". " + (l.length === 1 ? "It joins" : "They join") + " the moment " + (l.length === 1 ? "it’s" : "they’re") + " installed." : "");

  // ---- "the second app on the list, what's the name again?" ----
  const wantsDo = /\b(?:add|put|move|include|make|create|close|lock\w*|block|open|allow|give|remove|delete|hide|group)\b/;
  if (!own && meant.length && !wantsDo.test(g) && !runs(g).length) return { say: meant.map((a) => (list.indexOf(a.p) + 1) + ". " + a.l + (a.kind && kindNames.length ? " (" + title(a.kind) + ")" : "")).join("\n") + (meant.length === 1 ? groupOfApp(meant[0].p) : ""), actions: [], ask: { question: "", optional: true, options: backBtn, ...remember({ groupPick: meant[0].p }) } };
  function groupOfApp(p) { const x = groups.find((y) => allIn(y).includes(p)); return x ? "\nIt’s in the group " + line1(x) + "." : ""; }

  // ---- back to the group that was waiting ----
  if (again && /\b(?:continue|go on|keep going|resume|carry on|back to (?:the|that|my) (?:other )?(?:group|list|one)|where were we|finish (?:it|that|the group))\b/.test(g)) return again("");

  // ---- a group that is there already ----
  const named = groups.filter((x) => (" " + g + " ").includes(" " + plain(x.name) + " ")).sort((a, b) => b.name.length - a.name.length)[0] || (/\b(?:the|that|this|my) (?:group|list)\b/.test(g) && !/\b(?:on|from|in) (?:the|that|this) list\b/.test(g.replace(/\bgroup\b.*/, "")) ? made || (groups.length === 1 ? groups[0] : null) : null);
  if (/^(?:what|which|show|list|see)\b.*\bgroups?\b/.test(g) && !meant.length && !/\b(?:whatsapp|chats?|text|make|create|status)\b/.test(g)) return {
    say: groups.length ? groups.map((x) => "• " + x.name + " (" + allIn(x).length + (allIn(x).length === 1 ? " app" : " apps") + ((x.kinds || []).length ? ", new ones of the kind join" : "") + "): closed " + say12(x.from) + " to " + say12(x.to) + (x.askTo ? ", they can ask till " + say12(x.askTo) : "")).join("\n") : "No groups yet. Say “make a group”, and I’ll show you the apps to pick from.", actions: [], links: link };
  const less = (y, x) => ({ ...y, apps: y.apps.filter((p) => !x.apps.includes(p)), ...(y.kinds ? { kinds: y.kinds.filter((k) => !(x.kinds || []).includes(k)) } : {}) });
  const put = (x) => groups.map((y) => (y.id === x.id ? x : less(y, x))).filter(keepG);
  const newId = (n) => "g" + ((Number(ctx && ctx.now) || Date.now()) + (n || 0)).toString(36), free = (first) => { const used = new Set(groups.map((x) => x.name.toLowerCase())); let n = first.slice(0, 40); for (let i = 2; used.has(n.toLowerCase()); i++) n = first.slice(0, 36) + " " + i; return n; };
  const MAKES = /\b(?:make|making|create|creating|start|set ?up|want|need|build|new)\b.*\b(?:groups?|app ?lists?|apps lists?|lists? of (?:the )?apps)\b/;
  const adds = /\b(?:add|put|include|move)\b/.test(g) && !own;
  if (adds && !MAKES.test(g) && !/\b(?:whatsapp|chat|text) group\b/.test(g)) {
    // "add that to the group, but that app should open till 1:15"
    const said = appsIn(g).filter((a) => !named || plain(a.l) !== plain(named.name)), found = said.length ? said : meant.length ? meant : THAT.test(g.replace(/\b(?:that|this|the) (?:group|list)\b/g, "")) && pickP && byP(pickP) ? [byP(pickP)] : [];
    const toGroup = /\b(?:groups?|(?:to|in|into|on) (?:the|that|this|my) list|in there|to there|to it)\b/.test(g), rawName = /^(?:please |ok |okay |and |also |now )*(?:add|put|include) (.+?) (?:to|in|into|on) (?:the |that |this |my )?/.exec(g);
    if ((toGroup || named) && (found.length || (named && rawName))) {
      const target = named || made || (groups.length === 1 ? groups[0] : null);
      if (!target && again && found.length) return abeGroups(held.replace(/group-apps:\S+/, "") + " group-apps:" + [...new Set(heldPicks.concat(found.map((a) => a.p)))].join("|"), { ...ctx, history: [] });
      if (!target && groups.length) return { say: "", actions: [], ask: { question: "Which group do you mean?", options: groups.map((x) => ({ label: line1(x), text: "add " + found.map((a) => a.l).join(" and ") + " to the group " + x.name })), ...remember({}) } };
      if (!target && found.length) return { say: "There’s no group yet, so I’ll start one with " + names(found) + ".", actions: [], ask: { question: "When does it close? Pick one, or type the hours, like “12:45 AM to 7 AM”.", ...remember({ groupHeld: "make a group group-apps:" + found.map((a) => a.p).join("|") }), options: hourChoices("make a group group-apps:" + found.map((a) => a.p).join("|")) } };
      if (target) {
        const t = times(g), askTo = fits(t.askTo, target);
        if (!found.length) { // not on the phone
          const w = rawName[1].replace(/^(?:the |an? )?(?:app |game )?(?:called |named )?/, "").trim(), close = nearest(w);
          if (!w || THAT.test(w) || w.split(" ").length > 4) return { say: "", actions: [], ask: { question: "Which app do you want in " + target.name + "?", options: mine.filter((a) => !target.apps.includes(a.p)).slice(0, 12).map((a) => ({ label: a.l, text: "add " + a.l + " to the group " + target.name, pkg: a.p })), ...remember({}) } };
          if (close) return { say: "", actions: [], ask: { question: "Did you mean " + close.l + "?", options: [{ label: "Yes, " + close.l, text: "add " + close.l + " to the group " + target.name }, { label: "No, another app", text: "never mind" }], ...remember({}) } };
          const nice = w.replace(/\b[a-z]/g, (x) => x.toUpperCase());
          return save(put({ ...target, later: [...new Set((target.later || []).concat(nice))] }), nice + " isn’t on the phone yet. I saved it in " + target.name + ": the moment it’s installed, it follows the same hours.", { groupMade: target.id });
        }
        if (t.askTo && !askTo) return { say: "", actions: [], ask: { question: target.name + " closes at " + say12(target.from) + ", so “open till " + say12(t.askTo) + "” doesn’t fit. Until when can they ask for more?", options: [15, 30, 60].map((n) => { const q = (MIN(target.from) + n) % 1440, c = String(Math.floor(q / 60)).padStart(2, "0") + ":" + String(q % 60).padStart(2, "0"); return { label: "Till " + say12(c), text: "add " + found.map((a) => a.l).join(" and ") + " to the group " + target.name + " but it opens till " + say12(c) }; }), ...remember({}) } };
        if (askTo && askTo !== target.askTo) { // its own time: the same hours, but a group of its own next to it
          const x = { ...target, id: newId(1), name: free(found.length === 1 ? found[0].l : target.name + " till " + say12(askTo)), apps: found.map((a) => a.p), later: [], ask: gap(target.from, askTo), askTo };
          return save(groups.map((y) => ({ ...y, apps: y.apps.filter((p) => !x.apps.includes(p)) })).filter(keepG).concat(x), names(found) + " closes together with " + target.name + ", " + say12(target.from) + " to " + say12(target.to) + ", but can open till " + say12(askTo) + ". Because of that different time it shows as its own group next to " + target.name + ".", { groupMade: target.id, groupPick: found[0].p });
        }
        const have = found.filter((a) => allIn(target).includes(a.p));
        if (have.length === found.length) return { say: names(found) + (have.length === 1 ? " is" : " are") + " in " + target.name + " already. Nothing changed.", actions: [], links: link };
        return save(put({ ...target, apps: [...new Set(target.apps.concat(found.map((a) => a.p)))] }), "Added to " + target.name + ": " + names(found) + "." + moved(found, target.id), { groupMade: target.id, groupPick: found[found.length - 1].p });
      }
    }
  }
  function moved(found, id) { const l = found.map((a) => [a, groups.find((y) => y.id !== id && y.apps.includes(a.p))]).filter((x) => x[1]); return l.length ? " " + l.map((x) => x[0].l + " was in " + x[1].name + " before, and moved over").join("; ") + ". (An app can only be in one group.)" : ""; }
  function hourChoices(keep) { return [["10 PM to 7 AM", "10 pm to 7 am"], ["11 PM to 7 AM", "11 pm to 7 am"], ["Midnight to 7 AM", "midnight to 7 am"], ["12:45 AM to 7 AM", "12:45 am to 7 am"], ["1 AM to 6 AM", "1 am to 6 am"]].map(([label, t]) => ({ label, text: keep + " from " + t })); }
  // "What do you want to call it?" was the last thing said: these words are the name. Also "rename Night apps to Shabbos".
  {
    const lastAsk = past.find((e) => !e.me), wantName = lastAsk && lastAsk.ask && lastAsk.ask.groupName ? groups.find((x) => x.id === lastAsk.ask.groupName) : null, typed = said0.trim().replace(/^["“”']+|["“”'.!]+$/g, "").trim();
    const tidy = (n) => n.trim().replace(/^["“”']+|["“”'.!]+$/g, "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40), call = /^(?:please |ok |okay |just )*(?:call|name) (?:it|this|that|them|the group|this group|that group) (.+)$/i.exec(typed) || /^(?:the |its |it's )?name (?:is|should be|will be) (.+)$/i.exec(typed);
    const to = /^(?:please |can you |could you )*(?:rename|change the name of|change the name for) (?:the )?(?:group )?(.+?) (?:to|into|as) (.+)$/i.exec(typed), from = to && (groups.find((x) => plain(x.name) === plain(to[1].replace(/ group$/i, ""))) || (/^(?:it|this|that|the group|group|this group|that group)$/i.test(to[1].trim()) ? wantName || made || (groups.length === 1 ? groups[0] : null) : null));
    const rename = (x, n) => { n = tidy(n); const same = groups.find((y) => y.id !== x.id && y.name.toLowerCase() === n.toLowerCase()); if (!n) return null; if (same) return { say: "You already have a group called " + same.name + ".", actions: [], ask: { question: "What do you want to call this one?", options: [{ label: "Keep “" + x.name + "”", text: "keep the name" }], ...remember({ groupMade: x.id, groupName: x.id }) } }; return save(put({ ...x, name: n }), "It’s called “" + n + "” now: closed " + say12(x.from) + " to " + say12(x.to) + ".", { groupMade: x.id }); };
    if (from) return rename(from, to[2]);
    if (to && /\bgroup\b/i.test(typed)) return { say: "I don’t see a group called " + to[1].replace(/ group$/i, "") + "." + (groups.length ? " There is: " + groups.map((x) => x.name).join(", ") + "." : ""), actions: [], links: link };
    if (call && (wantName || made)) return rename(wantName || made, call[1]);
    if (wantName && /^(?:keep (?:the|that|this) name|keep it|(?:its|thats|it is|that is) fine|no|nothing|leave it|skip|dont care|whatever)$/.test(g)) return { say: "OK, it stays “" + wantName.name + "”.", actions: [], links: link };
    if (wantName && typed && typed.length <= 40 && typed.split(/\s+/).length <= 5 && !own && !/[?\n]/.test(typed) && !runs(g).length && !/^(?:please |ok |okay |and |also |now |abe )*(?:block|unblock|allow|open|close|lock|unlock|give|make|create|add|remove|delete|undo|cancel|stop|turn|set|put|let|show|list|take|find|call|ring|change|limit|install|uninstall|hide|what|whats|how|where|why|who|when|which|can|could|is|are|do|does|did|will|he|she|they|i|im|never ?mind|yes|yeah|yep|ok|okay|sure|thanks?|thank|hi|hello|help|wait|back)\b/.test(g)) return rename(wantName, typed);
  }
  const T = times(g), span = T.from ? { from: T.from, to: T.to } : null, fixes = (MEANT.lastIndex = 0, MEANT.test(g));
  // "I really meant 12:45 AM to 7 AM", about the group just made or the one that is being made.
  if (!own && fixes && span && !MAKES.test(g) && !meant.length) {
    const old = runs(g).filter((r) => r.two && (r.from !== span.from || r.to !== span.to)), was = groups.find((y) => old.some((r) => r.from === y.from && r.to === y.to)); // "before I said 11 to 6:30": the group with those hours
    if (again && !was) return again("i meant from " + say12(span.from) + " to " + say12(span.to));
    const x = named || was || made;
    if (x) return save(put({ ...x, ...span, askTo: fits(T.askTo || x.askTo, span) || undefined }), "Got it. " + line1({ ...x, ...span }) + ", " + each(span) + ".", { groupMade: x.id });
  }
  if (named && !own && !MAKES.test(g)) {
    const more = /\b(\d{1,3}) ?(?:more )?(?:min|mins|minutes?)\b/.exec(g), found = appsIn(g).filter((a) => plain(a.l) !== plain(named.name));
    if (/^(?:please )?(?:delete|remove|cancel|stop)\b/.test(g) && !found.length && !meant.length) return save(groups.filter((x) => x.id !== named.id), "The group " + named.name + " is gone. Its apps don’t close at those hours any more.");
    if (more && /^(?:please )?(?:give|let|add)\b/.test(g) && !/\bask\b/.test(g)) return { say: named.name + " gets " + more[1] + " more minutes " + (atNight(named) ? "tonight." : "today."), actions: [{ type: "hoursMore", id: named.id, name: named.name, minutes: Math.min(240, Math.max(1, +more[1])) }], links: link };
    const out = found.length ? found : meant;
    if (out.length && /\b(?:remove|take)\b/.test(g)) { const left = { ...named, apps: named.apps.filter((p) => !out.some((a) => a.p === p)), ...((named.kinds || []).length ? { not: [...new Set((named.not || []).concat(out.map((a) => a.p)))] } : {}) }; return save(keepG(left) ? put(left) : groups.filter((x) => x.id !== named.id), "Out of " + named.name + ": " + names(out) + ".", { groupMade: named.id }); }
    const askTo = fits(T.askTo, span || named);
    if (span) return save(put({ ...named, ...span, ...(askTo ? { askTo, ask: gap(span.from, askTo) } : more && /\bask/.test(g) ? { ask: Math.min(120, Math.max(1, +more[1])), askTo: undefined } : { askTo: fits(named.askTo, span) || undefined }) }), named.name + " closes " + say12(span.from) + " to " + say12(span.to) + " now, " + each(span) + ".", { groupMade: named.id });
    if (askTo) return save(put({ ...named, askTo, ask: gap(named.from, askTo) }), named.name + ": " + askWords({ ...named, ask: 1, askTo }), { groupMade: named.id });
    if (more && /\bask\b/.test(g) && !out.length) { const x = { ...named, ask: Math.min(120, Math.max(1, +more[1])), askTo: undefined, auto: instant }; return save(put(x), named.name + ": " + askWords(x), { groupMade: named.id }); }
    if (/\bby (?:itself|themselves)\b|\bwithout (?:asking )?me\b/.test(g) && named.ask) return save(put({ ...named, auto: true }), named.name + ": " + askWords({ ...named, auto: true }), { groupMade: named.id });
  }

  // ---- a new group: which apps, when, and whether they may ask for more ----
  const before = past[0] && !past[0].me ? past[0] : past.find((e) => !e.me), waits = !own && !MAKES.test(g) && !meant.length && before && before.ask && before.ask.groupHeld && before.ask.groupWants === "hours" ? before.ask.groupHeld : "";
  const text = waits && span ? waits + " from " + say12(span.from) + " to " + say12(span.to) : "", full = text ? plain(text.replace(/group-apps:\S+/g, " ")) : g, pick = text ? /group-apps:([A-Za-z0-9_.|]+)/.exec(text) : own;
  // "block all games from 12:45 am to 7 am and when they ask for more give them only till 1 am", in any order and wording: apps + hours + (asking).
  const VERB = /\b(?:block|lock|close|shut|turn|disable|restrict|freeze|stop|cut|limit|put|keep|make|set)\w*\b|\b(?:closed|locked|blocked|off|unavailable|frozen)\b|\b(?:no|not|cant|cannot|dont|doesnt|shouldnt|wont|never)\b/;
  const DAYS = /\b(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|weekdays?|weekends?|today|tonight|tomorrow|this week|next week|shabb\w*|school|bedtime|for (?:an?|\d+|the next) (?:hours?|days?|weeks?|min\w*))\b/, ASKED = /\b(?:asks?|asking|asked|requests?|requested|more time|extra time|wants? more|(?:give|let|allow) (?:him|her|them|it)|\d+ more)\b/;
  const main = g.split(/\b(?:and |but |then )?(?:if|when|whenever|once|in case|unless) (?:he|she|they|the user|somebody|someone)\b/), ASKPART = /\b(?:and |but |then )*(?:(?:only |just )?(?:give|let|allow) (?:him|her|them) (?:only |just )?(?:(?:to )?(?:ask|request)|till|til|until|an? |another |\d+).*|(?:he|she|they)s? (?:(?:is|are|can|could|may|be|should|only|also|still|able|allowed|to) )*(?:ask|request).*)$/, subject = main[0].replace(ASKPART, " ");
  const closeKinds = kindIn(subject.replace(/\b(?:at|every) night\b/g, "")), leftOut = /\b(?:except|besides|other than|but not|not including|apart from|excluding|aside from)(?: for)? (.+)$/.exec(subject), closeApps = appsIn(leftOut ? subject.slice(0, leftOut.index) : subject), few = closeApps.length ? closeApps.length : closeKinds.length ? 2 : 0;
  const closes = !own && !waits && !meant.length && (span || lee) && few && !named && VERB.test(g) && !DAYS.test(lee ? subject.replace(/\b(?:today|tonight)\b|\bfor (?:an?|\d+|the next) (?:hours?|min\w*)\b/g, " ") : subject) && !/\b(?:bedtime|school|set ?up|filter)\b/.test(g) && !/\b(?:websites?|sites?|pages?|internet|wi ?fi|notifications?|videos? of|pictures?|sound|volume|updates?|calls?|the (?:whole )?(?:phone|screen|device))\b/.test(subject.replace(/\bon (?:the|his|her|their|this) (?:phone|device)\b/g, " ")) && (few > 1 || ASKED.test(g));
  const byRefs = !pick && meant.length && (span || T.askTo || LOCKS.test(g) || MAKES.test(g) || /\bgroups?\b/.test(g)) && !/^(?:please )?(?:block|allow|open|hide|remove|delete)\b/.test(g);
  if (lee && few && !closes && !named && !own && !pick && !byRefs && !MAKES.test(full)) return { say: "I changed nothing. Extra minutes to ask for go with apps that close at the same hours every day. Tell me the app and the hours, like “block " + (closeApps[0] || { l: "Chrome" }).l + " from 9 PM to 7 AM, they can ask for 15 more minutes”.", actions: [], links: link };
  if (pick || byRefs || closes || (MAKES.test(full) && !/\b(?:whatsapp|chats?|text|contacts?|phones?|status|videos?|songs?|websites?|sites?)\b/.test(full.replace(/\b(?:on|from|of) (?:the|his|her|this|their|my) phones?\b/g, "")))) {
    const F = text ? times(full) : T, openOnly = !pick && /\b(?:only (?:be )?(?:open|opens|use|used|play|work|works|available|allowed|allow)|(?:open|use|play|work|works|available|allowed|allow|used)\b[a-z ]{0,30}\bonly) (?:it |them |\w+ ){0,3}(?:from|between)\b/.test(full) && !/\bask/.test(full), hrs = F.from ? (openOnly ? { from: F.to, to: F.from } : { from: F.from, to: F.to }) : null, base = text || raw, mark = pick ? "group-apps:" + pick[1] : "";
    const but = /\b(?:except|besides|other than|but not|not including|apart from|excluding|aside from)(?: for)? (.+)$/.exec(full), toks = pick ? pick[1].split("|") : [], tok = (k) => toks.filter((x) => x.startsWith(k + ".")).map((x) => x.slice(k.length + 1)), not = (but ? appsIn(but[1]).map((a) => a.p) : []).concat(tok("not")), half = but ? full.slice(0, but.index) : full;
    const kinds = pick || byRefs ? [] : closes ? (closeApps.length && !closeKinds.some((k) => new RegExp("\\b(?:all|every|and|the) (?:the |his |her |their )?" + WORDS[k] + "\\b").test(subject)) ? [] : closeKinds) : kindIn(half.replace(/\b(?:at|every) night\b/g, "")).filter((k) => new RegExp("\\b(?:all|every|with|of|for)\\b[a-z ]*\\b" + WORDS[k] + "\\b").test(half));
    let found = pick ? apps.filter((a) => pick[1].split("|").includes(a.p)) : byRefs ? meant : [...new Set((closes ? closeApps.filter((a) => half.includes(plain(a.l))) : appsIn(half)).concat(kinds.length ? mine.filter((a) => kinds.includes(a.kind)) : []))].filter((a) => !not.includes(a.p));
    const whole = pick ? kindNames.map((k) => k[0]).filter((k) => pick[1].split("|").includes("kind." + k)) : kinds; // all of a kind: new ones too
    if (pick) for (const a of mine) if (whole.includes(a.kind) && !found.includes(a) && !not.includes(a.p) && !groups.some((y) => y.apps.includes(a.p))) found.push(a);
    // Names in the sentence that are not on the phone: a typing mistake, or an app that comes later.
    const coming = []; { const w = /\bwith (.+?)(?= (?:from|between|that|which|to|and (?:he|she|they)|closed|every)\b|$)/.exec(plain(base.replace(/group-apps:\S+/g, " ").replace(/,/g, " qqq "))); if (w && !kinds.length && !byRefs && !closes) for (const n of w[1].split(/ (?:qqq|and|or|plus) |qqq/).map((x) => x.replace(/qqq/g, "").trim()).filter(Boolean)) {
      if (n.split(" ").length > 3 || appsIn(n).length || kindIn(n).length || /^(?:\d+|all|some|the|these|those|them|a few|apps?|\w+ apps?|hours?|times?)$/.test(n) || /\b(?:app|apps|min|minutes|option|hours?|time|times|name|button)\b/.test(n)) continue;
      const near = nearest(n); if (near) { if (!found.includes(near)) found.push(near); } else if (n.length > 2) coming.push(n.replace(/\b[a-z]/g, (x) => x.toUpperCase())); } }
    if (!mine.length) return none("The phone hasn’t sent its list of apps yet.");
    if (F.two && !pick) return { say: "", actions: [], ask: { question: "You said two different times. Which one did you mean?", options: F.two.map((x) => ({ label: "Closed " + say12(x.from) + " to " + say12(x.to), text: base + " i meant from " + say12(x.from) + " to " + say12(x.to) })), ...remember({}) } };
    const no = /\b(?:cant|cannot|can not|not (?:be )?(?:allowed|able) to|dont let (?:him|her|them)|shouldnt(?: be able to)?|should not(?: be able to)?|never|no|without) (?:even )?(?:ask(?!ing me)|requests?|more time|extra time|extensions?)/.test(full), more = /\b(\d{1,3}) ?(?:more |extra )?(?:min|mins|minutes?)\b/.exec(full), auto = /\b(?:by itself|automatic(?:ally)?|without (?:asking )?me|on its own|no need to ask me)\b/.test(full) || instant;
    const askTo = hrs && !no ? fits(F.askTo, hrs) : "", ask = no ? 0 : askTo ? gap(hrs.from, askTo) : more ? Math.min(120, Math.max(1, +more[1])) : 15, rules = (x) => (!no && !askTo && !more && !auto) || (x.ask === ask && (x.askTo || "") === askTo && !!x.auto === (auto && !no));
    const said = /\b(?:called|named|name it|call it) ([a-z0-9 ]+?)(?= (?:with|of|from|that|and|for|at|which|between)\b|$)/.exec(full);
    const far = (p, q) => Math.min(gap(p, q), gap(q, p)), into = tok("in")[0] || "", wide = tok("wide")[0] || "", apart = !!said || into === "new" || /\b(?:another|separate|different|new|own) (?:group|one|list)\b/.test(full) && /\b(?:another|separate|different|its own|their own)\b/.test(full);
    const near = hrs && !apart ? groups.filter((x) => far(x.from, hrs.from) <= 90 && far(x.to, hrs.to) <= 90 && rules(x)) : [], twin = groups.find((x) => x.id === (into || wide)) || near.find((x) => x.from === hrs.from && x.to === hrs.to) || null;
    const again2 = (more) => base.replace(/group-apps:\S+/g, " ").replace(/\b(?:first|last|second|third|numbers?)\b/gi, "").replace(/\s+/g, " ").trim() + " group-apps:" + [...new Set(found.map((a) => a.p).concat(whole.map((k) => "kind." + k), not.map((p) => "not." + p), toks.filter((x) => /^(?:some|in|wide)\./.test(x)), more))].join("|");
    if (hrs && found.length && !tok("some").length) {
      // Ticked all of a kind, or all but a few: maybe they mean the kind, with the ones that come later.
      const most = pick ? kindNames.map((k) => { const all = mine.filter((a) => a.kind === k[0] && !groups.some((y) => y.apps.includes(a.p))), miss = all.filter((a) => !found.includes(a)); return { k: k[0], n: all.length - miss.length, miss }; }).filter((x) => x.n >= 2 && x.n + x.miss.length >= 3 && x.miss.length <= Math.max(1, Math.floor((x.n + x.miss.length) / 4)) && !whole.includes(x.k)) : [];
      if (most.length) {
        const miss = most.flatMap((x) => x.miss), ks = most.map((x) => "kind." + x.k), words = most.map((x) => title(x.k) + (x.miss.length ? " (all but " + names(x.miss) + ")" : "")).join(", ");
        return { say: "", actions: [], asked: raw, ask: { question: "You picked " + (miss.length ? "almost every app" : "every app") + " of: " + words + ". Do you want the whole kind in the group, so new ones join by themselves?", ...remember({}),
          options: (miss.length ? [{ label: "The whole kind, besides " + (miss.length > 2 ? "those " + miss.length : names(miss)), text: again2(ks.concat(miss.map((a) => "not." + a.p), "some.1")) }, { label: "The whole kind, " + (miss.length > 2 ? "those " + miss.length : names(miss)) + " too", text: again2(ks.concat("some.1")) }] : [{ label: "Yes, the whole kind", text: again2(ks.concat("some.1")) }]).concat({ label: "Only what I picked", text: again2(["some.1"]) }) } };
      }
    }
    if (near.length && !into && !wide && (found.some((a) => !near.some((x) => allIn(x).includes(a.p))) || whole.some((k) => !near.some((x) => (x.kinds || []).includes(k))))) {
      const same = (x) => x.from === hrs.from && x.to === hrs.to;
      return { say: (names(found) || whole.map(title).join(", ")) + ": closed " + say12(hrs.from) + " to " + say12(hrs.to) + ".", actions: [], asked: raw, ask: { question: "You have " + (near.length === 1 ? "a group" : "groups") + " with " + (near.every(same) ? "the same" : "nearly the same") + " hours. Where should " + (found.length === 1 ? "it" : "they") + " go?", ...remember({}),
        options: near.slice(0, 5).flatMap((x) => [{ label: "Into " + line1(x) + " (" + allIn(x).length + " apps)", text: again2(["in." + x.id]) }].concat(same(x) ? [] : [{ label: "Into " + x.name + ", and make it " + say12(hrs.from) + " to " + say12(hrs.to), text: again2(["wide." + x.id]) }])).concat({ label: "A new group, " + say12(hrs.from) + " to " + say12(hrs.to), text: again2(["in.new"]) }) } };
    }
    if (!found.length && !coming.length && !(whole.length && hrs)) {
      // Apps that are in a group already are not shown again: only what is still free.
      const order = kindNames.map((k) => k[0]), place = (a) => { const i = order.indexOf(a.kind); return i < 0 ? 99 : i; }, taken = new Set(groups.flatMap(allIn));
      const open = mine.filter((a) => !taken.has(a.p)).sort((a, b) => place(a) - place(b) || a.l.localeCompare(b.l)), left = groups.filter((x) => allIn(x).length).map((x) => "• " + line1(x) + ": " + allIn(x).map((p) => (byP(p) || { l: p }).l).join(", "));
      if (!open.length) return { say: "Every app is in a group already:\n" + left.join("\n"), actions: [], links: link };
      return { say: (twin ? "You already have a group with exactly these hours, " + twin.name + ". What you tick now goes into that one.\n" : "") + (left.length ? "Not shown, because " + (taken.size === 1 ? "it’s" : "they’re") + " in a group already:\n" + left.join("\n") : ""), actions: [], asked: raw,
        ask: { question: "Which apps go in the group? Tick them and press the button.", options: open.map((a) => ({ label: a.l + (a.kind ? " · " + title(a.kind) : ""), value: a.p, pkg: a.p })), groupList: open.map((a) => a.p), groupHeld: base.replace(/\s+$/, ""), multi: { done: "These apps", text: base.replace(/\s+$/, "") + " group-apps:{list}", none: "never mind", noneLabel: "Cancel" } } };
    }
    if (!hrs) {
      const keep = pick ? base : (byRefs ? base.replace(/\b(?:first|last|second|third|numbers?)\b/gi, "") : base) + " group-apps:" + found.map((a) => a.p).concat(whole.map((k) => "kind." + k)).join("|");
      return { say: (names(found) || coming.join(", ")) + ".", actions: [], asked: raw, ask: { question: "When do they close? Pick one, or type the hours, like “12:45 AM to 7 AM”.", options: hourChoices(keep).concat(lee && !pick && found.length === 1 ? [{ label: "Close it now, no asking hours", text: "block " + found[0].l }] : []), ...remember({ groupHeld: keep, groupWants: "hours" }) } };
    }
    const kindsOf = [...new Set(found.map((a) => a.kind))], x = twin ? { ...twin, ...(wide ? { ...hrs, askTo: fits(twin.askTo, hrs) || undefined } : {}), apps: [...new Set(twin.apps.concat(found.map((a) => a.p)))].slice(0, 100), later: [...new Set((twin.later || []).concat(coming))], ...(whole.length || twin.kinds ? { kinds: [...new Set((twin.kinds || []).concat(whole))], not: [...new Set((twin.not || []).concat(not))].filter((p) => !found.some((a) => a.p === p)) } : {}) }
      : { id: newId(), name: free(said ? said[1].replace(/\b[a-z]/g, (c) => c.toUpperCase()) : (kinds.length === 1 || ((byRefs || whole.length) && kindsOf.length === 1 && kindsOf[0])) ? title(kinds[0] || kindsOf[0]) : atNight(hrs) ? "Night apps" : found.length === 1 ? found[0].l + " hours" : "Daytime apps"), apps: found.map((a) => a.p).slice(0, 100), ...hrs, ask, auto: auto && !no, ...(askTo ? { askTo } : {}), ...(coming.length ? { later: coming } : {}), ...(whole.length ? { kinds: whole, ...(not.length ? { not } : {}) } : {}) };
    if (twin && !wide && x.apps.length === twin.apps.length && !coming.length && (x.kinds || []).length === (twin.kinds || []).length) return { say: "You already have this: " + line1(twin) + ", with " + names(found) + ". Nothing changed.", actions: [], links: link, ask: { question: "", optional: true, options: [{ label: "Pick more apps for it", text: "make a group from " + say12(twin.from) + " to " + say12(twin.to) }], ...remember({ groupMade: twin.id }) } };
    const rest = twin ? put(x) : groups.map((y) => less(y, x)).filter(keepG).concat(x), waiting = byRefs && held ? held : "";
    const what = twin ? "Added to " + twin.name + ", closed " + say12(x.from) + " to " + say12(x.to) + ": " + (names(found.filter((a) => !twin.apps.includes(a.p))) || whole.map(title).join(", ") || "nothing new") + "." + (whole.length ? " Any new app of that kind joins by itself." : "") : "Done. The group “" + x.name + "” closes " + each(hrs) + " from " + say12(hrs.from) + " to " + say12(hrs.to) + (found.length ? ": " + names(found) : "") + ". " + (whole.length ? "Any new app of that kind joins by itself. " : "") + "The rest of the phone keeps working. " + askWords(x);
    const r = save(rest, what + moved(found, x.id) + later(coming));
    const opts = (waiting ? [{ label: "Back to the other group", text: "back to the other group" }] : []).concat(x.ask && !x.auto ? [{ label: "Open by itself when they ask", text: "the group " + x.name + " opens by itself" }] : []);
    const nameIt = !twin && !said && !waiting; // it works already; only the name is still asked
    r.ask = { question: nameIt ? "What do you want to call it? Type a name." : "", optional: true, options: (nameIt ? [{ label: "Keep “" + x.name + "”", text: "keep the name" }] : []).concat(opts), groupMade: x.id, ...(nameIt ? { groupName: x.id } : {}), ...(list && byRefs ? { groupList: list, groupKind: listKind } : {}), ...(waiting ? { groupHeld: waiting } : {}) };
    return r;
  }

  // ---- gambling: the apps (a kind of their own) and, where the kinds of websites are chosen one by one, the websites too ----
  if (/^(?:please |can you |could you |abe )*(?:block|close|stop|ban|no|shut)\b.*\b(?:gambling|casinos?|betting)\b/.test(g) && !/\b(?:sites?|websites?|pages?|for|until|from|except|but|ask|videos?)\b/.test(g)) {
    const now = cfg.blockAppGroups || [], sites = cfg.browserFilter === "custom" && !/\bapps?\b/.test(g), fk = cfg.filterKinds || ["adult"], l = mine.filter((a) => a.kind === "gambling");
    return { say: "Gambling is closed: " + (l.length ? "the apps " + l.map((a) => a.l).join(", ") : "no gambling app is on this phone now") + ", and any that is installed later" + (sites ? ", and gambling websites" : "") + ".",
      actions: [{ type: "config", patch: { blockAppGroups: [...new Set(now.concat("gambling"))], ...(sites ? { filterKinds: [...new Set(fk.concat("gambling"))] } : {}) } }] };
  }

  // ---- what is on the phone ----
  const kinds = kindIn(g), mark = (a) => { const x = groups.find((y) => y.apps.includes(a.p)); return a.l + (heldPicks.includes(a.p) ? " ✓" : "") + (x ? " (in " + x.name + ")" : ""); };
  const listed = (say, l, k, extra) => ({ say, actions: [], why: "sorted by what kind of app each one is", ask: { question: "", optional: true, options: (extra || []).concat(backBtn), ...remember({ groupList: l.map((a) => a.p), groupKind: k || "", groupPick: undefined }) } });
  // "the ones in the games category that I just listed, tell me while you put the others on hold": a question in the middle of making a group.
  const aside = kindsKnown && kinds.length && /\b(?:tell me|show me|list|what|which|whats)\b/.test(g) && (/\bcategor(?:y|ies)\b/.test(g) || /\bon hold\b/.test(g) || (held && /\b(?:i (?:just )?(?:listed|picked|chose)|on there|in there)\b/.test(g)));
  if (aside) {
    const l = kinds.flatMap((k) => mine.filter((a) => a.kind === k)), sure = heldPicks.length && l.some((a) => heldPicks.includes(a.p));
    return listed((l.length ? title(kinds[0]) + " on this phone:\n" + l.map((a, i) => (i + 1) + ". " + mark(a)).join("\n") : "No " + title(kinds[0]).toLowerCase() + " apps on this phone.") + (sure ? "\n(✓ = you picked it for the group.)" : "") + (held ? "\nThe group is on hold. Nothing is lost." : ""), l, kinds[0]);
  }
  if (/\b(?:logos?|icons?|pictures? of (?:them|the apps)|what (?:do )?they look like)\b/.test(g) && (/\b(?:show|see|what|where|give|gave|get|with|want|need|add|put|have|display|bring|send|include|missing|didnt)\b/.test(g) || g.split(" ").length < 5) && !/\b(?:block|allow|hide|change|remove|home screen|lockguard)\b/.test(g) && mine.length) {
    const l = kinds.length ? mine.filter((a) => kinds.includes(a.kind)) : list && list.length ? list.map(byP).filter(Boolean) : mine;
    return listed((kinds.length ? title(kinds[0]) : l === mine ? "All the apps" : "Here they are") + ", with their icons:\n" + l.map((a, i) => (i + 1) + ". " + mark(a)).join("\n"), l, kinds[0] || listKind);
  }
  if (!guess && mine.length && kindsKnown && !/\b(?:block\w*|allow\w*|unblock\w*|install\w*|new|used?|using|most|time|limit\w*|should|safe|good|bad|recommend\w*|suggest\w*|best|update\w*|online|websites?|sites?|pages?|channels?|closed?|open(?:ed)?|hidden|locked|today|yesterday|week|search\w*|watch\w*|played|playing)\b/.test(g)) {
    const asksList = /^(?:please |can you |could you |abe |ok |okay |so |and )*(?:list|show|tell|give|what|which|whats|what are|do|does|how many)\b/.test(g), onPhone = /\b(?:on (?:the|this|his|her|their|my) (?:phone|device|tablet)|on (?:it|there)|(?:does|do|did) (?:he|she|they|it)|(?:he|she|they) (?:has|have|got)|have|installed|apps?)\b/.test(g);
    if (asksList && onPhone && kinds.length && !appsIn(g).length) {
      const all = kinds.flatMap((k) => mine.filter((a) => a.kind === k)); let n = 0; // (the page puts each app's icon next to its number)
      return listed(kinds.map((k) => { const l = mine.filter((a) => a.kind === k); return l.length ? title(k) + " (" + l.length + "):\n" + l.map((a) => ++n + ". " + mark(a)).join("\n") : "No " + title(k).toLowerCase() + " apps on this phone."; }).join("\n") + (held ? "\nThe group is on hold. Nothing is lost." : ""), all, kinds[0]);
    }
    if (/^(?:please |can you |could you |abe |ok |okay |so )*(?:list|show|tell|give|what|which|whats|what are)\b/.test(g) && /\b(?:all|every|list|what|which|whats)\b.*\bapps\b/.test(g) && !kinds.length && !appsIn(g).length && /\b(?:all|every|on (?:the|this|his|her|their|my) (?:phone|device|tablet)|(?:he|she|they) (?:has|have|got)|does (?:he|she) have|are there|installed|list)\b/.test(g)) {
      const order = kindNames.map((k) => k[0]), by = order.map((k) => [title(k), mine.filter((a) => a.kind === k)]).filter((x) => x[1].length), other = mine.filter((a) => !order.includes(a.kind));
      if (other.length) by.push(["Other", other]);
      let n = 0;
      return listed(mine.length + " apps on this phone:\n" + by.map((x) => x[0] + ":\n" + x[1].map((a) => ++n + ". " + mark(a)).join("\n")).join("\n"), by.flatMap((x) => x[1]), "", [{ label: "Make a group from them", text: "make a group" }]);
    }
    const is = /^is (.+)$/.exec(g), a = is && appsIn(g)[0];
    if (a && a.kind && kinds.length && new RegExp("\\b(?:a |an |part of |under |in )?" + WORDS[kinds[kinds.length - 1]] + "(?: apps?)?$").test(g)) {
      const k = kinds[kinds.length - 1];
      return none(a.kind === k ? "Yes, " + a.l + " is under " + title(k) + " here." : "Here " + a.l + " is under " + title(a.kind) + ", not " + title(k) + ". Closing " + title(k) + " leaves it open. In a group you can put it with any apps you like.");
    }
  }

  // ---- not sure: "Did you mean one of these?" ----
  const about = appsIn(g).slice(0, 2).concat(meant.slice(0, 2)), near = about.length ? [] : g.split(" ").map(nearest).filter(Boolean).slice(0, 2), hit = [...new Set(about.concat(near, about.length || near.length || !(THAT.test(g) && pickP) ? [] : [byP(pickP)]))].filter(Boolean), when = span ? " from " + say12(span.from) + " to " + say12(span.to) : "";
  if (!guess && !(meant.length && wantsDo.test(g))) return null;
  const o = [];
  if (hit.length) { const n = hit.map((a) => a.l).join(" and "), target = named || made || groups[0]; if (target) o.push(["Add " + n + " to " + target.name, "add " + n + " to the group " + target.name]); o.push(["Close " + n + " every night" + (when || " at set hours"), "make a group with " + n + when]); for (const a of hit) o.push(["Block " + a.l, "block " + a.l], ["Allow " + a.l, "allow " + a.l]); }
  else if (named || (groups.length && /\bgroups?\b/.test(g))) for (const x of named ? [named] : groups.slice(0, 3)) o.push(["15 more minutes for " + x.name, "give the group " + x.name + " 15 more minutes"], ["Delete " + x.name, "delete the group " + x.name]);
  if (!hit.length && kinds.length) o.push(["What " + title(kinds[0]).toLowerCase() + " apps are there?", "what " + kinds[0] + " apps are on the phone"], ["Close all of them at night", "make a group with all " + kinds[0] + " apps" + when]);
  if (!hit.length && !kinds.length) { if (when || !o.length) o.push(["Make a group of apps that closes" + (when || " at night"), "make a group" + when]); if (!when) o.push(["List all the apps", "list all the apps on the phone"], ["What groups are there?", "what groups are there"]); }
  return { say: "", actions: [], ask: { question: "I want to get this right. Did you mean one of these?", options: o.slice(0, 6).map(([label, t]) => ({ label, text: t })).concat(backBtn), ...remember(hit.length ? { groupPick: hit[0].p } : {}) } };
}
