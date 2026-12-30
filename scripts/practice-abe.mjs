// Lets Abe practise on this computer, for as long as you like: it makes up new sentences all the time, learns from them, and keeps what it learned only
// when it does better on sentences it never learned from (CHECK below: written separately). Only the result goes into Abe, a few dozen kilobytes.
//   node scripts/practice-abe.mjs                 practises for one minute
//   node scripts/practice-abe.mjs --minutes 600   the whole night (0: until you stop it with Ctrl+C)
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { abeSense } from "../src/abe-sense.js";

// [id, what Abe is told when you say yes ({app|x}: x when no app was named; a slot without a word after | must have been said), the ways to say it]
const DO = "block|close|shut|kill|lock|stop|get rid of|take away|cut off|disable|remove|hide|end", LET = "allow|open|unblock|unlock|bring back|give back|enable|turn on|let him use|let her have|let them on|put back", KID = "he|she|they|the kid|my son|my daughter|the boy|my kid", HIM = "him|her|them|my son|the kid", PH = "the phone|his phone|her phone|their phone|the device|it";
export const INTENTS = [
  ["block-app", "block {app}", [`(${DO}) qapp`, `i (dont want|hate) (${HIM}) (on|using|playing) qapp`, `qapp (has to go|must go|is not allowed|is off limits|is a problem|is too much)`, `im (done|finished|sick) (with|of) qapp`, `(${KID}) (keeps|wont stop|cant stop) (playing|using|sneaking onto|opening) qapp`, `no more qapp`, `(${KID}) shouldnt (have|use|play|open) qapp`, `make qapp (go away|disappear|stop working)`, `enough (with|of) (the|that) qapp`]],
  ["allow-app", "allow {app}", [`(${LET}) qapp`, `(${KID}) can (have|use|play) qapp (again|now|)`, `qapp is (fine|ok|okay|good) (now|by me|with me|)`, `(${KID}) (needs|wants|deserves) qapp (back|)`, `i (changed my mind|dont mind) (about|) qapp`, `let (${HIM}) (use|have|on|play) qapp`, `why is qapp (closed|blocked) (${LET}) it`]],
  ["allow-for", "allow {app} for {dur}", [`(${LET}) qapp for qdur`, `qdur of qapp`, `let (${HIM}) (on|use|play) qapp (for|) qdur`, `(${KID}) (earned|can have|gets) qdur (of|on) qapp`, `qapp qdur (then|and then) (close|off|stop)`, `just qdur (on|of) qapp`]],
  ["limit-app", "{app} max {dur} a day", [`qapp (max|only|at most|no more than|not more than) qdur (a day|daily|per day|every day|each day)`, `limit qapp to qdur (a day|daily|)`, `(${KID}) (gets|can have|may use) qapp qdur (a day|every day|daily)`, `qdur of qapp (a day|per day|daily) (is enough|tops|max)`, `cap qapp at qdur`, `qapp qdur (tops|max) (every day|a day|daily)`]],
  ["block-kind", "block all {kind|games} apps", [`(${DO}) (all|every|the|all the|these|his) qkind (apps|)`, `no (more|) qkind (apps|at all|)`, `im (done|finished|sick) (with|of) (these|the|all the|his) qkind (all of them|)`, `(${KID}) shouldnt have (any|) qkind`, `qkind (have|has) to go`, `i (dont want|hate) (any|the) qkind (on the phone|)`, `enough qkind`]],
  ["allow-kind", "allow all {kind|games} apps", [`(${LET}) (all|the|all the|his) qkind (apps|)`, `qkind (are|is) (ok|okay|fine) (now|again)`, `(${KID}) can have (his|her|the|all) qkind (back|again)`]],
  ["night", "make a group with all {kind|games} apps from {span|11 pm to 7 am}", [`(${DO}) (all|the|) qkind (from|) qspan`, `no qkind (at night|when its late|qspan)`, `qkind (should|must) (be closed|close|be off) (at night|qspan|overnight)`, `(${KID}) (plays|is on) qkind (all night|at night|too late)`, `close qkind (every night|overnight|at night)`]],
  ["list-kind", "what {kind|games} apps are on the phone", [`(what|which) qkind (does he have|does she have|are there|are on ${"the phone"}|are installed)`, `(show me|list|tell me|give me) (all|the|his|all the) qkind (apps|)`, `how many qkind (are there|does he have)`, `does (${KID}) have (any|) qkind`]],
  ["list-apps", "list all the apps on the phone", [`(what|which) apps (does he have|does she have|are there|are installed|has he got)`, `(show me|list|tell me|give me|let me see) (all|every|the|all the) apps`, `whats (on|installed on) (${PH})`, `what (has he got|do they have|is) (on there|on the phone|installed)`]],
  ["new-apps", "what was installed this week", [`(what|anything) (new|did he install|was installed|did she download|has he added) (lately|this week|recently|today|)`, `(any|show me|which) new apps`, `did (${KID}) (install|download|add|put on) (anything|something|any app)`, `what (did he put on|got installed|was added) (lately|recently|this week)`]],
  ["lock", "lock the phone", [`(lock|shut|close|freeze|turn off) (${PH}) (now|right now|please|)`, `(${KID}) has to (stop|get off|put it down) (now|right now|)`, `make (${PH}) (unusable|stop|lock)`, `get (${HIM}) off (${PH})`, `phone (off|away) now`]],
  ["unlock", "unlock the phone", [`(unlock|open|free up|unfreeze) (${PH}) (now|again|)`, `(${KID}) can (use|have) (${PH}) (again|now|back)`, `give (${HIM}) (${PH}) back`, `let (${HIM}) back (in|on)`]],
  ["where", "where is the phone", [`where (is|are|did) (${KID}|${PH}) (now|go|gone|right now|)`, `(find|locate|track|look for) (${PH}|${HIM})`, `(show me|whats) (his|her|the|their) (location|place|whereabouts)`, `is (${KID}) (home|at school|on the way|out)`, `where (has|did) (${KID}) (been|go|disappear to|run off to)`]],
  ["used", "how much was the phone used today", [`how (much|long) (was|is|did) (${KID}|${PH}) (on it|used|use the phone|on the phone) (today|)`, `(screen time|usage) (today|now|)`, `what (did he do|was he doing|has she been doing) (on it|on the phone|) (today|all day|)`, `(is|was) (${KID}) on (${PH}) (a lot|too much|all day) (today|)`, `how many hours (today|was he on)`]],
  ["battery", "what is the battery", [`(whats|how is|check) (the|his|her) battery`, `how much (battery|charge|power|juice) (is left|does he have|has he got|)`, `is (${PH}|${KID}) (charged|dying|charging|low|out of battery)`, `(${KID}|${PH}) (about to|going to) (die|run out)`]],
  ["more-time", "give {dur|30 minutes} of extra screen time", [`give (${HIM}) (qdur|some) more (time|)`, `(${KID}) (can have|earned|gets|deserves) (qdur|a bit|a little|some) (more|extra) (time|)`, `(extra|more|bonus) (time|screen time) (qdur|)`, `(another|extend by|add) qdur`, `let (${HIM}) (stay on|stay up|keep going) (qdur|a bit|a little) (longer|more|)`]],
  ["bedtime", "bedtime from {span|10 pm to 7 am}", [`bedtime (qspan|)`, `(${KID}) (should|has to|must) (sleep|be asleep|be in bed|go to sleep) qspan`, `(${PH}) (off|closed|locked|should be off) (at night|every night|qspan|while he sleeps)`, `no phone (at night|qspan|when its bedtime|in bed)`, `(${KID}) (stays up|is up) (late|all night) (on the phone|)`]],
  ["net-off", "turn off the internet for {dur|30 minutes}", [`(turn off|cut|kill|stop|shut|pause|disconnect) (the|his|her|) (internet|wifi|data|net|connection) (for|) (qdur|)`, `no (internet|wifi|data) (for|) (qdur|now|)`, `take (${HIM}) offline (for qdur|)`]],
  ["store-open", "open the play store for {dur|30 minutes}", [`(open|allow|unlock|turn on) (the|) (play store|store|app store|google play) (for|) (qdur|)`, `let (${HIM}) (download|install|get) (an app|something|apps) (for qdur|)`, `(${KID}) (needs|wants) to (download|install|get) (an app|something)`]],
  ["store-close", "close the play store", [`(close|lock|shut|block) (the|) (play store|store|app store|google play)`, `no (more|) (downloading|installing|new apps)`, `(${KID}) (cant|shouldnt|must not) (download|install) (anything|apps|)`]],
  ["blocked", "what is blocked", [`(what|which apps|what all) (is|are) (blocked|closed|shut|locked|off)`, `(show me|list) (everything|all) (thats|) (blocked|closed)`, `what (cant he|did i) (open|use|block|close)`]],
  ["groups", "what groups are there", [`(what|which|show me|list) (the|my|) groups (are there|do i have|)`, `what (closes|is closed) at night`, `when do (the apps|things) close`]],
  ["ring", "make the phone ring", [`(ring|call|beep|buzz) (${PH})`, `i cant find (${PH})`, `(${KID}) lost (${PH})`, `make (${PH}) (ring|make a noise|loud)`]],
  ["shot", "take a screenshot", [`(take|get|send me) a (screenshot|picture of the screen|screen shot)`, `(show me|let me see|whats on) (his|her|the) screen`, `what (is he|are they|is she) (looking at|doing|watching) (now|right now)`]],
];

// Never learned from: other words, other order. [sentence, what it means]
export const CHECK = [
  ["chess is driving me crazy get it off", "block-app"], ["i am so over chess", "block-app"], ["please put an end to chess", "block-app"], ["chess needs to be gone", "block-app"], ["i caught him playing chess again block it", "block-app"], ["he should not be on chess", "block-app"],
  ["chess can come back", "allow-app"], ["ok he may use chess", "allow-app"], ["open up chess for him", "allow-app"], ["give him his chess back", "allow-app"], ["i want him to have chess again", "allow-app"],
  ["he can play chess for 20 minutes", "allow-for"], ["let him have 30 minutes on chess", "allow-for"], ["open chess for half an hour please", "allow-for"], ["chess for an hour and thats it", "allow-for"],
  ["chess half an hour tops every day", "limit-app"], ["not more than 1 hour of chess a day", "limit-app"], ["he can only play chess for 45 minutes per day", "limit-app"], ["i want chess limited to 30 minutes daily", "limit-app"],
  ["im done with these games all of them", "block-kind"], ["take all of the games off", "block-kind"], ["i dont want to see any social media on there", "block-kind"], ["games are ruining him close them all", "block-kind"], ["please just get rid of every game", "block-kind"],
  ["he can have the games back", "allow-kind"], ["open all games again", "allow-kind"], ["social media is fine again", "allow-kind"],
  ["games need to be closed overnight", "night"], ["he is on games the whole night close them", "night"], ["no social media when he is supposed to sleep 11 pm to 7 am", "night"], ["shut the games between 12 am and 6 am", "night"],
  ["what games has he got", "list-kind"], ["are there any games on it", "list-kind"], ["can i see which games he has", "list-kind"], ["does he have social media", "list-kind"],
  ["what has he got on there", "list-apps"], ["i want to see all of his apps", "list-apps"], ["tell me what apps he has", "list-apps"], ["which apps are on the phone", "list-apps"],
  ["what did he put on lately", "new-apps"], ["has he downloaded anything new", "new-apps"], ["did something get installed recently", "new-apps"], ["any new app this week", "new-apps"],
  ["he needs to get off the phone right now", "lock"], ["shut his phone this minute", "lock"], ["lock everything now", "lock"], ["put the phone away lock it", "lock"],
  ["he can go back on the phone", "unlock"], ["give the phone back to him", "unlock"], ["ok unlock it again", "unlock"],
  ["where did he disappear to", "where"], ["do you know where my son is", "where"], ["has he reached school where is he", "where"], ["find my daughter", "where"],
  ["was he on the phone much today", "used"], ["how long has she been on it today", "used"], ["what was he doing on the phone all day", "used"],
  ["is he about to run out of juice", "battery"], ["how much charge is left", "battery"], ["is the phone almost dead battery", "battery"],
  ["he earned a bit more time", "more-time"], ["let him stay on a little longer", "more-time"], ["he deserves some extra time today", "more-time"], ["add another 20 minutes", "more-time"],
  ["he should be asleep between 10 and 7", "bedtime"], ["the phone should be shut while he sleeps", "bedtime"], ["he has to be in bed 10 pm to 6 am", "bedtime"], ["i dont want the phone on at night", "bedtime"],
  ["kill the wifi half an hour", "net-off"], ["no internet for him for an hour", "net-off"], ["disconnect him from the internet", "net-off"],
  ["he wants to get an app open the store", "store-open"], ["let him in the play store for 10 minutes", "store-open"], ["shut the store again", "store-close"], ["he must not install apps", "store-close"],
  ["what did i block already", "blocked"], ["what is closed right now", "blocked"], ["which groups did i make", "groups"], ["i lost the phone make it ring", "ring"], ["she cant find her phone", "ring"], ["let me look at his screen", "shot"], ["what is he watching right now", "shot"],
];

const APPS = { apps: [{ p: "x.chess", l: "Chess" }] };
const FILL = ["", "", "", "please", "ok", "hey abe", "listen", "so", "can you", "could you", "i want you to", "i think", "um", "yeah", "you know what", "now", "maybe", "just", "actually"], TAIL = ["", "", "", "please", "ok", "thanks", "for me", "already", "you know", "right"];
const vary = (t, rnd) => { let s = t, g; while ((g = /\(([^()]*)\)/.exec(s))) { const o = g[1].split("|"); s = s.slice(0, g.index) + o[Math.floor(rnd() * o.length)] + s.slice(g.index + g[0].length); } return s.replace(/\s+/g, " ").trim(); };
const BI = new Map(INTENTS.map((x, i) => [x[0], i]));
const feats = (s) => { const w = s.split(" "), f = new Set(w); for (let i = 0; i + 1 < w.length; i++) f.add(w[i] + " " + w[i + 1]); return [...f]; };

export function practise({ minutes = 1, model = null, say = () => {}, save = () => {}, rounds = Infinity, seed = Date.now() % 1e9 } = {}) {
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648), pick = (l) => l[Math.floor(rnd() * l.length)], C = INTENTS.length;
  const W = new Map(), b = new Float64Array(C), get = (f) => { let v = W.get(f); if (!v) W.set(f, (v = new Float64Array(C))); return v; };
  if (model) { const at = model.c.map((c) => BI.get(c)); for (const [f, q] of Object.entries(model.w)) { const v = get(f); for (const [i, x] of Object.entries(q)) if (at[i] !== undefined) v[at[i]] = x / 10; } model.b.forEach((x, i) => { if (at[i] !== undefined) b[at[i]] = x; }); }
  const one = () => {
    const y = Math.floor(rnd() * C);
    let w = [pick(FILL), vary(pick(INTENTS[y][2]), rnd), pick(TAIL)].join(" ").replace(/\s+/g, " ").trim().split(" ");
    if (w.length > 4 && rnd() < 0.25) w.splice(Math.floor(rnd() * w.length), 1); // a word left out
    if (rnd() < 0.12) { const i = Math.floor(rnd() * w.length), x = w[i]; if (x.length > 4 && !/^q/.test(x)) { const j = 1 + Math.floor(rnd() * (x.length - 2)); w[i] = x.slice(0, j) + x[j + 1] + x[j] + x.slice(j + 2); } } // a typing mistake
    return [feats(w.join(" ")), y];
  };
  const pack = () => { const w = {}; for (const [f, v] of W) { const q = {}; for (let i = 0; i < C; i++) { const x = Math.round(v[i] * 10); if (Math.abs(x) >= 3) q[i] = x; } if (Object.keys(q).length) w[f] = q; } return { c: INTENTS.map((x) => x[0]), t: INTENTS.map((x) => x[1]), b: [...b].map((x) => Math.round(x * 100) / 100), w }; };
  const check = (m) => { let ok = 0, loss = 0; for (const [t, want] of CHECK) { const r = abeSense(t, APPS, m); if (r.best === want) { ok++; loss -= Math.log(Math.max(r.p, 1e-6)); } else loss += 3; } return { ok, loss }; };
  let best = model ? { m: model, ...check(model) } : { ok: -1, loss: 1e9 }, seen = 0, lr = model ? 0.03 : 0.15, last = Date.now();
  const end = minutes ? Date.now() + minutes * 60000 : Infinity;
  for (let round = 0; round < rounds && Date.now() < end; round++) {
    for (let n = 0; n < 4000; n++) {
      const [f, y] = one(), vs = f.map(get), z = new Float64Array(C);
      for (let i = 0; i < C; i++) { z[i] = b[i]; for (const v of vs) z[i] += v[i]; }
      const top = Math.max(...z); let sum = 0; for (let i = 0; i < C; i++) sum += z[i] = Math.exp(z[i] - top);
      for (let i = 0; i < C; i++) { const g = (i === y ? 1 : 0) - z[i] / sum; if (Math.abs(g) < 1e-4) continue; b[i] += lr * g * 0.1; for (const v of vs) v[i] += lr * g; }
      seen++;
    }
    for (const v of W.values()) for (let i = 0; i < C; i++) v[i] *= 0.995; // forget a little: words that mean nothing fade away
    lr = Math.max(0.01, lr * 0.985);
    const m = pack(), r = check(m);
    if (r.ok > best.ok || (r.ok === best.ok && r.loss < best.loss - 0.05)) { best = { m, ...r }; save({ ...m, checked: CHECK.length, right: r.ok }); }
    if (Date.now() - last > 15000) { last = Date.now(); say(`${seen.toLocaleString("en-US")} sentences practised; best so far: ${best.ok} of ${CHECK.length} sentences it never learned`); }
  }
  return { model: { ...best.m, checked: CHECK.length, right: best.ok }, seen, right: best.ok, wrong: CHECK.filter(([t, want]) => abeSense(t, APPS, best.m).best !== want).map(([t, want]) => t + " → " + abeSense(t, APPS, best.m).best + " (meant " + want + ")") };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = new URL("../src/abe-sense-model.js", import.meta.url), at = process.argv.indexOf("--minutes"), minutes = at > 0 ? Number(process.argv[at + 1]) : 1;
  const save = (m) => { fs.writeFileSync(new URL(file.href + ".new"), "// Made by scripts/practice-abe.mjs: do not edit by hand.\nexport const ABE_SENSE = " + JSON.stringify(m) + ";\n"); fs.renameSync(new URL(file.href + ".new"), file); };
  let old = null; if (!process.argv.includes("--fresh")) try { old = (await import(file)).ABE_SENSE; } catch { /* the first time */ }
  const r = practise({ minutes, model: old, say: console.log, save });
  console.log(`Practised ${r.seen.toLocaleString("en-US")} sentences. Right on ${r.right} of ${CHECK.length} it never learned from. ${Math.round(fs.statSync(file).size / 1024)} KB.`);
  for (const x of r.wrong) console.log("  still wrong: " + x);
}
