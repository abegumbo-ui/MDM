import test from "node:test";
import assert from "node:assert/strict";
import { attemptOf } from "../src/attempts.js";
import { ALL_PERMS, KEY_GROUPS } from "../src/perms.js";
import { buildAgentPolicy, normalizeConfig, summarizeConfigChange } from "../src/policy.js";

const rules = (c) => buildAgentPolicy(normalizeConfig(c), []);
const said = (c) => summarizeConfigChange(normalizeConfig({}), normalizeConfig(c));

test("Google backup is allowed unless switched off, and the phone is told only when it is off", () => {
  assert.equal(normalizeConfig({}).phoneBackup, true);
  assert.equal(rules({}).phoneBackup, undefined);
  assert.equal(rules({ phoneBackup: false }).phoneBackup, false);
  assert.ok(said({ phoneBackup: false }).includes("Google backup: off"));
});

test("USB only charges, notification pictures and private details are off until chosen", () => {
  for (const k of ["usbChargeOnly", "noteImages", "privateAlerts"]) {
    assert.equal(normalizeConfig({})[k], false, k);
    assert.equal(rules({})[k], undefined, k);
    assert.equal(rules({ [k]: true })[k], true, k);
    assert.equal(normalizeConfig({ [k]: "yes" })[k], false, k);
    assert.equal(said({ [k]: true }).length, 1, k);
  }
});

test("the words on closed settings can be the parent's own, and are LockGuard's when left empty", () => {
  assert.equal(rules({}).closedWords, undefined);
  assert.equal(rules({ closedWords: "  Ask \n me first " }).closedWords, "Ask me first");
  assert.equal(normalizeConfig({ closedWords: "x".repeat(500) }).closedWords.length, 190);
  assert.equal(normalizeConfig({ closedWords: 5 }).closedWords, "");
  assert.deepEqual(said({ closedWords: "Ask me" }), ['Words on closed settings: "Ask me"']);
});

test("protection locks have words of their own, and More info only takes a real https link", () => {
  assert.equal(rules({ coreWords: " Stays  on " }).coreWords, "Stays on");
  assert.equal(rules({ infoLink: "https://example.com/rules" }).infoLink, "https://example.com/rules");
  for (const bad of ["http://example.com", "javascript:alert(1)", "https://nodot", "https://a.com/x y", 7]) assert.equal(normalizeConfig({ infoLink: bad }).infoLink, "", String(bad));
  for (const k of ["coreWords", "infoLink"]) assert.equal(rules({})[k], undefined);
  assert.equal(said({ coreWords: "No", infoLink: "https://example.com/rules" }).length, 2);
});

test("a time zone changed by hand is an attempt to get around it", () => {
  assert.equal(attemptOf({ m: "The time zone was changed by hand: America/New_York to Asia/Tokyo" }), "The time zone was changed by hand");
});

test("the new settings are each in a group of rights, so a helper without it cannot change them", () => {
  for (const k of ["usbChargeOnly", "noteImages", "privateAlerts", "phoneBackup", "closedWords", "coreWords", "infoLink", "speedAlert", "locationTimes"]) assert.ok(ALL_PERMS.includes(KEY_GROUPS[k]), k);
});
