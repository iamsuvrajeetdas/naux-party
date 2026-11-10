// Run with Node 24: node --test "player/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { SCENES } from "./rules.js";
import { FEELS, feelOf, guessScene, readSetup, setupHash, songLines, songsMarkdown, toScene, youtubeListUrl } from "./scenes.js";

test("guessScene reads moods and a feel from a scene's name, and has a fallback", () => {
  assert.deepEqual(guessScene("Morning run"), { moods: { adrenaline: 3, swagger: 2, party: 2, throwback: 2 }, feel: "allOut" });
  assert.deepEqual(guessScene("Deep focus").moods, { instrumental: 3, midnight: 1 });
  assert.equal(guessScene("Workout").moods.instrumental, undefined); // "work" alone is focus, "workout" is the gym
  assert.equal(guessScene("Wind down").feel, "windingDown");
  assert.deepEqual(guessScene("Lunch break"), { moods: { swagger: 2, party: 2, romance: 1 }, feel: "steady" });
});

test("feelOf matches the Party Room's own curves", () => {
  assert.equal(feelOf(SCENES.laps.target), "allOut");
  assert.equal(feelOf(SCENES.lastCall.target), "windingDown");
  assert.equal(feelOf(SCENES.headsDown.target), "steady");
  assert.equal(feelOf(SCENES.walkout.target), "building");
});

test("toScene makes a scene the planner can use, instrumental-only when that is its only mood", () => {
  const s = toScene({ name: "Gym", feel: "building", moods: { adrenaline: 3, swagger: 2 } }, 2);
  assert.equal(s.n, 3);
  assert.equal(s.feel, "Building up · adrenaline · swagger");
  assert.deepEqual(Array.from({ length: 8 }, (_, k) => s.target(k)), [5, 6, 7, 8, 8, 9, 9, 9]);
  assert.equal(s.only, undefined);
  assert.equal(toScene({ name: "Focus", feel: "steady", moods: { instrumental: 3 } }, 0).only, true);
  assert.equal(toScene({ name: "X", feel: "nope", moods: { party: 3 } }, 0).target(4), FEELS.steady.values[0]);
});

test("a setup link carries scenes there and back, and anything malformed or unknown is refused or cleaned", () => {
  const defs = [
    { name: "Café ☕ mornings", feel: "calm", moods: { chill: 3, dreamy: 2 } },
    { name: "Gym", feel: "allOut", moods: { adrenaline: 3 } },
  ];
  const hash = setupHash(defs);
  assert.match(hash, /^#scenes=[\w-]+$/);
  assert.deepEqual(readSetup(hash), defs);
  assert.equal(readSetup("#scenes=!!!"), null);
  assert.equal(readSetup("#set=abc"), null);
  const odd = setupHash([{ name: "  Long ".padEnd(60, "x"), feel: "weird", moods: { party: 3, hacking: 3, chill: 9 } }]);
  assert.deepEqual(readSetup(odd), [{ name: "Long ".padEnd(40, "x"), feel: "steady", moods: { party: 3 } }]);
  assert.equal(readSetup(setupHash([{ name: "Only bad moods", feel: "calm", moods: { nope: 3 } }])), null);
  assert.equal(readSetup(setupHash(Array.from({ length: 9 }, () => defs[1]))), null);
});

test("exports: a YouTube playlist link of up to 50 songs, import lines and a Markdown list", () => {
  const songs = Array.from({ length: 60 }, (_, k) => ({ id: `id${String(k).padStart(9, "0")}`, title: `Song ${k}`, artist: `Artist ${k}` }));
  const url = youtubeListUrl(songs);
  assert.ok(url.startsWith("https://www.youtube.com/watch_videos?video_ids=id000000000,id000000001,"));
  assert.equal(url.split("=")[1].split(",").length, 50);
  assert.equal(songLines(songs.slice(0, 2)), "Artist 0 - Song 0\nArtist 1 - Song 1");
  assert.equal(songsMarkdown("Gym", songs.slice(0, 1)), "# Gym\n\n1. Song 0 — Artist 0 · https://youtu.be/id000000000\n");
});
