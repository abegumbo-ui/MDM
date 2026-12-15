// Abe's look on the internet: what a web search says about something the parent asked ("is Zepeto safe?", "search for
// Minecraft age rating"). Done by the server (the Raspberry Pi), so the page never has to reach other sites itself.
// Read-only: it only fetches public search results and encyclopedia summaries, never signs in, never sends anything
// about the family. No API key: DuckDuckGo's instant answers and results page, and Wikipedia.

const ADULT = /\b(porn\w*|xxx|nsfw|hentai|nude\w*|naked|sex\w*|escort\w*|onlyfans|camgirl\w*|erotic\w*)\b/i;
const UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";
const cache = new Map(); // query -> { at, value }: the same question within an hour is answered from memory

const strip = (s) => String(s || "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

async function getText(url, ms) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms || 8000);
  try {
    const r = await fetch(url, { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.8" }, signal: ctl.signal });
    return r.ok ? await r.text() : "";
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

/** The search results page: [{title, url, snippet}], the first few. */
export function parseResults(page) {
  const out = [];
  const re = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?(?:<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>|<div[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/div>)/g;
  let m;
  while ((m = re.exec(page)) && out.length < 6) {
    let url = m[1];
    const u = /[?&]uddg=([^&]+)/.exec(url);
    if (u) url = decodeURIComponent(u[1]);
    if (/duckduckgo\.com\/y\.js|ad_provider|\/aclk\?/.test(url)) continue; // ads
    const title = strip(m[2]), snippet = strip(m[3] || m[4]);
    if (!title || ADULT.test(title + " " + snippet)) continue;
    out.push({ title, url: url.startsWith("//") ? "https:" + url : url, snippet: snippet.slice(0, 300) });
  }
  return out;
}

/** Bing's results page (it answers automated requests; DuckDuckGo's page now turns them away). */
export function parseBing(page) {
  const out = [];
  for (const block of String(page).split(/<li class="b_algo"/).slice(1)) {
    if (out.length >= 6) break;
    const a = /<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(block);
    if (!a) continue;
    let url = a[1].replace(/&amp;/g, "&");
    const u = /[?&]u=a1([^&]+)/.exec(url); // bing.com/ck/a?...&u=a1<the address, base64>
    if (u) { try { url = atob(u[1].replace(/-/g, "+").replace(/_/g, "/")); } catch { /* keep it */ } }
    const p = /<p[^>]*>([\s\S]*?)<\/p>/.exec(block);
    const title = strip(a[2]), snippet = strip(p ? p[1] : "").replace(/^(?:\w{3} \d{1,2}, \d{4}|\d+ (?:days?|hours?) ago)\s*·\s*/, "");
    if (!title || !/^https?:\/\//.test(url) || ADULT.test(title + " " + snippet)) continue;
    out.push({ title, url, snippet: snippet.slice(0, 300) });
  }
  return out;
}

export async function abeLookup(env, q) {
  q = String(q || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!q) return { error: "Nothing to look up." };
  if (ADULT.test(q)) return { error: "Not something I look up." };
  if (env.RUNTIME !== "pi" && env.RUNTIME !== "phone") return { unsupported: true };
  const hit = cache.get(q.toLowerCase());
  if (hit && Date.now() - hit.at < 3600e3) return hit.value;
  const enc = encodeURIComponent(q);
  // The encyclopedia is asked about the thing itself, not the whole question ("zepeto", not "is zepeto safe").
  const subj = q.replace(/\b(is|are|safe|ok|okay|for|kids?|children|child|teens?|my|son|daughter|age|ages|rating|ratings|app|game|good|bad|dangerous|appropriate|what|who|how|does|do|the|a|an|about|tell|me|search|look|up)\b/gi, " ").replace(/[?!.,]/g, " ").replace(/\s+/g, " ").trim() || q;
  const key = subj.toLowerCase().split(" ").filter((w) => w.length > 2);
  // An encyclopedia article is only used if it is about that thing (its title has the thing's name in it).
  const about = (title) => key.length && key.every((w) => String(title).toLowerCase().includes(w));
  const [ia, bing, wikiS] = await Promise.all([
    getText("https://api.duckduckgo.com/?format=json&no_html=1&skip_disambig=1&q=" + encodeURIComponent(subj)),
    getText("https://www.bing.com/search?setlang=en&cc=us&q=" + enc),
    getText("https://en.wikipedia.org/w/api.php?action=query&list=search&format=json&srlimit=1&srsearch=" + encodeURIComponent(subj)),
  ]);
  let results = parseBing(bing);
  if (!results.length) results = parseResults(await getText("https://html.duckduckgo.com/html/?q=" + enc));
  const value = { q, subject: subj, answer: "", source: "", url: "", results };
  try {
    const j = JSON.parse(ia || "{}");
    if (j.AbstractText && about(j.Heading) && !ADULT.test(j.AbstractText)) Object.assign(value, { answer: strip(j.AbstractText).slice(0, 700), source: j.AbstractSource || "", url: j.AbstractURL || "" });
  } catch { /* no instant answer */ }
  if (!value.answer) {
    try {
      const title = JSON.parse(wikiS || "{}").query.search[0].title;
      if (about(title)) {
        const sum = JSON.parse(await getText("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(title)) || "{}");
        if (sum.extract && !ADULT.test(sum.extract)) Object.assign(value, { answer: strip(sum.extract).slice(0, 700), source: "Wikipedia", url: (sum.content_urls && sum.content_urls.desktop && sum.content_urls.desktop.page) || "" });
      }
    } catch { /* nothing there */ }
  }
  value.say = compose(value);
  if (cache.size > 200) cache.clear();
  cache.set(q.toLowerCase(), { at: Date.now(), value });
  return value;
}

/** A short answer in plain words from what was found: what it is, the ages mentioned, the worries mentioned, where from. */
export function compose(v) {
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
