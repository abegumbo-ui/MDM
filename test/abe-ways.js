// Every way to say it: what x when x asking x how it is said. Shared by the test (a spread of them) and by a full run.
export const IG = "com.instagram.android", FB = "com.facebook.katana";
const A = (p, l, kind, s) => ({ p, l, kind, s });
export const apps = [A(IG, "Instagram", "social"), A(FB, "Facebook", "social"), A("yt", "YouTube", "video", true), A("chr", "Chrome", "browsers", true), A("g.a", "Angry Birds", "games"), A("g.b", "Chess", "games"), A("g.c", "Hole.io", "games"), A("wa", "WhatsApp", "messaging"), A("d.d", "Phone", "basic", true), A("d.m", "Messages", "basic", true)];
export const kindNames = [["browsers", "Browsers"], ["social", "Social media"], ["video", "Video and TV"], ["games", "Games"], ["messaging", "Messaging"]];
const G = ["g.a", "g.b", "g.c"];
const WHAT = [["all games", G], ["the games", G], ["all the games on his phone", G], ["all his gmaes".replace("gmaes", "games"), G], ["every game", G], ["instagram and facebook", [IG, FB]], ["Instagram, Facebook and Chess", [IG, FB, "g.b"]], ["all social media apps", [IG, FB]], ["all the social media", [IG, FB]],
  ["browsers and social media except for whatsapp", ["chr", IG, FB]], ["all browsers and all social media but not whatsapp", ["chr", IG, FB]], ["all social media except facebook", [IG]], ["all games besides chess", ["g.a", "g.c"]], ["the browsers and the games apart from Hole.io", ["chr", "g.a", "g.b"]]];
const WHEN = ["from 12:45 am to 7 am", "from 1245 am to 7am", "from 12:45 a.m. to 7:00 a.m.", "from 12:45 to 7", "between 12:45 am and 7 am", "12:45am-7am", "from 12 45 am until 7 am", "from quarter to one until seven", "from 12:45 at night to 7 in the morning", "every night from 12:45 till 7", "from a quarter to 1 to 7 oclock", "starting at 12:45 am until 7 am", "from 12:45 AM through 7:00 AM every night"];
const SAY = [(w, t) => `block ${w} ${t}`, (w, t) => `lock ${w} ${t}`, (w, t) => `close ${w} ${t}`, (w, t) => `shut ${w} off ${t}`, (w, t) => `turn off ${w} ${t}`, (w, t) => `disable ${w} ${t}`, (w, t) => `i want ${w} to be closed ${t}`, (w, t) => `i want ${w} off ${t}`, (w, t) => `${w} should be locked ${t}`, (w, t) => `${w} should not open ${t}`, (w, t) => `make it that ${w} dont work ${t}`,
  (w, t) => `dont let him use ${w} ${t}`, (w, t) => `he can't open ${w} ${t}`, (w, t) => `he shouldn't be able to go on ${w} ${t}`, (w, t) => `no ${w} ${t}`, (w, t) => `${t} block ${w}`, (w, t) => `${t}, ${w} should be closed`, (w, t) => `make a group with ${w} that closes ${t}`, (w, t) => `make a group of ${w} ${t}`, (w, t) => `can you make sure ${w} are blocked ${t}`, (w, t) => `set ${w} to close ${t}`, (w, t) => `stop ${w} ${t}`];
// [words, till, minutes, may ask]
const ASK = [["", "", 15], [" and when they ask for more give them only till 1 am", "01:00"], [" and if he asks for more time let him till 1", "01:00"], [", he can ask for more only until 1 am", "01:00"], [" but if he asks, open it till 1:00 am", "01:00"], [" and when he requests more time only give him until one", "01:00"], [", if they want more they can ask till 1 oclock", "01:00"], [" and between 12:45 and 1 he can ask for more time", "01:00"], [" but they can ask for 15 more minutes", "", 15], [" and he's allowed to ask for 20 minutes more", "", 20], [" and let him ask for 10 extra minutes", "", 10], [" and he can't ask for more", "", 0], [", no asking", "", 0], [" and when he asks for more time give him till 1:15", "01:15"], [" and only let them ask from 12:45 to 1", "01:00"]];
const START = ["", "ok so ", "please ", "hey abe, ", "listen, ", "so what i want is, ", "can you ", "um yeah "], END = ["", " please", " ok?", " thanks", "."];
export const count = WHAT.length * WHEN.length * SAY.length * ASK.length * START.length * END.length;
export function sentence(i) {
  const take = (l) => { const x = l[i % l.length]; i = Math.floor(i / l.length); return x; };
  const [w, pk] = take(WHAT), t = take(WHEN), say = take(SAY), [a, till, min] = take(ASK), s = take(START), e = take(END);
  return { text: s + say(w, t) + a + e, apps: pk, till, ask: till ? (till === "01:15" ? 30 : 15) : min };
}
/** What is wrong with the answer, or "". */
export function wrong(x, r) {
  const act = r && r.actions || [], g = act.length === 1 && act[0].type === "config" && act[0].patch.appHours && act[0].patch.appHours[0];
  if (!g) return act.length ? "did something else: " + JSON.stringify(act).slice(0, 160) : "asked: " + JSON.stringify(r && (r.ask && r.ask.question || r.say) || null).slice(0, 120);
  if ([...g.apps].sort().join() !== [...x.apps].sort().join()) return "apps " + g.apps;
  if (g.from !== "00:45" || g.to !== "07:00") return "hours " + g.from + "-" + g.to;
  return (g.askTo || "") !== x.till || g.ask !== x.ask ? "asking " + g.ask + " till " + (g.askTo || "-") + " wanted " + x.ask + " till " + (x.till || "-") : "";
}
