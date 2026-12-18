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
