// Run with Node 24: node --test spikes/youtube-check/parse.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { parseLine, seconds, videoId } from "./parse.js";

const ID = "M7lc1UVf-VE";

test("videoId accepts bare ids and the common YouTube link shapes", () => {
  assert.equal(videoId(ID), ID);
  assert.equal(videoId(`https://youtu.be/${ID}?si=abc`), ID);
  assert.equal(videoId(`https://www.youtube.com/watch?v=${ID}&t=30`), ID);
  assert.equal(videoId(`https://music.youtube.com/watch?v=${ID}`), ID);
  assert.equal(videoId(`https://www.youtube.com/shorts/${ID}`), ID);
  assert.equal(videoId("https://www.youtube.com/watch"), null);
  assert.equal(videoId("not a link"), null);
});

test("seconds reads m:ss and plain seconds", () => {
  assert.equal(seconds("1:52"), 112);
  assert.equal(seconds("45"), 45);
  assert.equal(seconds("10:05"), 605);
  assert.equal(seconds("1:5x"), null);
});

test("parseLine fills default times and rejects bad lines", () => {
  assert.equal(parseLine("   "), null);
  assert.deepEqual(parseLine(ID), { videoId: ID, start: 0, end: 60 });
  assert.deepEqual(parseLine(`${ID} 0:41`), { videoId: ID, start: 41, end: 101 });
  assert.deepEqual(parseLine(`https://youtu.be/${ID} 0:41 1:52`), { videoId: ID, start: 41, end: 112 });
  assert.deepEqual(parseLine(`${ID} 0:30 0:50 Tauba Tauba – Karan Aujla`), { videoId: ID, start: 30, end: 50 });
  assert.match(parseLine(`${ID} 1:52 0:41`).error, /Bad times/);
  assert.match(parseLine(`${ID} soon`).error, /Bad times/);
  assert.match(parseLine("https://example.com/x").error, /Not a YouTube link/);
});
