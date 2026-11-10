// Run with Node 24: node --test "player/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { applyTaste } from "./apply-taste.mjs";

test("applyTaste moves kept finds into songs.txt, comments out skipped ones and writes marked drops as clip starts", () => {
  const songs = "# mine\nhindi | 8 | A | X | aaaaaaaaaaa |  | party\n";
  const finds = "# finds\nhindi | 8 | F1 | Y | fffffffffff |  | party\nhindi | 7 | F2 | Z | ggggggggggg |  | party\nhindi | 6 | F3 | W | hhhhhhhhhhh |  | party\n";
  const events = [{ t: "keep", id: "fffffffffff" }, { t: "skip", id: "ggggggggggg" }, { t: "cue", id: "aaaaaaaaaaa", sec: 65.4 }, { t: "cue", id: "fffffffffff", sec: 30 }];
  const out = applyTaste(songs, finds, events);
  assert.equal(out.songs, "# mine\nhindi | 8 | A | X | aaaaaaaaaaa | 1:05 | party\n\n# Kept from new finds (Keep in the player)\nhindi | 8 | F1 | Y | fffffffffff | 0:30 | party\n");
  assert.equal(out.finds, "# finds\n# skipped: hindi | 7 | F2 | Z | ggggggggggg |  | party\nhindi | 6 | F3 | W | hhhhhhhhhhh |  | party\n");
  assert.deepEqual([out.kept, out.skipped, out.cued], [1, 1, 2]);
});

test("a marked end becomes the clip's end, from the marked drop or else the song's start", () => {
  const songs = "hindi | 8 | A | X | aaaaaaaaaaa |  | party\nhindi | 7 | B | Y | bbbbbbbbbbb | 0:40 | party\nhindi | 7 | C | Z | ccccccccccc |  | party";
  const events = [{ t: "cue", id: "aaaaaaaaaaa", sec: 50 }, { t: "end", id: "aaaaaaaaaaa", sec: 170 }, { t: "end", id: "bbbbbbbbbbb", sec: 95 }, { t: "end", id: "ccccccccccc", sec: 61 }, { t: "bpm", id: "ccccccccccc", bpm: 95.6 }];
  const out = applyTaste(songs, "", events, { ccccccccccc: 0 });
  assert.equal(out.songs, "hindi | 8 | A | X | aaaaaaaaaaa | 0:50-2:50 | party\nhindi | 7 | B | Y | bbbbbbbbbbb | 0:40-1:35 | party\nhindi | 7 | C | Z | ccccccccccc | 0:00-1:01 | party | 96");
});
