// Run with Node 24: node --test "player/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { mmss, tagLine } from "./tagger.mjs";

test("mmss rounds to whole seconds", () => {
  assert.equal(mmss(65.4), "1:05");
  assert.equal(mmss(59.6), "1:00");
  assert.equal(mmss(0), "0:00");
});

test("tagLine writes energy, best part, mood and BPM, and drops empty fields at the end", () => {
  const line = "punjabi | 8 | Tauba Tauba | Karan Aujla | LK7-_dgAVQE |  | party";
  assert.equal(tagLine(line, { energy: 9, mood: "swagger", bpm: 102, start: 44.6, end: 120 }),
    "punjabi | 9 | Tauba Tauba | Karan Aujla | LK7-_dgAVQE | 0:45-2:00 | swagger | 102");
  assert.equal(tagLine(line, { energy: 7, mood: "", bpm: null, start: 30, end: 105 }),
    "punjabi | 7 | Tauba Tauba | Karan Aujla | LK7-_dgAVQE | 0:30-1:45");
  assert.equal(tagLine(line, { energy: 7, mood: "", bpm: 96, start: 30, end: 105 }),
    "punjabi | 7 | Tauba Tauba | Karan Aujla | LK7-_dgAVQE | 0:30-1:45 |  | 96");
  assert.throws(() => tagLine(line, { energy: 11, start: 0, end: 30 }), /Energy/);
  assert.throws(() => tagLine(line, { energy: 5, mood: "angry", start: 0, end: 30 }), /Mood/);
  assert.throws(() => tagLine(line, { energy: 5, start: 30, end: 32 }), /at least 5 seconds/);
});
