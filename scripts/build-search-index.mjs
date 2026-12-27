// Builds src/search-index.js: every setting on a phone's page (every card title and every switch / row), with the
// group and tab it is on, so the dashboard's "Search every setting" (and the phone app's search) can find each one
// by name and jump straight to it. It draws every tab with the page's real script, the same way the page test
// does (test/helpers/fake-page.mjs), on a phone that has a bit of everything.
//   node scripts/build-search-index.mjs          (writes the file)
// test/search.test.js fails when the file is out of date, so a new setting is never missing from the search.
import vm from "node:vm";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { El, setUp } from "../test/helpers/fake-page.mjs";
import { dashboardPage } from "../src/ui.js";

const SKIP = /(^|\s)(side|pills|pagehead|search|search-results|bulk|filters|unused|noindex)(\s|$)/; // unused: settings shown grey, met where they work; noindex: said better elsewhere
// Pages that show only what goes with the choice made: seen once for each choice, so that every setting is met. The sample phone is put back after each.
const YT = "(function(){const d=devices[0],c=d.config;c.musicMode='channels';";
const VIEWS = { "youtube/yt": [YT + "ytChoose(d,'ours');c.youtubeMode='open';c.blockAds=true})()", YT + "ytChoose(d,'ours');c.youtubeMode='channels'})()", YT + "ytChoose(d,'filtered')})()", YT + "ytChoose(d,'off')})()"] };

function text(el) {
  return typeof el === "string" ? el : String(el.textContent || "");
}
const clean = (s) => s.replace(/\s+/g, " ").trim().replace(/\s*\(\d+\)$/, ""); // "Requests (3)" -> "Requests": counts change

/** The first element (depth first) that passes test. */
function find(el, test) {
  if (typeof el === "string") return null;
  for (const c of el.children) {
    if (typeof c === "string") continue;
    if (test(c)) return c;
    const f = find(c, test);
    if (f) return f;
  }
  return null;
}

function collect(el, g, s, out, cardTitle) {
  if (typeof el === "string") return;
  const cls = " " + (el.className || "") + " ";
  if (SKIP.test(el.className || "")) return;
  // A button that is a setting of its own (a plan, a kind of apps) says so itself.
  const own = el.attrs && el.attrs["data-index"];
  if (own) { out.push([own, g, s, el.attrs["data-about"] || ""]); return; }
  let title = cardTitle;
  // A line of the time rules (Bedtime, School time...): its name, and what is set.
  const rule = el.attrs && el.attrs["data-rule"];
  if (rule) { out.push([rule, g, s, el.attrs["data-about"] || ""]); title = rule; }
  if (cls.includes(" card ")) collect.label = ""; // a name from outside the card is never a drop-down's name
  if (cls.includes(" card ")) {
    const h2 = find(el, (c) => c.tagName === "h2");
    if (h2) {
      title = clean(text(h2));
      const about = find(el, (c) => / mute /.test(" " + (c.className || "") + " "));
      if (title) out.push([title, g, s, about ? clean(text(about)).slice(0, 180) : ""]);
    }
  }
  if (cls.includes(" setting ")) {
    const grow = find(el, (c) => / grow /.test(" " + (c.className || "") + " ")) || el;
    const first = grow.children.find((c) => typeof c !== "string") || grow;
    const t = clean(text(first));
    if (t && t.length <= 140) {
      const rest = clean(text(grow)).slice(t.length).trim();
      const entry = [t, g, s, clean((title && title !== t ? title + ". " : "") + rest).slice(0, 180)];
      out.push(entry);
      // Its switch, if it has one: flipped later to learn which setting it changes (for Abe).
      const label = find(el, (c) => c.tagName === "label" && / sw /.test(" " + (c.className || "") + " "));
      const input = label && find(label, (c) => c.tagName === "input");
      if (input && typeof input.onchange === "function" && collect.switches) collect.switches.push({ entry, input, title });
    }
  }
  // A drop-down that changes a setting (Abe learns each of its choices). Its name: the setting row it is in, or the
  // short text just before it, or the card's title.
  if (el.tagName === "select" && typeof el.onchange === "function" && collect.choices) {
    const opts = el.children.filter((c) => typeof c !== "string" && c.tagName === "option" && c.value !== "" && c.value !== "__custom");
    if (opts.length >= 2) collect.choices.push({ el, opts, label: collect.label || "", title: title || "", g, s });
  }
  // The same as a list of big buttons (choiceList): one button for each choice.
  const called = cls.includes(" choices ") && el.getAttribute("data-name");
  if (called && collect.choices) {
    const opts = el.children.filter((c) => typeof c !== "string" && c.tagName === "button" && typeof c.onclick === "function");
    const said = (b) => { const ct = find(b, (c) => / ct /.test(" " + (c.className || "") + " ")); return clean(text(ct || b)); };
    if (opts.length >= 2) collect.choices.push({ el: {}, press: true, opts: opts.map((b) => ({ value: said(b), _text: said(b), go: b.onclick })), label: called, title: title || "", g, s });
  }
  let label = "";
  for (const c of el.children) {
    const prev = collect.label;
    if (cls.includes(" setting ")) {
      const grow = find(el, (x) => / grow /.test(" " + (x.className || "") + " ")) || el;
      const first = grow.children.find((x) => typeof x !== "string") || grow;
      collect.label = clean(text(first));
    } else if (label) collect.label = label;
    collect(c, g, s, out, title);
    collect.label = prev;
    const t = typeof c === "string" ? clean(c) : c.tagName === "label" || c.tagName === "b" || c.tagName === "span" || c.tagName === "div" && !(c.children || []).some((x) => typeof x !== "string" && x.tagName === "select") ? clean(text(c)) : "";
    if (t && t.length <= 70 && !/^(save|ok|cancel|add)$/i.test(t)) label = t;
  }
}

/** What changed, as paths ("screenTime/dailyLimit": 120; "/" because app names have dots), so one choice never overwrites a whole group. */
function deepDiff(a, b, pre, out) {
  const obj = (x) => x && typeof x === "object" && !Array.isArray(x);
  for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
    const x = a ? a[k] : undefined, y = b ? b[k] : undefined;
    if (JSON.stringify(x) === JSON.stringify(y)) continue;
    if (obj(x) && obj(y)) deepDiff(x, y, pre + k + "/", out);
    else out[pre + k] = y === undefined ? null : y;
  }
}

/** Every config value the drop-down's choice sets, choice by choice (on a copy; put back after each). */
function learnChoice(ctx, ch) {
  const before = vm.runInContext("JSON.stringify(devices[0].config||{})", ctx);
  const was = ch.el.value;
  const out = [];
  for (const o of ch.opts) {
    try {
      if (ch.press) o.go();
      else { ch.el.value = o.value; ch.el.onchange({ target: ch.el }); }
    } catch { /* needs more than the page has here */ }
    const after = JSON.parse(vm.runInContext("JSON.stringify(devices[0].config||{})", ctx));
    const diff = {};
    deepDiff(JSON.parse(before), after, "", diff);
    out.push([clean(String(o._text || o.textContent || o.value)), diff]);
    vm.runInContext("(function(b){const c=devices[0].config;for(const k of Object.keys(c))delete c[k];Object.assign(c,JSON.parse(b))})", ctx)(before);
  }
  ch.el.value = was;
  // Each choice must set something, and the same keys: then a choice can be told from the others by its values.
  const keys = new Set(out.flatMap(([, d]) => Object.keys(d)));
  if (!keys.size) return null;
  // The choice already in place changes nothing when picked again: fill it in from the others' keys.
  const cur = JSON.parse(before);
  const at = (o, path) => path.split("/").reduce((x, k) => (x && typeof x === "object" ? x[k] : undefined), o);
  for (const [, d] of out) for (const k of keys) if (!(k in d)) { const v = at(cur, k); d[k] = v === undefined ? null : v; }
  if (process.env.ABE_DEBUG) console.error("  DIFFS", JSON.stringify(out).slice(0, 400));
  const simple = out.every(([, d]) => Object.values(d).every((v) => v === null || typeof v !== "object" || Array.isArray(v) && v.length < 20));
  const distinct = new Set(out.map(([, d]) => JSON.stringify(d))).size === out.length;
  return simple && distinct ? out : null;
}

/** "...picks changes up within about 5 minutes." depends on the server and the moment: not something to search for. */
const timeless = (d) => clean(d.replace(/[^.]*\bwithin about \d+ (seconds?|minutes?)[^.]*\.?/g, "").replace(/\s*\([^)]*\b(within|seconds|minutes)\b[^)]*\)/g, ""));

export async function buildSearchIndex() {
  // No internet while drawing: the server code otherwise looks up the newest phone build on GitHub, and what it finds
  // ("A newer LockGuard is available") would make the list differ from one computer, or one day, to the next.
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response("offline", { status: 503 });
  try {
    return await buildIndexOffline();
  } finally {
    globalThis.fetch = realFetch;
  }
}

async function buildIndexOffline() {
  const { call, cookie } = await setUp();
  const reg = new Map();
  const mk = (tag) => new El(tag, reg);
  for (const id of ["main", "snack", "crumbs", "who", "tabs", "srv", "mode", "tools"]) mk("div").setAttribute("id", id);
  const store = new Map();
  const ctx = vm.createContext({
    console: { log() {}, warn() {}, error() {} }, URL, URLSearchParams, TextEncoder, TextDecoder, Date, Math, JSON, Promise, crypto: globalThis.crypto,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    document: { createElement: mk, createElementNS: (ns, tag) => mk(tag), createTextNode: (t) => String(t), getElementById: (id) => reg.get(id) || null, body: mk("body"), querySelector: () => null, addEventListener() {} },
    location: { hash: "#devices", origin: "https://x.test", reload() {} },
    sessionStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => void store.set(k, String(v)), removeItem: (k) => void store.delete(k) },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    confirm: () => true, prompt: () => null, alert() {},
    Option: function (t, value) { const o = mk("option"); o._text = String(t); o.value = value; return o; },
    CustomEvent: function () {},
    qrcode: () => ({ addData() {}, make() {}, createDataURL: () => "data:," }),
    fetch: (path, init = {}) => call(path, { ...init, headers: { ...(init.headers || {}), cookie } }),
    scrollTo() {}, addEventListener() {},
  });
  ctx.window = ctx;
  const script = dashboardPage().match(/<script>([\s\S]*)<\/script>\s*<\/body>/)[1];
  vm.runInContext(script, ctx);
  for (let i = 0; i < 200 && !vm.runInContext("typeof state!=='undefined'&&state&&devices.length", ctx); i++) await new Promise((r) => setTimeout(r, 20));
  // The Raspberry Pi look (it has the most: remote control, uploads, downloads), the classic layout (every tab is its own page).
  vm.runInContext("state.server={runtime:'pi',role:'main',primary:'https://pi.example',backup:'https://cf.example',outage:false};uiMode='legacy';kindsMore=true;tab='devices';openId=devices[0].id;openBrowserId=null;openWinId=null;render()", ctx);
  const groups = JSON.parse(vm.runInContext("JSON.stringify(GROUPS.map(function(g){return {k:g.key,subs:g.subs.map(function(s){return s[0]})}}))", ctx));
  const out = [];
  const switches = [], choices = [];
  for (const g of groups) {
    for (const s of g.subs) for (const view of VIEWS[g.k + "/" + s] || [""]) {
      const plain = vm.runInContext("JSON.stringify(devices[0].config||{})", ctx);
      try {
        if (view) vm.runInContext(view, ctx);
        vm.runInContext(`goTo(${JSON.stringify(g.k)},${JSON.stringify(s)})`, ctx);
      } catch {
        continue; // the page test reports broken tabs; the index just skips them
      }
      const found = [], picks = [];
      collect.switches = found;
      collect.choices = picks;
      collect.label = "";
      collect(reg.get("main"), g.k, s, out, "");
      collect.switches = null;
      collect.choices = null;
      // Flip each switch on a copy and see which settings it changes: that is what Abe sets for "turn X on/off".
      // Nothing is saved (the page's saving is cut off meanwhile), and the settings are put back after each flip.
      const realFetch = ctx.fetch;
      ctx.fetch = () => new Promise(() => {});
      for (const sw of found) {
        try {
          const before = vm.runInContext("JSON.stringify(devices[0].config||{})", ctx);
          const patch = {};
          for (const want of [!sw.input.checked, sw.input.checked]) {
            sw.input.checked = want;
            try { sw.input.onchange(); } catch { /* a switch that needs more than the page has here */ }
            const after = JSON.parse(vm.runInContext("JSON.stringify(devices[0].config||{})", ctx));
            const prev = JSON.parse(before), diff = {};
            for (const k of new Set([...Object.keys(prev), ...Object.keys(after)])) if (JSON.stringify(prev[k]) !== JSON.stringify(after[k])) diff[k] = after[k] === undefined ? null : after[k];
            patch[want ? "on" : "off"] = diff;
            vm.runInContext("(function(b){const c=devices[0].config;for(const k of Object.keys(c))delete c[k];Object.assign(c,JSON.parse(b))})", ctx)(before);
          }
          // A key only one side changes: the other side leaves it as the sample phone has it (so a switch that is already on there still
          // says "on: true", not "on: take the setting away"). null means the setting is not there at all.
          for (const [a, b] of [["on", "off"], ["off", "on"]]) for (const k of Object.keys(patch[a] || {})) if (!(k in (patch[b] || {}))) { const was = JSON.parse(before)[k]; (patch[b] = patch[b] || {})[k] = was === undefined ? null : was; }
          const keys = Object.keys(patch.on || {}).concat(Object.keys(patch.off || {}));
          const simple = Object.values(patch.on || {}).concat(Object.values(patch.off || {})).every((v) => v === null || typeof v !== "object");
          if (keys.length && simple && JSON.stringify(patch.on) !== JSON.stringify(patch.off)) switches.push([sw.entry[0], g.k, s, patch.on, patch.off, sw.title && sw.title !== sw.entry[0] ? sw.title : ""]);
        } catch { /* skip it */ }
      }
      for (const ch of picks) {
        try {
          const learned = learnChoice(ctx, ch);
          if (process.env.ABE_DEBUG) console.error("CHOICE", g.k, s, JSON.stringify(ch.label), JSON.stringify(ch.title), ch.opts.length, learned ? "ok" : "no");
          const name = ch.label || ch.title;
          if (learned && name) choices.push([name, g.k, s, ch.title && ch.title !== name ? ch.title : "", learned]);
        } catch { /* skip it */ }
      }
      ctx.fetch = realFetch;
      if (view) vm.runInContext("(function(b){devices[0].config=JSON.parse(b)})", ctx)(plain);
    }
  }
  const seenS = new Set();
  buildIndexOffline.switches = switches.filter((x) => { const k = x[0] + "|" + x[1] + "|" + x[2] + "|" + x[5]; if (VIEWS[x[1] + "/" + x[2]] && seenS.has(k)) return false; seenS.add(k); return true; });
  const seenC = new Set();
  buildIndexOffline.choices = choices.filter((c) => { const k = c[0] + "|" + c[3] + "|" + JSON.stringify(c[4].map((x) => x[0])); if (seenC.has(k)) return false; seenC.add(k); return true; });
  // The test phone's own things (its apps, places, contacts) are not settings: left out.
  const own = new Set(JSON.parse(vm.runInContext("JSON.stringify((devices[0].packages||[]).map(function(a){return a.l}).concat(['School','Mom','Test song','Test video','Teen phone','KIDS-PC']))", ctx)));
  own.delete("Google Play Store"); // also the name of a real card (Apps -> Play Store)
  const seen = new Set();
  return out.filter((e) => {
    const k = e[0] + "|" + e[1] + "|" + e[2];
    if (seen.has(k) || e[0].length < 3 || (own.has(e[0]) && e[1] !== "apps")) return false;
    e[3] = timeless(e[3]);
    seen.add(k);
    return true;
  });
}

export function indexFileText(index) {
  const sw = buildIndexOffline.switches || [];
  return "// Made by scripts/build-search-index.mjs: do not edit by hand (run it again after changing the dashboard).\n" +
    "// [setting, group, tab, what it is about], for the dashboard's and the phone app's search.\n" +
    "export const SETTINGS_INDEX = " + JSON.stringify(index, null, 0).replace(/\],\[/g, "],\n[") + ";\n" +
    "// Every switch and what it changes: [setting, group, tab, settings when switched on, when switched off, card]. For Abe.\n" +
    "export const SETTINGS_SWITCHES = " + JSON.stringify(sw, null, 0).replace(/\],\[/g, "],\n[") + ";\n" +
    "// Every drop-down and what each choice sets: [setting, group, tab, card, [[choice, settings], ...]]. For Abe.\n" +
    "export const SETTINGS_CHOICES = " + JSON.stringify(buildIndexOffline.choices || []).replace(/\]\]\],\[/g, "]]],\n[") + ";\n";
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const index = await buildSearchIndex();
  fs.writeFileSync(new URL("../src/search-index.js", import.meta.url), indexFileText(index));
  console.log(`src/search-index.js: ${index.length} settings`);
  process.exit(0);
}
