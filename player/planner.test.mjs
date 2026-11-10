// Run with Node 24: node --test "player/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { MOMENTS } from "./rules.js";
import { planSet, setNote } from "./planner.js";

const first = () => 0; // always take the first tie, so tests are repeatable
const song = (id, language, energy, artist = id) => ({ id, title: id, artist, language, energy, start: 30, end: 105 });

test("each moment gives the planned target energy per slot", () => {
  const at = (m, slots) => slots.map(MOMENTS[m].target);
  assert.deepEqual(at("fullSwing", [0, 1, 2, 3, 4]), [7, 8, 9, 8, 7]);
  assert.deepEqual(at("nonStop", [0, 1, 2, 3]), [8, 9, 10, 9]);
  assert.deepEqual(at("doorsOpen", [0, 10, 20, 35]), [3, 5, 6, 6]);
  assert.deepEqual(at("coolDown", [0, 20, 40]), [7, 3, 3]);
});

test("picks the song closest to each slot's energy and never repeats", () => {
  const songs = [song("calm", "hindi", 3), song("mid", "hindi", 6), song("high", "hindi", 9)];
  const set = planSet(songs, { languages: ["hindi"], moment: "nonStop", count: 5 }, first);
  assert.deepEqual(set.map((s) => s.id), ["high", "mid", "calm"]); // stops when the catalogue runs out
});

test("keeps the chosen languages balanced when energies tie", () => {
  const songs = [1, 2, 3, 4].flatMap((n) => [song(`p${n}`, "punjabi", 8), song(`h${n}`, "hindi", 8)]);
  const set = planSet(songs, { languages: ["punjabi", "hindi"], moment: "fullSwing", count: 8 }, first);
  const punjabi = set.filter((s) => s.language === "punjabi").length;
  assert.equal(punjabi, 4);
});

test("avoids the same lead artist twice in a row while others are left", () => {
  const songs = [song("a1", "punjabi", 8, "Diljit Dosanjh"), song("a2", "punjabi", 8, "Diljit Dosanjh, Sia"), song("b", "punjabi", 6, "AP Dhillon")];
  const set = planSet(songs, { languages: ["punjabi"], moment: "fullSwing", count: 3 }, first);
  assert.deepEqual(set.map((s) => s.id), ["a1", "b", "a2"]);
});

test("other languages stand in when the chosen ones run dry, and the note says so", () => {
  const songs = [song("h", "haryanvi", 8), song("p1", "punjabi", 8), song("p2", "punjabi", 7)];
  const set = planSet(songs, { languages: ["haryanvi"], moment: "fullSwing", count: 3 }, first);
  assert.deepEqual(set.map((s) => [s.id, s.standIn]), [["h", false], ["p1", true], ["p2", true]]);
  assert.equal(setNote(set), "2 songs from other languages filled gaps.");
  assert.equal(setNote(set.slice(0, 1)), null);
});
