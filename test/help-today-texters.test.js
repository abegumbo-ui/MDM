import test from "node:test";
import assert from "node:assert/strict";
import { addSiteHistory } from "../src/index.js";
import { newTexters } from "../src/texters.js";
import { COMMAND_GROUPS } from "../src/perms.js";
import { buildAgentPolicy, hasTimeRules, inGroup, normalizeConfig, normalizeToday, summarizeConfigChange } from "../src/policy.js";

const NOW = Date.parse("2026-12-27T20:00:00Z");

test("only today: kept for that day, gone once it has passed, and it reaches the phone", () => {
  assert.deepEqual(normalizeToday({ day: "2026-12-27", limit: 30 }, NOW), { day: "2026-12-27", limit: 30 });
  assert.deepEqual(normalizeToday({ day: "2026-12-28", limit: 0 }, NOW), { day: "2026-12-28", limit: 0 }, "0 = no limit; a phone east of here is already on tomorrow");
  for (const bad of [{ day: "2026-12-20", limit: 30 }, { day: "2027-01-20", limit: 30 }, { day: "today", limit: 30 }, { day: "2026-12-27", limit: -5 }, { day: "2026-12-27", limit: "30" }, null, "x"])
    assert.equal(normalizeToday(bad, NOW), null);
  const day = new Date().toISOString().slice(0, 10);
  const cfg = normalizeConfig({ screenTime: { dailyLimit: 60, today: { day, limit: 90 } } });
  assert.deepEqual(buildAgentPolicy(cfg, []).screenTime.today, { day, limit: 90 });
  assert.equal(normalizeConfig({ screenTime: { dailyLimit: 60 } }).screenTime.today, undefined);
  assert.ok(hasTimeRules(normalizeConfig({ screenTime: { today: { day, limit: 90 } } })), "the clock is locked for it too");
  assert.ok(!hasTimeRules(normalizeConfig({ screenTime: { today: { day, limit: 0 } } })));
  assert.ok(summarizeConfigChange(normalizeConfig({}), normalizeConfig({ screenTime: { today: { day, limit: 90 } } })).includes("Only today: 90 minutes"));
});

test("who is texted for help: real numbers only, each once, five at most", () => {
  const list = [{ name: "Mom", number: "+1 (555) 010-1234" }, { name: "Mom again", number: "5550101234" }, { name: "Short", number: "911" }, { name: "Code", number: "*5550109999" },
    ...[1, 2, 3, 4, 5, 6].map((n) => ({ name: "P" + n, number: "555010200" + n }))];
  const cfg = normalizeConfig({ helpTexts: list });
  assert.equal(cfg.helpTexts.length, 5);
  assert.deepEqual(cfg.helpTexts[0], { name: "Mom", number: "+15550101234" });
  assert.ok(!cfg.helpTexts.some((x) => ["Mom again", "Short", "Code"].includes(x.name)));
  assert.deepEqual(buildAgentPolicy(cfg, []).helpTexts, cfg.helpTexts);
  assert.equal(buildAgentPolicy(normalizeConfig({}), []).helpTexts, undefined);
});

test("an unknown number that texts is told once; contacts, known numbers, codes and old texts are not", () => {
  const t = (number, more) => ({ number, type: "in", at: 2000, ...more });
  const say = (fresh, before = [], allowed = [], contacts = []) => newTexters(fresh, before, allowed, contacts, 1000).map((x) => x.number);
  assert.deepEqual(say([t("+15550101111"), t("5550101111")]), ["+15550101111"], "written two ways: once");
  assert.deepEqual(say([t("5550101111", { name: "Dan" })]), [], "in the contacts");
  assert.deepEqual(say([t("5550101111")], [{ number: "+1 555 010 1111" }]), [], "texted before");
  assert.deepEqual(say([t("5550101111")], [], [{ number: "5550101111" }]), [], "on the allowed list");
  assert.deepEqual(say([t("5550101111")], [], [], [{ number: "5550101111" }]), []);
  assert.deepEqual(say([t("5550101111", { type: "out" }), t("5550101111")]), [], "the child wrote first");
  assert.deepEqual(say([t("22395"), t("AMAZON123456789"), t("5550101111", { at: 500 })]), [], "codes, names, and texts from before it was on");
  assert.deepEqual(newTexters(undefined, undefined, undefined, undefined, 0), []);
});

test("ending the extra time is a time command", () => assert.equal(COMMAND_GROUPS.endTime, "time"));

test("a site the Wi-Fi's own filter closed is marked as that, also when it was just counted", () => {
  const at = Date.parse("2026-12-27T21:39:35Z"), e = { kind: "dns", host: "click.redditmail.com", app: "Chrome", time: at, blocked: false };
  const row = addSiteHistory({}, [e, { ...e, time: at + 100, wifi: true }], at)["2026-12-27"]["redditmail.com"];
  assert.equal(row[0], 1);
  assert.equal(row[1], 0, "not counted as blocked by LockGuard");
  assert.equal(row[4], "click.redditmail.com");
  assert.equal(addSiteHistory({}, [e], at)["2026-12-27"]["redditmail.com"][4], undefined);
});

test("Kik goes by its real package, and apps to meet strangers in count as social media", () => {
  for (const p of ["kik.android", "info.wizzapp", "co.yellw.yellowapp", "com.exutech.chacha"]) assert.ok(inGroup("social", p), p);
  assert.ok(!inGroup("social", "com.whatsapp"), "chats with people one knows are not in the group");
});
