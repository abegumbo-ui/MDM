import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { VIDEO_KINDS, buildAgentPolicy, closedVideoKinds, normalizeConfig, summarizeConfigChange } from "../src/policy.js";
import { assistantReply } from "../src/assistant.js";

test("kinds of YouTube videos: nothing closed by default; the phone gets YouTube's own names", () => {
  assert.deepEqual(normalizeConfig({}).youtubeKindsOff, []);
  assert.ok(!("youtubeKinds" in buildAgentPolicy(normalizeConfig({ youtubeMode: "open" }), [])), "nothing new for phones that do not use it");
  const c = normalizeConfig({ youtubeMode: "open", youtubeKindsOff: ["sports", "music", "nonsense", "music"] });
  assert.deepEqual(c.youtubeKindsOff, ["music", "sports"]);
  assert.deepEqual(buildAgentPolicy(c, []).youtubeKinds, [["Music", "Music"], ["Sports", "Sports"]]);
  assert.deepEqual(closedVideoKinds({ ...c, youtubeMode: "channels" }), [], "there only what the parent allowed plays anyway");
  assert.deepEqual(closedVideoKinds({ ...c, youtubeMode: "blocked" }), []);
  assert.equal(closedVideoKinds({ ...c, youtubeMode: "restricted" }).length, 2);
  assert.ok(summarizeConfigChange(normalizeConfig({}), c).some((l) => /closed kinds of videos: Music, Sports/.test(l)));
});

test("Abe closes and opens kinds of videos", () => {
  const kinds = VIDEO_KINDS.map((k) => [k[0], k[1]]);
  const off = (text, config = {}) => { const r = assistantReply(text, { apps: [], plans: [], config: { youtubeMode: "open", ...config }, now: Date.now(), videoKinds: kinds }); return r.actions[0] && r.actions[0].patch && r.actions[0].patch.youtubeKindsOff; };
  assert.deepEqual(off("no music videos on youtube"), ["music"]);
  assert.deepEqual(off("block sports and gaming videos on youtube", { youtubeKindsOff: ["music"] }), ["music", "sports", "gaming"]);
  assert.deepEqual(off("open music on youtube again", { youtubeKindsOff: ["music", "sports"] }), ["sports"]);
  const only = off("only educational videos on youtube");
  assert.ok(!only.includes("education") && only.length === kinds.length - 1);
  assert.equal(off("no music videos on youtube", { youtubeKindsOff: ["music"] }), undefined, "already so");
});

/** The script the phone puts into YouTube's pages, in a page of our own. */
function page(data, href = "https://m.youtube.com/watch?v=AAAAAAAAAAA") {
  const u = new URL(href), made = [];
  const el = (tag) => ({ tag, style: {}, kids: [], attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, appendChild(x) { this.kids.push(x); return x; }, addEventListener() {}, remove() { this.gone = true; made.splice(made.indexOf(this), 1); }, get words() { return [this.textContent || "", ...this.kids.map((k) => k.words || "")].filter(Boolean).join(" | "); } });
  const video = { paused: false, muted: false, pause() { this.paused = true; }, play() { this.paused = false; } };
  const w = { location: { pathname: u.pathname, search: u.search, href }, innerHeight: 800, console, setInterval: (f) => { w.tick = f; }, setTimeout: () => 0, fetch: () => new Promise(() => {}), history: { length: 1, back() {} } };
  w.document = { title: "A video - YouTube", documentElement: null, body: { appendChild: (x) => made.push(x) }, createElement: el, createElementNS: (n, t) => el(t), addEventListener() {}, querySelector: () => null, querySelectorAll: (q) => (q === "video" ? [video] : []), getElementById: (i) => made.find((x) => x.id === i) || null };
  w.window = w; w.top = w; w.Response = function () {}; w.Response.prototype.json = () => Promise.resolve({});
  const js = fs.readFileSync(new URL("../android/sitepolicy/src/main/resources/com/familymdm/agent/inspect/youtube_kinds.js", import.meta.url), "utf8").replace("__MDM_DATA__", () => JSON.stringify(data));
  vm.createContext(w); vm.runInContext(js, w);
  return { w, video, give: (r) => JSON.parse(vm.runInContext("JSON.stringify(JSON.parse(" + JSON.stringify(JSON.stringify(r)) + "))", w)), cover: () => { w.tick(); return made[0] ? made[0].words : null; } };
}
const answer = (id, category, owner = "@someone") => ({ videoDetails: { videoId: id }, microformat: { playerMicroformatRenderer: { externalVideoId: id, category, ownerProfileUrl: "http://www.youtube.com/" + owner } }, streamingData: { url: "x" }, playabilityStatus: { status: "OK" } });

test("in YouTube's page: a closed kind gets no picture and no sound, everything else plays", () => {
  const data = { off: [["Music", "Music"], ["Film & Animation", "Film and animation"]], channels: ["@Allowed"], videos: ["BBBBBBBBBBB"], ask: "form", look: {} };
  let p = page(data), r = p.give(answer("AAAAAAAAAAA", "Music"));
  assert.ok(!r.streamingData && r.playabilityStatus.status === "ERROR", "nothing for the player to play");
  assert.match(p.cover(), /Music videos are closed/);
  assert.ok(p.video.paused && p.video.muted);
  p = page(data); r = p.give(answer("AAAAAAAAAAA", "Education"));
  assert.ok(r.streamingData); assert.equal(p.cover(), null); assert.equal(p.video.paused, false);
  p = page(data); assert.ok(!p.give(answer("AAAAAAAAAAA", "Film & Animation")).streamingData, "names with an & in them");
  p = page(data); assert.ok(p.give(answer("AAAAAAAAAAA", "Music", "@allowed")).streamingData, "a channel the parent allowed");
  p = page(data, "https://m.youtube.com/shorts/BBBBBBBBBBB"); assert.ok(p.give(answer("BBBBBBBBBBB", "Music")).streamingData, "a video the parent allowed"); assert.equal(p.cover(), null);
  p = page(data); p.cover(); assert.ok(p.video.paused, "it waits while the kind is not known yet");
  p = page(data, "https://m.youtube.com/"); assert.equal(p.cover(), null, "the front page is left alone");
});
