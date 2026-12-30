// What a parent most likely means, when no rule of Abe understood it: a small model trained on made-up sentences (scripts/practice-abe.mjs writes
// src/abe-sense-model.js). It never does anything by itself: it only fills "Did you mean one of these?".
// Runs in the page as text (toString), so everything it needs is inside.
export function abeSense(input, ctx, model) {
  const WORDS = { browsers: "browsers?", social: "social(?: media)?|socials", video: "(?:video|tv|streaming) apps?", games: "games?|gaming|gmaes", gambling: "gambling|casinos?", music: "music apps?", messaging: "messaging|chat apps?", ai: "ai(?: chats?| apps?)?", shopping: "shopping", news: "news", dating: "dating" };
  let s = " " + String(input || "").toLowerCase().replace(/[’']/g, "").replace(/([ap])\.m\.?/g, "$1m").replace(/[^a-z0-9:\u0590-\u05ff]+/g, " ").trim() + " ";
  const slot = {}, esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), T = "(?:\\d{1,2}(?::?\\d\\d)?(?: ?[ap]m)?|midnight|noon)";
  const names = ((ctx && ctx.apps) || []).filter((a) => a && a.l && a.p !== "com.familymdm.agent").map((a) => ({ a, n: a.l.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9\u0590-\u05ff]+/g, " ").trim() })).filter((x) => x.n.length > 2 && !/^(?:phone|messages|internet|browser|store|(?:google )?play store|galaxy store)$/.test(x.n)).sort((x, y) => y.n.length - x.n.length);
  for (const { a, n } of names) if (s.includes(" " + n + " ")) { slot.app = slot.app || a.l; s = s.replace(new RegExp(" " + esc(n) + "(?= )", "g"), " qapp"); break; }
  for (const k of Object.keys(WORDS)) { const r = new RegExp("\\b(?:" + WORDS[k] + ")\\b"); if (r.test(s)) { slot.kind = k; s = s.replace(r, "qkind"); break; } }
  s = s.replace(new RegExp("\\b(?:from |between )?(" + T + ") (?:to|till|til|until|and) (" + T + ")\\b"), (x, a, b) => { slot.span = a + " to " + b; return "qspan"; });
  s = s.replace(/\b(?:(?:an?|one) hour|half an? hour|(\d{1,3}) ?(?:min(?:ute)?s?|hours?|hrs?)|couple of minutes)\b/, (x) => { slot.dur = /half/.test(x) ? "30 minutes" : /^(?:an?|one)/.test(x) ? "1 hour" : /couple/.test(x) ? "10 minutes" : x; return "qdur"; });
  const w = s.trim().split(/\s+/).filter(Boolean), f = new Set(w);
  for (let i = 0; i + 1 < w.length; i++) f.add(w[i] + " " + w[i + 1]);
  if (!model) return { features: [...f], slot };
  const z = model.c.map((c, i) => { let v = model.b[i]; for (const x of f) { const q = model.w[x]; if (q) v += (q[i] || 0) / 10; } return v; }), top = Math.max(...z), e = z.map((v) => Math.exp(v - top)), sum = e.reduce((x, y) => x + y, 0), known = [...f].filter((x) => model.w[x]).length;
  const kindName = (k) => ((((ctx && ctx.kindNames) || []).find((x) => x[0] === k) || [k, k])[1]);
  const fill = (t) => { let bad = false; const r = t.replace(/\{(\w+)(?:\|([^}]*))?\}/g, (x, k, d) => { if (slot[k]) return k === "kind" ? (slot[k] === "social" ? "social media" : slot[k]) : slot[k]; if (d) return d; bad = true; return ""; }); return bad ? null : r; };
  const out = e.map((v, i) => ({ id: model.c[i], p: v / sum, text: fill(model.t[i]) })).sort((a, b) => b.p - a.p);
  return { best: known ? out[0].id : "", p: out[0].p, list: known ? out.filter((x) => x.text && x.p > 0.06).slice(0, 4).map((x) => ({ label: x.text.charAt(0).toUpperCase() + (slot.kind ? x.text.slice(1).replace(slot.kind, String(kindName(slot.kind)).toLowerCase()) : x.text.slice(1)), text: x.text, p: x.p })) : [] };
}
