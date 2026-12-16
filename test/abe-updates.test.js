import test from "node:test";
import assert from "node:assert/strict";
import { assistantReply } from "../src/assistant.js";
const apps = [{ p: "com.whatsapp", l: "WhatsApp" }, { p: "com.openai.chatgpt", l: "ChatGPT" }, { p: "org.mozilla.firefox", l: "Firefox" }, { p: "com.roblox.client", l: "Roblox", k: "GAME_ADVENTURE" }];
const go = (t, au) => assistantReply(t, { apps, plans: [], config: au ? { appUpdates: au } : {}, now: Date.parse("2026-12-15T15:00:00") });
const au = (r) => r.actions.find((a) => a.type === "config").patch.appUpdates;
test("update permissions by kind: ask first vs never; Abe approves; overnight; Ask button", () => {
  const r = go("only allow updates for apps that are not ai or browser");
  assert.deepEqual(au(r).ask.sort(), ["com.openai.chatgpt", "org.mozilla.firefox"]);
  assert.deepEqual(au(r).never, []);
  assert.equal(au(r).others, "ask");
  assert.deepEqual(au(go("never update games")).never, ["com.roblox.client"]);
  assert.deepEqual(au(go("let roblox update", { user: "all", ask: ["com.roblox.client"], never: [] })).ask, []);
  assert.equal(au(go("let abe approve his update requests")).abeApproves, true);
  assert.equal(au(go("stop approving update requests by yourself")).abeApproves, false);
  assert.equal(au(go("update his apps overnight")).auto, "night");
  assert.equal(au(go("show the apps he cant update with an ask button")).others, "ask");
  assert.deepEqual(au(go("only messaging apps can update")).userApps, ["com.whatsapp"]);
});
test("an app literally named Browser (Samsung's) doesn't turn 'not browsers' into 'only Browser'", () => {
  const apps2 = [{ p: "com.sec.android.app.sbrowser", l: "Browser", k: "COMMUNICATION" }, { p: "com.android.chrome", l: "Chrome" }, { p: "com.google.android.apps.bard", l: "Gemini" }, { p: "com.whatsapp", l: "WhatsApp" }];
  const r = assistantReply("only allow updates for apps that are not ai or browser", { apps: apps2, plans: [], config: {}, now: Date.now() });
  const u = r.actions.find((a) => a.type === "config").patch.appUpdates;
  assert.equal(u.user, "all");
  assert.deepEqual(u.ask.sort(), ["com.android.chrome", "com.google.android.apps.bard", "com.sec.android.app.sbrowser"]);
});
