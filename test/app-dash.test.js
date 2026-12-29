// The dashboard inside the phone comes from the Pi, and only to an app the phone's security chip vouches for (pi/attest.mjs, pi/app-dash.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createAttest, APP_CERT, APP_PACKAGE } from "../pi/attest.mjs";
import { createAppDash } from "../pi/app-dash.mjs";
import { createApp, readEnv } from "../pi/server.mjs";

// ---- a pretend security chip: just enough DER to write certificates like Android's ----
const tlv = (head, ...body) => {
  const b = Buffer.concat(body.map((x) => Buffer.from(x))), n = b.length;
  const len = n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255];
  return Buffer.concat([Buffer.from([].concat(head)), Buffer.from(len), b]);
};
const seq = (...x) => tlv(0x30, ...x), set = (...x) => tlv(0x31, ...x), oct = (x) => tlv(4, x), int = (n) => tlv(2, [n]), en = (n) => tlv(10, [n]);
const oid = (hex) => tlv(6, Buffer.from(hex, "hex"));
const high = (tag, x) => tlv([0xbf, 0x80 | (tag >> 7), tag & 0x7f], x);
const ECDSA = seq(oid("2a8648ce3d040302"));
const name = (cn) => seq(set(seq(oid("550403"), tlv(12, Buffer.from(cn)))));
let serial = 1;
function cert({ subject, issuer, key, signer, ca = false, statement }) {
  const exts = [];
  if (ca) exts.push(seq(oid("551d13"), tlv(1, [255]), oct(seq(tlv(1, [255])))));
  if (statement) exts.push(seq(oid("2b06010401d679020111"), oct(statement)));
  const no = serial++;
  const tbs = seq(tlv(0xa0, int(2)), int(no), ECDSA, name(issuer), seq(tlv(23, Buffer.from("250101000000Z")), tlv(23, Buffer.from("450101000000Z"))), name(subject),
    key.publicKey.export({ type: "spki", format: "der" }), ...(exts.length ? [tlv(0xa3, seq(...exts))] : []));
  return { der: seq(tbs, ECDSA, tlv(3, [0], crypto.sign("sha256", tbs, signer.privateKey))), no };
}
const pair = () => crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const pem = (der) => `-----BEGIN CERTIFICATE-----\n${der.toString("base64")}\n-----END CERTIFICATE-----`;
const rootKey = pair(), midKey = pair(), leafKey = pair();
const root = cert({ subject: "root", issuer: "root", key: rootKey, signer: rootKey, ca: true });
const mid = cert({ subject: "mid", issuer: "root", key: midKey, signer: rootKey, ca: true });
const says = (challenge, o = {}) => {
  const app = seq(set(seq(oct(Buffer.from(o.pkg || APP_PACKAGE)), int(1))), set(oct(Buffer.from(o.signer || APP_CERT, "hex"))));
  const boot = seq(oct(Buffer.alloc(32)), tlv(1, [o.unlocked ? 0 : 255]), en(o.boot ?? 0), oct(Buffer.alloc(32)));
  return seq(int(4), en(o.level ?? 1), int(4), en(o.level ?? 1), oct(Buffer.from(challenge, "hex")), oct([]), seq(high(709, oct(app))), seq(high(704, boot)));
};
const chainFor = (challenge, o = {}) => {
  const leaf = cert({ subject: "leaf", issuer: "mid", key: leafKey, signer: o.signedBy || midKey, statement: says(challenge, o) });
  return [leaf, mid, root].map((c) => c.der.toString("base64"));
};
const none = async () => new Response(JSON.stringify({ entries: {} }));
const attest = (o = {}) => createAttest({ roots: [pem(root.der)], fetchFn: none, ...o });
const CH = "ab".repeat(32);

test("the released app on an untouched phone is genuine", async () => {
  assert.deepEqual(await attest()(chainFor(CH), CH), { ok: true, kind: "genuine", why: "" });
});

test("a changed copy, signed by somebody else or under another name, is found out", async () => {
  assert.equal((await attest()(chainFor(CH, { signer: "cd".repeat(32) }), CH)).kind, "changed");
  assert.equal((await attest()(chainFor(CH, { pkg: "com.other.app" }), CH)).kind, "changed");
});

test("a proof that cannot be trusted is not taken", async () => {
  const check = attest(), kind = async (chain, ch = CH) => { const r = await check(chain, ch); assert.equal(r.ok, false); return r.kind; };
  assert.equal(await kind([]), "unproven");
  assert.equal(await kind(undefined), "unproven");
  assert.equal(await kind(["AAAA", "BBBB"]), "unproven");
  assert.equal(await kind(chainFor("ef".repeat(32))), "unproven", "an old proof for another challenge");
  assert.equal(await kind(chainFor(CH, { level: 0 })), "unproven", "software only");
  assert.equal(await kind(chainFor(CH, { unlocked: true })), "unproven", "unlocked bootloader");
  assert.equal(await kind(chainFor(CH, { boot: 2 })), "unproven", "changed system");
  assert.equal(await kind(chainFor(CH, { signedBy: pair() })), "unproven", "signature does not fit");
  assert.equal((await createAttest({ fetchFn: none })(chainFor(CH), CH)).kind, "unproven", "not one of Google's roots");
});

test("a vouched-for key cannot vouch for a made-up statement of its own", async () => {
  // A changed app has the chip make a real key, then signs a certificate below it that says whatever it likes.
  const own = pair();
  const real = cert({ subject: "own", issuer: "mid", key: own, signer: midKey, statement: says(CH, { signer: "cd".repeat(32) }) });
  const fake = cert({ subject: "leaf", issuer: "own", key: leafKey, signer: own, statement: says(CH) });
  const r = await attest()([fake, real, mid, root].map((c) => c.der.toString("base64")), CH);
  assert.equal(r.ok, false);
});

test("a chip whose key Google withdrew is refused; Google being away is not the phone's fault", async () => {
  const gone = async () => new Response(JSON.stringify({ entries: { [mid.no.toString(16)]: { status: "REVOKED" } } }));
  assert.equal((await attest({ fetchFn: gone })(chainFor(CH), CH)).kind, "unproven");
  assert.equal((await attest({ fetchFn: async () => { throw new Error("offline"); } })(chainFor(CH), CH)).ok, true);
});

test("Google's own roots are readable here", () => {
  const roots = JSON.parse(fs.readFileSync(new URL("../pi/attest-roots.json", import.meta.url), "utf8"));
  const ok = roots.filter((p) => { try { const c = new crypto.X509Certificate(p); return c.verify(c.publicKey); } catch { return false; } });
  assert.ok(ok.length >= 2);
});

test("over the phone API: the dashboard goes to a genuine app only, one try for each challenge", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mdm-dash-"));
  const app = await createApp({ dataDir: dir, vars: readEnv({ ADMIN_PASSWORD: "correct horse" }), replication: false, scheduleMs: 0, appDash: createAppDash({ check: attest() }) });
  t.after(async () => { await app.stop(); fs.rmSync(dir, { recursive: true, force: true }); });
  await new Promise((r) => app.server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const post = async (p, body, token) => { const r = await fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) }, body: JSON.stringify(body || {}) }); return { status: r.status, body: await r.json() }; };
  await app.kv.put("code:enroll:ABCDEF01", JSON.stringify({ created: Date.now() }));
  const { token } = (await post("/agent/enroll", { code: "ABCDEF01", info: { model: "Test" } })).body;
  const id = token.split(".")[0];

  assert.equal((await post("/agent/dashboard-challenge")).status, 401, "not without a phone's sign-in");
  const sync = (await post("/agent/sync", { info: {}, packages: [] }, token)).body;
  assert.match(sync.dash, /^[0-9a-f]{16}$/);
  assert.ok((await post("/agent/dashboard", { chain: chainFor(CH) }, token)).body.error, "not without a challenge");

  let { challenge } = (await post("/agent/dashboard-challenge", {}, token)).body;
  const chain = chainFor(challenge);
  const good = (await post("/agent/dashboard", { chain }, token)).body;
  assert.equal(good.version, sync.dash);
  for (const f of fs.readdirSync(new URL("../src/", import.meta.url)).filter((x) => x.endsWith(".js"))) {
    assert.equal(good.files[f], fs.readFileSync(new URL("../src/" + f, import.meta.url), "utf8"), f);
  }
  assert.equal((await app.kv.get("genuine:" + id, "json")).kind, "genuine");
  assert.ok((await post("/agent/dashboard", { chain }, token)).body.error, "the same proof does not work twice");

  challenge = (await post("/agent/dashboard-challenge", {}, token)).body.challenge;
  const bad = await post("/agent/dashboard", { chain: chainFor(challenge, { signer: "cd".repeat(32) }) }, token);
  assert.equal(bad.status, 200, "an error would send the phone to the backup");
  assert.ok(bad.body.refused && !bad.body.files);
  assert.equal((await app.kv.get("genuine:" + id, "json")).kind, "changed", "the parent sees it in the health check");
});

test("the app does not carry the dashboard", () => {
  const gradle = fs.readFileSync(new URL("../android/app/build.gradle", import.meta.url), "utf8");
  assert.ok(!/from\("\$rootDir\/\.\.\/src"\)/.test(gradle));
});
