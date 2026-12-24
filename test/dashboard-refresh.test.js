import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { dashboardPage } from "../src/ui.js";
import { El, setUp } from "./helpers/fake-page.mjs";

/** The dashboard's page, with a server that answers a list only when it is told to. */
async function open() {
  const { call, cookie } = await setUp();
  const reg = new Map(), mk = (t) => new El(t, reg), on = {}, held = [];
  let hold = false;
  for (const id of ["main", "tabs", "crumbs", "tabbar"]) { const e = mk("div"); e.setAttribute("id", id); }
  const ctx = { console, URL, URLSearchParams, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {}, structuredClone, Response, Request, Headers, TextEncoder, TextDecoder, crypto, atob, btoa,
    document: { createElement: mk, createElementNS: (n, t) => mk(t), createTextNode: (t) => String(t), getElementById: (id) => { if (!reg.has(id)) mk("div").setAttribute("id", id); return reg.get(id); }, body: mk("body"), documentElement: mk("html"), querySelector: () => null, querySelectorAll: () => [], activeElement: null, hidden: false, addEventListener(t, f) { (on[t] = on[t] || []).push(f); } },
    location: { hash: "", href: "https://x.test/", reload() {}, search: "" }, history: { replaceState() {}, pushState() {} }, navigator: { userAgent: "test" }, localStorage: { getItem: () => null, setItem() {}, removeItem() {} }, sessionStorage: { getItem: () => null, setItem() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }), scrollTo() {}, addEventListener() {}, innerWidth: 1200, innerHeight: 800, requestAnimationFrame: () => 0, getComputedStyle: () => ({}), confirm: () => true, alert() {}, prompt: () => null,
    fetch: async (path, init = {}) => { const r = await call(path, { ...init, headers: { ...(init.headers || {}), cookie } }); if (hold && path === "/api/devices" && !init.method) await new Promise((go) => held.push(go)); return r; } };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  const page = dashboardPage(), js = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n;\n");
  vm.runInContext(js, ctx);
  const run = (x) => vm.runInContext(x, ctx);
  for (let i = 0; i < 100 && !run("devices.length"); i++) await new Promise((r) => setTimeout(r, 20));
  return { run, on, later: () => { hold = true; }, answer: () => { hold = false; held.splice(0).forEach((f) => f()); } };
}
const sleep = (n) => new Promise((r) => setTimeout(r, n));

test("a change made while an older answer is on its way stays, on the page and on the server", async () => {
  const { run, later, answer } = await open();
  run("state.server={runtime:'pi'};tab='settings'"); // nothing to draw here
  later();
  const old = run("(async()=>{devices=await askList('/api/devices',DEVICES)})()"); // asked for before...
  await sleep(10);
  await run("(async()=>{const d=devices[0];d.config.youtubeKindsOff=['music'];await saveConfigFor(d,'x')})()"); // ...and answered after this change
  answer(); await old;
  assert.deepEqual([...run("devices[0].config.youtubeKindsOff")], ["music"], "the old answer does not take it away");
  await run("(async()=>{const d=devices[0];d.config.youtubeKindsOff=d.config.youtubeKindsOff.concat(['sports']);await saveConfigFor(d,'x')})()");
  await run("(async()=>{devices=await askList('/api/devices',DEVICES)})()");
  assert.deepEqual([...run("devices[0].config.youtubeKindsOff")], ["music", "sports"], "and the next change does not undo it on the server");
});

test("an answer to an earlier question never takes the place of a later one; a change that was refused goes back", async () => {
  const { run, later, answer } = await open();
  run("tab='settings'");
  later(); const slow = run("askList('/api/devices',DEVICES)"); await sleep(10);
  run("devices[0].name='newer'"); run("answered['/api/devices']=Date.now()+1");
  answer(); assert.equal((await slow), run("devices"), "the page keeps what it has");
  run("answered['/api/devices']=0");
  await assert.rejects(run("(async()=>{const d=devices[0];d.config.blockUnlisted=true;const c=call;call=async function(){throw new Error('no connection')};try{await saveConfigFor(d,'x')}finally{call=c}})()"));
  await run("(async()=>{devices=await askList('/api/devices',DEVICES)})()");
  assert.equal(run("devices[0].config.blockUnlisted"), false);
});

test("nothing new is nothing to redraw, and nothing is redrawn under a finger", async () => {
  const { run, on } = await open();
  assert.equal(run("looks(JSON.parse(JSON.stringify(devices)))===looks(devices)"), true);
  assert.equal(run("(()=>{const d=JSON.parse(JSON.stringify(devices));d[0].lastSeen-=1000;return looks(d)===looks(devices)})()"), true, "heard from a second apart is the same");
  assert.equal(run("(()=>{const d=JSON.parse(JSON.stringify(devices));d[0].config.approveNew=!d[0].config.approveNew;return looks(d)===looks(devices)})()"), false);
  assert.equal(run("busyHand()"), false);
  on.pointerdown.forEach((f) => f({})); assert.equal(run("busyHand()"), true);
  on.pointerup.forEach((f) => f({})); assert.equal(run("busyHand()"), true, "and a moment after, for the click itself");
  await sleep(750); assert.equal(run("busyHand()"), false);
});
