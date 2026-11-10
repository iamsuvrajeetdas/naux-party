// Run with Node 24: node --test "taste/*.test.mjs"
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildGraph, parseCsv, readMoods, songsFrom } from "./graph.mjs";

test("parseCsv handles quotes, commas, doubled quotes and line breaks inside fields", () => {
  const rows = parseCsv('a,b\n"x, y","say ""hi""\nthere"\r\n1,2\n');
  assert.deepEqual(rows, [["a", "b"], ["x, y", 'say "hi"\nthere'], ["1", "2"]]);
});

test("readMoods spreads each line's letters from its start row", () => {
  assert.deepEqual(readMoods("# comment\n0: AS\n2: -P\n"), ["A", "S", "-", "P"]);
});

test("songsFrom drops left-out rows and duplicates, and refuses a moods file of the wrong length", () => {
  const head = ["Track URI", "Track Name", "Artist Name(s)", "Album Name", "Album Release Date", "Popularity"];
  const row = (uri, title) => [uri, title, "X", "Al", "2024-01-01", "50"];
  const rows = [head, row("u1", "One"), row("u1", "One"), row("u2", "Two")];
  assert.deepEqual(songsFrom(rows, ["A", "A", "-"]).map((s) => s.title), ["One"]);
  assert.throws(() => songsFrom(rows, ["A"]), /covers 1 songs/);
});

test("songs sharing an artist anchor their mood's core, and cross-mood pairs become bridges", () => {
  const song = (title, mood, artists) => ({ title, mood, artists, album: "", year: 2024, pop: 50 });
  const graph = buildGraph([song("a1", "A", ["X"]), song("a2", "A", ["X"]), song("s1", "S", ["X"]), song("s2", "S", ["Y"])]);
  const adrenaline = graph.segments.find((s) => s.code === "A");
  assert.equal(adrenaline.count, 2);
  assert.deepEqual(adrenaline.core, ["a1 · X", "a2 · X"]);
  assert.deepEqual(graph.bridges, [{ between: ["A", "S"], weight: 2, artists: ["X"] }]);
  assert.ok(graph.nodes.some((n) => n.id === "artist:X") && !graph.nodes.some((n) => n.id === "artist:Y"));
});
