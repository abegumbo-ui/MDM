import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { buildBinary, covers, hash64, joinAdult, knownSites, namesOf, parseLine, question, readRanks, readTarFile, TIERS, CATEGORIES, BROWSER_ONLY } from "../tools/build-blocklists.mjs";

// A plain-JS reader of the same file format BlockList.java reads, to prove the builder's output is valid.
function contains(bin, domain) {
  assert.equal(bin.toString("latin1", 0, 4), "MDB1");
  const n = bin.readUInt32BE(4);
  assert.equal(bin.length, 8 + n * 8, "size matches the count");
  const h = hash64(domain);
  let lo = 0, hi = n - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const v = bin.readBigUInt64BE(8 + mid * 8);
    if (v === h) return true;
    if (v < h) lo = mid + 1;
    else hi = mid - 1;
  }
  return false;
}

test("list lines are parsed from every common format", () => {
  assert.equal(parseLine("0.0.0.0 Bad-Site.COM"), "bad-site.com");
  assert.equal(parseLine("127.0.0.1\twww.evil.example.org # trailing comment"), "evil.example.org");
  assert.equal(parseLine("plain.example.net"), "plain.example.net");
  assert.equal(parseLine("||adblock.example.io^"), "adblock.example.io");
  for (const junk of ["", "   ", "# comment", "! comment", "0.0.0.0 localhost", "0.0.0.0 0.0.0.0", "no_dots", "bad domain.com extra!", "-.com"]) {
    assert.equal(parseLine(junk), null, JSON.stringify(junk));
  }
});

test("the built file is sorted, de-duplicated and findable", () => {
  const bin = buildBinary(["0.0.0.0 one.example.com", "two.example.org", "0.0.0.0 one.example.com", "# x", "www.three.example.net"]);
  assert.equal(bin.readUInt32BE(4), 3, "three unique domains");
  for (const d of ["one.example.com", "two.example.org", "three.example.net"]) assert.ok(contains(bin, d), d);
  assert.ok(!contains(bin, "four.example.com"));
  let prev = -1n;
  for (let i = 0; i < 3; i++) {
    const v = bin.readBigUInt64BE(8 + i * 8);
    assert.ok(v > prev, "ascending");
    prev = v;
  }
});

test("the fingerprint matches the one BlockList.java is checked against", () => {
  // Hard-coded in BlockListCheck.java too: if either side changes how it hashes, both checks fail.
  assert.equal(hash64("example.com"), 0xa379a6f6eeafb9a5n);
});

test("every tier only uses categories that exist, and strict includes moderate", () => {
  for (const [tier, cats] of Object.entries(TIERS)) for (const c of cats) assert.ok(CATEGORIES[c], `${tier}: ${c}`);
  for (const c of TIERS.moderate) assert.ok(TIERS.strict.includes(c));
  assert.ok(TIERS.strict.length > TIERS.moderate.length);
});

test("the topic lists (news, shopping, games, video, dating) are read from a UT1 archive, and the biggest sites are always in", () => {
  // A tiny gzipped tar like UT1's: press/domains and press/usage.
  const entry = (name, text) => {
    const body = Buffer.from(text, "utf8");
    const h = Buffer.alloc(512);
    h.write(name, 0, "latin1");
    h.write(body.length.toString(8).padStart(11, "0") + "\0", 124, "latin1");
    return Buffer.concat([h, body, Buffer.alloc((512 - (body.length % 512)) % 512)]);
  };
  const gz = zlib.gzipSync(Buffer.concat([entry("press/usage", "white\n"), entry("press/domains", "wsj.com\nexample-news.org\n"), Buffer.alloc(1024)]));
  assert.equal(readTarFile(gz, "domains"), "wsj.com\nexample-news.org\n");
  assert.equal(readTarFile(gz, "nothing"), null);
  for (const k of ["news", "shopping", "games", "video", "dating"]) {
    assert.ok(CATEGORIES[k], k + " is a category");
    assert.ok(BROWSER_ONLY.includes(k), k + " closes only in browsers");
    for (const d of CATEGORIES[k].seeds || []) assert.ok(parseLine(d), "a usable domain: " + d);
  }
  assert.ok(CATEGORIES.news.seeds.includes("wsj.com") && CATEGORIES.news.seeds.includes("nytimes.com"));
  assert.ok(CATEGORIES.shopping.seeds.includes("temu.com") && CATEGORIES.shopping.seeds.includes("amazon.com"));
  assert.ok(BROWSER_ONLY.includes("social"));
  for (const level of ["moderate", "strict"]) for (const c of TIERS[level]) assert.ok(CATEGORIES[c], level + " names a real category: " + c);
  assert.ok(!TIERS.moderate.includes("news") && !TIERS.strict.includes("shopping"), "the two levels do not silently include the new topics");
});

// ---- the joined adult list ----

test("a well-known site needs a second opinion before it is closed as adult; an unknown one does not", async () => {
  const lists = [namesOf("0.0.0.0 bigporn.example\nshop.example\nsmall-unknown.example\ncdn.example\ngov.example"), namesOf("bigporn.example\nmid.example\ncdn.example"), namesOf("bigporn.example\ncdn.example\nmid.example")];
  const voter = namesOf("bigporn.example\nonly-voter.example\nnobody-says.example");
  const ranks = new Map([["bigporn.example", 50], ["cdn.example", 60], ["shop.example", 70000], ["mid.example", 90000], ["only-voter.example", 300000], ["nobody-says.example", 300001], ["www2.gov.example", 900], ["tax.gov.example", 901], ["news.example", 5]]);
  const asked = [];
  const r = await joinAdult(lists, voter, ranks, async (names) => names.map((d) => { asked.push(d); return d === "only-voter.example"; }));
  assert.ok(r.names.has("bigporn.example"), "three lists and a name that says it: nobody has to be asked");
  assert.ok(!asked.includes("bigporn.example"));
  assert.ok(!r.names.has("cdn.example"), "among the best known: closed only if a family filter says so, however many lists name it");
  assert.ok(!r.names.has("shop.example"), "one list, nobody else: a mistake");
  assert.ok(r.names.has("mid.example") && !asked.includes("mid.example"), "two lists agree");
  assert.ok(r.names.has("small-unknown.example"), "not among the well-known ones: one list is enough");
  assert.ok(r.names.has("only-voter.example") && !r.names.has("nobody-says.example"), "the voter's own finds only when a filter agrees");
  assert.ok(!r.names.has("gov.example"), "a name that would close well-known sites under it");
  assert.ok(!covers(r.names, "tax.gov.example") && !covers(r.names, "news.example"));
  assert.deepEqual(r.added, ["only-voter.example"]);
});

test("a name that closes sites under it stays when those are adult, and leaves only the adult ones when most are not", async () => {
  const ranks = new Map([["a.host.example", 30000], ["b.host.example", 30001], ["c.host.example", 30002], ["x.films.example", 30003], ["y.films.example", 30004]]);
  const r = await joinAdult([namesOf("host.example\nfilms.example")], new Set(), ranks, async (names) => names.map((d) => d === "a.host.example" || d.endsWith("films.example")));
  assert.ok(!r.names.has("host.example") && r.names.has("a.host.example") && !covers(r.names, "b.host.example"));
  assert.ok(r.names.has("films.example") && covers(r.names, "y.films.example"));
});

test("a phone asks nobody about the best-known ordinary sites; about places where anybody can put a page it does", () => {
  const ranks = new Map([["news.example", 1], ["pages.example", 2], ["bad.example", 3], ["named-once.example", 4], ["far-down.example", 100001]]);
  const lists = [namesOf("bad.example\nx.pages.example\ny.pages.example"), namesOf("named-once.example\none.news.example")];
  assert.deepEqual(knownSites(ranks, lists, namesOf("bad.example")), ["news.example"], "one wrong page under it does not make a newspaper a page host");
});

test("the places of the best-known sites are read from their zip, and a name-server question is built the way servers read it", () => {
  const csv = Buffer.from("1,google.com\r\n2,Example.ORG\r\n"), z = zlib.deflateRawSync(csv), name = Buffer.from("top-1m.csv");
  const head = Buffer.alloc(30);
  head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(8, 8); head.writeUInt32LE(z.length, 18); head.writeUInt32LE(csv.length, 22); head.writeUInt16LE(name.length, 26);
  const ranks = readRanks(Buffer.concat([head, name, z]));
  assert.equal(ranks.get("google.com"), 1);
  assert.equal(ranks.get("example.org"), 2);
  assert.deepEqual([...question("a.bc")], [0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 97, 2, 98, 99, 0, 0, 1, 0, 1]);
});
