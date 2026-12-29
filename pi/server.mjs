// The dashboard and phone API on a Raspberry Pi: the same code as the Cloudflare Worker (src/index.js), run by Node,
// with its storage in files (kv.mjs) instead of Cloudflare KV. Cloudflare stays as the backup (see sync.mjs and README.md).
//   node pi/server.mjs          (settings from the environment, see readEnv)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import worker, { waitingPhones } from '../src/index.js';
import { KvStore } from './kv.mjs';
import { startReplication } from './sync.mjs';
import { createOutageLog } from './outages.mjs';
import { createSystem } from './system.mjs';
import { createAdmin } from './admin.mjs';
import { createAppDash } from './app-dash.mjs';

const MAX_BODY = 40 * 1024 * 1024;
// Uploaded apps (Apps -> Install an APK) are Pi-only and can be any size: they are written straight to the SD card while they
// arrive and sent to the phone straight from it, never held in memory (a Pi Zero 2 W has 512 MB). The only limit is free space:
// the SD card keeps this much free for the server itself.
const KEEP_FREE = 500 * 1024 * 1024;
// And no single app over 2 GB (bigger than any real phone app; keeps one upload from tying the Pi up for long).
export const MAX_APK = 2 * 1024 * 1024 * 1024;
const APK_DAYS = 7;
const freeBytes = (dir) => {
  try { const s = fs.statfsSync(dir); return Number(s.bavail) * Number(s.bsize); } catch { return Infinity; } // older Node: not checked
};
const mb = (n) => Math.round(n / 1048576) + ' MB';
// The Pi itself is quick; the way out of the house is not (about 60 KB a second through Tailscale's public address). The list of phones was 447 KB
// and took ten seconds, over and over. Text is sent packed, about a tenth of the size; a phone or browser that does not ask for that gets it plain.
const gzip = promisify(zlib.gzip), brotli = promisify(zlib.brotliCompress);
const br = (bytes, level) => brotli(bytes, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: level, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: bytes.length } });
const TEXT = /^(?:text\/|application\/(?:json|javascript|manifest\+json|xml)|image\/svg)/;
/** The answer packed, when the other side can unpack it and it is worth it; out: the headers, changed to match. */
const packed = new Map(); // the dashboard's own pieces (/app/...) are the same for everybody until the next version: packed once, small
export async function pack(req, out, bytes, path = '') {
  if (bytes.length < 1400 || out['content-encoding'] || !TEXT.test(out['content-type'] || '')) return bytes;
  out.vary = out.vary ? out.vary + ', Accept-Encoding' : 'Accept-Encoding';
  const takes = String(req.headers['accept-encoding'] || ''), how = /\bbr\b/.test(takes) ? 'br' : /\bgzip\b/.test(takes) ? 'gzip' : '';
  if (!how) return bytes;
  const front = path.startsWith('/app/') && /immutable/.test(out['cache-control'] || '');
  let small = front ? packed.get(how + path) : null;
  if (!small) {
    // On a thread of its own: nobody else waits for it. The pieces get the slow, small kind (1.7 s for all of them on a Pi Zero, once for each version).
    small = how === 'br' ? await br(bytes, front ? 9 : 4) : await gzip(bytes, { level: front ? 9 : 5 });
    if (front) packed.set(how + path, small);
  }
  out['content-encoding'] = how;
  out['content-length'] = String(small.length);
  return small;
}
const DROP_REQUEST_HEADERS = new Set(['connection', 'content-length', 'transfer-encoding', 'keep-alive', 'upgrade', 'proxy-connection', 'te', 'expect']);

/** Everything the Worker reads from its environment, taken from the process environment. */
export function readEnv(src = process.env) {
  const vars = {};
  for (const k of ['ADMIN_PASSWORD', 'GITHUB_REPO', 'PLAY_ANDROID_ID', 'PLAY_EMAIL', 'PLAY_MASTER_TOKEN', 'ROLE', 'PRIMARY_URL', 'BACKUP_URL', 'REPLICA_SECRET', 'POLL_SECONDS', 'FAST_POLL_SECONDS', 'BURST_POLL_SECONDS']) {
    if (src[k]) vars[k] = src[k];
  }
  if (!vars.ROLE) vars.ROLE = 'main';
  // No daily limits on the Pi: phones check in every 3 seconds while the dashboard is open (and right after a change),
  // every 5 minutes when nobody is looking. Cloudflare keeps its own, slower numbers (see src/index.js).
  if (!vars.FAST_POLL_SECONDS) vars.FAST_POLL_SECONDS = '3';
  if (!vars.BURST_POLL_SECONDS) vars.BURST_POLL_SECONDS = '3';
  if (!vars.POLL_SECONDS) vars.POLL_SECONDS = '300';
  return vars;
}

/** Settings that are missing and make the Pi misbehave. Without PRIMARY_URL the Pi does not tell the phones that it is the main server, so they take turns
 *  between the Pi and Cloudflare: a command is handed out by one server and its result goes to the other (found 2026-11-14). */
export function configProblems(vars) {
  const out = [];
  if ((vars.ROLE || 'main') === 'main' && vars.BACKUP_URL && !vars.PRIMARY_URL) {
    out.push("PRIMARY_URL is empty: the Pi does not announce itself to the phones, so they alternate between the Pi and Cloudflare and commands and their results get lost. Run pi/deploy.ps1 again (it fills it in) or set PRIMARY_URL to the Pi's public address.");
  }
  return out;
}

export async function createApp({ dataDir, vars, publicUrl = '', log = () => {}, replication = true, fetchFn, scheduleMs = 15 * 60 * 1000, piAdminOptions, replicationOptions = {}, outageOptions = {}, apkKeepFree = KEEP_FREE, appDash = createAppDash() }) {
  const kv = new KvStore(dataDir);
  await kv.init();
  const apkDir = path.join(dataDir, 'apks');
  fs.mkdirSync(apkDir, { recursive: true });
  const apkFile = (id) => path.join(apkDir, id + '.apk');
  // What the dashboard code may do with those files: keep an upload under an id (only after it checked who uploaded it),
  // and ask whether an id has a file.
  const piApks = {
    keep(tmpName, id) {
      if (!/^up-[0-9a-f]{16}\.tmp$/.test(String(tmpName)) || !/^[0-9a-f]{12}$/.test(String(id))) return false;
      try { fs.renameSync(path.join(apkDir, tmpName), apkFile(id)); return true; } catch { return false; }
    },
    has: (id) => /^[0-9a-f]{12}$/.test(String(id)) && fs.existsSync(apkFile(id)),
    room: () => { const f = Math.min(MAX_APK, freeBytes(apkDir) - apkKeepFree); return Math.max(0, f); },
  };
  // Uploads older than a week (the dashboard's entry expires then too) and half-finished ones are removed.
  const sweepApks = () => {
    const now = Date.now();
    for (const f of fs.readdirSync(apkDir)) {
      try {
        const age = now - fs.statSync(path.join(apkDir, f)).mtimeMs;
        if (age > (f.endsWith('.tmp') ? 3600 * 1000 : APK_DAYS * 86400 * 1000)) fs.unlinkSync(path.join(apkDir, f));
      } catch { /* gone already */ }
    }
  };
  sweepApks();
  const apkSweep = setInterval(sweepApks, 3600 * 1000);
  apkSweep.unref();
  const env = { ...vars, STATE: kv, RUNTIME: 'pi', PI_APKS: piApks, APP_DASH: appDash };
  const pending = new Set();
  const ctx = {
    waitUntil(p) {
      const q = Promise.resolve(p).catch(() => {}).finally(() => pending.delete(q));
      pending.add(q);
    },
    passThroughOnException() {},
  };
  // The outage history: when the Pi was off or restarted, and when phones had to use Cloudflare (see outages.mjs).
  const sys = (piAdminOptions && piAdminOptions.sys) || createSystem();
  const outages = createOutageLog({ kv, sys, log, ...outageOptions });
  const repl = replication ? startReplication({ kv, vars, log, fetchFn, onOutage: (o) => outages.phonesUsedCloudflare(o), ...replicationOptions }) : null;
  const started = Date.now();
  const piAdmin = createAdmin({ env, vars, kv, getRepl: () => repl, publicUrl, started, outages, ...(piAdminOptions || {}) });
  outages.start();

  async function handle(req, res) {
    if (req.url === '/healthz') {
      const mem = process.memoryUsage();
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true, role: vars.ROLE, entries: kv.size, uptimeSeconds: Math.round((Date.now() - started) / 1000), rssMB: Math.round(mem.rss / 1048576), waiting: waitingPhones() }));
      return;
    }
    const startedAt = Date.now();
    const origin = publicUrl || 'http://' + (req.headers.host || 'localhost');
    const url = new URL(req.url, origin);
    const sendJson = (status, o) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    let upload = null; // an uploaded app, written to the SD card as it arrives
    const chunks = [];
    let size = 0;
    if (req.method === 'PUT' && url.pathname === '/api/apk') {
      const tmpName = 'up-' + crypto.randomBytes(8).toString('hex') + '.tmp';
      const tmpPath = path.join(apkDir, tmpName);
      // Only a signed-in administrator's upload is written to the SD card at all (asked of the dashboard code first).
      const may = await worker.fetch(new Request(new URL('/api/apk/room', url), { headers: { cookie: String(req.headers.cookie || ''), 'cf-connecting-ip': req.socket.remoteAddress || 'unknown' } }), env, ctx);
      if (may.status !== 200) { res.writeHead(may.status === 401 ? 401 : 403, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify({ error: 'Admin only' })); req.destroy(); return; }
      const said = Number(req.headers['content-length']) || 0;
      const room = Math.min(MAX_APK, freeBytes(apkDir) - apkKeepFree);
      // A refused upload is still read to the end (and thrown away): a browser whose upload is cut off only says "connection
      // dropped", never why.
      const tooBigText = said > MAX_APK ? 'That app is ' + mb(said) + '; the most the Pi takes is ' + mb(MAX_APK) + '.' : 'Not enough room on the Pi: the app is ' + mb(said) + ' and ' + mb(Math.max(0, room)) + ' is free. Uploads older than a week are removed by themselves.';
      let problem = said > room ? tooBigText : '';
      const out = problem ? null : fs.openSync(tmpPath, 'w');
      let head = null;
      for await (const c of req) {
        size += c.length;
        if (problem) continue;
        if (size > room) problem = 'Not enough room on the Pi for this app.';
        else {
          try {
            if (!head) head = Buffer.from(c.subarray(0, 2));
            fs.writeSync(out, c);
          } catch (e) {
            problem = 'The Pi could not save the app (' + String(e && e.code || e && e.message || e) + '). Is its SD card full?';
          }
        }
      }
      if (out !== null) { try { fs.closeSync(out); } catch { /* closed */ } }
      if (problem) { fs.rmSync(tmpPath, { force: true }); sendJson(507, { error: problem }); return; }
      if (size < 1000 || !head || head[0] !== 0x50 || head[1] !== 0x4b) {
        fs.rmSync(tmpPath, { force: true });
        sendJson(400, { error: size < 1000 ? 'That file is too small to be an app.' : 'That does not look like an APK file.' });
        return;
      }
      upload = { tmpName, tmpPath };
    } else {
      for await (const c of req) {
        size += c.length;
        if (size > MAX_BODY) { res.writeHead(413); res.end(); return; }
        chunks.push(c);
      }
    }
    const body = Buffer.concat(chunks);
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (DROP_REQUEST_HEADERS.has(k) || k.startsWith('x-pi-')) continue; // x-pi-* are set only here, never by a browser or phone
      if (Array.isArray(v)) v.forEach((x) => headers.append(k, x));
      else if (v !== undefined) headers.set(k, v);
    }
    // The Worker tells people apart (sign-in lock-out) by this header, which Cloudflare adds; here it comes from the connection.
    if (!headers.has('cf-connecting-ip')) {
      headers.set('cf-connecting-ip', String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || 'unknown');
    }
    if (upload) {
      headers.set('x-pi-apk-file', upload.tmpName);
      headers.set('x-pi-apk-size', String(size));
    }
    const init = { method: req.method, headers };
    if (req.method !== 'GET' && req.method !== 'HEAD' && body.length) init.body = body;
    const request = new Request(url, init);
    // The Server page (/api/pi/*) is the Pi's own; everything else is the dashboard code.
    let response;
    try {
      response = (await piAdmin.handle(request)) || (await worker.fetch(request, env, ctx));
    } finally {
      if (upload) fs.rmSync(upload.tmpPath, { force: true }); // kept uploads were moved away; anything left was refused
    }
    const out = {};
    response.headers.forEach((v, k) => { if (k !== 'set-cookie') out[k] = v; });
    const cookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
    if (cookies.length) out['set-cookie'] = cookies;
    // An uploaded app the dashboard code allowed this phone to fetch: sent from the SD card as it is read.
    const sendApk = out['x-pi-send-apk'];
    delete out['x-pi-send-apk'];
    if (sendApk && piApks.has(sendApk)) {
      const file = apkFile(sendApk);
      const len = fs.statSync(file).size;
      out['content-length'] = String(len);
      res.writeHead(200, out);
      if (req.method === 'HEAD') { res.end(); return; }
      await new Promise((resolve) => {
        const s = fs.createReadStream(file);
        s.on('error', () => { res.destroy(); resolve(); });
        res.on('close', resolve);
        s.pipe(res);
      });
      log('phone ' + req.method + ' ' + url.pathname + ' sent an uploaded app (' + len + ' B) in ' + (Date.now() - startedAt) + ' ms');
      return;
    }
    // A big download the dashboard code passes through (Downloads card): sent on as it arrives, never held in memory.
    if (out['x-pi-stream']) {
      delete out['x-pi-stream'];
      res.writeHead(response.status, out);
      if (req.method === 'HEAD' || !response.body) { res.end(); return; }
      await new Promise((resolve) => {
        const s = Readable.fromWeb(response.body);
        s.on('error', () => { res.destroy(); resolve(); });
        res.on('close', () => { s.destroy(); resolve(); });
        s.pipe(res);
      });
      log('download ' + url.pathname + ' sent in ' + (Date.now() - startedAt) + ' ms');
      return;
    }
    const bytes = Buffer.from(await response.arrayBuffer());
    // One line for every phone request (a check-in is one every few minutes, so this stays small), so a stall can be read afterwards:
    // path, answer, time, bytes in and out. An idle long wait (/agent/wait that ran its full ~40 s) is not worth a line; a wake-up is.
    if (url.pathname.startsWith('/agent/')) {
      const ms = Date.now() - startedAt;
      const idleWait = url.pathname === '/agent/wait' && response.status < 400 && ms >= 35000;
      if (!idleWait) {
        log('phone ' + req.method + ' ' + url.pathname + ' answered ' + response.status + ' in ' + ms + ' ms (' + body.length + ' B in, ' + bytes.length + ' B out)' + (response.status >= 400 ? ': ' + bytes.toString('utf8').slice(0, 160) : ''));
      }
    }
    // The dashboard asks for the same lists every few seconds, and a browser for the same page every time it is opened: when nothing changed since its
    // last answer, only that is said. The page (no word about anybody in it) may be kept by the browser, the lists may not.
    const list = url.pathname.startsWith('/api/') && /json/.test(out['content-type'] || ''), front = url.pathname === '/' && /html/.test(out['content-type'] || '');
    if (req.method === 'GET' && response.status === 200 && (list || front)) {
      if (!out['cache-control']) out['cache-control'] = front ? 'private, no-cache' : 'no-store';
      out.etag = '"' + crypto.createHash('sha1').update(bytes).digest('base64url') + '"';
      if (req.headers['if-none-match'] === out.etag) {
        delete out['content-length'];
        res.writeHead(304, out);
        res.end();
        return;
      }
    }
    const sent = await pack(req, out, bytes, response.status === 200 ? url.pathname : '');
    res.writeHead(response.status, out);
    res.end(req.method === 'HEAD' ? undefined : sent);
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((e) => {
      log('request failed: ' + String(e && e.message || e));
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: 'Server error' }));
    });
  });
  // Node gives a request 5 minutes by default; a big app over a slow connection needs longer.
  server.requestTimeout = 2 * 3600 * 1000;
  // Phones that went quiet, low batteries, daily and weekly summaries: what Cloudflare runs on a schedule.
  const sched = scheduleMs > 0 ? setInterval(() => { try { worker.scheduled({}, env, ctx); } catch (e) { log('scheduled run failed: ' + e.message); } }, scheduleMs) : null;
  if (sched && sched.unref) sched.unref();

  return {
    server,
    kv,
    env,
    repl,
    outages,
    async stop() {
      if (sched) clearInterval(sched);
      clearInterval(apkSweep);
      outages.stop();
      if (repl) repl.stop();
      const closing = new Promise((r) => server.close(r));
      if (server.closeIdleConnections) server.closeIdleConnections(); // do not wait for browsers that keep a connection open
      // Phones waiting in /agent/wait hold their connection for up to 40 s (a restart used to take 90 s, until systemd killed the
      // server). Let normal requests finish for 2 seconds, then drop the long waits: a phone simply asks again.
      const force = setTimeout(() => { if (server.closeAllConnections) server.closeAllConnections(); }, 2000);
      await closing;
      clearTimeout(force);
      await Promise.all([...pending]);
      kv.close();
    },
  };
}

async function main() {
  const vars = readEnv();
  if (!vars.ADMIN_PASSWORD) {
    console.error('ADMIN_PASSWORD is not set (see pi/README.md).');
    process.exit(1);
  }
  for (const p of configProblems(vars)) console.warn('WARNING: ' + p);
  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || '127.0.0.1';
  const app = await createApp({
    dataDir: process.env.DATA_DIR || '/var/lib/mdm-pi',
    vars,
    publicUrl: process.env.PUBLIC_URL || '',
    ...(process.env.APK_KEEP_FREE_MB ? { apkKeepFree: Number(process.env.APK_KEEP_FREE_MB) * 1048576 } : {}),
    log: (m) => console.log(new Date().toISOString() + ' ' + m),
  });
  await new Promise((r) => app.server.listen(port, host, r));
  console.log(`mdm-pi listening on ${host}:${port} as ${vars.ROLE}`);
  const quit = async () => { await app.stop(); process.exit(0); };
  process.on('SIGTERM', quit);
  process.on('SIGINT', quit);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
