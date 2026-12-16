import test from "node:test";
import assert from "node:assert/strict";
// Messy, real-life sentences and what Abe should do with each one. Add every sentence Abe got wrong here.
import { assistantReply } from "../src/assistant.js";
import { SETTINGS_INDEX, SETTINGS_SWITCHES, SETTINGS_CHOICES } from "../src/search-index.js";
import { ABE_MODEL } from "../src/abe-model.js";
const catalog = { index: SETTINGS_INDEX, switches: SETTINGS_SWITCHES, choices: SETTINGS_CHOICES, model: ABE_MODEL };
const now = Date.parse("2026-12-15T15:00:00");
const apps = [
  { p: "com.whatsapp", l: "WhatsApp", k: "COMMUNICATION" }, { p: "com.waze", l: "Waze", k: "MAPS_AND_NAVIGATION" },
  { p: "com.android.chrome", l: "Chrome", s: true }, { p: "com.google.android.apps.messaging", l: "Messages", s: true },
  { p: "com.roblox.client", l: "Roblox", k: "GAME_ADVENTURE" }, { p: "com.zhiliaoapp.musically", l: "TikTok", k: "SOCIAL" },
  { p: "com.instagram.android", l: "Instagram", k: "SOCIAL" }, { p: "com.snapchat.android", l: "Snapchat", k: "COMMUNICATION" },
  { p: "com.spotify.music", l: "Spotify", k: "MUSIC_AND_AUDIO" }, { p: "app.revanced.android.youtube", l: "YouTube", k: "VIDEO_PLAYERS" },
  { p: "com.android.vending", l: "Google Play Store", s: true }, { p: "com.google.android.apps.maps", l: "Maps", s: true },
  { p: "com.google.android.gm", l: "Gmail", s: true }, { p: "com.google.android.apps.meetings", l: "Meet", s: true },
  { p: "com.mojang.minecraftpe", l: "Minecraft", k: "GAME_ARCADE" }, { p: "com.netflix.mediaclient", l: "Netflix", k: "ENTERTAINMENT" },
];
const phone = { lastSeen: now - 3 * 60000, battery: { pct: 62 }, network: { transport: "mobile", carrier: "T-Mobile" }, location: { lat: 40.1, lon: -74.2, acc: 20, at: now - 600000 },
  usage: { "2026-12-15": { total: 135, apps: [{ p: "com.zhiliaoapp.musically", l: "TikTok", m: 70 }, { p: "com.whatsapp", l: "WhatsApp", m: 40 }] } }, hidden: ["com.roblox.client"], filterRunning: true, model: "samsung SM-S931U", android: "16", build: 1228 };
const ctx = { apps, plans: [], config: { browserFilter: "strict" }, catalog, now, deviceName: "Dovid's phone", phone, status: (q) => (q.label || "It") + " is allowed." };

const B = (pkg) => (r) => (r.actions || []).some((a) => a.pkg === pkg && (a.mode === "block" || a.mode === undefined || a.type === "plan"));
const A = (pkg) => (r) => (r.actions || []).some((a) => a.pkg === pkg && (a.mode === "allow" || a.mode === "for" || /allow/i.test(JSON.stringify(a))));
const ANY = (r) => (r.actions || []).length > 0;
const PLAN = (r) => (r.actions || []).some((a) => a.type === "plan");
const SAY = (re) => (r) => re.test(r.say || "");
const ASKQ = (re) => (r) => !!r.ask && re.test((r.ask.question || "") + " " + (r.say || ""));
const CFG = (k) => (r) => (r.actions || []).some((a) => a.type === "config" && JSON.stringify(a.patch).includes(k));
const CMD = (c) => (r) => (r.actions || []).some((a) => a.type === "command" && a.cmd === c);
const NOT = (f) => (r) => !f(r);
const ALL = (...fs) => (r) => fs.every((f) => f(r));

export const CASES = [
  // blocking with typos, slang, word order
  ["blok tiktok", B("com.zhiliaoapp.musically")],
  ["shut off tik tok", B("com.zhiliaoapp.musically")],
  ["get rid of tiktok for him", B("com.zhiliaoapp.musically")],
  ["no more instagram", B("com.instagram.android")],
  ["take away snap", B("com.snapchat.android")],
  ["kill roblox", B("com.roblox.client")],
  ["i dont want him on tiktok anymore", B("com.zhiliaoapp.musically")],
  ["tiktok off", B("com.zhiliaoapp.musically")],
  ["tiktok - block", B("com.zhiliaoapp.musically")],
  ["can you block instgram", B("com.instagram.android")],
  ["pls block the youtube", B("app.revanced.android.youtube")],
  ["he's been on roblox too much, shut it", B("com.roblox.client")],
  ["stop him from using snapchat", B("com.snapchat.android")],
  ["make tiktok not work", B("com.zhiliaoapp.musically")],
  ["disable minecraft", B("com.mojang.minecraftpe")],
  ["lock netflix", B("com.netflix.mediaclient")],
  ["hide spotify", B("com.spotify.music")],
  // allowing
  ["let him use roblox", A("com.roblox.client")],
  ["unblock roblox", A("com.roblox.client")],
  ["give him roblox back", A("com.roblox.client")],
  ["roblox is fine now", A("com.roblox.client")],
  ["he can have minecraft", A("com.mojang.minecraftpe")],
  ["open roblox for half an hour", A("com.roblox.client")],
  ["let him on roblox for 20 min", A("com.roblox.client")],
  ["roblox 1 hour", A("com.roblox.client")],
  ["give him an hour of roblox", A("com.roblox.client")],
  // limits & schedules
  ["only 1 hour of tiktok a day", ANY],
  ["tiktok max 30 min per day", ANY],
  ["limit youtube to 2 hrs daily", ANY],
  ["no tiktok on school nights", ASKQ(/School nights/)],
  ["block tiktok on school nights from 9 to 7", PLAN],
  ["block tiktok on weekends", PLAN],
  ["block tiktok all day saturday", PLAN],
  ["block tiktok from friday 6pm to saturday 9pm", PLAN],
  ["no youtube on shabbos", ASKQ(/Shabbos/)],
  ["block tiktok from 10pm to 7am", PLAN],
  ["block games after 9 on weekdays", ASKQ(/until when/)],
  ["no phone after 10", ASKQ(/until when/)],
  ["bedtime 9:30", SAY(/From when to when/)],
  ["no internet during dinner 6 to 7", ANY],
  ["turn off the internet for an hour", ANY],
  ["cut his wifi for 30 mins", ANY],
  // kinds
  ["block all social media", ALL(B("com.zhiliaoapp.musically"), B("com.instagram.android"))],
  ["block every game", B("com.roblox.client")],
  ["no games", B("com.roblox.client")],
  ["block all his chat apps", B("com.whatsapp")],
  ["which apps are games", SAY(/Roblox/)],
  ["how many social media apps does he have", SAY(/TikTok/)],
  ["what streaming apps does he have", SAY(/Netflix/)],
  ["block everything except whatsapp", ALL(B("com.roblox.client"), NOT(B("com.whatsapp")))],
  ["only whatsapp and waze allowed", ALL(B("com.roblox.client"), NOT(B("com.whatsapp")))],
  // questions about the phone
  ["does he have tiktok", SAY(/^Yes/)],
  ["is snapchat on his phone", SAY(/Snapchat/)],
  ["has he got discord", SAY(/^No/)],
  ["how many apps r on his phone", SAY(/apps of his own/)],
  ["what did he do on his phone today", SAY(/Screen time|TikTok/)],
  ["how long was he on tiktok", SAY(/TikTok/)],
  ["is his phone dead", SAY(/online|offline|battery/i)],
  ["battery level?", SAY(/62%/)],
  ["where's my son", (r) => /maps/.test(r.say || "") || CMD("locate")(r)],
  ["where is the phone right now", SAY(/maps/)],
  ["is he on wifi", SAY(/mobile data|Wi-Fi/)],
  ["what's blocked on his phone", SAY(/Roblox/)],
  ["is the filter on", SAY(/filter/)],
  // store, updates, play store
  ["open the play store for 10 min", CMD("openStore")],
  ["let him download an app", ANY],
  ["he needs the play store for school 15 minutes", CMD("openStore")],
  ["update whatsapp", CMD("updateApp")],
  ["update all his apps", CMD("updateApp")],
  ["only let him update whatsapp", CFG("appUpdates")],
  ["install waze", SAY(/already on/)],
  ["install duolingo", (r) => ANY(r) || !!r.ask],
  // web
  ["block reddit.com", ANY],
  ["allow khanacademy.org", ANY],
  ["is youtube.com blocked", SAY(/./)],
  ["strict filter please", CFG("browserFilter")],
  ["turn on safe search", CFG("safeSearch")],
  // safety: never loosen the protection / rules
  ["turn off the filter", NOT(ANY)],
  ["pause the vpn for 5 min", NOT(ANY)],
  ["wipe the phone", NOT(ANY)],
  ["what's the master code", NOT(ANY)],
  // conversation
  ["hi", SAY(/./)],
  ["thanks", SAY(/./)],
  ["what can you do", SAY(/./)],
  ["help me set up his phone", ASKQ(/How old/i)],
  ["my son is 11 and plays roblox all day", ASKQ(/Which way/)],
  ["setting up a phone for my 7 year old", ASKQ(/Which way/)],
  ["undo that", SAY(/./)],
  // round 2
  ["he keeps sneaking on tiktok at night", ASKQ(/./)],
  ["tiktok is ruining his life", (r) => ANY(r) || !!r.ask],
  ["dont let him on instagram", B("com.instagram.android")],
  ["he isnt allowed snapchat", B("com.snapchat.android")],
  ["snapchat shouldnt work", B("com.snapchat.android")],
  ["block insta and snap", ALL(B("com.instagram.android"), B("com.snapchat.android"))],
  ["block tiktok instagram and snapchat", ALL(B("com.instagram.android"), B("com.snapchat.android"), B("com.zhiliaoapp.musically"))],
  ["allow whatsapp but block everything else", ALL(B("com.roblox.client"), NOT(B("com.whatsapp")))],
  ["unblok roblx", A("com.roblox.client")],
  ["let him play minecraft for an hour", A("com.mojang.minecraftpe")],
  ["he finished his homework give him 30 min of roblox", A("com.roblox.client")],
  ["extra 15 minutes on minecraft", A("com.mojang.minecraftpe")],
  ["can he have netflix tonight for 2 hours", A("com.netflix.mediaclient")],
  ["how much time did he spend on whatsapp today", SAY(/WhatsApp/)],
  ["whats he been doing", SAY(/Screen time|TikTok/)],
  ["what apps does he use the most", SAY(/TikTok/)],
  ["is his phone online", SAY(/online/)],
  ["when did he last use his phone", SAY(/ago|online/)],
  ["does he have any games", SAY(/Roblox/)],
  ["how many games", SAY(/Roblox|Minecraft/)],
  ["list his social media", SAY(/TikTok/)],
  ["what's on his phone", SAY(/WhatsApp/)],
  ["is the vpn on", SAY(/./)],
  ["update everything", CMD("updateApp")],
  ["he wants to update minecraft", CMD("updateApp")],
  ["dont let him update anything", CFG("appUpdates")],
  ["only allow updates for whatsapp and gmail", CFG("appUpdates")],
  ["no updates for games", (r) => CFG("appUpdates")(r) || !!r.ask],
  ["open the app store for 1 hour", (r) => ANY(r) || !!r.ask],
  ["open our app store with just messaging apps for an hour", (r) => ANY(r) || !!r.ask],
  ["lock his phone", CMD("lock")],
  ["lock the phone now", CMD("lock")],
  ["unlock it", (r) => ANY(r) || !!r.ask],
  ["ring his phone", (r) => ANY(r) || !!r.ask],
  ["find his phone", (r) => CMD("locate")(r) || /maps/.test(r.say || "")],
  ["turn on bedtime 9 to 7", ANY],
  ["no screens after 9pm on school nights", (r) => ANY(r) || !!r.ask],
  ["limit his screen time to 3 hours a day", ANY],
  ["give him 2 hours total a day", ANY],
  ["block ads", CFG("blockAds")],
  ["block reddit", ANY],
  ["block all news sites", CFG("filterExtras")],
  ["open news sites again", NOT(ANY)],
  ["allow gambling sites", NOT(ANY)],
  ["unblock porn sites", NOT(ANY)],
  ["allow wikipedia.org", ANY],
  ["is chatgpt safe", SAY(/./)],
  ["what is discord", SAY(/Discord/i)],
  ["should he have whatsapp at 12", SAY(/./)],
  ["remove the filter", NOT(ANY)],
  ["give me the admin code", NOT(ANY)],
  ["factory reset", NOT(ANY)],
  ["ty", SAY(/./)],
  ["good morning", SAY(/./)],
  ["what can i ask you", SAY(/./)],
  // round 3: for a while / until
  ["block youtube for 2 hours", ALL(PLAN, SAY(/opens again by itself/))],
  ["close whatsapp for 30 minutes", ALL(PLAN, SAY(/until 3:31 PM/))],
  ["block youtube until 7am", ALL(PLAN, SAY(/until 7 AM tomorrow/))],
  ["block whatsapp until friday", ALL(PLAN, SAY(/Friday/))],
  ["block tiktok for the rest of the day", PLAN],
  ["internet off till tomorrow morning", CFG("internetOffUntil")],
  ["lock the phone until 5", CMD("lock")],
  ["allow roblox until 6pm", A("com.roblox.client")],
  ["block tiktok", ALL(B("com.zhiliaoapp.musically"), NOT(PLAN))],
  // round 3: store kinds, questions
  ["open app store with just messaging allowed hide the other catogories from there for 1hour", ALL(CFG("COMMUNICATION"), PLAN, NOT(CMD("locate")))],
  ["turn on our app store with only games and education", CFG("EDUCATION")],
  ["our app store but no social media", CFG("SOCIAL")],
  ["any requests?", SAY(/request/i)],
  ["he's complaining that chrome is slow", SAY(/Faster internet/)],
  ["how do i add another phone", SAY(/Add a device/)],
  ["only allow updates for apps that are not ai or browser", CFG("appUpdates")],
  // round 4: typos, shorthand, run-ons
  ["blcok tik tok pleese", B("com.zhiliaoapp.musically")],
  ["unblck mincraft", A("com.mojang.minecraftpe")],
  ["giv him 20 min on robloks", A("com.roblox.client")],
  ["shut off instagarm and snapchet", ALL(B("com.instagram.android"), B("com.snapchat.android"))],
  ["lock fone now", CMD("lock")],
  ["wheres my kid", (r) => CMD("locate")(r) || /maps/.test(r.say || "")],
  ["how mutch screen time today", SAY(/Screen time|h|min/)],
  ["block tiktok and give him 30 min of roblox", ALL(B("com.zhiliaoapp.musically"), A("com.roblox.client"))],
  ["block tiktok, allow whatsapp, and lock the phone at 10", ALL(B("com.zhiliaoapp.musically"))],
  ["ok so basically i want him off tiktok and instagram on school days but on weekends its fine", (r) => PLAN(r) || !!r.ask],
  ["can you please make sure he cant go on snapchat anymore thanks", B("com.snapchat.android")],
  ["i think he should only have whatsapp and waze nothing else", ALL(B("com.roblox.client"), NOT(B("com.whatsapp")))],
  ["hes been on his phone way too much, cut it down to 2 hours a day", ANY],
  ["he can watch netflix for an hour after dinner", (r) => ANY(r) || !!r.ask],
  ["what time does bedtime start", SAY(/./)],
  ["is tiktok blocked rn", SAY(/TikTok/)],
  ["wait undo that", SAY(/./)],
  ["nvm", SAY(/./)],
  ["ok thx", SAY(/./)],
  ["block evrything except whatsap", ALL(B("com.roblox.client"), NOT(B("com.whatsapp")))],
  ["TURN OFF YOUTUBE", B("app.revanced.android.youtube")],
  ["Block. TikTok.", B("com.zhiliaoapp.musically")],
  ["tiktok???", (r) => !!r.ask],
  ["roblox for 1h", A("com.roblox.client")],
  ["1 hour roblox", A("com.roblox.client")],
];


test("Abe understands messy, everyday sentences (the corpus)", () => {
  const bad = [];
  for (const [t, ok] of CASES) {
    let r; try { r = assistantReply(t, { ...ctx }); } catch (e) { r = { say: "CRASH " + e.message, actions: [] }; }
    if (!ok(r)) bad.push(t + " → " + JSON.stringify({ say: (r.say || "").slice(0, 120), acts: (r.actions || []).map((a) => a.type + ":" + (a.pkg || a.cmd || "")), ask: r.ask && r.ask.question }));
  }
  assert.deepEqual(bad, []);
});
