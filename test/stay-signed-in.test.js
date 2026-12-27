import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { loginPage } from "../src/ui.js";

const kv = new Map();
const env = {
  ADMIN_PASSWORD: "correct horse",
  STATE: {
    get: async (k, t) => (kv.has(k) ? (t === "json" ? JSON.parse(kv.get(k)) : kv.get(k)) : null),
    put: async (k, v) => void kv.set(k, v),
    delete: async (k) => void kv.delete(k),
    list: async ({ prefix }) => ({ keys: [...kv.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true }),
  },
};
const login = async (extra = {}) => {
  const r = await worker.fetch(new Request("https://x.test/login", { method: "POST", body: new URLSearchParams({ password: env.ADMIN_PASSWORD, ...extra }) }), env);
  return r.headers.get("set-cookie") || "";
};
const maxAge = (cookie) => Number((/Max-Age=(\d+)/.exec(cookie) || [])[1]);

test("the sign-in page has a Stay signed in choice", () => {
  const html = loginPage();
  assert.match(html, /name="stay"/);
  for (const v of ["1d", "7d", "30d", "1y", "never"]) assert.ok(html.includes(`value="${v}"`), v);
});

test("signing in keeps 12 hours by default and longer when asked", async () => {
  assert.equal(maxAge(await login()), 12 * 3600);
  assert.equal(maxAge(await login({ stay: "" })), 12 * 3600);
  assert.equal(maxAge(await login({ stay: "bogus" })), 12 * 3600);
  assert.equal(maxAge(await login({ stay: "1d" })), 86400);
  assert.equal(maxAge(await login({ stay: "7d" })), 7 * 86400);
  assert.equal(maxAge(await login({ stay: "30d" })), 30 * 86400);
  assert.equal(maxAge(await login({ stay: "1y" })), 365 * 86400);
  assert.equal(maxAge(await login({ stay: "never" })), 10 * 365 * 86400);
});

test("a long session still works for the dashboard", async () => {
  const cookie = (await login({ stay: "never" })).split(";")[0];
  const r = await worker.fetch(new Request("https://x.test/api/devices", { headers: { cookie } }), env);
  assert.equal(r.status, 200);
});

test("one sign-in form: only a password is the main account, a name is anybody else", async () => {
  const html = loginPage();
  assert.ok(!/name="as"|Administrator|Family account/.test(html.slice(html.indexOf("<body>"))), "nobody picks what kind of account they have");
  assert.match(html, /data-code="0"/);
  assert.match(loginPage("x", true), /data-code="1"/, "the page asks for the code only when it is needed");
  const post = (f) => worker.fetch(new Request("https://x.test/login", { method: "POST", body: new URLSearchParams(f) }), env);
  const cookie = (await post({ password: env.ADMIN_PASSWORD })).headers.get("set-cookie").split(";")[0];
  const who = async (r) => (await worker.fetch(new Request("https://x.test/api/state", { headers: { cookie: r.headers.get("set-cookie").split(";")[0] } }), env)).json();
  assert.equal((await post({ loginName: "Admin", password: env.ADMIN_PASSWORD })).status, 303, "typing admin as the name works too");
  const add = await worker.fetch(new Request("https://x.test/api/clients", { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ loginName: "cohen", name: "Cohen", password: "cohen-pass" }) }), env);
  assert.equal(add.status, 200);
  assert.equal((await post({ loginName: "cohen", password: env.ADMIN_PASSWORD })).status, 401, "the main password does not open somebody else's name");
  assert.equal((await post({ password: "cohen-pass" })).status, 401, "a family's password needs its name");
  const family = await post({ loginName: "cohen", password: "cohen-pass" });
  assert.equal(family.status, 303);
  assert.equal((await who(family)).session.role, "client");
});

test("wrong tries as admin and without a name count together", async () => {
  const post = (f) => worker.fetch(new Request("https://x.test/login", { method: "POST", headers: { "cf-connecting-ip": "9.9.9.9" }, body: new URLSearchParams(f) }), env);
  for (let i = 0; i < 5; i++) await post(i % 2 ? { loginName: "admin", password: "no" } : { password: "no" });
  assert.equal((await post({ password: env.ADMIN_PASSWORD })).status, 429);
  assert.equal((await post({ loginName: "administrator", password: env.ADMIN_PASSWORD })).status, 429);
});
