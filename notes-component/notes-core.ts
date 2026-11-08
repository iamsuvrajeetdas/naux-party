export type Note = {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: number; // ms since epoch
  updatedAt: number;
};

export type NotePatch = Partial<Pick<Note, "title" | "body" | "pinned">>;

// Swap this to change where notes live (localStorage, Supabase, IndexedDB, your API).
export interface NotesStorage {
  list(): Promise<Note[]>;
  put(note: Note): Promise<void>;
  remove(id: string): Promise<void>;
}

export function newNote(now = Date.now()): Note {
  return { id: crypto.randomUUID(), title: "", body: "", pinned: false, createdAt: now, updatedAt: now };
}

export function applyPatch(note: Note, patch: NotePatch, now = Date.now()): Note {
  return { ...note, ...patch, updatedAt: now };
}

// Pinned first, then most recently edited.
export function sortNotes(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
}

export function searchNotes(notes: Note[], query: string): Note[] {
  const q = query.trim().toLowerCase();
  if (!q) return notes;
  return notes.filter((n) => n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q));
}

export function noteTitle(note: Note): string {
  return note.title.trim() || note.body.trim().split("\n")[0].slice(0, 60) || "Untitled";
}

function isNote(value: unknown): value is Note {
  const n = value as Note;
  return (
    typeof n === "object" && n !== null &&
    typeof n.id === "string" && typeof n.title === "string" && typeof n.body === "string" &&
    typeof n.pinned === "boolean" && typeof n.createdAt === "number" && typeof n.updatedAt === "number"
  );
}

const PREFIX = "notes:v1:";

// One key per note, so two open tabs editing different notes never overwrite each other.
// getStore is lazy so this is safe to create during server rendering.
export function localStorageNotes(getStore: () => Storage = () => localStorage): NotesStorage {
  return {
    async list() {
      const store = getStore();
      const notes: Note[] = [];
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (!key?.startsWith(PREFIX)) continue;
        try {
          const value: unknown = JSON.parse(store.getItem(key) ?? "null");
          if (isNote(value)) notes.push(value);
        } catch {
          // skip one corrupted entry instead of failing the whole list
        }
      }
      return notes;
    },
    async put(note) {
      getStore().setItem(PREFIX + note.id, JSON.stringify(note)); // throws QuotaExceededError when full
    },
    async remove(id) {
      getStore().removeItem(PREFIX + id);
    },
  };
}
