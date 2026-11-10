// Run with Node 24: node --test "taste/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { isNew, plain, trusted } from "./discover.mjs";

test("plain keeps only the words of a title, in any script", () => {
  assert.equal(plain('Tauba Tauba (From "Bad Newz")'), " tauba tauba ");
  assert.equal(plain("Jhol - Acoustic (feat. Asfand)"), " jhol acoustic ");
  assert.equal(plain("तेरे बिना"), " तेरे बिना ");
});

test("isNew drops songs the playlist has and things that aren't songs, but not look-alike words", () => {
  const known = new Set([plain("Tauba Tauba"), plain("Aura"), plain("You")]);
  assert.equal(isNew("Tauba Tauba | Bad Newz | Vicky Kaushal | Official Video", known), false);
  assert.equal(isNew("Aura | Shubh | Official Video", known), false);
  assert.equal(isNew("Auranama | New Song | Official Video", known), true); // "aura" only as part of a word
  assert.equal(isNew("Kesariya Lyrical Video", known), false);
  assert.equal(isNew("Punjabi Songs Jukebox 2025", known), false);
  assert.equal(isNew("Ishq Hai | Official Video", known), true); // short titles like "You" never match
  assert.equal(isNew("Gulabi Raat | Talwiinder Inspired | Punjabi Love Song", known), false);
  assert.equal(isNew("Rear View 💔 | Punjabi R&B Love Song", known), false);
  const short = new Set([plain("295"), plain("OG")]);
  assert.equal(isNew("295 (MUSIC VIDEO) SIDHU MOOSE WALA", short), false); // a short title at the start: same song
  assert.equal(isNew("Dogs Out | OG Crew | Official Video", short), true); // "OG" later in a title isn't the song
  assert.equal(isNew("Sandese Aate Hain | Live | Vishal Mishra", known), false);
});

test("trusted keeps the artist's own channel and real labels, not content farms", () => {
  assert.equal(trusted("Dhanda Nyoliwala", "Dhanda Nyoliwala"), true);
  assert.equal(trusted("Talwiinder Official", "Talwiinder"), true);
  assert.equal(trusted("T-Series Apna Punjab", "Shubh"), true);
  assert.equal(trusted("Joy Music Studio and co.", "Talwiinder"), false);
  assert.equal(trusted("RC Original"), false); // a genre search trusts labels only
  assert.equal(trusted("Saregama Music"), true);
});
