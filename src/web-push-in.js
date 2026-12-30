// Website notifications for LockGuard Browser (Raspberry Pi only). A website sends its notification to a private address here (RFC 8030); it is kept
// for the one phone that asked for that address, and that phone is woken. What is in it is encrypted for the phone: it cannot be read here.
const MAX_MESSAGE = 4096, MAX_WAITING = 50, MAX_SITES = 100, LONGEST = 3 * 86400;

const answer = (status, headers) => new Response(null, { status, headers });
const fromB64 = (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const toB64 = (bytes) => { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const newId = () => [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
const read = async (env, key, none) => { const v = await env.STATE.get(key); return v ? JSON.parse(v) : none; };

/** One change at a time for each phone, so two messages in the same moment do not write over each other. */
const lines = new Map();
function inLine(phone, work) {
  const next = (lines.get(phone) || Promise.resolve()).then(work, work);
  const kept = next.catch(() => {});
  lines.set(phone, kept);
  kept.then(() => { if (lines.get(phone) === kept) lines.delete(phone); });
  return next;
}

/** Was this sent by the website the address was made for? It signs with the key it gave the phone (RFC 8292). */
async function signedBy(request, key, origin, now) {
  const m = /^vapid\s+(.*)$/i.exec(request.headers.get("authorization") || "");
  if (!m) return false;
  const part = Object.fromEntries(m[1].split(",").map((x) => { const i = x.indexOf("="); return [x.slice(0, i).trim(), x.slice(i + 1).trim()]; }));
  try {
    const strip = (s) => String(s).replace(/=+$/, "");
    if (strip(part.k) !== strip(key)) return false;
    const [head, claims, mark] = part.t.split(".");
    if (JSON.parse(atob(head.replace(/-/g, "+").replace(/_/g, "/"))).alg !== "ES256") return false;
    const said = JSON.parse(new TextDecoder().decode(fromB64(claims)));
    if (said.aud !== origin || !(said.exp * 1000 > now) || said.exp * 1000 > now + 25 * 3600 * 1000) return false;
    const k = await crypto.subtle.importKey("raw", fromB64(key), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, k, fromB64(mark), new TextEncoder().encode(head + "." + claims));
  } catch {
    return false;
  }
}

/** POST /webpush/<address>: from a website's server. */
export async function pushIn(request, env, url, wake, now = Date.now()) {
  if (env.RUNTIME !== "pi") return answer(404);
  if (request.method !== "POST") return answer(405);
  const id = url.pathname.slice("/webpush/".length);
  const site = /^[0-9a-f]{48}$/.test(id) ? await read(env, `webpush:${id}`, null) : null;
  if (!site) return answer(410); // the website takes the address off its list
  if (site.key && !(await signedBy(request, site.key, url.origin, now))) return answer(403);
  if (Number(request.headers.get("content-length")) > MAX_MESSAGE) return answer(413);
  const data = new Uint8Array(await request.arrayBuffer());
  if (data.length > MAX_MESSAGE) return answer(413);
  if (data.length && (request.headers.get("content-encoding") || "").toLowerCase() !== "aes128gcm") return answer(415);
  const ttl = Math.min(LONGEST, Math.max(60, Number(request.headers.get("ttl")) || 0));
  const message = { id: newId(), to: id, data: toB64(data), until: now + ttl * 1000 };
  await inLine(site.phone, async () => {
    const waiting = (await read(env, `webpushq:${site.phone}`, [])).filter((m) => m.until > now);
    await env.STATE.put(`webpushq:${site.phone}`, JSON.stringify([...waiting, message].slice(-MAX_WAITING)), { expirationTtl: LONGEST });
  });
  wake(site.phone);
  return answer(201, { location: `${url.origin}/webpush/m/${message.id}`, ttl: String(ttl) });
}

/** POST /agent/webpush, from the phone: a new address, an address it no longer wants, or the messages that wait for it. */
export async function pushPhone(env, origin, phone, body, now = Date.now()) {
  if (env.RUNTIME !== "pi") return { unsupported: true };
  return inLine(phone, async () => {
    const mine = await read(env, `webpushs:${phone}`, []);
    if (body.op === "new") {
      const key = String(body.key || "");
      if (key && !/^[A-Za-z0-9_-]{86,88}=?$/.test(key)) return { error: "Bad key" };
      const id = newId(), kept = [...mine, id];
      for (const old of kept.splice(0, Math.max(0, kept.length - MAX_SITES))) await env.STATE.delete(`webpush:${old}`);
      await env.STATE.put(`webpush:${id}`, JSON.stringify({ phone, key }));
      await env.STATE.put(`webpushs:${phone}`, JSON.stringify(kept));
      return { id, endpoint: `${origin}/webpush/${id}` };
    }
    if (body.op === "end") {
      if (!mine.includes(body.id)) return { ok: true };
      await env.STATE.delete(`webpush:${body.id}`);
      await env.STATE.put(`webpushs:${phone}`, JSON.stringify(mine.filter((x) => x !== body.id)));
      return { ok: true };
    }
    // Messages stay until the phone says that it has them.
    const had = new Set(Array.isArray(body.have) ? body.have : []);
    const all = await read(env, `webpushq:${phone}`, []);
    const left = all.filter((m) => m.until > now && !had.has(m.id));
    if (left.length !== all.length) await env.STATE.put(`webpushq:${phone}`, JSON.stringify(left), { expirationTtl: LONGEST });
    return { messages: left.map(({ id, to, data }) => ({ id, to, data })) };
  });
}
