// Abe's map of the whole dashboard: settings, switches and drop-downs learned from the dashboard itself, the trained
// weights that match what is said to them, reading the phone's settings as they are, and the web look-up.
import test from "node:test";
import assert from "node:assert/strict";
import { assistantReply } from "../src/assistant.js";
import { SETTINGS_INDEX, SETTINGS_SWITCHES, SETTINGS_CHOICES } from "../src/search-index.js";
import { ABE_MODEL } from "../src/abe-model.js";
import { parseBing, compose, abeLookup } from "../src/abe-web.js";

const catalog = { index: SETTINGS_INDEX, switches: SETTINGS_SWITCHES, choices: SETTINGS_CHOICES, model: ABE_MODEL };
const config = { maxVolume: 50, callsIn: "contacts", blockAds: true, locationEvery: 30, browserFilter: "moderate", screenTime: { dailyLimit: 180 } };
const apps = [{ p: "com.google.android.youtube", l: "YouTube" }, { p: "com.whatsapp", l: "WhatsApp" }, { p: "com.zhiliaoapp.musically", l: "TikTok" }];
const say = (t, extra) => assistantReply(t, { apps, plans: [], now: Date.parse("2026-12-14T15:00:00"), config, catalog, ...(extra || {}) });
const patch = (r) => (r.actions || []).filter((a) => a.type === "config").map((a) => a.patch);

test("the dashboard's drop-downs are learned, each choice with what it sets", () => {
  const names = SETTINGS_CHOICES.map((c) => c[0]);
  for (const n of ["Volume limit", "Incoming calls", "Outgoing calls", "Automatic screenshots", "Note where the phone is", "Pictures on web pages"]) assert.ok(names.includes(n), n);
  const vol = SETTINGS_CHOICES.find((c) => c[0] === "Volume limit");
  assert.deepEqual(vol[4].find((o) => /50/.test(o[0]))[1], { maxVolume: 50 });
  // A setting inside a group is changed on its own, never the whole group ("quietMode/beforeMin", not all of quietMode).
  assert.ok(SETTINGS_CHOICES.some((c) => c[4].some((o) => Object.keys(o[1]).some((k) => k.includes("/")))));
});

test("every choice of every drop-down can be asked for by name", () => {
  let ok = 0, n = 0;
  for (const c of SETTINGS_CHOICES) for (const [label, p] of c[4]) {
    n++;
    const r = say("set " + c[0].toLowerCase() + " to " + label.toLowerCase());
    if (JSON.stringify(patch(r)[0]) === JSON.stringify(p) || /already/.test(r.say) || r.guarded) ok++;
  }
  assert.ok(ok / n >= 0.9, ok + " of " + n);
});

test("the trained weights find the right setting most of the time on requests they never saw", () => {
  assert.ok(ABE_MODEL.test >= 0.78, "test accuracy " + ABE_MODEL.test);
  const sum = Object.values(ABE_MODEL.w).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 0.01);
});

test("changes through drop-downs, in everyday words", () => {
  assert.deepEqual(patch(say("limit the volume to 30%")), [{ maxVolume: 30 }]);
  assert.deepEqual(patch(say("volume limit 70")), [{ maxVolume: 70 }]);
  assert.deepEqual(patch(say("take screenshots every hour")), [{ autoShotEvery: 60 }]);
  assert.deepEqual(patch(say("set location history to every hour")), [{ locationEvery: 60 }]);
  assert.deepEqual(patch(say("he can only call contacts")), [{ callsOut: "contacts" }]);
  assert.deepEqual(patch(say("let anyone call him")), [{ callsIn: "all" }]);
  assert.match(say("only contacts can call him").say, /already/);
  assert.ok(say("limit the volume to 30%").why);
});

test("choices that loosen the protection are never made", () => {
  for (const t of ["turn off youtube restricted mode", "set pictures on web pages to show all pictures"]) {
    const r = say(t);
    assert.equal(patch(r).length, 0, t);
    assert.ok(r.guarded, t);
  }
});

test("questions about settings are answered from the phone's settings as they are now, not acted on", () => {
  let r = say("is block ads on?");
  assert.equal(patch(r).length, 0);
  assert.match(r.say, /Block ads.*is on right now/);
  r = say("what is the volume limit");
  assert.match(r.say, /Half \(50%\)/);
  assert.ok(r.ask.options.some((o) => /Quiet/.test(o.label)));
  r = say("who can call him?");
  assert.match(r.say, /Incoming calls: Only the phone's contacts/);
  r = say("how often is the location noted");
  assert.match(r.say, /Every 30 minutes/);
  r = say("how is his phone set up");
  assert.match(r.say, /Volume limit: Half \(50%\)/);
  assert.match(r.say, /Screen time: 3 hours a day/);
  r = say("what music settings are there");
  assert.match(r.say, /YouTube Music/);
  // Still asked to do it ("can you turn on ...?") is done, not explained.
  assert.deepEqual(patch(say("can you turn on block image search?")), [SETTINGS_SWITCHES.find((s) => s[0] === "Block image search")[3]]);
});

test("a question about an app is the app's own answer, not a setting with its name", () => {
  const r = say("is youtube blocked", { status: (q) => (q.pkg === "com.google.android.youtube" ? "YouTube is allowed." : null) });
  assert.match(r.say, /YouTube is allowed/);
});

test("not sure: the closest settings to pick from, and outside questions go to a web search", () => {
  let r = say("search for minecraft age rating");
  assert.equal(r.lookup, "minecraft age rating");
  assert.ok(r.web);
  r = say("look up how to get around the filter");
  assert.ok(r.guarded);
  assert.equal(r.lookup, undefined);
  assert.equal(say("search for porn").lookup, undefined);
});

test("web results: read from the search page, adult results dropped, summed up in plain words", async () => {
  const page = '<ol><li class="b_algo"><h2><a href="https://www.example.org/zepeto-review">Is Zepeto Safe for Kids?</a></h2><div class="b_caption"><p>Zepeto is rated 12+ and lets kids chat with strangers. In-app purchases are common.</p></div></li>' +
    '<li class="b_algo"><h2><a href="https://bad.example/x">Nude avatars</a></h2><p>xxx</p></li>' +
    '<li class="b_algo"><h2><a href="https://www.bing.com/ck/a?!&amp;u=a1aHR0cHM6Ly9raWRzLmV4YW1wbGUuY29tL3o">Zepeto guide</a></h2><p>Ages 13 and up.</p></li></ol>';
  const res = parseBing(page);
  assert.equal(res.length, 2);
  assert.equal(res[1].url, "https://kids.example.com/z");
  const text = compose({ answer: "", results: res });
  assert.match(text, /12\+/);
  assert.match(text, /strangers/);
  assert.match(text, /in-app purchases/);
  assert.deepEqual(await abeLookup({ RUNTIME: "cloudflare" }, "zepeto"), { unsupported: true });
  assert.ok((await abeLookup({ RUNTIME: "pi" }, "porn sites")).error);
});

// ---- Abe reading pages (the dashboard's copy and the phone's PageCheck.java judge the same way) ----
import { abeReaderKit } from "../src/abe-read.js";
import { ABE_LEXICON } from "../src/abe-lexicon.js";
import { publicUrl, abeFetch } from "../src/abe-web.js";
import { abeApproves, abeSiteKind } from "../src/index.js";
import { lexiconJava } from "../scripts/build-abe-lexicon-java.mjs";
import { readFileSync } from "node:fs";

const kit = abeReaderKit(ABE_LEXICON);
const judgeOf = (url, html) => kit.judge(kit.readHtml(html, url));
const para = (s, n) => "<p>" + s.repeat(n || 1) + "</p>";

test("pages: clearly harmful ones are never fine, clearly harmless learning pages are", () => {
  assert.equal(judgeOf("https://luckyslots.example/", "<title>Lucky Slots</title>" + para("Play online slots and roulette. Free spins and a deposit bonus. Place a bet now!")).verdict, "unsafe");
  assert.deepEqual(judgeOf("https://unblock-me.example/", "<title>School Unblocker</title>" + para("Free web proxy to unblock websites at school. Hide your IP.")).risky, ["bypass"]);
  assert.equal(judgeOf("https://pics.example/", "<meta name=\"rating\" content=\"adult\"><title>Gallery</title>" + para("Photos from around the world, updated daily.")).verdict, "unsafe");
  assert.equal(judgeOf("https://talk.example/", "<title>Random chat</title>" + para("Chat with strangers now! Anonymous chat rooms.")).verdict, "unsafe");
  assert.equal(judgeOf("https://www.bet365.com/", "").verdict, "unsafe"); // known for what it is, even unread
  const lesson = judgeOf("https://teach.example/fractions", "<title>Fractions lesson for students</title>" + para("In this lesson students learn fractions with a worksheet and quiz from the teacher. ", 4));
  assert.equal(lesson.verdict, "safe");
  assert.equal(lesson.kind, "education");
  assert.equal(judgeOf("https://www.khanacademy.org/math", "<title>Khan Academy</title>").verdict, "safe"); // a known learning site
  // Not for Abe to decide alone: a shop, a sign-in page, bad language, nearly no text.
  assert.equal(judgeOf("https://shop.example/", "<title>Sneakers</title>" + para("Add to cart, buy now, free shipping on sale items, in stock, checkout. ", 4)).verdict, "unsure");
  assert.equal(judgeOf("https://portal.example/", "<title>Student login</title><form><input type=password></form>" + para("Students sign in to see homework, lessons and courses from your teacher. ", 4)).verdict, "unsure");
  assert.equal(judgeOf("https://blog.example/", "<title>My day</title>" + para("A day at school with homework from the teacher, math and science. What the hell, damn, crap. ", 3)).verdict, "unsure");
  assert.equal(judgeOf("https://spa.example/", "<title>App</title><div id=root></div>").verdict, "unsure");
  // "Comic strip", "no violence": a word in passing doesn't make a page bad.
  assert.notEqual(judgeOf("https://comics.example/", "<title>Comic strip lesson</title>" + para("Students learn to draw a comic strip in this lesson with a worksheet. No violence. ", 4)).verdict, "unsafe");
});

test("pages: what's on a page, in plain words", () => {
  const html = "<title>Rock &amp; Roll &#8211; History</title><meta property=\"og:description\" content='It&#39;s the history of rock music, explained.'><img src=a><img src=b>" + para("An article with facts, an overview and definitions from an encyclopedia reference. ", 3);
  const p = kit.readHtml(html, "https://quotes.example/");
  assert.equal(p.title, "Rock & Roll – History");
  assert.equal(p.description, "It's the history of rock music, explained.");
  const say = kit.describe(p, kit.judge(p));
  assert.match(say, /2 pictures/);
  assert.match(say, /^Rock & Roll/);
  assert.match(say, /Looks fine|Not sure/);
});

test("the phone's word lists (AbeLexicon.java) are the dashboard's", () => {
  const onDisk = readFileSync(new URL("../android/app/src/main/java/com/familymdm/agent/AbeLexicon.java", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal(onDisk, lexiconJava(), "run: node scripts/build-abe-lexicon-java.mjs");
});

test("the Pi only fetches public pages, never the home network", async () => {
  for (const u of ["http://192.168.0.106/", "https://localhost/", "https://10.0.0.1/", "https://mdmpi.tail67992b.ts.net/", "https://example.com:8080/", "file:///etc/passwd", "https://user:pw@example.com/", "http://[::1]/"]) assert.equal(publicUrl(u), null, u);
  assert.equal(publicUrl("https://www.khanacademy.org/math"), "https://www.khanacademy.org/math");
  assert.deepEqual(await abeFetch({ RUNTIME: "cloudflare" }, "https://example.com/"), { unsupported: true });
});

test("Abe approves by himself only when it's on, only 'safe' pages, never a risky site", () => {
  const req = (url, v, extra) => ({ url, at: 1, abe: { v, k: "education", w: "It reads like an education page.", t: "Fractions" }, ...(extra || {}) });
  const dev = (on) => ({ config: { abeAutoApprove: on, sites: {} } });
  let d = dev(false);
  assert.equal(abeApproves(d, [req("https://teach.example/fractions", "safe")], 1000).length, 0);
  d = dev(true);
  const done = abeApproves(d, [req("https://teach.example/fractions", "safe", { minutes: 30 }), req("https://x.example/", "unsure"), req("https://www.reddit.com/r/x", "safe"), req("https://www.khanacademy.org/math", "safe")], 1000);
  assert.deepEqual(done.map((a) => a.url), ["https://teach.example/fractions", "https://www.khanacademy.org/math"]);
  const one = Object.values(d.config.sites).find((s) => s.type === "exact");
  assert.equal(one.url, "https://teach.example/fractions");
  assert.equal(one.until, 1000 + 30 * 60000);
  assert.ok(d.config.sites["domain:khanacademy.org"], "a known learning site: all of it");
  assert.equal(d.abeApproved.length, 2);
  assert.equal(d.requestAnswers.length, 2); // the child's phone hears "yes"
  const blocked = { config: { abeAutoApprove: true, dnsBlocklist: ["teach.example"], sites: {} } };
  assert.equal(abeApproves(blocked, [req("https://www.teach.example/x", "safe")], 1000).length, 0, "a site the parent blocked by name");
  assert.equal(abeSiteKind("old.reddit.com"), "chat");
  assert.equal(abeSiteKind("www.irs.gov"), "government");
});

const sayIn = (t, extra) => assistantReply(t, { apps, plans: [], config, catalog, deviceName: "A16", ...(extra || {}) });

test("talking about a page: read it, approve it only if it's fine", () => {
  const requests = [{ kind: "site", host: "khanacademy.org", url: "https://www.khanacademy.org/math/Algebra", key: "s:k", at: 1 }, { kind: "site", host: "reddit.com", url: "https://www.reddit.com/r/minecraft/", key: "s:r", at: 2 }];
  const pc = (t) => sayIn(t, { requests }).pageCheck;
  assert.equal(pc("what's in that page").url, "https://www.reddit.com/r/minecraft/");
  assert.equal(pc("is that site ok?").approve, false);
  assert.equal(pc("approve it if it's appropriate").approve, true);
  assert.equal(pc("check it and approve it if its not dangerous").approve, true);
  assert.equal(pc("check the khanacademy request").url, "https://www.khanacademy.org/math/Algebra");
  assert.equal(pc("approve khanacademy if it's educational").approve, true);
  assert.equal(pc("is https://www.Example.com/Some/Path safe for kids").url, "https://www.Example.com/Some/Path");
  // Not a page question: still the usual things.
  assert.equal(pc("block reddit.com"), undefined);
  assert.equal(pc("is block ads on"), undefined);
  assert.equal(sayIn("say yes to the khanacademy request", { requests }).actions[0].req.key, "s:k");
  const ap = sayIn("allow page: https://www.khanacademy.org/math/Algebra", { requests }).actions[0];
  assert.deepEqual([ap.type, ap.whole, ap.req.key], ["allowPage", false, "s:k"]);
  assert.match(sayIn("what did you approve", { abeApproved: [{ url: "https://m.example/x", host: "m.example", title: "Algebra", why: "It reads like an education page.", at: 1 }] }).say, /Algebra/);
  // Turning on approving by himself loosens the protection: only the parent does that, on the page.
  assert.equal(patch(sayIn("turn on abe approves safe pages by himself")).length, 0);
});

test("talking: greetings, thanks, why, and 'what about Instagram?'", () => {
  assert.match(sayIn("hi abe").say, /^Hi! What would you like to do on A16\?/);
  assert.match(sayIn("thanks!").say, /welcome/);
  const waiting = [{ kind: "site", host: "teach.example", url: "https://teach.example/", key: "s:t", at: 1, abe: { v: "safe", k: "education", w: "It reads like an education page and nothing on it is a worry.", t: "T" } }];
  assert.match(sayIn("hello", { requests: waiting }).say, /^Hi! 1 request is waiting \(I read the pages: 1 looks fine\)\./);
  assert.match(sayIn("look at the last request", { requests: waiting }).say, /I read the page: it looks fine\. It reads like an education page/);
  assert.match(sayIn("never mind").say, /left everything/);
  const history = [{ me: 1, text: "block tiktok" }, { text: "Blocked TikTok.", why: "you asked to block an app", did: ["TikTok blocked"] }];
  const r = sayIn("what about whatsapp?", { history });
  assert.deepEqual(r.actions.map((a) => [a.type, a.pkg, a.mode]), [["app", "com.whatsapp", "block"]]);
  assert.match(sayIn("why?", { history }).say, /^Because you asked to block an app\./);
  assert.match(sayIn("what did you just do", { history }).say, /TikTok blocked/);
});

test("'on his phone' is the phone itself, and LockGuard can't be blocked (its icon is hidden instead)", () => {
  const ap = [...apps, { p: "com.samsung.android.dialer", l: "Phone" }, { p: "com.familymdm.agent", l: "LockGuard" }];
  const r = (t, c) => assistantReply(t, { apps: ap, plans: [], config: c || {}, catalog });
  assert.deepEqual(r("block whatsapp on his phone").actions.map((a) => a.pkg), ["com.whatsapp"]);
  assert.deepEqual(r("block tiktok on my son's phone").actions.map((a) => a.pkg), ["com.zhiliaoapp.musically"]);
  assert.deepEqual(r("block the phone app").actions.map((a) => a.pkg), ["com.samsung.android.dialer"]);
  const lg = r("I want to block the LockGuard app on the phone, meaning that my son can't open up the app at all");
  assert.deepEqual(lg.actions, []); // asks first, with the dialer code
  assert.match(lg.say, /can’t be blocked/);
  assert.match(lg.say, /\*#\*#636#\*#\*/);
  assert.deepEqual(lg.ask.options[0].reply.actions, [{ type: "config", patch: { hideAppIcon: true } }]);
  assert.equal(r("hide lockguard", { hideAppIcon: true }).actions.length, 0);
  assert.deepEqual(r("show lockguard again", { hideAppIcon: true }).actions, [{ type: "config", patch: { hideAppIcon: null } }]);
  assert.ok(!r("block lockguard").actions.some((a) => a.type === "app"));
});

test("reports, clashes with plans, and the parent's words on the blocked screen", () => {
  const now = new Date(); now.setHours(18, 35, 0, 0);
  const plans = [{ id: "p1", type: "setting", at: "19:00", days: [0, 1, 2, 3, 4, 5, 6], seconds: 5 * 3600, label: "Block WhatsApp every day 7 PM to midnight", set: { apps: { "com.whatsapp": { mode: "block" } } } }];
  const go = (t, c) => assistantReply(t, { apps, plans, config: {}, now: now.getTime(), catalog, status: (q) => q.label + " has no rule.", ...(c || {}) });
  // A report is checked against the phone, not acted on.
  const rep = go("my son says he can't get into whatsapp", { config: { apps: { "com.whatsapp": { mode: "block" } } } });
  assert.equal(rep.actions.length, 0);
  assert.match(rep.say, /WhatsApp is blocked on your side/);
  assert.deepEqual(rep.ask.options.map((o) => o.label), ["Let him in for 30 minutes", "Unblock it", "Keep it as it is"]);
  const ok = go("he says tiktok isn't working");
  assert.equal(ok.actions.length, 0);
  assert.match(ok.say, /Nothing on your side is stopping TikTok/);
  // A plan on top of one for the same thing: asked first.
  const cl = go("block whatsapp every day from 8 pm to 11 pm");
  assert.equal(cl.actions.length, 0);
  assert.deepEqual(cl.ask.options.map((o) => o.label), ["Replace the old one", "Keep both", "Cancel"]);
  assert.deepEqual(cl.ask.options[0].reply.actions[0], { type: "removePlans", ids: ["p1"] });
  // Something now that a plan cuts short: said, with a way to cancel the plan.
  const sh = go("allow whatsapp for 1 hour");
  assert.match(sh.say, /starts in 25 minutes/);
  assert.equal(sh.ask.optional, true);
  // The parent's own words on the blocked screen, now or on a plan.
  const bm = go("block tiktok, the screen should say Not now buddy");
  assert.deepEqual(bm.actions[1], { type: "config", patch: { blockMessages: { "com.zhiliaoapp.musically": "Not now buddy" } } });
  const pl = go("block tiktok every day from 6:59 pm to midnight and the block page should say: I'm sorry, try tomorrow");
  assert.equal(pl.actions[0].plan.set.blockMessage, "I'm sorry, try tomorrow");
});

test("the parent's real chat: two Phone apps, LockGuard's version, hide the icon, list apps, 'when YouTube opens block it…'", () => {
  const ap = [{ p: "com.whatsapp", l: "WhatsApp" }, { p: "com.google.android.dialer", l: "Phone" }, { p: "com.samsung.android.dialer", l: "Phone" }, { p: "com.google.android.youtube", l: "YouTube" }, { p: "com.google.android.apps.youtube.music", l: "YouTube Music" }];
  const go = (t, c) => assistantReply(t, { apps: ap, plans: [], config: {}, catalog, status: (q) => q.label + " is allowed.", agent: { build: 1195, latest: 1201 }, ...(c || {}) });
  const two = go("allow phone");
  assert.equal(two.actions.length, 0);
  assert.deepEqual(two.ask.options.map((o) => o.label), ["Allow Phone (Google)", "Allow Phone (Samsung)", "Both"]);
  assert.equal(two.ask.options[1].pkg, "com.samsung.android.dialer");
  assert.deepEqual(two.ask.options[1].reply.actions.map((a) => a.pkg), ["com.samsung.android.dialer"]);
  assert.deepEqual(go("allow the samsung phone").actions.map((a) => a.pkg), ["com.samsung.android.dialer"]);
  assert.equal(go("is phone blocked").say, "Phone (Google) is allowed.\nPhone (Samsung) is allowed.");
  assert.equal(go("can you show the icon so i can choose which one to allow", { last: two.last }).ask.options.length, 3);
  assert.match(go("is the user on the latest lockguard app").say, /^No\. It has build 1195; the newest is 1201/);
  assert.match(go("is lockguard up to date", { agent: { build: 1201, latest: 1201 } }).say, /^Yes/);
  assert.match(go("hide the icon of whatsapp").say, /^Hid WhatsApp: the icon is gone/);
  assert.equal(go("name the youtube apps on this phone").say, "On this phone (2):\n• YouTube\n• YouTube Music");
  const yt = go("um when youtube opens block it with our screen and say go to sleep, ask for more time tomorrow");
  assert.deepEqual(yt.actions.map((a) => a.type + ":" + (a.pkg || Object.keys(a.patch)[0])), ["app:com.google.android.youtube", "config:youtubeOnlyApps", "config:blockMessages"]);
  assert.equal(yt.actions[2].patch.blockMessages["com.google.android.youtube"], "go to sleep, ask for more time tomorrow");
});

test("lists apps: by a word, by how the name starts, all of them", () => {
  const ap = [{ p: "com.google.android.youtube", l: "YouTube" }, { p: "com.google.android.apps.youtube.music", l: "YouTube Music" }, { p: "com.whatsapp", l: "WhatsApp" }];
  const go = (t) => assistantReply(t, { apps: ap, plans: [], config: {}, catalog }).say;
  assert.equal(go("name me all  the apps that start with you"), "Apps that start with “you” (2):\n• YouTube\n• YouTube Music");
  assert.equal(go("which apps have music in the name"), "Apps that have “music” (1):\n• YouTube Music");
  assert.match(go("list all the apps"), /^All the apps on this phone \(3\):/);
});

test("YouTube means every YouTube app (Morphe too), and blocking it keeps YouTube to the allowed apps", () => {
  const ap = [{ p: "app.morphe.android.youtube", l: "YouTube Morphe" }, { p: "app.morphe.android.apps.youtube.music", l: "YouTube Music Morphe" }, { p: "com.whatsapp", l: "WhatsApp" }];
  const go = (t, c) => assistantReply(t, { apps: ap, plans: [], config: {}, catalog, status: (q) => q.label + " is allowed.", ...(c || {}) });
  assert.deepEqual(go("block youtube").actions, [{ type: "app", pkg: "app.morphe.android.youtube", label: "YouTube Morphe", mode: "block" }, { type: "config", patch: { youtubeOnlyApps: { on: true, allow: [] } } }]);
  assert.deepEqual(go("block youtube music").actions.map((a) => a.pkg || "cfg"), ["app.morphe.android.apps.youtube.music", "cfg"]);
  assert.deepEqual(go("allow youtube").actions.map((a) => a.pkg), ["app.morphe.android.youtube"]);
  assert.deepEqual(go("allow youtube", { config: { youtubeOnlyApps: { on: true, allow: [] } } }).actions[1], { type: "config", patch: { youtubeOnlyApps: { on: true, allow: ["app.morphe.android.youtube"] } } });
  assert.equal(go("is youtube blocked").say, "YouTube Morphe is allowed.");
});

test("one schedule over several sentences, our App store, updates and any length of time", () => {
  const ap = [{ p: "com.android.vending", l: "Google Play Store" }, { p: "com.whatsapp", l: "WhatsApp" }, { p: "com.familymdm.agent", l: "LockGuard" }];
  const go = (t, c) => assistantReply(t, { apps: ap, plans: [], config: c || {}, catalog, now: Date.parse("2026-12-15T15:00:00") });
  const r = go("keep the play store open 1 day and 32 minutes every day except for saturday and monday. and monday it should be only opened up for an hour and 32 minutes after, only after 6 oclock. but every other day it should just be regular time regular amount. it should be any time during the whole span of the day till 11");
  assert.deepEqual(r.actions.map((a) => [a.plan.type, a.plan.at, a.plan.seconds, a.plan.days.join("")]), [["openStore", "00:00", 82800, "02345"], ["openStore", "18:00", 5520, "1"]]);
  assert.match(r.say, /Sat: closed all day/);
  assert.match(r.say, /You left Monday out/);
  assert.deepEqual(go("open the play store for 1 day and 32 minutes").actions, [{ type: "command", cmd: "openStore", args: { minutes: 1472 } }]);
  assert.deepEqual(go("open the play store for 36 minutes").actions, [{ type: "command", cmd: "openStore", args: { minutes: 36 } }]);
  const st = go("my son wants to install apps but i dont trust him with the play store can you enable our app stor for him for 1 hour", { hideAppIcon: true });
  assert.ok(!st.actions.some((a) => a.cmd === "openStore"));
  assert.match(st.say, /showing the icon again/);
  const pick = st.ask.options[0].reply;
  assert.equal(pick.actions[0].patch.hideAppIcon, false);
  assert.equal(pick.actions[1].plan.set.storeOn, true);
  assert.equal(pick.actions[1].plan.seconds, 3600);
  assert.deepEqual(go("my son wants to update whatsapp").actions, [{ type: "command", cmd: "updateApp", args: { packageName: "com.whatsapp" } }]);
  assert.deepEqual(go("update all his apps").actions, [{ type: "command", cmd: "updateApp", args: { packageName: "*" } }]);
  const ex = go("block whatsapp every day between 3 and 6 except friday").actions[0].plan;
  assert.deepEqual([ex.at, ex.seconds, ex.days.join("")], ["15:00", 10800, "012346"]);
});

test("what he may update, and 'don't let him' never reads as allowing", () => {
  const ap = [{ p: "com.whatsapp", l: "WhatsApp" }, { p: "com.google.android.apps.tachyon", l: "Meet" }, { p: "com.google.android.apps.maps", l: "Maps" }];
  const go = (t) => assistantReply(t, { apps: ap, plans: [], config: {}, catalog });
  const only = go("only allow whatsapp and meet to update now");
  assert.deepEqual(only.actions[0].patch.appUpdates.userApps, ["com.whatsapp", "com.google.android.apps.tachyon"]);
  assert.equal(only.actions[0].patch.appUpdates.user, "chosen");
  assert.deepEqual(only.actions.slice(1).map((a) => a.args.packageName), ["com.whatsapp", "com.google.android.apps.tachyon"]);
  assert.deepEqual(go("dont let him update maps").actions[0].patch.appUpdates.never, ["com.google.android.apps.maps"]);
  assert.equal(go("no updates").actions[0].patch.appUpdates.user, "off");
  assert.equal(go("open the app store just keep updates for him").actions[0].patch.store.ask, true);
  assert.equal(go("dont let him use maps").actions[0].mode, "block");
  assert.equal(go("he shouldnt be able to use maps").actions[0].mode, "block");
  assert.equal(go("don't let him open whatsapp").actions[0].mode, "block");
  assert.notEqual(go("dont block whatsapp").actions[0].mode, "block");
});

test("kinds of apps: messaging, games, music... from Google Play's kind, Android's, and names", () => {
  const ap = [{ p: "com.whatsapp", l: "WhatsApp", k: "COMMUNICATION" }, { p: "org.telegram.messenger", l: "Telegram", k: "COMMUNICATION" }, { p: "com.android.chrome", l: "Chrome", k: "COMMUNICATION", s: true }, { p: "com.google.android.apps.messaging", l: "Messages", k: "COMMUNICATION", s: true }, { p: "com.roblox.client", l: "Roblox", k: "GAME_ADVENTURE" }, { p: "com.example.puzzle", l: "Block Puzzle", c: 0 }, { p: "com.spotify.music", l: "Spotify", k: "MUSIC_AND_AUDIO" }];
  const go = (t) => assistantReply(t, { apps: ap, plans: [], config: {}, catalog, now: Date.parse("2026-12-15T15:00:00") });
  const m = go("block all his messaging apps");
  assert.deepEqual(m.actions.map((a) => a.pkg), ["com.whatsapp", "org.telegram.messenger", "com.google.android.apps.messaging"]);
  assert.match(m.say, /normal texting app/);
  assert.match(go("which of his apps are games").say, /Roblox[\s\S]*Block Puzzle/);
  assert.deepEqual(go("block games on weekdays from 3 to 6").actions.map((a) => a.plan.at + ":" + a.plan.seconds), ["15:00:10800", "15:00:10800"]);
  assert.match(go("does he have any dating apps").say, /don’t see any dating apps/);
});

test("block every app except X (never the opposite) and the step-by-step setup guide", () => {
  const ap = [{ p: "com.whatsapp", l: "WhatsApp" }, { p: "com.waze", l: "Waze" }, { p: "com.android.chrome", l: "Chrome", s: true }, { p: "com.roblox.client", l: "Roblox" }, { p: "com.google.android.youtube", l: "YouTube" }];
  const go = (t, cfg) => assistantReply(t, { apps: ap, plans: [], config: cfg || {}, catalog, now: Date.parse("2026-12-15T15:00:00") });
  const ex = go("block every app except whatsapp and waze");
  const blocked = ex.actions.filter((a) => a.mode === "block").map((a) => a.pkg);
  assert.deepEqual(blocked.sort(), ["com.google.android.youtube", "com.roblox.client"]);
  assert.ok(!blocked.includes("com.whatsapp") && !blocked.includes("com.android.chrome"));
  assert.deepEqual(go("he can only use whatsapp").actions.filter((a) => a.mode === "block").map((a) => a.pkg).sort(), ["com.google.android.youtube", "com.roblox.client", "com.waze"]);
  assert.equal(go("block everything except snapzzzz").actions.length, 0);
  const g0 = go("help me set up the filter");
  const g1 = go(g0.ask.options.find((o) => /Skip/.test(o.label)).text);
  assert.equal(g1.ask.options.length, 4);
  const g2 = go(g1.ask.options[0].text);
  assert.ok(g2.ask.multi);
  const g3 = go(g2.ask.multi.text.replace("{list}", "com.whatsapp"));
  assert.match(g3.ask.question, /YouTube/);
  const g4 = go(g3.ask.options.find((o) => /our/i.test(o.label)).text);
  const done = go(g4.ask.options[0].text);
  const cfg = done.actions.find((a) => a.type === "config").patch;
  assert.equal(cfg.youtubeAddon, true);
  assert.equal(cfg.approveNew, true);
  assert.deepEqual(done.actions.filter((a) => a.mode === "block").map((a) => a.pkg).sort(), ["com.google.android.youtube", "com.roblox.client", "com.waze"]);
  // Never looser than now: a phone on "approved sites only" stays there with Relaxed.
  const relaxed = go("setup: level=relaxed; yt=restricted; newapps=keep; lim=none", { browserFilter: "off", youtubeDns: "strict" });
  const rp = relaxed.actions[0].patch;
  assert.equal(rp.browserFilter, undefined);
  assert.equal(rp.youtubeDns, undefined);
  assert.match(relaxed.say, /never loosen/);
});

test("questions about the phone: has it, how many, blocked, online, battery, where, screen time", () => {
  const now = Date.parse("2026-12-15T15:00:00");
  const ap = [{ p: "com.whatsapp", l: "WhatsApp" }, { p: "com.zhiliaoapp.musically", l: "TikTok", k: "SOCIAL" }, { p: "com.roblox.client", l: "Roblox", k: "GAME_ADVENTURE" }, { p: "com.android.settings", l: "Settings", s: true }];
  const phone = { lastSeen: now - 3 * 60000, battery: { pct: 62 }, location: { lat: 40.1, lon: -74.2, acc: 20, at: now - 600000 }, usage: { "2026-12-15": { total: 135, apps: [{ p: "com.zhiliaoapp.musically", l: "TikTok", m: 70 }] } }, hidden: ["com.roblox.client"], filterRunning: true };
  const go = (t) => assistantReply(t, { apps: ap, plans: [], config: {}, catalog, now, deviceName: "Dovid's phone", phone });
  assert.match(go("does he have tiktok").say, /^Yes, TikTok is on/);
  assert.match(go("does he have snapchat?").say, /^No, I don’t see “snapchat”/);
  assert.match(go("how many apps does he have").say, /^3 apps of his own/);
  assert.match(go("which apps are blocked").say, /Roblox/);
  assert.doesNotMatch(go("what can he use").say, /Roblox/);
  assert.match(go("any social media on the phone?").say, /TikTok/);
  assert.match(go("how many games does he have").say, /^1 game:/);
  assert.match(go("is the phone on").say, /online/);
  assert.match(go("whats his battery").say, /62%/);
  assert.match(go("where is he").say, /maps\.google\.com/);
  assert.match(go("how much tiktok today").say, /1 h 10 min/);
  assert.match(go("is roblox blocked").say, /blocked right now/);
  assert.equal(go("block tiktok").actions[0].pkg, "com.zhiliaoapp.musically");
});

test("setup starts from the child: age and what he's up to, then a suggestion, games limit and bedtime", () => {
  const ap = [{ p: "com.whatsapp", l: "WhatsApp", k: "COMMUNICATION" }, { p: "com.roblox.client", l: "Roblox", k: "GAME_ADVENTURE" }, { p: "com.google.android.youtube", l: "YouTube" }];
  const go = (t) => assistantReply(t, { apps: ap, plans: [], config: {}, catalog, now: Date.parse("2026-12-15T15:00:00"), appGroups: ["social", "games", "video", "dating", "shopping"] });
  assert.match(go("help me set up the filter").ask.question, /How old/);
  let r = go("my son is 13 and he plays roblox all day and stays up late");
  assert.match(r.say, /13-year-old/);
  assert.match(r.ask.options[0].label, /Balanced/);
  r = go(r.ask.options[0].text);
  r = go(r.ask.options[1].text); // only our YouTube
  r = go(r.ask.options[0].text); // new apps wait
  assert.match(r.ask.options[0].label, /1 hour a day \(suggested\)/);
  r = go(r.ask.options[0].text);
  assert.match(r.ask.options[0].label, /10:00 PM to 7:00 AM/);
  r = go(r.ask.options[0].text);
  assert.ok(r.actions.some((a) => a.type === "appLimit" && a.pkg === "com.roblox.client" && a.minutes === 60));
  assert.ok(r.actions.some((a) => a.type === "bedtime" && a.schedule.from === "22:00"));
  assert.ok(r.actions[0].patch.youtubeAddon);
  const d = go("my daughter is 9 and just got her first phone");
  assert.match(d.say, /her first phone/);
  assert.doesNotMatch(d.say, /\bhis\b/);
  assert.doesNotMatch(go("my son is 12 should i allow tiktok").say || "", /What do you want/);
});
