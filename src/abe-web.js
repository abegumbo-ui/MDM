// The server's small part in Abe reading the web: fetching a public page's raw text for a browser that can't fetch
// other sites itself. The reading, judging and summing up happen in the browser or the phone (src/abe-read.js), so the
// Pi only passes bytes along. Read-only: never signs in, sends nothing about the family, and only public addresses.
import { abeReaderKit } from "./abe-read.js";
import { ABE_LEXICON } from "./abe-lexicon.js";

const kit = abeReaderKit(ABE_LEXICON);
export const parseBing = kit.parseBing;
export const parseResults = kit.parseResults;
export const compose = kit.compose;

const UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36";
const ADULT = /\b(porn\w*|xxx|nsfw|hentai|nude\w*|naked|sex\w*|escort\w*|onlyfans|camgirl\w*|erotic\w*)\b/i;
const MAX = 600000; // bytes of a page passed along, at most
const cache = new Map(); // url -> { at, value }: the same page within ten minutes comes from memory

/** Only public web addresses: never the home network, the Pi itself, or odd ports. */
export function publicUrl(raw) {
  let u;
  try { u = new URL(String(raw || "")); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  if (u.username || u.password || (u.port && u.port !== "80" && u.port !== "443")) return null;
  const h = u.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h.includes(".") || /\.(local|lan|home|internal|localhost|arpa|ts\.net)$/.test(h) || h === "localhost") return null;
  if (h.includes(":")) return null; // IPv6 written out: not needed for public pages
  if (/^[\d.]+$/.test(h)) {
    const p = h.split(".").map(Number);
    if (p.length !== 4 || p.some((x) => x > 255)) return null;
    if (p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 100 && p[1] >= 64 && p[1] <= 127) || p[0] >= 224) return null;
  }
  return u.toString();
}

/** On the Pi: the name must also lead to a public address (not a name made to point into the home network). */
async function resolvesPublic(url) {
  let dns;
  try { const name = "node:" + "dns"; dns = (await import(name)).promises; } catch { return true; } // no such check where there is no DNS module
  try {
    const all = await dns.lookup(new URL(url).hostname, { all: true });
    return all.length > 0 && all.every((a) => a.family === 4 ? !!publicUrl("http://" + a.address + "/") : !/^(::1|::|fc|fd|fe8|fe9|fea|feb|::ffff:)/i.test(a.address));
  } catch {
    return false;
  }
}

async function getText(url, ms) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), ms || 8000);
  try {
    // Redirects are followed one at a time, each checked the same way.
    let r;
    for (let hops = 0; ; hops++) {
      if (!publicUrl(url) || !(await resolvesPublic(url))) return { status: 403, text: "" };
      r = await fetch(url, { headers: { "user-agent": UA, "accept-language": "en-US,en;q=0.8" }, redirect: "manual", signal: ctl.signal });
      const to = r.status >= 300 && r.status < 400 && r.headers.get("location");
      if (!to || hops >= 4) break;
      url = new URL(to, url).toString();
    }
    if (!r.ok) return { status: r.status, text: "" };
    const type = r.headers.get("content-type") || "";
    if (type && !/text|html|json|xml/i.test(type)) return { status: r.status, text: "", type };
    const reader = r.body && r.body.getReader ? r.body.getReader() : null;
    if (!reader) return { status: r.status, text: (await r.text()).slice(0, MAX), final: url };
    const parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      size += value.length;
      if (size >= MAX) { try { await reader.cancel(); } catch { /* done */ } break; }
    }
    const buf = new Uint8Array(Math.min(size, MAX));
    let at = 0;
    for (const p of parts) { const n = Math.min(p.length, buf.length - at); buf.set(p.subarray(0, n), at); at += n; if (at >= buf.length) break; }
    return { status: r.status, text: new TextDecoder().decode(buf), final: url };
  } catch {
    return { status: 0, text: "" };
  } finally {
    clearTimeout(timer);
  }
}

/** GET /api/abe/fetch?url=: a public page's raw text, for the browser's own Abe to read. */
export async function abeFetch(env, raw) {
  if (env.RUNTIME !== "pi" && env.RUNTIME !== "phone") return { unsupported: true };
  const url = publicUrl(raw);
  if (!url) return { error: "Only public web addresses." };
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < 600e3) return hit.value;
  const value = await getText(url);
  if (cache.size > 60) cache.clear(); // a handful of pages at most: the Pi's memory stays free
  cache.set(url, { at: Date.now(), value });
  return value;
}

/** GET /api/abe/lookup?q= (older pages): the whole web search done here. Newer pages do it themselves with abeFetch. */
export async function abeLookup(env, q) {
  q = String(q || "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!q) return { error: "Nothing to look up." };
  if (ADULT.test(q)) return { error: "Not something I look up." };
  if (env.RUNTIME !== "pi" && env.RUNTIME !== "phone") return { unsupported: true };
  return kit.lookup(q, async (u) => (await getText(u)).text);
}
