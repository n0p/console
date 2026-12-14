// DMR lists (DMR-1, core/src/lists.rs) and the Digital settings group through src/lib/core.ts's wasm wrappers:
// the 10-byte channel entry, the 20-byte contact, both through READ/WRITE record builders and the radio's checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initSync } from "../../src/core-wasm/core.js";
import {
  dmrChannelFromRecord,
  dmrChannelRecord,
  dmrChannelCheck,
  dmrChoices,
  dmrContactFromRecord,
  dmrContactRecord,
  dmrContactCheck,
  loadCore,
  P,
} from "../../src/lib/core.ts";

initSync({ module: readFileSync(new URL("../../src/core-wasm/core_bg.wasm", import.meta.url)) });

test("DMR protocol numbers and limits", async () => {
  await loadCore();
  assert.equal(P.what.DMR_CHANNEL, 18);
  assert.equal(P.what.DMR_CONTACT, 19);
  assert.equal(P.limits.dmrChannels, 4032);
  assert.equal(P.limits.dmrContacts, 256);
  const c = dmrChoices();
  assert.equal(c.cc.length, 16);
  assert.deepEqual(c.ts, ["1", "2"]);
  assert.deepEqual(c.kinds, ["private", "talkgroup"]);
});

test("a DMR channel entry is ten bytes: number, colour code, timeslot, talkgroup", () => {
  const c = { num: 11, cc: 7, ts: 2, tg: 91 };
  const r = dmrChannelRecord(c);
  assert.equal(r.length, 10);
  assert.deepEqual([...r.slice(0, 2)], [11, 0]);
  assert.equal(r[2], 7 | (1 << 4));
  assert.deepEqual([...r.slice(3, 6)], [91, 0, 0]);
  assert.deepEqual([...r.slice(6)], [0, 0, 0, 0]);
  assert.deepEqual(dmrChannelFromRecord(r), c);
  assert.equal(dmrChannelRecord(null).length, 0);
  assert.equal(dmrChannelFromRecord(new Uint8Array(9)), null);
  assert.equal(dmrChannelCheck(c), undefined);
  assert.match(dmrChannelCheck({ ...c, cc: 16 }) ?? "", /colour/);
  assert.match(dmrChannelCheck({ ...c, ts: 3 }) ?? "", /timeslot/);
  assert.match(dmrChannelCheck({ ...c, tg: 0 }) ?? "", /talkgroup/);
  assert.match(dmrChannelCheck({ ...c, num: 4032 }) ?? "", /channel/);
});

test("a DMR contact is twenty bytes: kind, 24-bit ID little-endian, 16-byte name", () => {
  const c = { kind: 1, id: 0x00abcdef, name: "TG 9" };
  const r = dmrContactRecord(c);
  assert.equal(r.length, 20);
  assert.equal(r[0], 1);
  assert.deepEqual([...r.slice(1, 4)], [0xef, 0xcd, 0xab]);
  assert.deepEqual([...r.slice(4, 8)], [84, 71, 32, 57], "TG 9");
  assert.deepEqual([...r.slice(8)], new Array(12).fill(0));
  assert.deepEqual(dmrContactFromRecord(r), c);
  assert.equal(dmrContactRecord(null).length, 0);
  assert.equal(dmrContactFromRecord(new Uint8Array(19)), null);
  assert.equal(dmrContactCheck(c), undefined);
  assert.match(dmrContactCheck({ ...c, kind: 2 }) ?? "", /kind/);
  assert.match(dmrContactCheck({ ...c, id: 0x01000000 }) ?? "", /id/);
  assert.match(dmrContactCheck({ ...c, name: "" }) ?? "", /name/);
  assert.match(dmrContactCheck({ ...c, name: "x".repeat(17) }) ?? "", /name/);
});
