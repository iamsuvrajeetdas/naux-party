"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { applyPatch, newNote, type Note, type NotePatch, type NotesStorage } from "./notes-core";

export type SaveState = "idle" | "saving" | "saved" | "error";

export function useNotes(storage: NotesStorage, delayMs = 500) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const notesRef = useRef<Note[]>([]);
  const pending = useRef(new Map<string, Note>()); // unsaved edits, latest per note
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const commit = (next: Note[]) => {
    notesRef.current = next;
    setNotes(next);
  };

  useEffect(() => {
    let live = true;
    storage.list().then(
      (list) => {
        if (!live) return;
        commit(list);
        setLoaded(true);
      },
      () => {
        if (!live) return;
        setSaveState("error");
        setLoaded(true);
      },
    );
    return () => {
      live = false;
    };
  }, [storage]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const batch = [...pending.current.values()];
    if (batch.length === 0) return;
    pending.current.clear();
    setSaveState("saving");
    try {
      await Promise.all(batch.map((n) => storage.put(n)));
      setSaveState("saved");
    } catch {
      // keep failed edits queued (unless newer ones arrived) so the next edit retries them
      for (const n of batch) if (!pending.current.has(n.id)) pending.current.set(n.id, n);
      setSaveState("error");
    }
  }, [storage]);

  const queue = useCallback(
    (note: Note) => {
      pending.current.set(note.id, note);
      setSaveState("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, delayMs);
    },
    [flush, delayMs],
  );

  // Save straight away when the tab is hidden or closed, and on unmount.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    const onPageHide = () => void flush();
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("pagehide", onPageHide);
      void flush();
    };
  }, [flush]);

  const create = useCallback(() => {
    const note = newNote();
    commit([note, ...notesRef.current]);
    queue(note);
    return note.id;
  }, [queue]);

  const update = useCallback(
    (id: string, patch: NotePatch) => {
      const current = notesRef.current.find((n) => n.id === id);
      if (!current) return;
      const next = applyPatch(current, patch);
      commit(notesRef.current.map((n) => (n.id === id ? next : n)));
      queue(next);
    },
    [queue],
  );

  const remove = useCallback(
    async (id: string) => {
      pending.current.delete(id);
      commit(notesRef.current.filter((n) => n.id !== id));
      try {
        await storage.remove(id);
      } catch {
        setSaveState("error");
      }
    },
    [storage],
  );

  return { notes, loaded, saveState, create, update, remove, flush };
}
