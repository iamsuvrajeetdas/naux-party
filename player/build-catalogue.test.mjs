// Run with Node 24: node --test "player/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { clipFor, isoSeconds, parseSongLine, pickResult, playableInIndia, setField } from "./build-catalogue.mjs";

test("parseSongLine reads the fields, the optional id, clip, mood and BPM, and skips comments", () => {
  assert.equal(parseSongLine("  # Haryanvi starters"), null);
  assert.deepEqual(parseSongLine("Punjabi | 8 | Tauba Tauba | Karan Aujla | LK7-_dgAVQE"),
    { language: "punjabi", energy: 8, title: "Tauba Tauba", artist: "Karan Aujla", id: "LK7-_dgAVQE", start: null, end: null, mood: null, bpm: null });
  assert.deepEqual(parseSongLine("haryanvi | 7 | Kabootar | Renuka Panwar |  | 0:40-1:55 | Party | 102"),
    { language: "haryanvi", energy: 7, title: "Kabootar", artist: "Renuka Panwar", id: null, start: 40, end: 115, mood: "party", bpm: 102 });
  assert.match(parseSongLine("hindi | 11 | Too Loud | Someone").error, /Bad line/);
  assert.match(parseSongLine("hindi | 5 | No artist").error, /Bad line/);
  assert.match(parseSongLine("hindi | 5 | Song | Singer |  |  | angry").error, /Bad line/);
  assert.match(parseSongLine("hindi | 5 | Song | Singer |  |  | party | 300").error, /Bad line/);
});

test("isoSeconds reads YouTube durations", () => {
  assert.equal(isoSeconds("PT3M42S"), 222);
  assert.equal(isoSeconds("PT1H2M"), 3720);
  assert.equal(isoSeconds("PT45S"), 45);
  assert.equal(isoSeconds("P1D"), null);
});

test("pickResult skips lyric videos and remixes, falling back to the first result", () => {
  const item = (videoId, title) => ({ id: { videoId }, snippet: { title } });
  assert.equal(pickResult([item("a", "Song (Lyrics)"), item("b", "Song | Official Video")]), "b");
  assert.equal(pickResult([item("a", "Song slowed + reverb")]), "a");
  assert.equal(pickResult([item("a", "SONG (Sped Up)"), item("b", "Song nightcore"), item("c", "SONG")]), "c");
  assert.equal(pickResult([item("a", "Memory Reboot (Slowed)"), item("b", "Memory Reboot")], "Memory Reboot - Slowed"), "a"); // asked for
  assert.equal(pickResult([]), null);
});

test("clipFor uses the given clip, else 75 s from a fifth of the way in, and fits short videos", () => {
  assert.deepEqual(clipFor(222), { start: 44, end: 119 }); // a fifth of the way in
  assert.deepEqual(clipFor(130), { start: 30, end: 105 });
  assert.deepEqual(clipFor(413), { start: 75, end: 150 });
  assert.deepEqual(clipFor(222, 40, 115), { start: 40, end: 115 });
  assert.deepEqual(clipFor(90), { start: 0, end: 75 });
  assert.equal(clipFor(1), null);
});

test("playableInIndia needs embedding allowed and no block on India", () => {
  const v = (embeddable, regionRestriction) => ({ status: { embeddable }, contentDetails: { regionRestriction } });
  assert.equal(playableInIndia(v(true)), true);
  assert.equal(playableInIndia(v(false)), false);
  assert.equal(playableInIndia(v(true, { blocked: ["IN"] })), false);
  assert.equal(playableInIndia(v(true, { allowed: ["US"] })), false);
  assert.equal(playableInIndia(v(true, { allowed: ["IN", "US"] })), true);
  assert.equal(playableInIndia(undefined), false);
});

test("setField writes the id into a line and keeps the clip after it", () => {
  assert.equal(setField("haryanvi | 7 | Kabootar | Renuka Panwar", 4, "abc123XYZ09"), "haryanvi | 7 | Kabootar | Renuka Panwar | abc123XYZ09");
  assert.equal(setField("haryanvi | 7 | Kabootar | Renuka Panwar |  | 0:40-1:55", 4, "abc123XYZ09"),
    "haryanvi | 7 | Kabootar | Renuka Panwar | abc123XYZ09 | 0:40-1:55");
});
