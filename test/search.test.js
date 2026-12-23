import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fuzzyScore, fuzzySynonyms, fuzzyTypos, fuzzyStem, SYNONYM_GROUPS } from "../src/fuzzy.js";
import { SETTINGS_INDEX } from "../src/search-index.js";
import { buildSearchIndex, indexFileText } from "../scripts/build-search-index.mjs";

const SYN = fuzzySynonyms(SYNONYM_GROUPS);
const hit = (q, text) => fuzzyScore(q, text, SYN) >= 0.6;
/** The same ranking as the dashboard's searchSettings. */
function top(q, n = 8) {
  return SETTINGS_INDEX.map((e) => [Math.max(fuzzyScore(q, e[0], SYN), e[3] ? 0.85 * fuzzyScore(q, e[0] + " " + e[3], SYN) : 0), e])
    .filter((x) => x[0] >= 0.6)
    .sort((a, b) => b[0] - a[0] || a[1][0].length - b[1][0].length)
    .slice(0, n)
    .map((x) => x[1][0]);
}

test("similar is enough: other forms, typos, still typing, words that mean the same", () => {
  assert.equal(fuzzyStem("blocking"), fuzzyStem("blocked"));
  assert.equal(fuzzyStem("sites"), "site");
  assert.equal(fuzzyTypos("blokc", "block", 1), 1, "two letters swapped is one typo");
  assert.ok(hit("block", "Block ads"));
  assert.ok(hit("blocking", "Blocked apps and screens"), "another form of the word");
  assert.ok(hit("blokc ads", "Block ads"), "a typo");
  assert.ok(hit("youtub", "YouTube Restricted Mode everywhere"), "still typing");
  assert.ok(hit("wifi", "Wi-Fi networks"), "Wi-Fi with or without the hyphen");
  assert.ok(hit("porn", "Pictures: hide nudity, cover skin"), "a word that means the same");
  assert.ok(hit("kid", "Young child (under 10)"));
  assert.ok(hit("how do i turn off the wifi", "Turn the internet off or Wi-Fi networks"), "little words are skipped");
  assert.ok(hit("w", "WhatsApp"), "one letter finds names starting with it");
  assert.ok(!hit("xyzzy", "Block ads"));
  assert.ok(!hit("camera", "Block ads"));
  assert.ok(fuzzyScore("block ads", "Block ads", SYN) > fuzzyScore("ban adverts", "Block ads", SYN), "the exact words rank above words that only mean the same");
});

test("searching the real settings finds what was meant", () => {
  const cases = {
    "porn": /adult|nudity|Filter level|Strict/i,
    "wifi": /Wi-Fi/i,
    "blokc ads": /Block ads/i,
    "remot": /Remote control/i,
    "screen tme": /Screen time|daily|limit/i,
    "kid": /^Plan: Chosen apps/, // the plan for a young child's phone
    "permision": /permission/i,
    "download app": /Download|APK|Install/i,
    "lock screen pin": /lock|PIN/i,
    "bed time": /Bedtime|bedtime/i,
  };
  for (const [q, want] of Object.entries(cases)) {
    const got = top(q);
    assert.ok(got.length > 0, `"${q}" finds something`);
    assert.ok(got.slice(0, 5).some((t) => want.test(t)), `"${q}" finds ${want} near the top, got: ${got.slice(0, 5).join(" | ")}`);
  }
  assert.deepEqual(top("qqqzzzxxx"), [], "nonsense finds nothing");
});

test("the phone app searches with the same words that mean the same (Fuzzy.java = fuzzy.js)", () => {
  const java = fs.readFileSync(new URL("../android/app/src/main/java/com/familymdm/agent/Fuzzy.java", import.meta.url), "utf8");
  const block = java.slice(java.indexOf("GROUPS = {"), java.indexOf("};", java.indexOf("GROUPS = {")));
  const groups = [...block.matchAll(/\{([^{}]*)\}/g)].map((m) => [...m[1].matchAll(/"([^"]*)"/g)].map((x) => x[1]));
  assert.deepEqual(groups, SYNONYM_GROUPS, "copy SYNONYM_GROUPS from src/fuzzy.js into Fuzzy.java");
});

test("the settings list for the search is up to date (else run: node scripts/build-search-index.mjs)", async () => {
  const fresh = indexFileText(await buildSearchIndex());
  const onDisk = fs.readFileSync(new URL("../src/search-index.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal(onDisk, fresh, "src/search-index.js is out of date: run  node scripts/build-search-index.mjs");
  assert.ok(SETTINGS_INDEX.length > 250, "it holds every setting, not just the tabs");
  assert.ok(SETTINGS_INDEX.some((e) => e[0] === "Remote control"), "settings from every group are in it");
});
