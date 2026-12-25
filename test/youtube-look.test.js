import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

// The Download button (youtube_download.js) and our own home page (youtube_home.html) of our YouTube, against a small stand-in page.
const read = (name) => fs.readFileSync(new URL("../android/sitepolicy/src/main/resources/com/familymdm/agent/inspect/" + name, import.meta.url), "utf8");

class El {
  constructor(tag) { this.tag = tag; this.children = []; this.parentElement = null; this.className = ""; this.attrs = {}; this.on = {}; this._t = ""; this.size = [48, 48]; const s = this.style = { setProperty: (k, v) => { s[k] = v; } }; }
  get textContent() { return this._t + this.children.map((c) => c.textContent).join(""); }
  set textContent(v) { this._t = String(v); this.children = []; }
  get isConnected() { let e = this; while (e.parentElement) e = e.parentElement; return e.tag === "body"; }
  get previousElementSibling() { const l = this.parentElement ? this.parentElement.children : []; return l[l.indexOf(this) - 1] || null; }
  get nextSibling() { const l = this.parentElement ? this.parentElement.children : []; return l[l.indexOf(this) + 1] || null; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  remove() { if (this.parentElement) this.parentElement.children = this.parentElement.children.filter((c) => c !== this); this.parentElement = null; }
  appendChild(c) { c.remove?.(); c.parentElement = this; this.children.push(c); return c; }
  insertBefore(c, ref) { c.remove(); c.parentElement = this; const i = this.children.indexOf(ref); this.children.splice(i < 0 ? this.children.length : i, 0, c); return c; }
  addEventListener(n, f) { (this.on[n] = this.on[n] || []).push(f); }
  click() { for (const f of this.on.click || []) f({ stopPropagation() {} }); if (this.onclick) this.onclick(); }
  closest(sel) { const w = /\[class\*="(\w+)"\]/.exec(sel)?.[1]; for (let e = this; e; e = e.parentElement) if (w && e.className.includes(w)) return e; return null; }
  getBoundingClientRect() { return { left: 0, top: 100, bottom: 100 + this.size[1], right: this.size[0], width: this.size[0], height: this.size[1] }; }
  querySelector(sel) { return this.all().find((e) => (sel[0] === "." ? e.className.split(" ").includes(sel.slice(1)) : e.tag === sel)) || null; }
  scrollIntoView() {}
  all() { return this.children.flatMap((c) => [c, ...c.all()]); }
}

function watchPage(path = "/watch", search = "?v=AAAAAAAAAAA") {
  const body = new El("body"), row = new El("div"), item = new El("button-view-model"), share = new El("button"), like = new El("like");
  row.className = "Actions Unmeasured"; share.setAttribute("aria-label", "Share");
  body.appendChild(row); row.appendChild(like); row.appendChild(item); item.appendChild(share);
  const timers = [], location = { hostname: "m.youtube.com", origin: "https://m.youtube.com", pathname: path, search, href: "" };
  const ctx = vm.createContext({ location, innerHeight: 800, innerWidth: 400, setInterval: (f) => timers.push(f), getComputedStyle: () => ({ color: "rgb(1, 2, 3)", position: "static" }),
    document: { body, head: new El("head"), documentElement: new El("html"), createElement: (t) => new El(t), createElementNS: (n, t) => new El(t),
      getElementById: (id) => [...body.all(), ...ctx.document.head.all()].find((e) => e.id === id) || null, querySelectorAll: () => (row.parentElement ? [share] : []) } });
  ctx.window = ctx;
  vm.runInContext(read("youtube_download.js"), ctx);
  return { body, row, item, location, ctx, tick: (n = 1) => { while (n--) timers.forEach((f) => f()); }, button: () => body.all().find((e) => e.id === "mdm-dl") };
}

test("the Download button waits until YouTube has measured its row, then sits right after Share", () => {
  const p = watchPage();
  assert.equal(p.button(), undefined, "added meanwhile, the whole row would stay invisible");
  p.row.className = "Actions"; p.tick();
  assert.equal(p.button().previousElementSibling, p.item);
  assert.equal(p.button().className, "row");
});

test("the Download button is not a link (YouTube's page would take it for one of its own) and opens our pop-up", () => {
  const p = watchPage(); p.row.className = "Actions"; p.tick();
  assert.equal(p.button().tag, "button");
  p.button().click();
  assert.equal(p.location.href, "mdmguard://download?u=" + encodeURIComponent("https://m.youtube.com/watch?v=AAAAAAAAAAA"));
});

test("the Download button shows how far it is, and when the video is on the phone", () => {
  const p = watchPage(); p.row.className = "Actions"; p.tick();
  assert.equal(p.button().getAttribute("aria-label"), "Download");
  p.ctx.__lgDl({ AAAAAAAAAAA: { s: "busy", p: 40 } });
  assert.equal(p.button().getAttribute("aria-label"), "Downloading, 40 percent");
  p.ctx.__lgDl({ AAAAAAAAAAA: { s: "done" } });
  assert.equal(p.button().getAttribute("aria-label"), "Downloaded");
  p.ctx.__lgDl({ BBBBBBBBBBB: { s: "done" } });
  assert.equal(p.button().getAttribute("aria-label"), "Download", "another video's download is not this one's");
});

test("without YouTube's row there is still a button after a few seconds, and none on pages without a video", () => {
  const p = watchPage(); p.row.remove(); p.tick(9);
  assert.equal(p.button().className, "free");
  p.location.pathname = "/"; p.location.search = ""; p.tick();
  assert.equal(p.button(), undefined);
});

function home(data) {
  const ids = Object.fromEntries(["m", "nav", "look", "find", "logo", "q", "x"].map((i) => [i, new El("div")]));
  const ctx = vm.createContext({ document: { getElementById: (i) => ids[i], createTextNode: (s) => { const e = new El("text"); e.textContent = s; return e; }, createElement: (t) => new El(t), createElementNS: (n, t) => new El(t), querySelector: (s) => ids.m.querySelector(s) }, sessionStorage: {}, scrollTo() {}, scrollY: 0, location: {}, Image: class {} });
  ctx.window = ctx;
  const js = /<script>([\s\S]*)<\/script>/.exec(read("youtube_home.html"))[1];
  vm.runInContext(js.replace("__LG_DATA__", JSON.stringify(data)), ctx);
  return { ids, ctx, tab: (i) => ids.nav.children[i].click(), text: () => ids.m.textContent, links: () => ids.m.all().filter((e) => e.tag === "a").map((e) => e.href) };
}

test("our YouTube home: the newest videos of the allowed channels, newest first, and one channel at a tap", () => {
  const p = home({ channels: [{ h: "@a", t: "Aaa" }, { h: "@b", t: "Bbb" }], videos: [], downloads: [], search: true, dl: true, ask: true });
  p.ctx.lgHome.channel({ h: "@a", videos: [{ v: "AAAAAAAAAAA", t: "Older", d: "1:00", a: "3 days ago" }] });
  p.ctx.lgHome.channel({ h: "@b", videos: [{ v: "BBBBBBBBBBB", t: "Newer", d: "2:00", a: "2 hours ago" }] });
  assert.ok(p.text().indexOf("Newer") < p.text().indexOf("Older"));
  p.ids.m.querySelector(".chips").children[1].click();
  assert.ok(!p.text().includes("Newer") && p.text().includes("Older"));
});

test("our YouTube home: You has the downloads, and Ask only when asking is on", () => {
  const data = { channels: [], videos: [], downloads: [{ v: "DDDDDDDDDDD", t: "Saved", i: "", c: "Chan", d: 61 }], search: false, dl: true };
  const p = home({ ...data, ask: true }); p.tab(2);
  assert.ok(p.links().includes("mdmguard://play?id=DDDDDDDDDDD") && p.links().includes("mdmguard://downloads") && p.links().includes("mdmguard://ask"));
  assert.ok(p.text().includes("1:01"));
  const q = home({ ...data, ask: false }); q.tab(2);
  assert.ok(!q.links().includes("mdmguard://ask"));
});
