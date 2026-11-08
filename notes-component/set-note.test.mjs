// Run with Node 24+: node --test notes-component/set-note.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { linkNote, padSet, takeOnce } from "./set-note.ts";

const song = (id, energy) => ({ id, energy });

test("a full set gets no note and no close matches", () => {
  const matched = Array.from({ length: 10 }, (_, i) => song(`m${i}`, 5));
  const plan = padSet(matched, [song("x", 5)], "Tamil");
  assert.equal(plan.note, null);
  assert.equal(plan.closeMatches.size, 0);
  assert.equal(plan.songIds.length, 10);
});

test("a short set is padded with the nearest-energy songs and says so", () => {
  const plan = padSet([song("a", 8), song("b", 8)], [song("far", 1), song("near", 7), song("a", 8)], "Tamil", 4);
  assert.deepEqual(plan.songIds, ["a", "b", "near", "far"]); // "a" not added twice
  assert.deepEqual([...plan.closeMatches], ["near", "far"]);
  assert.equal(plan.note, "Only 2 Tamil songs matched, so 2 close matches were added.");
});

test("the note names where added songs came from only when all are from other languages", () => {
  const ta = (id, e) => ({ id, energy: e, language: "Tamil" });
  const hi = (id, e) => ({ id, energy: e, language: "Hindi" });
  const pa = (id, e) => ({ id, energy: e, language: "Punjabi" });
  assert.equal(padSet([ta("a", 8)], [hi("h", 8)], "Tamil", 2).note, "Only 1 Tamil song matched, so 1 close match from Hindi was added.");
  assert.equal(padSet([ta("a", 8)], [hi("h", 8), pa("p", 8)], "Tamil", 3).note, "Only 1 Tamil song matched, so 2 close matches from Hindi and Punjabi were added.");
  assert.equal(padSet([ta("a", 8)], [hi("h", 8), ta("t", 8)], "Tamil", 3).note, "Only 1 Tamil song matched, so 2 close matches were added."); // one is Tamil
});

test("no pool songs to add means no note", () => {
  assert.equal(padSet([song("a", 5)], [], "Tamil").note, null);
});

test("link note needs a set name, trims it and caps it at 60 characters", () => {
  assert.equal(linkNote("?lang=hindi"), null);
  assert.equal(linkNote("?set=%20%20"), null);
  assert.equal(linkNote("?set=%20Diwali%20night%20"), "Diwali night is ready to play.");
  assert.equal(linkNote(`?set=${"x".repeat(100)}`), `${"x".repeat(60)} is ready to play.`);
});

test("takeOnce returns a value once, then nothing; bad JSON or blocked storage give null", () => {
  const map = new Map([["k", '{"songIds":["a"]}'], ["bad", "{"]]);
  const storage = { getItem: (k) => map.get(k) ?? null, removeItem: (k) => void map.delete(k) };
  assert.deepEqual(takeOnce(storage, "k"), { songIds: ["a"] });
  assert.equal(takeOnce(storage, "k"), null);
  assert.equal(takeOnce(storage, "bad"), null);
  assert.equal(map.has("bad"), false);
  const blocked = { getItem: () => { throw new Error("SecurityError"); }, removeItem: () => {} };
  assert.equal(takeOnce(blocked, "k"), null);
});
