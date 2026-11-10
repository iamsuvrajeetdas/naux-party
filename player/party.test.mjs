// Run with Node 24: node --test "player/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { clipWindow, readShare, restoreParty, saveParty, shareHash } from "./party.js";

const song = (id, start = 30, end = 105) => ({ id, title: id, artist: "a", language: "hindi", energy: 7, start, end });
const catalogue = [song("LK7-_dgAVQE"), song("cWMxCE2HTag"), song("k4yXQkG2s1E")];

test("clipWindow plays from the clip start for at most the chosen length", () => {
  assert.deepEqual(clipWindow(song("LK7-_dgAVQE"), 25), { videoId: "LK7-_dgAVQE", startSeconds: 30, endSeconds: 55 });
  assert.deepEqual(clipWindow(song("LK7-_dgAVQE", 40, 80), 75), { videoId: "LK7-_dgAVQE", startSeconds: 40, endSeconds: 80 });
});

test("a marked drop or end moves the window, so a song can play longer or shorter than the set length", () => {
  const long = { ...song("LK7-_dgAVQE"), duration: 200 };
  assert.deepEqual(clipWindow(long, 45, { start: 60 }), { videoId: "LK7-_dgAVQE", startSeconds: 60, endSeconds: 105 });
  assert.deepEqual(clipWindow(long, 45, { end: 140 }), { videoId: "LK7-_dgAVQE", startSeconds: 30, endSeconds: 140 }); // more
  assert.deepEqual(clipWindow({ ...long, end: 50, fixed: true }, 45), { videoId: "LK7-_dgAVQE", startSeconds: 30, endSeconds: 50 }); // less
  assert.deepEqual(clipWindow(long, 45, { start: 190 }), { videoId: "LK7-_dgAVQE", startSeconds: 190, endSeconds: 198 }); // never past the end
});

test("length 0 plays the whole song, from the start to the end, whatever was marked", () => {
  const long = { ...song("LK7-_dgAVQE"), duration: 200 };
  assert.deepEqual(clipWindow(long, 0, { start: 60, end: 90, preroll: 2 }), { videoId: "LK7-_dgAVQE", startSeconds: 0, endSeconds: 198 });
});

test("with a known tempo a song plays whole phrases, and a run-up starts it early", () => {
  const tempo = { ...song("LK7-_dgAVQE"), duration: 300, bpm: 120 };
  assert.equal(clipWindow(tempo, 25).endSeconds, 30 + 24); // 12 bars of 2 seconds
  assert.equal(clipWindow(tempo, 45).endSeconds, 30 + 48); // 24 bars
  assert.equal(clipWindow(tempo, 75).endSeconds, 30 + 72); // 36 bars
  assert.equal(clipWindow({ ...tempo, bpm: null }, 45, { bpm: 96 }).endSeconds, 30 + 50); // a tapped tempo: 20 bars of 2.5 s
  assert.equal(clipWindow({ ...tempo, bpm: 240 }, 4).endSeconds, 30 + 8); // never under 8 bars
  assert.deepEqual(clipWindow(tempo, 45, { preroll: 2.5 }), { videoId: "LK7-_dgAVQE", startSeconds: 27.5, endSeconds: 78 });
});

test("a share link carries the songs, scene and length, and ignores anything it doesn't know", () => {
  const shared = readShare(shareHash({ ids: ["k4yXQkG2s1E", "LK7-_dgAVQE"], scene: "fullOn", length: 25 }), catalogue);
  assert.deepEqual(shared.set.map((s) => s.id), ["k4yXQkG2s1E", "LK7-_dgAVQE"]);
  assert.deepEqual([shared.scene, shared.length], ["fullOn", 25]);
  const odd = readShare("#set=k4yXQkG2s1E.notAnId.zzzzzzzzzzz&m=constructor&len=9", catalogue);
  assert.deepEqual([odd.set.length, odd.scene, odd.length], [1, "silkBoard", 75]);
  assert.equal(readShare("#set=k4yXQkG2s1E&m=walkout&len=9", catalogue).length, 45); // the scene's own length
  assert.equal(readShare("#set=k4yXQkG2s1E&m=walkout&len=0", catalogue).length, 0); // whole songs
  assert.equal(readShare("#set=k4yXQkG2s1E&m=walkout", catalogue).length, 45);
  assert.equal(readShare("", catalogue), null);
});

test("a saved party comes back within 12 hours, at the song it stopped on", () => {
  const set = [{ ...catalogue[0], standIn: false }, { ...catalogue[2], standIn: true }];
  const text = saveParty({ set, at: 1, scene: "firstRound", length: 25, boost: 1, languages: ["hindi"] }, 1000);
  const back = restoreParty(text, catalogue, 1000 + 3600e3);
  assert.deepEqual(back.set.map((s) => [s.id, s.standIn]), [["LK7-_dgAVQE", false], ["k4yXQkG2s1E", true]]);
  assert.deepEqual([back.at, back.scene, back.length, back.boost, back.languages], [1, "firstRound", 25, 1, ["hindi"]]);
  assert.equal(restoreParty(text, catalogue, 1000 + 13 * 3600e3), null);
  assert.equal(restoreParty("not json", catalogue), null);
  assert.equal(restoreParty(null, catalogue), null);
});
