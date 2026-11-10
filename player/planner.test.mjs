// Run with Node 24: node --test "player/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { SCENES } from "./rules.js";
import { moodCost, planSet, sceneCost, setNote, targetEnergy, tempoGap } from "./planner.js";

const first = () => 0; // always take the first tie, so tests are repeatable
const song = (id, language, energy, artist = id) => ({ id, title: id, artist, language, energy, start: 30, end: 105 });
const tagged = (id, energy, mood, bpm = null) => ({ ...song(id, "hindi", energy), mood, bpm });

test("each scene gives its energy curve per slot", () => {
  const at = (s, slots) => slots.map(SCENES[s].target);
  assert.deepEqual(at("glassUp", [0, 1, 2, 3, 4]), [7, 8, 9, 8, 7]);
  assert.deepEqual(at("fullOn", [0, 1, 2, 3]), [8, 9, 10, 9]);
  assert.deepEqual(at("callSePehle", [0, 3, 6, 9]), [7, 8, 9, 9]);
  assert.deepEqual(at("dilPeMatLe", [0, 4, 8, 20]), [6, 5, 4, 4]);
});

test("picks the song closest to each slot's energy and never repeats", () => {
  const songs = [song("calm", "hindi", 3), song("mid", "hindi", 6), song("high", "hindi", 9)];
  const set = planSet(songs, { languages: ["hindi"], scene: "fullOn", count: 5 }, first);
  assert.deepEqual(set.map((s) => s.id), ["high", "mid", "calm"]); // stops when the catalogue runs out
});

test("keeps the chosen languages balanced when energies tie", () => {
  const songs = [1, 2, 3, 4].flatMap((n) => [song(`p${n}`, "punjabi", 8), song(`h${n}`, "hindi", 8)]);
  const set = planSet(songs, { languages: ["punjabi", "hindi"], scene: "glassUp", count: 8 }, first);
  const punjabi = set.filter((s) => s.language === "punjabi").length;
  assert.equal(punjabi, 4);
});

test("avoids the same lead artist twice in a row while others are left", () => {
  const songs = [song("a1", "punjabi", 8, "Diljit Dosanjh"), song("a2", "punjabi", 8, "Diljit Dosanjh, Sia"), song("b", "punjabi", 6, "AP Dhillon")];
  const set = planSet(songs, { languages: ["punjabi"], scene: "glassUp", count: 3 }, first);
  assert.deepEqual(set.map((s) => s.id), ["a1", "b", "a2"]);
});

test("other languages stand in when the chosen ones run dry, and the note says so", () => {
  const songs = [song("h", "haryanvi", 8), song("p1", "punjabi", 8), song("p2", "punjabi", 7)];
  const set = planSet(songs, { languages: ["haryanvi"], scene: "glassUp", count: 3 }, first);
  assert.deepEqual(set.map((s) => [s.id, s.standIn]), [["h", false], ["p1", true], ["p2", true]]);
  assert.equal(setNote(set), "2 songs from other languages filled gaps.");
  assert.equal(setNote(set.slice(0, 1)), null);
});

test("a scene prefers its own moods: Office Nikal plays adrenaline before romance", () => {
  const set = planSet([tagged("r", 9, "romance"), tagged("a", 9, "adrenaline")], { languages: ["hindi"], scene: "officeNikal", count: 2 }, first);
  assert.deepEqual(set.map((s) => s.id), ["a", "r"]);
  const cost = (mood) => sceneCost("officeNikal", { mood });
  assert.deepEqual([cost("adrenaline"), cost("party"), cost("romance"), sceneCost("officeNikal", {})], [0, 1.25, 3, 1.5]);
});

test("follows the taste graph's bridges: after heartache, romance comes before midnight", () => {
  const songs = [tagged("h", 6, "heartache"), tagged("m", 5, "midnight"), tagged("r", 5, "romance")];
  const set = planSet(songs, { languages: ["hindi"], scene: "dilPeMatLe", count: 3 }, first);
  assert.deepEqual(set.map((s) => s.id), ["h", "r", "m"]);
  assert.deepEqual([moodCost(songs[0], songs[2]), moodCost(songs[0], songs[1]), moodCost({ mood: "dreamy" }, { mood: "heartache" })], [0, 2, 1]);
});

test("keeps the tempo close, counting half and double time as a match", () => {
  const songs = [tagged("a", 8, null, 100), tagged("fast", 8, null, 128), tagged("half", 8, null, 51)];
  const set = planSet(songs, { languages: ["hindi"], scene: "glassUp", count: 2 }, first);
  assert.deepEqual(set.map((s) => s.id), ["a", "half"]);
  assert.ok(Math.abs(tempoGap({ bpm: 100 }, { bpm: 51 }) - 0.02) < 1e-9);
  assert.equal(tempoGap({ bpm: 100 }, { bpm: null }), 0);
});

test("More energy lifts the targets within 1-10, and a re-plan carries on after the songs already used", () => {
  assert.equal(targetEnergy("glassUp", 0, 2), 9);
  assert.equal(targetEnergy("fullOn", 2, 3), 10);
  assert.equal(targetEnergy("dilPeMatLe", 40, -3), 1);
  const songs = [song("x", "hindi", 9), song("y", "hindi", 5), song("z", "hindi", 9)];
  const tail = planSet(songs, { languages: ["hindi"], scene: "glassUp", count: 2, boost: 1, startSlot: 1, previous: songs[0], exclude: ["x"] }, first);
  assert.deepEqual(tail.map((s) => [s.id, s.target]), [["z", 9], ["y", 10]]);
});

test("says why it picked each song", () => {
  const [a, b] = planSet([tagged("a", 7, "swagger", 100), tagged("b", 8, "party", 104)], { languages: ["hindi"], scene: "glassUp", count: 2 }, first);
  assert.equal(a.why, "energy 7, right on target");
  assert.equal(b.why, "energy 8, right on target · swagger to party · 100 to 104 BPM");
});
