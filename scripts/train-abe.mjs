// Trains how Abe matches what a parent says to a setting on the dashboard (src/abe-model.js).
//
// Abe weighs four things for every setting: how much of its name was said, how much of its card's name, how much of
// what it is about, and how much of what was said it explains. This script makes up thousands of requests from the
// dashboard's own list of settings (src/search-index.js), the way people say them (with words left out, other words
// for the same thing, and typos), and picks the weights that find the right setting most often. Half of the ways of
// saying it are kept back and only used to check the result, so the score is for requests it never trained on.
//   node scripts/train-abe.mjs          (writes src/abe-model.js and prints how well it does)
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { assistantReply } from "../src/assistant.js";
import { SETTINGS_INDEX, SETTINGS_SWITCHES, SETTINGS_CHOICES } from "../src/search-index.js";

const catalog = { index: SETTINGS_INDEX, switches: SETTINGS_SWITCHES, choices: SETTINGS_CHOICES };

// A fixed random sequence, so the same dashboard always trains to the same model.
let seed = 12345;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = (a) => a[Math.floor(rnd() * a.length)];

const OTHER = { picture: "photo", pictures: "photos", photo: "picture", video: "clip", videos: "clips", volume: "sound", call: "ring", calls: "phone calls", text: "message", texts: "messages", message: "text", screenshot: "screen capture", location: "whereabouts", internet: "wifi", site: "website", sites: "websites", website: "site", app: "application", apps: "applications", search: "searching", notifications: "alerts", alert: "notification", music: "songs", download: "save", block: "stop", hide: "remove", show: "display" };
const tidy = (s) => s.toLowerCase().replace(/[“”"()]/g, " ").replace(/\s+/g, " ").trim();
const words = (s) => tidy(s).split(" ").filter(Boolean);
function dropOne(s) { const w = words(s); if (w.length < 3) return s; w.splice(1 + Math.floor(rnd() * (w.length - 1)), 1); return w.join(" "); }
function swap(s) { return words(s).map((w) => (OTHER[w] && rnd() < 0.7 ? OTHER[w] : w)).join(" "); }
function typo(s) {
  const w = words(s), i = w.findIndex((x) => x.length >= 6);
  if (i < 0) return s;
  const x = w[i], j = 1 + Math.floor(rnd() * (x.length - 2));
  w[i] = x.slice(0, j) + x[j + 1] + x[j] + x.slice(j + 2); // two letters swapped
  return w.join(" ");
}
// What a setting is about, as a person might put it: without the card's name it starts with, the main words only.
const SKIPW = new Set("this that with from they them their when what your have will been into only than then there these those which while about after before every other".split(" "));
function aboutWords(d, card) {
  const rest = card && d.toLowerCase().startsWith(card.toLowerCase()) ? d.slice(card.length) : d.replace(/^[^.]{0,40}\.\s*/, "");
  return words(rest).filter((w) => w.length > 3 && !SKIPW.has(w)).slice(0, 5).join(" ");
}

/** [text, the id of the setting meant, "train" or "test", the kinds of setting looked at] */
function examples() {
  const out = [];
  const ACT = ["switch", "choice"];
  const id = (kind, e) => kind + "|" + e[0] + "|" + e[1] + "|" + e[2];
  const about = {};
  for (const e of SETTINGS_INDEX) about[e[0] + "|" + e[1] + "|" + e[2]] = e[3] || "";
  for (const e of SETTINGS_SWITCHES) {
    const t = tidy(e[0]), c = tidy(e[5] || ""), d = about[e[0] + "|" + e[1] + "|" + e[2]] || "", k = id("switch", e);
    for (const x of [`turn on ${t}`, `${t} off`, `can you enable ${t}`, c ? `${c} ${t}` : `disable ${t}`, `${dropOne(t)} on`]) out.push([x, k, "train", ACT]);
    for (const x of [`switch ${swap(t)} on`, `i want ${typo(t)} turned off`, `${pick(["please", "could you"])} turn off ${dropOne(swap(t))}`]) out.push([x, k, "test", ACT]);
    const aw = aboutWords(d, e[5] || "");
    if (aw.split(" ").length >= 3) out.push([`turn on the one that ${aw}`, k, "test", ACT]);
  }
  for (const e of SETTINGS_CHOICES) {
    const t = tidy(e[0]), k = id("choice", e);
    for (const [o] of e[4]) {
      out.push([`set ${t} to ${tidy(o)}`, k, "train", ACT]);
      out.push([`${tidy(o)} for ${swap(t)}`, k, "test", ACT]);
      out.push([`make ${typo(t)} ${tidy(o)}`, k, "test", ACT]);
    }
  }
  for (const e of SETTINGS_INDEX) {
    const t = tidy(e[0]);
    if (t.split(" ").length > 8) continue;
    const k = "setting|" + e[0] + "|" + e[1] + "|" + e[2];
    out.push([`where is ${t}`, k, "train", null]);
    out.push([`what does ${swap(dropOne(t))} mean`, k, "test", null]);
  }
  return out;
}

/** The same setting can be on the map as a switch or a choice and also as a plain setting: either is right. A setting
 * with the very same name somewhere else also counts as found (it does the same; Abe says where). */
const sameThing = (a, b) => a.split("|").slice(1).join("|") === b.split("|").slice(1).join("|");
const sameName = (a, b) => a.split("|")[1].toLowerCase() === b.split("|")[1].toLowerCase();

function featuresOf(ex) {
  const rows = [];
  for (const [text, want, part, kinds] of ex) {
    const r = assistantReply(text, { apps: [], plans: [], catalog, __features: true });
    if (!r || !r.features) continue;
    const cand = [];
    r.features.forEach((f, i) => {
      if (kinds && !kinds.includes(r.ids[i].split("|")[0])) return;
      if (f[0] > 0.15 || f[3] > 0.3 || sameThing(r.ids[i], want)) cand.push([f, sameThing(r.ids[i], want) ? 2 : sameName(r.ids[i], want) ? 1 : 0, r.ids[i].length]);
    });
    if (cand.some((x) => x[0 + 1] === 2)) rows.push({ cand, part });
  }
  return rows;
}

const W0 = [0.42, 0.1, 0.1, 0.38, 0, 0];
/** How often the right setting comes first (strict), or one with the same name (named). */
function accuracy(rows, w, part, named) {
  let ok = 0, n = 0;
  for (const r of rows) {
    if (part && r.part !== part) continue;
    n++;
    let best = null;
    for (const [f, right, len] of r.cand) {
      let sc = 0;
      for (let i = 0; i < w.length; i++) sc += w[i] * f[i];
      if (!best || sc > best.sc + 1e-9 || (Math.abs(sc - best.sc) <= 1e-9 && len < best.len)) best = { sc, right, len };
    }
    if (best && (best.right === 2 || named && best.right === 1)) ok++;
  }
  return n ? ok / n : 0;
}

export function train() {
  const rows = featuresOf(examples());
  const score = (w) => accuracy(rows, w, "train", true) + 0.5 * accuracy(rows, w, "train", false);
  let best = { w: W0, s: score(W0) };
  // Random weights first (each set adds up to 1), then small steps from the best one, one weight at a time.
  for (let i = 0; i < 1500; i++) {
    const g = W0.map(() => -Math.log(rnd() + 1e-12)), sum = g.reduce((x, y) => x + y, 0);
    const w = g.map((x) => x / sum), s = score(w);
    if (s > best.s) best = { w, s };
  }
  for (let round = 0; round < 6; round++) for (let i = 0; i < 6; i++) for (const d of [-0.06, -0.03, -0.01, 0.01, 0.03, 0.06]) {
    const w = best.w.slice(); w[i] = Math.max(0, w[i] + d);
    const sum = w.reduce((x, y) => x + y, 0), wn = w.map((x) => x / sum), s = score(wn);
    if (s > best.s) best = { w: wn, s };
  }
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const w = best.w;
  return {
    model: { w: { t: r3(w[0]), c: r3(w[1]), d: r3(w[2]), x: r3(w[3]), e: r3(w[4]), p: r3(w[5]) }, trainedOn: rows.filter((r) => r.part === "train").length, checkedOn: rows.filter((r) => r.part === "test").length,
      test: r3(accuracy(rows, w, "test", true)), testStrict: r3(accuracy(rows, w, "test", false)), train: r3(accuracy(rows, w, "train", true)),
      before: { test: r3(accuracy(rows, W0, "test", true)), testStrict: r3(accuracy(rows, W0, "test", false)) } },
  };
}

export function modelFileText(model) {
  return "// Made by scripts/train-abe.mjs: do not edit by hand. How much each thing counts when Abe matches what was said to a\n" +
    "// setting on the dashboard, trained on made-up requests (train/test: how often the right setting came first).\n" +
    "export const ABE_MODEL = " + JSON.stringify(model) + ";\n";
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { model } = train();
  fs.writeFileSync(new URL("../src/abe-model.js", import.meta.url), modelFileText(model));
  console.log(`src/abe-model.js: the right setting first ${Math.round(model.test * 100)}% of the time on ${model.checkedOn} requests it never saw (${Math.round(model.testStrict * 100)}% the exact one; before training ${Math.round(model.before.test * 100)}%).`);
}

export const examplesForDebug = () => examples();
