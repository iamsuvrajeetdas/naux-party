// Run with Node 24: node --test "player/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { SCENES } from "./rules.js";
import { moodCost, placeFinds, planSet, sceneCost, setNote, targetEnergy, tempoGap, transitionFor } from "./planner.js";
import { learn } from "./taste.js";

const first = () => 0; // always take the first tie, so tests are repeatable
const song = (id, language, energy, artist = id) => ({ id, title: id, artist, language, energy, start: 30, end: 105 });
const tagged = (id, energy, mood, bpm = null) => ({ ...song(id, "hindi", energy), mood, bpm });

test("each scene gives its energy curve per slot", () => {
  const at = (s, slots) => slots.map(SCENES[s].target);
  assert.deepEqual(at("firstRound", [0, 1, 2, 3, 4]), [7, 8, 9, 8, 7]);
  assert.deepEqual(at("fullOn", [0, 1, 2, 3]), [8, 9, 10, 9]);
  assert.deepEqual(at("walkout", [0, 3, 6, 9]), [7, 8, 9, 9]);
  assert.deepEqual(at("lastCall", [0, 4, 8, 20]), [6, 5, 4, 4]);
});

test("picks the song closest to each slot's energy and never repeats", () => {
  const songs = [song("calm", "hindi", 3), song("mid", "hindi", 6), song("high", "hindi", 9)];
  const set = planSet(songs, { languages: ["hindi"], scene: "fullOn", count: 5 }, first);
  assert.deepEqual(set.map((s) => s.id), ["high", "mid", "calm"]); // stops when the catalogue runs out
});

test("keeps the chosen languages balanced when energies tie", () => {
  const songs = [1, 2, 3, 4].flatMap((n) => [song(`p${n}`, "punjabi", 8), song(`h${n}`, "hindi", 8)]);
  const set = planSet(songs, { languages: ["punjabi", "hindi"], scene: "firstRound", count: 8 }, first);
  const punjabi = set.filter((s) => s.language === "punjabi").length;
  assert.equal(punjabi, 4);
});

test("avoids the same lead artist twice in a row while others are left", () => {
  const songs = [song("a1", "punjabi", 8, "Diljit Dosanjh"), song("a2", "punjabi", 8, "Diljit Dosanjh, Sia"), song("b", "punjabi", 6, "AP Dhillon")];
  const set = planSet(songs, { languages: ["punjabi"], scene: "firstRound", count: 3 }, first);
  assert.deepEqual(set.map((s) => s.id), ["a1", "b", "a2"]);
});

test("other languages stand in when the chosen ones run dry, and the note says so", () => {
  const songs = [song("h", "haryanvi", 8), song("p1", "punjabi", 8), song("p2", "punjabi", 7)];
  const set = planSet(songs, { languages: ["haryanvi"], scene: "firstRound", count: 3 }, first);
  assert.deepEqual(set.map((s) => [s.id, s.standIn]), [["h", false], ["p1", true], ["p2", true]]);
  assert.equal(setNote(set), "2 songs from other languages filled gaps.");
  assert.equal(setNote(set.slice(0, 1)), null);
});

test("a scene prefers its own moods: Silk Board plays adrenaline before romance", () => {
  const set = planSet([tagged("r", 9, "romance"), tagged("a", 9, "adrenaline")], { languages: ["hindi"], scene: "silkBoard", count: 2 }, first);
  assert.deepEqual(set.map((s) => s.id), ["a", "r"]);
  const cost = (mood) => sceneCost("silkBoard", { mood });
  assert.deepEqual([cost("adrenaline"), cost("party"), cost("romance"), sceneCost("silkBoard", {})], [0, 1.25, 3, 1.5]);
});

test("follows the taste graph's bridges: after heartache, romance comes before midnight", () => {
  const songs = [tagged("h", 6, "heartache"), tagged("m", 5, "midnight"), tagged("r", 5, "romance")];
  const set = planSet(songs, { languages: ["hindi"], scene: "lastCall", count: 3 }, first);
  assert.deepEqual(set.map((s) => s.id), ["h", "r", "m"]);
  assert.deepEqual([moodCost(songs[0], songs[2]), moodCost(songs[0], songs[1]), moodCost({ mood: "dreamy" }, { mood: "heartache" })], [0, 2, 1]);
});

test("keeps the tempo close, counting half and double time as a match", () => {
  const songs = [tagged("a", 8, null, 100), tagged("fast", 8, null, 128), tagged("half", 8, null, 51)];
  const set = planSet(songs, { languages: ["hindi"], scene: "firstRound", count: 2 }, first);
  assert.deepEqual(set.map((s) => s.id), ["a", "half"]);
  assert.ok(Math.abs(tempoGap({ bpm: 100 }, { bpm: 51 }) - 0.02) < 1e-9);
  assert.equal(tempoGap({ bpm: 100 }, { bpm: null }), 0);
});

test("More energy lifts the targets within 1-10, and a re-plan carries on after the songs already used", () => {
  assert.equal(targetEnergy("firstRound", 0, 2), 9);
  assert.equal(targetEnergy("fullOn", 2, 3), 10);
  assert.equal(targetEnergy("lastCall", 40, -3), 1);
  const songs = [song("x", "hindi", 9), song("y", "hindi", 5), song("z", "hindi", 9)];
  const tail = planSet(songs, { languages: ["hindi"], scene: "firstRound", count: 2, boost: 1, startSlot: 1, previous: songs[0], exclude: ["x"] }, first);
  assert.deepEqual(tail.map((s) => [s.id, s.target]), [["z", 9], ["y", 10]]);
});

test("says why it picked each song", () => {
  const [a, b] = planSet([tagged("a", 7, "swagger", 100), tagged("b", 8, "party", 104)], { languages: ["hindi"], scene: "firstRound", count: 2 }, first);
  assert.equal(a.why, "energy 7, right on target");
  assert.equal(b.why, "energy 8, right on target · swagger to party · 100 to 104 BPM · drops in");
});

test("picks how to move between two songs from the change in energy", () => {
  const e = (energy) => ({ energy });
  const pairs = [[e(7), e(9)], [e(9), e(9)], [e(9), e(6)], [e(5), e(6)], [null, e(8)]];
  assert.deepEqual(pairs.map(([a, b]) => transitionFor(a, b)), ["drop", "blend", "ease", "blend", "blend"]);
});

test("mixes in a new find every few songs, never in the first two, and only one that suits the scene", () => {
  const library = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => tagged(`l${n}`, 9, "adrenaline"));
  const finds = [{ ...tagged("f1", 9, "adrenaline"), find: true }, { ...tagged("f2", 9, "heartache"), find: true }];
  const set = planSet([...library, ...finds], { languages: ["hindi"], scene: "laps", count: 8, findGap: 3 }, first);
  assert.deepEqual(set.map((s) => s.find), [false, false, false, true, false, false, false, false]);
  assert.equal(set[3].id, "f1");
  assert.ok(!set.some((s) => s.id === "f2")); // heartache doesn't suit Laps
  const kept = planSet([...library, ...finds], { languages: ["hindi"], scene: "laps", count: 8, findGap: 3, prefs: learn([{ t: "keep", id: "f1" }]) }, first);
  assert.ok(kept.some((s) => s.id === "f1") && kept.every((s) => !s.find)); // kept: one of your songs now
});

test("Deep Work plays only instrumental songs, even when it runs out of them", () => {
  const songs = [{ ...song("i1", "instrumental", 6), mood: "instrumental" }, tagged("v1", 6, "swagger"), { ...song("i2", "instrumental", 7), mood: "instrumental" }];
  const set = planSet(songs, { languages: ["instrumental", "hindi"], scene: "deepWork", count: 5 }, first);
  assert.deepEqual(set.map((s) => s.id).sort(), ["i1", "i2"]);
});

test("what you skip sinks, and a skipped find never comes back", () => {
  const songs = [tagged("x", 9, "adrenaline"), tagged("y", 9, "adrenaline")];
  const passed = learn([{ t: "pass", id: "x", artist: "x", scene: "laps", mood: "adrenaline" }]);
  assert.deepEqual(planSet(songs, { languages: ["hindi"], scene: "laps", count: 2, prefs: passed }, first).map((s) => s.id), ["y", "x"]);
  const skipped = learn([{ t: "skip", id: "x" }]);
  assert.deepEqual(planSet(songs, { languages: ["hindi"], scene: "laps", count: 2, prefs: skipped }, first).map((s) => s.id), ["y"]);
});

test("placeFinds adds or takes out new finds and leaves your own songs in their order", () => {
  const mine = Array.from({ length: 12 }, (_, k) => ({ id: `own${k}`, energy: 7, mood: "party", language: "hindi", artist: `A${k}` }));
  const find = (id, energy) => ({ id, find: true, energy, mood: "party", language: "hindi", artist: id });
  const had = find("findA", 8);
  const set = [...mine.slice(0, 6), had, ...mine.slice(6)];
  const songs = [...set, find("findB", 4), find("findC", 7), { ...find("findD", 7), language: "english" }];
  const opts = { scene: "fullOn", languages: ["hindi"] };
  const more = placeFinds(set, songs, { ...opts, findGap: 3 });
  assert.deepEqual(more.filter((s) => !s.find).map((s) => s.id), mine.map((s) => s.id)); // your songs, same order
  assert.deepEqual(more.filter((s) => s.find).map((s) => s.id), ["findA", "findC", "findB"]); // the one it had, then the closest in energy
  assert.equal(more.findIndex((s) => s.id === "findA"), 3); // after your first three songs
  assert.deepEqual(placeFinds(set, songs, { ...opts, findGap: 0 }).map((s) => s.id), mine.map((s) => s.id)); // Off takes them out
});
