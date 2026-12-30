import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { LOOK, buildAgentPolicy, normalizeAppLook, normalizeBlockLooks, normalizeConfig, summarizeConfigChange } from "../src/policy.js";
import { assistantReply } from "../src/assistant.js";
import { deniedConfigKeys } from "../src/perms.js";

test("LockGuard's own look: off = chosen on the phone; anything odd falls back to the usual", () => {
  assert.equal(normalizeAppLook(undefined), null);
  assert.equal(normalizeAppLook({ on: false, color: "#112233" }), null);
  assert.equal(normalizeConfig({}).appLook, null);
  assert.equal("appLook" in buildAgentPolicy(normalizeConfig({})), false, "the phone keeps its own choice");
  const l = normalizeAppLook({ id: "nope", base: "purple", color: "red", top: 3, chart: "clock", icons: "colored", corners: "round", letters: "hand", text: 400, name: "  Mendy's\nphone and a very long name  ", sign: "🦁", home: ["ask", "ask", "bad", "most"], lock: "yes" });
  assert.deepEqual(l, { id: "own", base: "black", color: "#F5A524", top: "quiet", chart: "clock", icons: "colored", corners: "round", letters: "hand", text: 130, name: "Mendy's phone and a very", sign: "🦁", home: ["ask", "most"], lock: false });
  assert.equal(normalizeAppLook({ sign: "<b>" }).sign, "");
  assert.deepEqual(normalizeAppLook({ home: [] }).home, [], "a Home with only the top is fine");
  const p = buildAgentPolicy(normalizeConfig({ appLook: { id: "ocean", color: "#1a4796", lock: true } }));
  assert.equal(p.appLook.color, "#1A4796");
  assert.equal(p.appLook.lock, true);
});

test("the ready-made looks are the same on the phone and on the dashboard", () => {
  const java = fs.readFileSync(new URL("../android/app/src/main/java/com/familymdm/agent/Look.java", import.meta.url), "utf8");
  const ready = [...java.matchAll(/\{"(\w+)", "(\w+)", "(\w+)", "(#[0-9A-F]{6})", "(\w+)", "(\w+)"\}/g)].map((m) => m.slice(1, 7));
  assert.deepEqual(ready, LOOK.ready);
  const list = (name) => [...java.match(new RegExp("String\\[\\] " + name + " = \\{([^}]*)\\}"))[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(list("BASES"), LOOK.base);
  assert.deepEqual(list("CHARTS"), LOOK.chart);
  assert.deepEqual(list("LETTERS"), LOOK.letters);
  assert.deepEqual(list("PARTS"), LOOK.parts);
  assert.deepEqual(list("COLORS"), LOOK.colors);
});

test("black with the orange logo is the usual look, on the phone and on the dashboard", () => {
  const java = fs.readFileSync(new URL("../android/app/src/main/java/com/familymdm/agent/Look.java", import.meta.url), "utf8");
  const [id, , base, color, top, icons] = LOOK.ready[0];
  assert.deepEqual([id, base, color, top], ["carbon", "black", "#F5A524", "quiet"]);
  for (const [k, v] of Object.entries({ id, base, top, icons })) assert.match(java, new RegExp("String " + k + ' = "' + v + '";'));
  assert.ok(java.includes("int color = 0xFF" + color.slice(1) + ";"));
  const l = normalizeAppLook({});
  assert.deepEqual([l.base, l.color, l.top], [base, color, top]);
});

test("the block page may be any color now", () => {
  assert.deepEqual(normalizeBlockLooks({ "*": { color: "#ff00aa" }, "com.x": { color: "url(x)" } }), { "*": { color: "#FF00AA" } });
});

test("a change of the look is written down in words, and is a phone setting for limited accounts", () => {
  const says = summarizeConfigChange(normalizeConfig({}), normalizeConfig({ appLook: { id: "carbon", lock: true } })).toString();
  assert.match(says, /LockGuard's look on the phone: Carbon, cannot be changed there/);
  assert.match(summarizeConfigChange(normalizeConfig({ appLook: { id: "carbon" } }), normalizeConfig({})).toString(), /chosen on the phone/);
  assert.equal(typeof deniedConfigKeys, "function");
});

test("Abe changes the look, and does not mix it up with other colors", () => {
  const ctx = { apps: [], config: { apps: {} }, now: Date.now() };
  const look = (s, c = ctx) => { const r = assistantReply(s, c); const a = (r.actions || []).find((x) => x.type === "config" && "appLook" in x.patch); return a ? a.patch.appLook : undefined; };
  assert.equal(look("make lockguard black").base, "black");
  assert.equal(look("change lockguards color to light blue on his phone").color, "#9CD2FF");
  assert.equal(look("i want lockguard to be pink").color, "#D6337C");
  assert.equal(look("make the letters in lockguard bigger").text, 125);
  assert.equal(look("let him choose the look himself", { ...ctx, config: { apps: {}, appLook: normalizeAppLook({}) } }), null);
  assert.equal(look("make the screen black and white"), undefined);
  assert.equal(look("hide lockguard"), undefined);
  assert.equal(assistantReply("make the block page red", ctx).actions[0].patch.blockLooks["*"].color, "#C2263A");
});