import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kindOf, appKinds, phoneApps } from "../src/plans.js";
import { buildAgentPolicy, normalizeConfig } from "../src/policy.js";

test("an AI is known by what it says of itself, a VPN by what Android says of it, not by a name on a list", () => {
  assert.equal(kindOf({ p: "com.facebook.aura", l: "Muse", k: "PRODUCTIVITY" }), "ai", "Muse, also before the phone has the new version");
  assert.equal(kindOf({ p: "com.brand.new", l: "Zebra", k: "PRODUCTIVITY", a: 1 }), "ai");
  assert.equal(kindOf({ p: "com.brand.new", l: "Zebra", k: "PRODUCTIVITY" }), "work");
  assert.equal(kindOf({ p: "com.some.bank", l: "Bank", k: "FINANCE", a: 1 }), "money", "a bank with a chatbot is a bank");
  assert.equal(kindOf({ p: "com.whatsapp", l: "WhatsApp", k: "COMMUNICATION", a: 1 }), "messaging");
  assert.equal(kindOf({ p: "org.my.tunnel", l: "Abe", k: "", v: 1 }), "around", "whatever it is called");
  assert.equal(kindOf({ p: "com.opera.browser", l: "Opera", k: "COMMUNICATION", v: 1 }), "browsers");
  assert.equal(kindOf({ p: "com.samsung.android.fast", l: "Secure Wi-Fi", s: true, v: 1 }), "builtin");
});

test("closing the VPNs closes every VPN, also on a phone where LockGuard's own filter runs", () => {
  const packages = [{ p: "ch.protonvpn.android", l: "Proton VPN", k: "TOOLS" }, { p: "org.my.tunnel", l: "Abe", v: 1 }, { p: "com.wireguard.android", l: "WireGuard" }, { p: "com.waze", l: "Waze", k: "MAPS_AND_NAVIGATION" }];
  const kinds = appKinds(phoneApps({ packages, info: { deviceOwner: true, bootloader: "locked" }, config: {} })), all = packages.map((a) => a.p);
  const rules = (apps) => buildAgentPolicy(normalizeConfig({ blockAppGroups: ["around"], keepPlace: false, apps }), all, { kinds }).hide;
  assert.deepEqual([...rules({})].sort(), ["ch.protonvpn.android", "com.wireguard.android", "org.my.tunnel"]);
  assert.ok(!rules({ "org.my.tunnel": { mode: "allow", label: "Abe" } }).includes("org.my.tunnel"), "the parent's own word about one app wins");
});

test("the phone's own rule for an AI: the first lines of its page on Google Play", () => {
  const java = readFileSync(new URL("../android/app/src/main/java/com/familymdm/agent/AppTells.java", import.meta.url), "utf8");
  const src = [.../Pattern\.compile\(([\s\S]*?), Pattern\.CASE/.exec(java)[1].matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]).join("").replace(/\\\\/g, "\\"), re = new RegExp(src, "i");
  for (const s of ["Muse from Meta. Muse is your personal AI agent", "Chai: Chat AI Platform. Chat with AI friends", "Grok. Grok is an AI assistant by xAI"]) assert.ok(re.test(s), s);
  for (const s of ["Canva: AI Photo & Video Editor. Design anything", "Notion: AI Workspace. Write, plan, organize", "WhatsApp. Simple. Reliable. Private.", "Duolingo: Learn Languages. The world's most downloaded education app"]) assert.ok(!re.test(s), s);
});
