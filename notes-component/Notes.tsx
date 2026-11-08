"use client";

import { useMemo, useState } from "react";
import { localStorageNotes, noteTitle, searchNotes, sortNotes, type NotesStorage } from "./notes-core";
import { useNotes, type SaveState } from "./useNotes";

const STATUS: Record<SaveState, string> = {
  idle: "",
  saving: "Saving…",
  saved: "Saved",
  error: "Couldn't save. Your text is still here; keep typing to retry.",
};

export function Notes({ storage }: { storage?: NotesStorage }) {
  const [store] = useState(() => storage ?? localStorageNotes());
  const { notes, loaded, saveState, create, update, remove } = useNotes(store);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const visible = useMemo(() => sortNotes(searchNotes(notes, query)), [notes, query]);
  const selected = notes.find((n) => n.id === selectedId) ?? null;

  if (!loaded) return <p className="p-4 text-sm text-neutral-500">Loading notes…</p>;

  return (
    <div className="grid min-h-[28rem] grid-cols-1 overflow-hidden rounded-lg border border-neutral-200 md:grid-cols-[16rem_1fr] dark:border-neutral-800">
      <aside className="flex flex-col border-b border-neutral-200 md:border-r md:border-b-0 dark:border-neutral-800">
        <div className="flex gap-2 p-2">
          <input
            type="search"
            aria-label="Search notes"
            placeholder="Search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-700"
          />
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSelectedId(create());
            }}
            className="rounded bg-neutral-900 px-3 py-1 text-sm text-white dark:bg-white dark:text-neutral-900"
          >
            New
          </button>
        </div>
        <ul aria-label="Notes" className="max-h-64 flex-1 overflow-y-auto md:max-h-none">
          {visible.map((n) => (
            <li key={n.id}>
              <button
                type="button"
                aria-current={n.id === selectedId}
                onClick={() => setSelectedId(n.id)}
                className={`block w-full truncate px-3 py-2 text-left text-sm ${n.id === selectedId ? "bg-neutral-100 dark:bg-neutral-800" : ""}`}
              >
                {n.pinned && <span aria-label="Pinned">📌 </span>}
                {noteTitle(n)}
              </button>
            </li>
          ))}
          {visible.length === 0 && (
            <li className="px-3 py-2 text-sm text-neutral-500">{query ? "No matches" : "No notes yet"}</li>
          )}
        </ul>
      </aside>

      <section className="flex flex-col p-3">
        {selected ? (
          <>
            <div className="flex items-center gap-3">
              <input
                aria-label="Title"
                placeholder="Title"
                value={selected.title}
                onChange={(e) => update(selected.id, { title: e.target.value })}
                className="min-w-0 flex-1 bg-transparent text-lg font-semibold outline-none"
              />
              <button
                type="button"
                aria-pressed={selected.pinned}
                onClick={() => update(selected.id, { pinned: !selected.pinned })}
                className="text-sm"
              >
                {selected.pinned ? "Unpin" : "Pin"}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!confirm("Delete this note?")) return;
                  void remove(selected.id);
                  setSelectedId(null);
                }}
                className="text-sm text-red-600"
              >
                Delete
              </button>
            </div>
            <textarea
              aria-label="Note"
              placeholder="Start writing…"
              value={selected.body}
              onChange={(e) => update(selected.id, { body: e.target.value })}
              className="mt-2 min-h-60 flex-1 resize-none bg-transparent outline-none"
            />
          </>
        ) : (
          <p className="m-auto text-sm text-neutral-500">Select a note or create a new one</p>
        )}
        <p role="status" aria-live="polite" className="mt-2 h-4 text-xs text-neutral-500">
          {STATUS[saveState]}
        </p>
      </section>
    </div>
  );
}
