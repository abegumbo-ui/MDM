// Builds the Browser's category blocklists from open-source domain lists and writes them in the
// compact form BlockList.java reads (see that file for the format).
//
//   node tools/build-blocklists.mjs <output folder>
//
// Run weekly by .github/workflows/blocklists.yml, which publishes the output to the "blocklists"
// release. Phones download manifest.json first, and only fetch a category file when its sha256
// changed. The sources are the Block List Project lists (public domain / Unlicense):
// https://github.com/blocklistproject/Lists
//
// Adult sites come from four lists joined (see ADULT below). Each of them carries mistakes: ordinary, well-known sites. So a
// well-known site is only taken when a second list agrees, or when a family filter (Cloudflare's, OpenDNS's) closes it too.
import crypto from "node:crypto";
import zlib from "node:zlib";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = "https://raw.githubusercontent.com/blocklistproject/Lists/main/";
// The topic lists (news, shopping, games...) come from the Université Toulouse Capitole "UT1" blacklists
// (CC BY-SA 4.0, https://dsi.ut-capitole.fr/blacklists/), plus a short list of the biggest sites of each kind kept here,
// so the best-known ones are always covered even when a source list is late.
const UT1 = "https://dsi.ut-capitole.fr/blacklists/download/";

const NEWS_SEEDS = "wsj.com nytimes.com cnn.com foxnews.com bbc.com bbc.co.uk washingtonpost.com usatoday.com nbcnews.com cbsnews.com abcnews.go.com npr.org reuters.com apnews.com bloomberg.com forbes.com theguardian.com huffpost.com politico.com thehill.com newsweek.com time.com latimes.com nypost.com dailymail.co.uk msn.com news.google.com yahoo.com/news breitbart.com axios.com vox.com theatlantic.com newyorker.com businessinsider.com cnbc.com ft.com economist.com timesofisrael.com haaretz.com jpost.com ynetnews.com israelhayom.com foxbusiness.com nbcnewyork.com nydailynews.com sfchronicle.com chicagotribune.com boston.com independent.co.uk telegraph.co.uk sky.com aljazeera.com dw.com vice.com buzzfeednews.com slate.com salon.com thedailybeast.com rollingstone.com espn.com".split(" ").map((x) => x.split("/")[0]);
const SHOPPING_SEEDS = "temu.com amazon.com amazon.co.uk ebay.com aliexpress.com alibaba.com shein.com walmart.com target.com etsy.com wish.com bestbuy.com costco.com homedepot.com lowes.com wayfair.com overstock.com macys.com kohls.com nordstrom.com zappos.com newegg.com ikea.com shopify.com temu.app fashionnova.com zara.com hm.com nike.com adidas.com sephora.com ulta.com chewy.com cvs.com walgreens.com dollargeneral.com shopee.com mercari.com poshmark.com depop.com rakuten.com groupon.com lightinthebox.com dhgate.com banggood.com jd.com taobao.com tmall.com".split(" ");
const GAMES_SEEDS = "roblox.com minecraft.net steampowered.com steamcommunity.com epicgames.com fortnite.com ea.com blizzard.com battle.net twitch.tv xbox.com playstation.com nintendo.com miniclip.com poki.com crazygames.com y8.com friv.com addictinggames.com kongregate.com itch.io leagueoflegends.com riotgames.com supercell.com king.com zynga.com chess.com lichess.org".split(" ");
const VIDEO_SEEDS = "netflix.com hulu.com disneyplus.com max.com hbomax.com primevideo.com peacocktv.com paramountplus.com crunchyroll.com tubitv.com pluto.tv vimeo.com dailymotion.com twitch.tv spotify.com soundcloud.com pandora.com".split(" ");

// What each category is made of, and which categories each filter level turns on. Phones read the
// `tiers` out of manifest.json, so changing what Moderate/Strict mean never needs an app update.
export const CATEGORIES = {
  adult: { label: "Adult sites", make: adultLines },
  gambling: { label: "Gambling", sources: ["gambling.txt"] },
  drugs: { label: "Drugs and vaping", sources: ["drugs.txt", "vaping.txt"] },
  scams: { label: "Scams, phishing and ransomware", sources: ["phishing.txt", "fraud.txt", "scam.txt", "ransomware.txt"] },
  piracy: { label: "Piracy and torrents", sources: ["piracy.txt", "torrent.txt"] },
  social: { label: "Social media", sources: ["facebook.txt", "twitter.txt", "tiktok.txt"] },
  ads: { label: "Ads", sources: ["ads.txt"] },
  // The kinds of site a parent may also choose to close, in every browser (never in other apps).
  news: { label: "News", ut1: ["press"], seeds: NEWS_SEEDS },
  shopping: { label: "Shopping", ut1: ["shopping"], seeds: SHOPPING_SEEDS },
  games: { label: "Games", ut1: ["games"], seeds: GAMES_SEEDS },
  video: { label: "Video and streaming", ut1: ["audio-video"], seeds: VIDEO_SEEDS },
  dating: { label: "Dating", ut1: ["dating"], seeds: [] },
  ai: { label: "AI websites", make: aiLines },
};
// Closed only inside browsers: a lookup does not say which app asked, and a filter must not break an app the person is allowed to use.
export const BROWSER_ONLY = ["social", "news", "shopping", "games", "video", "dating", "ai"];

// ---- AI websites ----

const AI = "https://raw.githubusercontent.com/tbpatj/blocklists/main/lists/domains.txt"; // MIT, 21,000 sites
const AI_TOO = "https://raw.githubusercontent.com/nullgen-inc/ai-blocklist/main/lists/ai.domains.txt"; // CC0, the best-known ones, every day
/** Used when the list above is gone or broken: the copy of 2026-12-27 (MIT, see its first lines). The other lists must not wait for it. */
const AI_KEPT = new URL("./ai-sites.txt", import.meta.url);
/** On those lists, but not an AI: ordinary sites, and servers that Google's and Amazon's other pages need too. */
const NOT_AI = new Set(("datacamp.com icons8.com terabox.com mobirise.com creativefabrica.com postermywall.com voicemod.net cyberlink.com anyclip.com readspeaker.com gliacloud.com elements.envato.com miricanvas.com coursehero.com bartleby.com "
  + "nero.com pitch.com template.net chaport.com getbutton.io imobie.com whimsical.com pixpa.com adalo.com coder.com clipart-library.com img2go.com firework.com powtoon.com biteable.com logo.com factory.com").split(" "));
const SHARED = /(?:^|\.)(?:googleapis\.com|clients\d*\.google\.com|gstatic\.com|amazonaws\.com|githubusercontent\.com|updatestar\.com)$/;
const AI_SEEDS = "chatgpt.com openai.com claude.ai claude.com anthropic.com gemini.google.com gemini.google aistudio.google.com notebooklm.google.com notebooklm.google labs.google copilot.microsoft.com copilot.com m365.cloud.microsoft meta.ai muse.ai grok.com x.ai perplexity.ai deepseek.com character.ai poe.com duck.ai mistral.ai you.com replika.com huggingface.co hf.space".split(" ");

export const aiNames = (lists) => [...new Set([...lists.flatMap((s) => [...s]), ...AI_SEEDS])].filter((d) => !NOT_AI.has(d) && !SHARED.test(d));

async function aiLines() {
  let main = await fetchOk(AI).then(namesOf).catch(() => new Set());
  if (main.size < 15000) { console.log(`the AI list has ${main.size} names; using the kept copy`); main = namesOf(fs.readFileSync(AI_KEPT, "utf8")); }
  return aiNames([main, await fetchOk(AI_TOO).then(namesOf).catch(() => new Set())]);
}

// ---- adult sites ----

const ADULT = [
  { name: "Block List Project", url: SRC + "porn.txt" }, // Unlicense
  { name: "porn-domains", meta: "https://raw.githubusercontent.com/Bon-Appetit/porn-domains/main/" }, // CC BY-SA 4.0
  { name: "StevenBlack/hosts", url: "https://raw.githubusercontent.com/StevenBlack/hosts/master/alternates/porn-only/hosts" }, // MIT
  { name: "Sinfonietta/hostfiles", url: "https://raw.githubusercontent.com/Sinfonietta/hostfiles/master/pornography-hosts" }, // MIT
];
/** Always on it: the servers the big adult sites load their pictures and films from, and two sites, which the family filters do not know. */
const ADULT_SEEDS = "xhcdn.com xvideos-cdn.com phncdn.com doppiocdn.com strpst.com mmcdn.com ahacdn.me trafficjunky.net tsyndicate.com hath.network kingbokep.tv xhopen.com".split(" ");
const POPULAR = "https://tranco-list.eu/top-1m.csv.zip"; // the million most visited sites; only used to check the lists with
/** So well known that a family filter has to agree, however many lists name it: a mistake here breaks other sites (b-cdn.net) or closes a newspaper. */
const FAMOUS = 20000;
const TELLING = /porn|xxx|xvideos|xnxx|xhamster|hentai|sex|nude|erotic|escort|fetish|milf|bdsm|camgirl|stripchat|chaturbate/;

async function fetchOk(url, bin) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "blocklist-builder" } });
      if (!r.ok) throw new Error(`${r.status}`);
      return bin ? Buffer.from(await r.arrayBuffer()) : await r.text();
    } catch (e) {
      if (i >= 3) throw new Error(`could not download ${url}: ${e.message}`);
      await new Promise((z) => setTimeout(z, 2000 * (i + 1)));
    }
  }
}

export function namesOf(text) {
  const s = new Set();
  for (const l of text.split(/\r?\n/)) {
    const d = parseLine(l);
    if (d) s.add(d);
  }
  return s;
}

/** Is this name, or a name it belongs to, in the set? (The same rule the phone uses.) */
export function covers(set, domain) {
  for (let d = domain; d.includes("."); d = d.slice(d.indexOf(".") + 1)) if (set.has(d)) return true;
  return false;
}

/** Site -> its place among the most visited ones, out of a zip with one "1,google.com" file in it. */
export function readRanks(zip) {
  const from = 30 + zip.readUInt16LE(26) + zip.readUInt16LE(28);
  let size = zip.readUInt32LE(18);
  if (!size) size = zip.readUInt32LE(zip.lastIndexOf(Buffer.from([0x50, 0x4b, 1, 2])) + 20); // written after the file: then the index at the end has it
  const out = new Map();
  for (const l of zlib.inflateRawSync(zip.subarray(from, from + size)).toString("latin1").split(/\r?\n/)) {
    const i = l.indexOf(",");
    if (i > 0) out.set(l.slice(i + 1).trim().toLowerCase(), Number(l.slice(0, i)));
  }
  return out;
}

async function ask(url, accept) {
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(url, { headers: { accept } });
      if (r.ok) return r;
    } catch {
      // once more
    }
    await new Promise((z) => setTimeout(z, 1000 * (i + 1)));
  }
  return null;
}

/** Does one of Cloudflare's free filters close this name? family: adult and harmful sites; security: harmful ones only. */
async function cloudflareCloses(filter, name) {
  const r = await ask(`https://${filter}.cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=A`, "application/dns-json");
  if (!r) throw new Error("the family filter did not answer; not publishing");
  return ((await r.json()).Answer || []).some((a) => a.type === 1 && a.data === "0.0.0.0");
}

/** The question "what is the address of this name", the way name servers read it. */
export function question(name) {
  const labels = name.split(".").map((l) => Buffer.concat([Buffer.from([l.length]), Buffer.from(l, "latin1")]));
  return Buffer.concat([Buffer.from([0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0]), ...labels, Buffer.from([0, 0, 1, 0, 1])]);
}

/** Does OpenDNS FamilyShield close it (adult sites, and the ones that show any other site)? It answers with the address of its own page: 146.112.61.x. */
async function openDnsCloses(name) {
  const r = await ask("https://doh.familyshield.opendns.com/dns-query?dns=" + question(name).toString("base64url"), "application/dns-message");
  return !!r && Buffer.from(await r.arrayBuffer()).indexOf(Buffer.from([0, 4, 146, 112, 61])) > 0; // no answer from this one: Cloudflare's stands
}

async function inTurn(list, n, f) {
  const out = new Array(list.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < list.length) {
      const k = i++;
      out[k] = await f(list[k]);
    }
  }));
  return out;
}

/**
 * The joined list. lists: [Set of names], voter: a list that only has a say, ranks: Map(site -> place), isAdult(names) -> Promise([true/false]).
 * Not well known: one list is enough. Among the million most visited: two of them, or one and a family filter. Among the first 20,000: a family
 * filter, or three of them and a name that says it. And a name that would close well-known sites under it (gob.mx) has to be right for those too.
 */
export async function joinAdult(lists, voter, ranks, isAdult) {
  const all = new Set();
  for (const s of lists) for (const d of s) all.add(d);
  const votes = (d) => [...lists, voter].reduce((n, s) => n + (covers(s, d) ? 1 : 0), 0);
  const above = (d) => {
    for (let x = d.slice(d.indexOf(".") + 1); x.includes("."); x = x.slice(x.indexOf(".") + 1)) if (all.has(x)) return x;
    return null;
  };
  const doubt = [], under = [];
  for (const [d, place] of ranks) {
    if (all.has(d)) {
      const v = votes(d);
      if (place <= FAMOUS ? !(v >= 3 && TELLING.test(d)) : v < 2) doubt.push(d);
    } else if (above(d)) under.push(d);
    else if (voter.has(d)) doubt.push(d);
  }
  const both = [...doubt, ...under], yes = new Map((await isAdult(both)).map((y, i) => [both[i], y]));
  const dropped = [], added = [], parts = new Map();
  const drop = (d) => all.delete(d) && dropped.push(d), add = (d) => !all.has(d) && all.add(d) && added.push(d);
  for (const d of doubt) if (yes.get(d)) add(d);
  else drop(d);
  for (const d of under) {
    const p = above(d);
    if (p) parts.set(p, [...(parts.get(p) || []), d]);
  }
  for (const [p, sites] of parts) {
    const right = sites.filter((d) => yes.get(d));
    if (right.length * 2 >= sites.length) continue;
    drop(p); // most of what it closes is not adult: only the ones that are
    right.forEach(add);
  }
  return { names: all, asked: both.length, dropped, added };
}

/** How many of the best-known sites a phone need not ask anybody about. */
const KNOWN = 100000;

/**
 * The best-known sites that no list has a word against: a phone takes them as they are, without the live question to the family servers. Not one that
 * other people's pages live under (blogspot.com, github.io): there a page can be anything.
 */
export function knownSites(ranks, lists, adult) {
  const under = new Map();
  for (const s of lists) for (const n of s) for (let d = n.slice(n.indexOf(".") + 1); d.includes("."); d = d.slice(d.indexOf(".") + 1)) if (ranks.has(d)) under.set(d, (under.get(d) || 0) + 1);
  const out = [];
  for (const [d, place] of ranks) if (place <= KNOWN && !covers(adult, d) && !lists.some((s) => covers(s, d)) && (under.get(d) || 0) < 2) out.push(d);
  return out;
}

let known = null;

async function adultLines() {
  const lists = [];
  for (const s of ADULT) {
    const url = s.url || s.meta + JSON.parse(await fetchOk(s.meta + "meta.json")).blocklist.name;
    const names = namesOf(await fetchOk(url));
    if (names.size < 10000) throw new Error(`${s.name} has only ${names.size} names; not publishing`);
    lists.push(names);
  }
  const voter = namesOf(readTarFile(await fetchOk(UT1 + "adult.tar.gz", true), "domains") || "");
  const ranks = readRanks(await fetchOk(POPULAR, true));
  if (ranks.size < 500000) throw new Error("the list of well-known sites is too short; not publishing");
  const r = await joinAdult(lists, voter, ranks, (names) => inTurn(names, 40, async (d) =>
    (await cloudflareCloses("family", d)) ? !(await cloudflareCloses("security", d)) : openDnsCloses(d)));
  console.log(`adult: ${lists.map((s, i) => ADULT[i].name + " " + s.size).join(", ")}; ${r.asked} well-known ones asked about, ${r.dropped.length} left out, ${r.added.length} added`);
  if (process.env.SHOW) {
    const plain = (d) => !/porn|sex|xxx|tube|cam|nude|hentai|adult|escort|erot|fuck|milf|jav|babe|girl|hot|xx|bdsm|fetish|slut|tits|boob|ass|gay|teen/.test(d), by = (a, b) => ranks.get(a) - ranks.get(b);
    console.log("left out: " + r.dropped.filter(plain).sort(by).slice(0, 90).join(" "));
    console.log("well known and closed: " + [...ranks.keys()].filter((d) => ranks.get(d) <= FAMOUS && covers(r.names, d) && plain(d)).slice(0, 160).join(" "));
  }
  known = knownSites(ranks, [...lists, voter], r.names);
  return [...r.names, ...ADULT_SEEDS];
}

/** The "domains" file of a gzipped tar of one UT1 category. */
export function readTarFile(gz, wanted) {
  const tar = zlib.gunzipSync(gz);
  let pos = 0;
  while (pos + 512 <= tar.length) {
    const name = tar.toString("latin1", pos, pos + 100).replace(/\0.*$/, "");
    if (!name) break;
    const size = parseInt(tar.toString("latin1", pos + 124, pos + 136).replace(/\0.*$/, "").trim() || "0", 8);
    const body = pos + 512;
    if (name === wanted || name.endsWith("/" + wanted)) return tar.toString("utf8", body, body + size);
    pos = body + Math.ceil(size / 512) * 512;
  }
  return null;
}
export const TIERS = {
  moderate: ["adult", "gambling", "drugs", "scams", "piracy"],
  strict: ["adult", "gambling", "drugs", "scams", "piracy", "social"],
  // "Block ads" on top of a level (phones ask for these; older ones never do).
  "moderate+ads": ["adult", "gambling", "drugs", "scams", "piracy", "ads"],
  // "Open: no filter" with "Block ads" on (our Browser): only the ad servers.
  ads: ["ads"],
  "strict+ads": ["adult", "gambling", "drugs", "scams", "piracy", "social", "ads"],
};

const DOMAIN_RE = /^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/;

/** One list line -> a lower-case domain, or null (comments, blanks, IP addresses, junk). */
export function parseLine(line) {
  let s = line.trim();
  if (!s || s.startsWith("#") || s.startsWith("!")) return null;
  s = s.split("#")[0].trim();
  const parts = s.split(/\s+/);
  s = parts[parts.length - 1].toLowerCase(); // "0.0.0.0 example.com" and "example.com" both end in the domain
  s = s.replace(/^\|\|/, "").replace(/\^.*$/, "").replace(/\.$/, "");
  if (s.startsWith("www.")) s = s.slice(4);
  if (!s.includes(".") || s.length > 253 || !DOMAIN_RE.test(s)) return null;
  if (/^\d+(\.\d+){3}$/.test(s) || s === "localhost") return null;
  return s;
}

export const hash64 = (domain) => crypto.createHash("sha256").update(domain, "utf8").digest().readBigUInt64BE(0);

/** Lines of text -> the finished binary file (Buffer). */
export function buildBinary(lines) {
  const set = new Set();
  for (const l of lines) {
    const d = parseLine(l);
    if (d) set.add(hash64(d));
  }
  const arr = new BigUint64Array(set.size);
  let i = 0;
  for (const h of set) arr[i++] = h;
  arr.sort(); // numeric, unsigned
  const out = Buffer.alloc(8 + arr.length * 8);
  out.write("MDB1", 0, "latin1");
  out.writeUInt32BE(arr.length, 4);
  for (let k = 0; k < arr.length; k++) out.writeBigUInt64BE(arr[k], 8 + k * 8);
  return out;
}

async function main() {
  const outDir = process.argv[2];
  if (!outDir) throw new Error("usage: node tools/build-blocklists.mjs <output folder>");
  fs.mkdirSync(outDir, { recursive: true });
  const manifest = {
    version: new Date().toISOString().replace(/[-:]/g, "").slice(0, 13), // e.g. 20261109T04
    builtAt: new Date().toISOString(),
    credit: "Block List Project (https://github.com/blocklistproject/Lists), Unlicense; adult sites also: porn-domains (https://github.com/Bon-Appetit/porn-domains), CC BY-SA 4.0, StevenBlack/hosts and Sinfonietta/hostfiles, MIT; AI websites: tbpatj/blocklists, MIT, and nullgen-inc/ai-blocklist, CC0; topic lists: UT1 blacklists, Universite Toulouse Capitole (https://dsi.ut-capitole.fr/blacklists/), CC BY-SA 4.0",
    tiers: TIERS,
    browserOnly: BROWSER_ONLY,
    categories: {},
  };
  for (const [name, cat] of Object.entries(CATEGORIES)) {
    const lines = cat.make ? await cat.make() : [];
    for (const src of cat.sources || []) {
      const r = await fetch(SRC + src);
      if (!r.ok) throw new Error(`could not download ${src}: ${r.status}`);
      for (const l of (await r.text()).split(/\r?\n/)) lines.push(l); // a loop: spreading 500k lines overflows the stack
    }
    for (const src of cat.ut1 || []) {
      const r = await fetch(UT1 + src + ".tar.gz");
      if (!r.ok) throw new Error(`could not download UT1 ${src}: ${r.status}`);
      const text = readTarFile(Buffer.from(await r.arrayBuffer()), "domains");
      if (!text) throw new Error(`UT1 ${src} has no domains file`);
      for (const l of text.split(/\r?\n/)) lines.push(l);
    }
    for (const d of cat.seeds || []) lines.push(d);
    const bin = buildBinary(lines);
    const file = `${name}.bin`;
    fs.writeFileSync(path.join(outDir, file), bin);
    const count = (bin.length - 8) / 8;
    // A category that suddenly came out nearly empty means the source moved or broke: refuse to
    // publish it rather than quietly shipping a filter that blocks nothing.
    if (count < 50) throw new Error(`${name} has only ${count} entries; not publishing`);
    manifest.categories[name] = { label: cat.label, file, count, bytes: bin.length, sha256: crypto.createHash("sha256").update(bin).digest("hex") };
    console.log(`${name}: ${count} domains, ${(bin.length / 1048576).toFixed(1)} MB`);
  }
  // Not a kind of site to close, so not among the categories: phones from before 2026-12-25 do not know it and leave it alone.
  if (known && known.length > KNOWN / 2) {
    const bin = buildBinary(known);
    fs.writeFileSync(path.join(outDir, "known.bin"), bin);
    manifest.known = { label: "Well-known sites", file: "known.bin", count: (bin.length - 8) / 8, bytes: bin.length, sha256: crypto.createHash("sha256").update(bin).digest("hex") };
    console.log(`known: ${manifest.known.count} sites, ${(bin.length / 1048576).toFixed(1)} MB`);
  }
  fs.writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 1));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
