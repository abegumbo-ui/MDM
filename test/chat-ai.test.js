import test from "node:test";
import assert from "node:assert/strict";
import { assistantReply } from "../src/assistant.js";
import { ALL_PERMS, KEY_GROUPS } from "../src/perms.js";
import { buildAgentPolicy, normalizeConfig, summarizeConfigChange } from "../src/policy.js";

const sent = (c) => buildAgentPolicy(normalizeConfig(c), []).blockChatAi;

test("the AI inside chat apps follows the kind 'AI chats' until the parent chooses", () => {
  assert.equal(sent({}), undefined);
  assert.equal(sent({ blockAppGroups: ["ai"] }), true);
  assert.equal(sent({ blockAppGroups: ["ai"], blockChatAi: false }), undefined);
  assert.equal(sent({ blockChatAi: true }), true);
  assert.equal(normalizeConfig({ blockChatAi: "yes" }).blockChatAi, null);
});

test("a change of it is written in the log in words", () => {
  const lines = summarizeConfigChange(normalizeConfig({}), normalizeConfig({ blockChatAi: true }));
  assert.ok([lines].flat().join(" ").includes("AI inside chat apps: closed"));
});

test("Abe closes and opens it in ordinary words", () => {
  const c = { apps: [{ p: "com.whatsapp", l: "WhatsApp" }, { p: "com.google.android.apps.messaging", l: "Messages" }, { p: "com.google.android.apps.bard", l: "Gemini" }], plans: [], now: Date.now(), findSettings: () => [], findSwitches: () => [] };
  const patch = (q) => (assistantReply(q, c).actions[0] || {}).patch;
  for (const q of ["block meta ai", "turn off meta ai on whatsapp", "close gemini in google messages", "dont let him use meta ai", "turn on close gemini and meta ai", "close gemini and meta ai", "block ai inside chat apps", "block ai in his messaging apps"]) assert.deepEqual(patch(q), { blockChatAi: true }, q);
  for (const q of ["allow meta ai", "unblock gemini in messages", "turn off close gemini and meta ai", "disable close gemini and meta ai"]) assert.deepEqual(patch(q), { blockChatAi: false }, q);
});

test("closing the AI never closes the chat apps themselves", () => {
  const c = { apps: [{ p: "com.whatsapp", l: "WhatsApp" }, { p: "com.google.android.apps.messaging", l: "Messages" }], plans: [], now: Date.now(), findSettings: () => [], findSwitches: () => [] };
  assert.ok(assistantReply("block ai inside chat apps", c).actions.every((a) => a.type === "config"));
  assert.ok(assistantReply("block all his chat apps", c).actions.some((a) => a.type === "app"), "asked for, they still close");
});

test("it belongs to the apps permission", () => {
  assert.ok(JSON.stringify([KEY_GROUPS, ALL_PERMS]).includes("apps"));
  assert.ok(JSON.stringify(KEY_GROUPS).includes("blockChatAi"));
});