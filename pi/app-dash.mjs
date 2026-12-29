// The dashboard for the phone app's own Administrator screen. It is no longer packed into the app (anybody could take it out of there):
// the Raspberry Pi hands it to a phone that has proved it runs our LockGuard (attest.mjs), and again whenever it has changed.
// Only the Pi does this; Cloudflare has no files to read, and a phone keeps the copy it has while the Pi is off.
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createAttest } from './attest.mjs';

export function createAppDash({ dir = new URL('../src/', import.meta.url), check, attest } = {}) {
  const files = {};
  const hash = crypto.createHash('sha256');
  for (const name of fs.readdirSync(dir).filter((f) => /^[a-z0-9-]{1,40}\.js$/.test(f)).sort()) {
    files[name] = fs.readFileSync(new URL(name, dir), 'utf8');
    hash.update(name + '\0' + files[name] + '\0');
  }
  return { version: hash.digest('hex').slice(0, 16), files, check: check || createAttest(attest) };
}
