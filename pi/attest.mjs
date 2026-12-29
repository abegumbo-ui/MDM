// Is the app that asks really our LockGuard, or a changed copy of it? The phone's security chip answers (Android Key Attestation):
// it signs a statement with our one-time challenge in it, naming the app that asked, the key that app was signed with, and whether the
// phone's own software is untouched. The statement comes with certificates that lead up to Google's own (attest-roots.json, from
// https://android.googleapis.com/attestation/root). A changed copy cannot carry our signature, so the chip names another key.
//
// What this cannot do: stop somebody from running a changed copy on a phone of their own. It only keeps the server from trusting it. A
// phone whose bootloader is unlocked can lie about the app, so its answer is not taken.
import crypto from 'node:crypto';
import fs from 'node:fs';

export const APP_PACKAGE = 'com.familymdm.agent';
/** SHA-256 of the certificate the released app is signed with (apksigner verify --print-certs). Public, not a secret. */
export const APP_CERT = '1fe7778eaff8cb7baa4e2117772bf09c426d6168542571ec4e38ea73e1de19ed';
const EXTENSION = '2b06010401d679020111'; // 1.3.6.1.4.1.11129.2.1.17
const REVOKED_URL = 'https://android.googleapis.com/attestation/status';

/** One DER element at "at": its tag number, class, whether it holds others, its content, and where the next one starts. */
function element(b, at) {
  let p = at;
  const first = b[p++];
  let tag = first & 0x1f;
  if (tag === 0x1f) {
    tag = 0;
    let x;
    do {
      x = b[p++];
      if (x === undefined || tag > 0xffffff) throw new Error('bad tag');
      tag = tag * 128 + (x & 0x7f);
    } while (x & 0x80);
  }
  let len = b[p++];
  if (len === undefined) throw new Error('cut off');
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n < 1 || n > 4) throw new Error('bad length');
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + b[p++];
  }
  if (!(p + len <= b.length)) throw new Error('cut off');
  return { tag, cls: first >> 6, holds: !!(first & 0x20), body: b.subarray(p, p + len), next: p + len };
}
function parts(b) {
  const out = [];
  for (let at = 0; at < b.length; ) {
    const e = element(b, at);
    out.push(e);
    at = e.next;
  }
  return out;
}
const number = (e) => { if (e.body.length < 1 || e.body.length > 6) throw new Error('bad number'); return e.body.readUIntBE(0, e.body.length); };

/** The attestation extension's content in a certificate, or null. */
function statementOf(cert) {
  const tbs = parts(parts(cert.raw)[0].body)[0];
  const ext = parts(tbs.body).find((e) => e.cls === 2 && e.tag === 3);
  if (!ext) return null;
  const found = parts(parts(ext.body)[0].body).map((e) => parts(e.body)).filter((e) => e[0].body.toString('hex') === EXTENSION);
  if (found.length > 1) throw new Error('two statements');
  return found.length ? found[0][found[0].length - 1].body : null;
}

/** What the chip says: {level, challenge, packages, signers, locked, bootState}. */
function read(statement) {
  const f = parts(parts(statement)[0].body);
  const tagged = (list, n) => { const e = parts(list.body).find((x) => x.cls === 2 && x.tag === n); return e ? parts(e.body)[0] : null; };
  const out = { level: number(f[1]), challenge: f[4].body, packages: [], signers: [], locked: false, bootState: -1 };
  const app = tagged(f[6], 709);
  if (app) {
    const [names, signers] = parts(parts(app.body)[0].body);
    out.packages = parts(names.body).map((e) => parts(e.body)[0].body.toString('utf8'));
    out.signers = parts(signers.body).map((e) => e.body.toString('hex'));
  }
  const root = tagged(f[7], 704); // only from the part the hardware vouches for
  if (root) {
    const r = parts(root.body);
    out.locked = r[1].body[0] !== 0;
    out.bootState = number(r[2]);
  }
  return out;
}

const spki = (cert) => cert.publicKey.export({ type: 'spki', format: 'der' });

export function createAttest({ roots, cert = APP_CERT, fetchFn = fetch, now = Date.now } = {}) {
  const pems = roots || JSON.parse(fs.readFileSync(new URL('./attest-roots.json', import.meta.url), 'utf8'));
  const trusted = [];
  for (const pem of pems) {
    // Google's newest root uses a kind of key that an older Node cannot read: the others still count.
    try { const c = new crypto.X509Certificate(pem); trusted.push({ c, key: spki(c) }); } catch { /* not for this Node */ }
  }
  let revoked = {}, revokedAt = 0;
  /** Certificates Google has withdrawn (keys that leaked). Asked once a day; the last list stays in use when Google cannot be reached. */
  async function withdrawn() {
    if (now() - revokedAt < 24 * 3600 * 1000) return revoked;
    try {
      const r = await fetchFn(REVOKED_URL, { signal: AbortSignal.timeout(10_000) });
      const j = r.ok ? await r.json() : null;
      if (j && j.entries && typeof j.entries === 'object') { revoked = j.entries; revokedAt = now(); }
    } catch { /* next time */ }
    if (revokedAt === 0 || now() - revokedAt >= 24 * 3600 * 1000) revokedAt = now() - 23 * 3600 * 1000; // failed: again in an hour
    return revoked;
  }

  /**
   * chain: the certificates from the phone (base64 DER, its own first). challenge: hex, the one this server gave out.
   * kind: "genuine", "changed" (the chip names another app or signature) or "unproven" (no proof this server can take).
   */
  return async function check(chain, challenge) {
    const unproven = (why) => ({ ok: false, kind: 'unproven', why });
    if (!Array.isArray(chain) || chain.length < 2 || chain.length > 10 || chain.some((x) => typeof x !== 'string' || x.length > 40_000)) {
      return unproven('The phone could not give a proof from its security chip.');
    }
    let said;
    try {
      const certs = chain.map((x) => new crypto.X509Certificate(Buffer.from(x, 'base64')));
      for (let i = 0; i + 1 < certs.length; i++) {
        if (!certs[i].verify(certs[i + 1].publicKey)) return unproven('The proof is not signed the way it should be.');
      }
      const last = certs[certs.length - 1], lastKey = spki(last);
      const top = trusted.some((t) => t.key.equals(lastKey) || (last.ca && last.checkIssued(t.c) && last.verify(t.c.publicKey)));
      if (!top) return unproven('The proof does not come from a security chip Google knows.');
      // A key that was itself vouched for could sign a made-up certificate below it: only the first one may carry a statement.
      if (certs.slice(1).some((c) => statementOf(c))) return unproven('The proof was tampered with.');
      const bad = await withdrawn();
      for (const c of certs) {
        const serial = c.serialNumber.toLowerCase().replace(/^0+/, '');
        if (Object.hasOwn(bad, serial)) return unproven('Google has withdrawn the key of this phone\'s security chip.');
      }
      const st = statementOf(certs[0]);
      if (!st) return unproven('The proof says nothing about the app.');
      said = read(st);
    } catch {
      return unproven('The proof could not be read.');
    }
    if (said.level < 1) return unproven('This phone has no security chip that can vouch for the app.');
    if (!/^[0-9a-f]{64}$/.test(String(challenge)) || !said.challenge.equals(Buffer.from(challenge, 'hex'))) return unproven('The proof is not for this request.');
    if (!said.locked || said.bootState !== 0) return unproven('The phone\'s bootloader is unlocked or its system was changed, so its word cannot be taken.');
    if (!said.packages.length || !said.signers.length) return unproven('The proof says nothing about the app.');
    if (said.packages.some((p) => p !== APP_PACKAGE) || said.signers.length !== 1 || said.signers[0] !== cert) {
      return { ok: false, kind: 'changed', why: 'The LockGuard on this phone is not the one we made: it was changed and signed by somebody else.' };
    }
    return { ok: true, kind: 'genuine', why: '' };
  };
}
