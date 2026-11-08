// Run with Node 24+: node --test notes-component/notes-core.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { applyPatch, localStorageNotes, newNote, noteTitle, searchNotes, sortNotes } from "./notes-core.ts";

function memoryStorage() {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
    clear: () => map.clear(),
  };
}

test("sorts pinned first, then newest edit", () => {
  const a = { ...newNote(1), updatedAt: 10 };
  const b = { ...newNote(1), updatedAt: 30 };
  const c = { ...newNote(1), updatedAt: 5, pinned: true };
  assert.deepEqual(sortNotes([a, b, c]).map((n) => n.updatedAt), [5, 30, 10]);
});

test("search matches title or body, case-insensitive; blank query returns all", () => {
  const notes = [applyPatch(newNote(), { title: "Groceries" }), applyPatch(newNote(), { body: "call MOM" })];
  assert.equal(searchNotes(notes, "grocer").length, 1);
  assert.equal(searchNotes(notes, "mom").length, 1);
  assert.equal(searchNotes(notes, "  ").length, 2);
});

test("applyPatch bumps updatedAt and keeps createdAt", () => {
  const n = newNote(100);
  const p = applyPatch(n, { body: "hi" }, 200);
  assert.equal(p.createdAt, 100);
  assert.equal(p.updatedAt, 200);
  assert.equal(p.body, "hi");
});

test("title falls back to first body line, then Untitled", () => {
  assert.equal(noteTitle(applyPatch(newNote(), { body: "first line\nsecond" })), "first line");
  assert.equal(noteTitle(newNote()), "Untitled");
});

test("localStorage adapter round-trips, keeps other keys, skips bad entries", async () => {
  const mem = memoryStorage();
  mem.setItem("unrelated", "x");
  mem.setItem("notes:v1:broken", "{not json");
  mem.setItem("notes:v1:wrong-shape", JSON.stringify({ id: 1 }));
  const store = localStorageNotes(() => mem);

  const a = applyPatch(newNote(), { title: "A" });
  const b = applyPatch(newNote(), { title: "B" });
  await store.put(a);
  await store.put(b);
  assert.deepEqual((await store.list()).map((n) => n.title).sort(), ["A", "B"]);

  await store.remove(a.id);
  assert.deepEqual((await store.list()).map((n) => n.title), ["B"]);
  assert.equal(mem.getItem("unrelated"), "x");
});

test("two tabs saving different notes do not overwrite each other", async () => {
  const shared = memoryStorage();
  const tab1 = localStorageNotes(() => shared);
  const tab2 = localStorageNotes(() => shared);
  await tab1.put(applyPatch(newNote(), { title: "from tab 1" }));
  await tab2.put(applyPatch(newNote(), { title: "from tab 2" }));
  assert.equal((await tab1.list()).length, 2);
});
