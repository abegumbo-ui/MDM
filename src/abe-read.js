// Abe reading the web: what a page is and whether it is fine for a child, and a web search summed up in plain words.
// All of it runs where Abe runs (the parent's browser, or the phone app), not on the Pi: the Pi (or the phone) only
// fetches the raw page. Everything is inside the one function, so the browser gets it as it is (ABE_READ_JS).
// The phone app's PageCheck.java judges pages the same way (same word lists, same counting): keep them in step.

export function abeReaderKit(LEX) {
  const ENT = { amp: "&", quot: "\"", apos: "'", lt: "<", gt: ">", nbsp: " ", "#39": "'", "#x27": "'", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…" };
  const decode = (s) => String(s || "").replace(/&(#\d+|#x[0-9a-f]+|[a-z]+\d*);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (ENT[k] !== undefined) return ENT[k];
    if (k[0] === "#") { const n = k[1] === "x" ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : " "; }
    return m;
  });
  const strip = (s) => decode(String(s || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
  const ADULT = /\b(porn\w*|xxx|nsfw|hentai|nude\w*|naked|sex\w*|escort\w*|onlyfans|camgirl\w*|erotic\w*)\b/i;

  /** A page's raw HTML -> what a person would read on it, plus what is on it besides words. */
  function readHtml(html, url) {
    html = String(html || "").slice(0, 600000);
    const meta = (name) => {
      const m = new RegExp("<meta\\b[^>]*(?:name|property)\\s*=\\s*[\"']" + name + "[\"'][^>]*>", "i").exec(html);
      const c = m && /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[0]);
      return c ? strip(c[1] !== undefined ? c[1] : c[2]) : "";
    };
    const title = strip((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || meta("og:title")).slice(0, 200);
    const description = (meta("description") || meta("og:description")).slice(0, 400);
    const body = html.replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ");
    const text = strip(body.replace(/<\/(p|div|li|h\d|tr|br|section|article)>/gi, ". ")).replace(/(\. ){2,}/g, ". ").slice(0, 60000);
    const count = (re) => (body.match(re) || []).length;
    // The first real paragraph (not menus or buttons): what the page is about, in its own words.
    let lead = "";
    for (const m of body.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) { const s = strip(m[1]); if (s.length >= 80 && !/[{}|]{2}|^\W/.test(s) && (s.match(/[a-z]/gi) || []).length > s.length * 0.6) { lead = s.slice(0, 500); break; } }
    return {
      url: url || "", title, description, text, lead,
      lang: ((/<html[^>]+lang=["']?([a-z]{2})/i.exec(html) || [])[1] || "").toLowerCase(),
      pictures: count(/<img\b/gi),
      videos: count(/<video\b/gi) + count(/<iframe[^>]+(youtube\.com|youtube-nocookie\.com|vimeo\.com|dailymotion\.com|twitch\.tv)/gi),
      login: /<input[^>]+type=["']?password/i.test(body),
      comments: /\b(comments?|replies|reply|join the discussion|leave a comment)\b/i.test(text) && /<(textarea|form)\b/i.test(body),
      adultMeta: /<meta[^>]+name=["']rating["'][^>]+content=["'](adult|mature|rta-5042-1996-1400-1577-rta)/i.test(html),
    };
  }

  // Word lists in one form both copies (here and PageCheck.java) read the same way: lower case, anything that isn't a
  // letter, digit or "+" is a space, padded with spaces; a word is found at " word " ("~" at the end: " word...").
  const norm = (s) => " " + String(s || "").toLowerCase().replace(/[^a-z0-9+]+/g, " ").trim() + " ";
  function found(hay, term) {
    const pre = term.endsWith("~");
    const t = norm(pre ? term.slice(0, -1) : term).trimEnd();
    const needle = pre ? t : t + " ";
    let n = 0, i = hay.indexOf(needle);
    while (i >= 0 && n < 5) { n++; i = hay.indexOf(needle, i + needle.length - 1); }
    return n;
  }
  const hostOf = (u) => { try { return new URL(u).hostname.toLowerCase().replace(/^www\./, ""); } catch (e) { return ""; } };
  const onDomain = (host, list) => (list || []).some((d) => d[0] === "." ? host.endsWith(d) : host === d || host.endsWith("." + d));

  /** What kind of page it is and whether it is fine: "safe" (Abe may approve it by himself), "unsure", or "unsafe". */
  function judge(page) {
    const host = hostOf(page.url);
    const top = norm(page.title + " " + page.description + " " + String(page.url || "").replace(/^https?:\/\//, ""));
    const all = norm(page.title + " " + page.description + " " + page.text);
    const risky = [], mild = [], words = {};
    // A long page (a front page, a big article) mentions many things in passing: it takes more weak words there.
    const big = String(page.text || "").length > 20000 ? 2 : 0;
    for (const cat of Object.keys(LEX.risk)) {
      const r = LEX.risk[cat];
      const strong = r.strong.filter((w) => found(all, w) || found(top, w));
      const weak = r.weak.filter((w) => found(all, w));
      const weakTop = r.weak.filter((w) => found(top, w)).length;
      const listed = onDomain(host, LEX.domains[cat]);
      const sure = listed || strong.length > 0 || weak.length + weakTop >= (LEX.need[cat] || 3) + big || (cat === "adult" && page.adultMeta);
      if (strong.length || weak.length || listed) words[cat] = (listed ? [host] : []).concat(strong, weak).slice(0, 6);
      if (sure) risky.push(cat);
      else if (weak.length) mild.push(cat);
    }
    const good = [];
    let best = "", bestN = 0;
    for (const kind of Object.keys(LEX.good)) {
      const n = LEX.good[kind].filter((w) => found(all, w)).length;
      if (n >= 2) good.push(kind);
      if (n > bestN) { best = kind; bestN = n; }
    }
    const goodSite = ["education", "government"].find((k) => onDomain(host, LEX.domains[k])) || "";
    const knownAs = Object.keys(LEX.domains).find((k) => onDomain(host, LEX.domains[k])) || "";
    const kind = knownAs || (bestN >= 3 ? best : "general");
    // Kinds of page Abe may approve by himself; others (shopping, news, sports...) are the parent's call.
    const everyday = ["education", "reference", "government", "kids", "cooking", "religion", "health"];
    const enough = String(page.text || "").length >= 150 || goodSite;
    const worryMild = mild.filter((c) => c !== "chat");
    let verdict = "unsure";
    if (risky.length) verdict = "unsafe";
    else if (enough && worryMild.length <= (goodSite ? 3 : 1) && !mild.includes("profanity") && !page.login && (goodSite || (bestN >= 3 && everyday.includes(best)))) verdict = "safe";
    const KIND = { adult: "adult content", gambling: "gambling", drugs: "drugs or alcohol", weapons: "weapons", violence: "violence", selfharm: "self-harm", dating: "dating", chat: "chatting with other people", bypass: "getting around filters", piracy: "pirated movies or apps", hate: "hate", profanity: "bad language" };
    const why = verdict === "unsafe" ? "It has to do with " + risky.map((c) => KIND[c]).join(", ") + (words[risky[0]] ? " (" + words[risky[0]].slice(0, 3).join(", ") + ")" : "") + "."
      : verdict === "safe" ? (goodSite ? "It is a known " + goodSite + " site" : "It reads like " + (/^[aeiou]/.test(kind) ? "an " : "a ") + kind + " page") + " and nothing on it is a worry."
      : !enough ? "There is too little text on it to tell." + (page.pictures + page.videos ? " It is mostly pictures or videos." : "")
      : page.login ? "It asks to sign in, so I can't see what is behind it."
      : worryMild.length || mild.includes("profanity") ? "A few words on it are a little worrying: " + mild.map((c) => KIND[c]).join(", ") + "."
      : kind !== "general" ? "Nothing on it is a worry. It is a " + kind + " page, so it's your call."
      : "Nothing on it is a worry, but it isn't clearly a learning, reference or other everyday page.";
    return { host, title: page.title || host, verdict, kind, risky, mild, good, words, why };
  }

  /** "What's on that page" in plain words. */
  function describe(page, j) {
    const sentences = (s, n) => (String(s).match(/[^.!?]+[.!?]+/g) || [String(s)]).slice(0, n).join(" ").trim();
    const what = page.description && page.description.length >= 40 ? page.description : page.lead ? sentences(page.lead, 2) : page.description;
    const lines = [(page.title || j.host) + (j.host && page.title ? " (" + j.host + ")" : "") + "."];
    if (what && !ADULT.test(what)) lines.push(what.slice(0, 300));
    const has = [];
    if (page.pictures) has.push(page.pictures + (page.pictures === 1 ? " picture" : " pictures"));
    if (page.videos) has.push(page.videos + (page.videos === 1 ? " video" : " videos"));
    if (page.login) has.push("a sign-in box");
    if (page.comments) has.push("a comment section");
    if (has.length) lines.push("On it: " + has.join(", ") + ".");
    lines.push((j.verdict === "safe" ? "Looks fine: " : j.verdict === "unsafe" ? "Not OK: " : "Not sure: ") + j.why);
    if (page.pictures || page.videos) lines.push("I read the words, not the pictures: the picture filter still checks those.");
    return lines.join("\n");
  }

  /** Bing's results page: [{title, url, snippet}]. */
  function parseBing(html) {
    const out = [];
    for (const block of String(html).split(/<li class="b_algo"/).slice(1)) {
      if (out.length >= 6) break;
      const a = /<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block);
      if (!a) continue;
      let url = a[1].replace(/&amp;/g, "&");
      const u = /[?&]u=a1([^&]+)/.exec(url);
      if (u) { try { url = atob(u[1].replace(/-/g, "+").replace(/_/g, "/")); } catch (e) { /* keep it */ } }
      const p = /<p[^>]*>([\s\S]*?)<\/p>/.exec(block);
      const title = strip(a[2]), snippet = strip(p ? p[1] : "").replace(/^(?:\w{3} \d{1,2}, \d{4}|\d+ (?:days?|hours?) ago)\s*·\s*/, "");
      if (!title || !/^https?:\/\//.test(url) || ADULT.test(title + " " + snippet)) continue;
      out.push({ title, url, snippet: snippet.slice(0, 300) });
    }
    return out;
  }

  /** DuckDuckGo's results page (the fall-back). */
  function parseResults(html) {
    const out = [];
    const re = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<div[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/div>)/g;
    let m;
    while ((m = re.exec(html)) && out.length < 6) {
      let url = m[1];
      const u = /[?&]uddg=([^&]+)/.exec(url);
      if (u) url = decodeURIComponent(u[1]);
      if (/duckduckgo\.com\/y\.js|ad_provider|\/aclk\?/.test(url)) continue;
      const title = strip(m[2]), snippet = strip(m[3] || m[4]);
      if (!title || ADULT.test(title + " " + snippet)) continue;
      out.push({ title, url: url.startsWith("//") ? "https:" + url : url, snippet: snippet.slice(0, 300) });
    }
    return out;
  }

  /** The thing itself in a question ("is zepeto safe for kids" -> "zepeto"), for the encyclopedia. */
  function subjectOf(q) {
    return q.replace(/\b(is|are|safe|ok|okay|for|kids?|children|child|teens?|my|son|daughter|age|ages|rating|ratings|app|game|good|bad|dangerous|appropriate|what|who|how|does|do|the|a|an|about|tell|me|search|look|up)\b/gi, " ").replace(/[?!.,]/g, " ").replace(/\s+/g, " ").trim() || q;
  }

  /** A short answer in plain words from what was found: what it is, the ages mentioned, the worries mentioned. */
  function compose(v) {
    const lines = [];
    const sentences = (s, n) => (String(s).match(/[^.!?]+[.!?]+/g) || [String(s)]).slice(0, n).join(" ").trim();
    if (v.answer) lines.push(sentences(v.answer, 2) + (v.source ? " (" + v.source + ")" : ""));
    const all = (v.answer + " " + v.results.map((r) => r.title + ". " + r.snippet).join(" ")).toLowerCase();
    const ages = [...new Set((all.match(/\b(?:ages?|aged)\s*(\d{1,2})\s*(?:\+|and up|to \d{1,2}|or older)?|\b(\d{1,2})\+|\brated\s+(?:for\s+)?(?:teen|mature 17\+|everyone 10\+|everyone|e10\+|t|m)\b|\bpegi\s*\d{1,2}\b|\bteen\b(?= rating| rated)/g) || []).map((x) => x.replace(/\s+/g, " ").trim()))].slice(0, 4);
    const WORRY = [["chat", "chatting, sometimes with strangers"], ["stranger", "contact with strangers"], ["in-app purchase", "in-app purchases"], ["purchases", "spending money in the app"], ["location", "sharing where they are"], ["privacy", "privacy"], ["bully", "bullying"], ["violen", "violence"], ["mature", "mature content"], ["predator", "predators"], ["addict", "being hard to put down"], ["scam", "scams"], ["gambl", "gambling-like features"]];
    const worries = [...new Set(WORRY.filter(([k]) => all.includes(k)).map(([, w]) => w))].slice(0, 5);
    if (ages.length) lines.push("Ages mentioned: " + ages.join(", ") + ".");
    if (worries.length) lines.push("What parents' sites warn about: " + worries.join(", ") + ".");
    const top = v.results.slice(0, 3).map((r) => "• " + r.title + (r.snippet ? ": " + sentences(r.snippet, 1) : ""));
    if (top.length) lines.push("From a web search:\n" + top.join("\n"));
    return lines.join("\n") || "";
  }

  /**
   * A web search done here: get(url) fetches a page's raw text (through the phone, or through the dashboard's server
   * for a browser). Wikipedia is asked directly (it allows that). Returns {q, subject, answer, source, url, results, say}.
   */
  async function lookup(q, get) {
    q = String(q || "").replace(/\s+/g, " ").trim().slice(0, 120);
    if (!q || ADULT.test(q)) return { error: "Not something I look up." };
    const subj = subjectOf(q), key = subj.toLowerCase().split(" ").filter((w) => w.length > 2);
    const about = (title) => key.length && key.every((w) => String(title).toLowerCase().includes(w));
    const safe = (p) => p.then((x) => x || "", () => "");
    const [bing, wikiS] = await Promise.all([
      safe(get("https://www.bing.com/search?setlang=en&cc=us&q=" + encodeURIComponent(q))),
      safe(get("https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=1&origin=*&srsearch=" + encodeURIComponent(subj))),
    ]);
    let results = parseBing(bing);
    if (!results.length) results = parseResults(await safe(get("https://html.duckduckgo.com/html/?q=" + encodeURIComponent(q))));
    const v = { q, subject: subj, answer: "", source: "", url: "", results };
    try {
      const title = JSON.parse(wikiS || "{}").query.search[0].title;
      if (about(title)) {
        const sum = JSON.parse(await safe(get("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(title))) || "{}");
        if (sum.extract && !ADULT.test(sum.extract)) Object.assign(v, { answer: strip(sum.extract).slice(0, 700), source: "Wikipedia", url: (sum.content_urls && sum.content_urls.desktop && sum.content_urls.desktop.page) || "" });
      }
    } catch (e) { /* nothing there */ }
    v.say = compose(v);
    return v;
  }

  /** Read a page and judge it: {page, judgement, say}. */
  async function checkPage(url, get) {
    const html = await get(url);
    const page = readHtml(html || "", url);
    const j = judge(page);
    // A site known for what it is is judged even when it doesn't open; anything else needs to be read.
    if (!html && j.verdict !== "unsafe") { j.verdict = j.kind === "education" || j.kind === "government" ? j.verdict : "unsure"; if (j.verdict === "unsure") j.why = "The page didn't open for me (some sites turn automatic readers away), so I couldn't read it."; }
    return { page, judgement: j, say: describe(page, j) };
  }

  return { readHtml, judge, describe, parseBing, parseResults, subjectOf, compose, lookup, checkPage, hostOf, norm, found };
}

export const ABE_READ_JS = abeReaderKit.toString();
