import test from "node:test";
import assert from "node:assert/strict";
import { addAttempts, attemptOf, attemptsSince } from "../src/attempts.js";
import { weeklyReport } from "../src/alerts.js";
import { locationAtText } from "../src/index.js";
import { buildAgentPolicy, normalizeConfig, normalizeLocationTimes, summarizeConfigChange } from "../src/policy.js";

test("location at set times: real times and days, each time once, six at most, and it reaches the phone", () => {
  const list = [{ time: "15:30", days: [5, 1, 1, 9] }, { time: "15:30", days: [2] }, { time: "25:00", days: [1] }, { time: "8:00", days: [1] }, { time: "08:00", days: [] }, null,
    ...["09", "10", "11", "12", "13", "14", "16"].map((h) => ({ time: h + ":00", days: [0] }))];
  const got = normalizeLocationTimes(list);
  assert.deepEqual(got[0], { time: "15:30", days: [1, 5] });
  assert.equal(got.length, 6);
  assert.equal(new Set(got.map((x) => x.time)).size, 6);
  const cfg = normalizeConfig({ locationTimes: list });
  assert.deepEqual(buildAgentPolicy(cfg, []).locationTimes, got);
  assert.deepEqual(normalizeConfig({}).locationTimes, []);
  assert.ok(summarizeConfigChange(normalizeConfig({}), cfg).some((l) => /set times/.test(l)));
});

test("speed alert: only the speeds on offer, off by default, and it reaches the phone", () => {
  assert.equal(normalizeConfig({}).speedAlert, 0);
  assert.equal(normalizeConfig({ speedAlert: 3 }).speedAlert, 0);
  const cfg = normalizeConfig({ speedAlert: 70 });
  assert.equal(buildAgentPolicy(cfg, []).speedAlert, 70);
  assert.ok(summarizeConfigChange(normalizeConfig({}), cfg).includes("Speed alert: over 70 mph"));
});

test("the message for a set time names the saved place, else a map, and says when the position is old", () => {
  const places = [{ name: "School", lat: 40.7, lon: -74, r: 200 }];
  assert.equal(locationAtText({ why: "at:15:30", lat: 40.7001, lon: -74, acc: 20 }, places), "3:30 PM: at School");
  assert.equal(locationAtText({ why: "at:00:05", lat: 41, lon: -74, acc: 20 }, places), "12:05 AM: https://maps.google.com/?q=41,-74");
  assert.equal(locationAtText({ why: "at:12:00", lat: 40.7001, lon: -74, acc: 20, old: 42 }, places), "12:00 PM: at School (last known, 42 minutes before)");
});

test("attempts: what somebody did against LockGuard, not ordinary days or what Android does itself", () => {
  const yes = ["Someone opened LockGuard's accessibility page: sent back", "Someone switched the accessibility service off: it was switched back on at once",
    "A protected Settings page opened (Apps › LockGuard) -- closed instantly", "Code entry locked for 5 minutes after 5 wrong tries", "Automatic date and time was off: switched back on", "SIM card removed (was X #1)"];
  for (const m of yes) assert.ok(attemptOf({ m }), m);
  for (const m of ["Opened a closed app (com.x) -- sent home, blocked screen shown", "Phone was restarted", "LockGuard's accessibility was off: switched back on", "SIM card put in: X #1", "Restriction on: no_factory_reset", "", undefined])
    assert.equal(attemptOf({ m }), "", String(m));
  assert.equal(attemptOf({ m: yes[2] }), "Opened a protected Settings page: Apps › LockGuard");
});

test("the same attempt within 10 minutes is one line with a count; the list is kept short; the weekly report counts them", () => {
  const e = (m, at) => ({ m, at }), page = "Someone opened LockGuard's accessibility page: sent back", now = Date.now();
  let l = addAttempts(undefined, [e(page, now - 5000), e("Phone was restarted", now), e(page, now - 1000), e(page, now - 3600000)]);
  assert.deepEqual(l.map((x) => x.n), [2, 1]);
  assert.equal(attemptsSince(l, now - 60000), 2);
  assert.equal(addAttempts(l, []).length, 2);
  for (let i = 0; i < 300; i++) l = addAttempts(l, [e(page, now + i * 3600000)]);
  assert.equal(l.length, 200);
  assert.match(weeklyReport([{ name: "A", lastSeen: now, attempts: [{ at: now, m: "x", n: 3 }] }], now), /Tried to get around LockGuard: 3 times/);
});
