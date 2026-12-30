import test from "node:test";
import assert from "node:assert/strict";
import { pushIn, pushPhone } from "../src/web-push-in.js";

const HERE = "https://pi.example";
const b64u = (x) => Buffer.from(x).toString("base64url");
function fresh() {
  const m = new Map();
  return { RUNTIME: "pi", STATE: { get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v), delete: async (k) => void m.delete(k) } };
}
async function website() {
  const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const key = b64u(await crypto.subtle.exportKey("raw", pair.publicKey));
  const sign = async (claims) => {
    const t = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" })) + "." + b64u(JSON.stringify(claims));
    return `vapid t=${t}.${b64u(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, pair.privateKey, Buffer.from(t)))}, k=${key}`;
  };
  return { key, sign };
}
const inAnHour = () => Math.floor(Date.now() / 1000) + 3600;
const send = (env, endpoint, auth, data = "secret", woken = [], more = {}) =>
  pushIn(new Request(endpoint, { method: "POST", body: data, headers: { ttl: "600", "content-encoding": "aes128gcm", ...(auth ? { authorization: auth } : {}), ...more } }), env, new URL(endpoint), (p) => woken.push(p));

test("a website's notification waits for its phone, wakes only that one, and goes when the phone has it", async () => {
  const env = fresh(), site = await website(), woken = [];
  const { endpoint, id } = await pushPhone(env, HERE, "a", { op: "new", key: site.key });
  assert.equal((await send(env, endpoint, await site.sign({ aud: HERE, exp: inAnHour() }), "secret", woken)).status, 201);
  assert.deepEqual(woken, ["a"]);
  const { messages } = await pushPhone(env, HERE, "a", { op: "take" });
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, id);
  assert.equal(Buffer.from(messages[0].data, "base64").toString(), "secret");
  assert.equal((await pushPhone(env, HERE, "a", { op: "take" })).messages.length, 1, "kept until the phone says it has it");
  assert.equal((await pushPhone(env, HERE, "b", { op: "take", have: [messages[0].id] })).messages.length, 0);
  assert.equal((await pushPhone(env, HERE, "a", { op: "take", have: [messages[0].id] })).messages.length, 0);
});

test("nobody else can send to the address", async () => {
  const env = fresh(), site = await website(), other = await website();
  const { endpoint } = await pushPhone(env, HERE, "a", { op: "new", key: site.key });
  const good = { aud: HERE, exp: inAnHour() };
  assert.equal((await send(env, endpoint, null)).status, 403);
  assert.equal((await send(env, endpoint, await other.sign(good))).status, 403);
  assert.equal((await send(env, endpoint, (await other.sign(good)).replace(other.key, site.key))).status, 403);
  assert.equal((await send(env, endpoint, await site.sign({ ...good, aud: "https://else.example" }))).status, 403);
  assert.equal((await send(env, endpoint, await site.sign({ ...good, exp: 1000 }))).status, 403);
  assert.equal((await send(env, HERE + "/webpush/" + "0".repeat(48), await site.sign(good))).status, 410);
  assert.equal((await pushPhone(env, HERE, "a", { op: "take" })).messages.length, 0);
});

test("too big is refused, and an address that ended is gone, only for its own phone", async () => {
  const env = fresh(), site = await website(), auth = await site.sign({ aud: HERE, exp: inAnHour() });
  const { endpoint, id } = await pushPhone(env, HERE, "a", { op: "new", key: site.key });
  assert.equal((await send(env, endpoint, auth, "x".repeat(4097))).status, 413);
  assert.equal((await send(env, endpoint, auth, "x", [], { "content-encoding": "aesgcm" })).status, 415);
  await pushPhone(env, HERE, "b", { op: "end", id });
  assert.equal((await send(env, endpoint, auth)).status, 201);
  await pushPhone(env, HERE, "a", { op: "end", id });
  assert.equal((await send(env, endpoint, auth)).status, 410);
});

test("many at once: none is lost, and only the newest 50 wait", async () => {
  const env = fresh(), site = await website(), auth = await site.sign({ aud: HERE, exp: inAnHour() });
  const { endpoint } = await pushPhone(env, HERE, "a", { op: "new", key: site.key });
  await Promise.all(Array.from({ length: 30 }, (_, i) => send(env, endpoint, auth, "m" + i)));
  assert.equal((await pushPhone(env, HERE, "a", { op: "take" })).messages.length, 30);
  await Promise.all(Array.from({ length: 40 }, (_, i) => send(env, endpoint, auth, "n" + i)));
  assert.equal((await pushPhone(env, HERE, "a", { op: "take" })).messages.length, 50);
});
