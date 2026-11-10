// Run with Node 24: node --test "player/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { learn, learnedNote, prefCost } from "./taste.js";

const events = [
  { t: "keep", id: "k", artist: "Seedhe Maut, MC STAN", scene: "walkout", mood: "swagger" },
  { t: "skip", id: "s", artist: "Badshah", scene: "walkout", mood: "party" },
  { t: "pass", id: "p", artist: "Arijit Singh", scene: "walkout", mood: "heartache" },
  { t: "pass", id: "p", artist: "Arijit Singh", scene: "walkout", mood: "heartache" },
  { t: "done", id: "d", artist: "Shubh", scene: "laps", mood: "swagger" },
  { t: "cue", id: "d", sec: 61.5 },
  { t: "end", id: "d", sec: 128 },
  { t: "bpm", id: "d", bpm: 96 },
];

test("learn turns Keeps, Skips, early skips, full plays and marked drops into preferences", () => {
  const prefs = learn(events);
  assert.deepEqual([[...prefs.kept], [...prefs.blocked], prefs.cues.get("d"), prefs.ends.get("d"), prefs.bpms.get("d")], [["k"], ["s"], 61.5, 128, 96]);
  const passed = { id: "p", artist: "Arijit Singh", mood: "heartache" };
  assert.ok(Math.abs(prefCost(prefs, "walkout", passed) - 2.4) < 1e-9); // song, artist and mood in this scene
  assert.ok(Math.abs(prefCost(prefs, "laps", passed) - 2) < 1e-9); // the mood part is per scene
  assert.equal(prefCost(prefs, "walkout", { id: "k", artist: "Seedhe Maut", mood: "swagger" }), -1.5); // capped
  assert.equal(prefCost(null, "walkout", passed), 0);
  const fit = learn([{ t: "fit", id: "f", artist: "KK", scene: "you1", mood: "chill" }]);
  assert.ok(Math.abs(prefCost(fit, "you1", { id: "f", artist: "KK", mood: "chill" }) + 0.35) < 1e-9); // a light like
  const whole = learn([{ t: "whole", id: "w", artist: "Shubh", scene: "laps", mood: "swagger" }]);
  assert.ok(Math.abs(prefCost(whole, "laps", { id: "w", artist: "Shubh", mood: "swagger" }) + 0.7) < 1e-9); // a strong like
  const changed = learn([{ t: "skip", id: "x" }, { t: "keep", id: "x" }]);
  assert.deepEqual([changed.kept.has("x"), changed.blocked.has("x")], [true, false]); // the latest verdict wins
});

test("learnedNote says what it leans into and eases off in a scene", () => {
  const prefs = learn(events);
  assert.equal(learnedNote(prefs, "walkout"), "Leaning into Seedhe Maut and swagger; easing off Badshah, party and heartache.");
  assert.equal(learnedNote(prefs, "laps"), "Leaning into Seedhe Maut; easing off Badshah and Arijit Singh.");
  assert.equal(learnedNote(learn([]), "laps"), null);
});
