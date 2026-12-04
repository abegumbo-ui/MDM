// The dashboard's own server code (src/index.js, the same file Cloudflare and the Raspberry Pi run), running inside the
// phone app, for this phone only. Used when there is no dashboard (a phone set up on its own) or no internet:
//  - the Administrator screen (panel.html) shows the dashboard page against it, so every control works on the phone;
//  - the phone's background check-in (headless.html, via LocalServer.java) talks to it like to a real server, so the
//    rules come from the same code as everywhere else (policy.js), not a smaller copy.
// Its storage is the app's own file (LocalStore.java), reached through the LockGuardLocal bridge, so the screen and the
// background check-in always see the same data.
import worker from "./src/index.js";

const B = window.LockGuardLocal;
const enc = new TextEncoder();
const dec = new TextDecoder();

function toB64(bytes) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** The same calls the dashboard code makes on Cloudflare KV: get, put, delete, list. */
const STATE = {
  async get(key, type) {
    if (type && typeof type === "object") type = type.type;
    const raw = B.kvGet(key);
    if (!raw) return null;
    const r = JSON.parse(raw);
    if (r.e && r.e <= Date.now()) {
      B.kvDelete(key);
      return null;
    }
    if (r.b) {
      const bytes = fromB64(r.v);
      if (type === "arrayBuffer") return bytes.buffer;
      const t = dec.decode(bytes);
      return type === "json" ? JSON.parse(t) : t;
    }
    if (type === "json") return JSON.parse(r.v);
    if (type === "arrayBuffer") return enc.encode(r.v).buffer;
    return r.v;
  },
  async put(key, value, opts = {}) {
    const r = {};
    if (typeof value === "string") r.v = value;
    else {
      const bytes = value instanceof ArrayBuffer ? new Uint8Array(value) : new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
      r.v = toB64(bytes);
      r.b = 1;
    }
    if (opts.expirationTtl) r.e = Date.now() + Number(opts.expirationTtl) * 1000;
    if (opts.expiration) r.e = Number(opts.expiration) * 1000;
    if (opts.metadata) r.m = opts.metadata;
    B.kvPut(key, JSON.stringify(r));
  },
  async delete(key) {
    B.kvDelete(key);
  },
  async list({ prefix = "", cursor, limit } = {}) {
    const all = JSON.parse(B.kvList(prefix) || "[]"); // [{name, e, m}], sorted by name, live ones only
    const size = Math.min(limit || 1000, 1000);
    const start = cursor ? all.findIndex((k) => k.name > cursor) : 0;
    const slice = start < 0 ? [] : all.slice(start, start + size);
    const complete = start < 0 || start + slice.length >= all.length;
    return {
      keys: slice.map((k) => ({ name: k.name, ...(k.e ? { expiration: Math.floor(k.e / 1000) } : {}), ...(k.m ? { metadata: k.m } : {}) })),
      list_complete: complete,
      ...(complete ? {} : { cursor: slice[slice.length - 1].name }),
    };
  },
};

export const env = { ADMIN_PASSWORD: B.secret(), STATE, RUNTIME: "phone" };
const ctx = { waitUntil(p) { Promise.resolve(p).catch(() => {}); }, passThroughOnException() {} };

/** One request to the server code, as if it came over the internet. */
export function call(path, init) {
  return worker.fetch(new Request("https://phone.local" + path, init), env, ctx);
}

/**
 * This phone's record in the built-in server: made once, with the dashboard's own enrolment (a one-time code, then
 * /agent/enroll), bringing the settings the phone already had (seed: the old offline settings, or the last settings
 * the dashboard sent). Then the built-in server signs the screen in to this one phone (env.LOCAL_DEVICE).
 */
export const ready = (async () => {
  let s = JSON.parse(B.setup() || "{}");
  if (!s.deviceId || !(await STATE.get(`device:${s.deviceId}`))) {
    const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    await STATE.put(`code:enroll:${code}`, JSON.stringify({ type: "enroll", createdAt: Date.now(), local: true }), { expirationTtl: 600 });
    const seed = JSON.parse(B.seed() || "{}");
    const res = await call("/agent/enroll", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code, info: seed.info || {}, ...(seed.config ? { config: seed.config } : {}), ...(seed.known ? { known: seed.known } : {}) }),
    });
    const r = await res.json();
    if (!r.token) throw new Error("the built-in server did not set this phone up: " + JSON.stringify(r));
    s = { deviceId: r.token.split(".")[0], token: r.token };
    B.saveSetup(JSON.stringify(s));
  }
  env.LOCAL_DEVICE = s.deviceId;
  // A phone that has a dashboard and is offline: the settings the dashboard last sent come in, unless changes made
  // here are still waiting to go up (then those stay, and go to the dashboard when it is back).
  const fresh = B.serverConfig();
  const name = typeof B.serverName === "function" ? B.serverName() : "";
  if (fresh || name) {
    const d = await STATE.get(`device:${s.deviceId}`, "json");
    if (d) {
      if (fresh) d.config = JSON.parse(fresh);
      if (name) d.name = name; // the same name as on the dashboard
      await STATE.put(`device:${s.deviceId}`, JSON.stringify(d));
    }
  }
  return s;
})();

/** The phone's background check-in, against the built-in server: the reply is what a real server would answer. */
export async function agentSync(bodyText) {
  const s = await ready;
  const res = await call("/agent/sync", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + s.token }, body: bodyText });
  return res.text();
}

/** This phone's settings in the built-in server right now (sent up to the dashboard after changes made offline). */
export async function currentConfig() {
  const s = await ready;
  const d = await STATE.get(`device:${s.deviceId}`, "json");
  return d && d.config ? JSON.stringify(d.config) : "";
}
