import test from "node:test";
import assert from "node:assert/strict";
import { mergeDashboardChanges } from "../src/index.js";

test("a phone check-in never undoes a code or setting the dashboard saved while it ran", () => {
  const atStart = { config: JSON.stringify({ a: 1 }), masterRev: 5, queue: new Set(["q1"]) };
  const d = { config: { a: 1 }, masterRev: 5, master: { hash: "old" }, masterCode: null, unlockCode: null, queue: [] };
  const latest = { config: { a: 2 }, masterRev: 9, master: { hash: "new" }, masterCode: "111111", unlockCode: { hash: "u" }, unlockCodeShown: "2468", queue: [{ id: "q1" }, { id: "q2" }] };
  mergeDashboardChanges(d, latest, atStart);
  assert.equal(d.masterCode, "111111");
  assert.equal(d.master.hash, "new");
  assert.equal(d.unlockCodeShown, "2468");
  assert.deepEqual(d.config, { a: 2 });
  assert.deepEqual(d.queue.map((c) => c.id), ["q2"], "a command queued meanwhile is kept; the one the phone took is not re-added");
});

test("a code changed on the phone itself during the check-in still wins", () => {
  const atStart = { config: "null", masterRev: 5, queue: new Set() };
  const d = { masterRev: 7, master: { hash: "phone" }, masterCode: "999999", queue: [] };
  mergeDashboardChanges(d, { masterRev: 5, master: { hash: "old" }, masterCode: "123456" }, atStart);
  assert.equal(d.master.hash, "phone");
  assert.equal(d.masterCode, "999999");
});
