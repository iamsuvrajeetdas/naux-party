// The one-line note a set summary shows to explain how the set was built.
// Plain TypeScript, no React. Written from scratch; see SET_NOTE.md.

export type Song = { id: string; energy: number; language?: string }; // energy on a 1-10 scale

export type SetPlan = {
  songIds: string[];
  closeMatches: Set<string>; // songs added to pad a short set
  note: string | null; // null: nothing worth explaining
};

export const MIN_SET = 10;
export const NAME_MAX = 60;

/** Explains why a short set has extra songs; null when nothing was added. `from`: where they came from. */
export function paddedNote(found: number, label: string, added: number, from: string[] = []): string | null {
  if (added === 0) return null;
  const songs = found === 1 ? "song" : "songs";
  const source = from.length ? ` from ${from.join(" and ")}` : "";
  const extra = added === 1 ? `1 close match${source} was` : `${added} close matches${source} were`;
  return `Only ${found} ${label} ${songs} matched, so ${extra} added.`;
}

/** Pads a set shorter than `min` with the pool songs nearest its average energy. */
export function padSet(matched: Song[], pool: Song[], label: string, min = MIN_SET): SetPlan {
  const have = new Set(matched.map((s) => s.id));
  const avg = matched.length ? matched.reduce((t, s) => t + s.energy, 0) / matched.length : 5;
  const extra =
    matched.length >= min
      ? []
      : pool
          .filter((s) => !have.has(s.id))
          .sort((a, b) => Math.abs(a.energy - avg) - Math.abs(b.energy - avg))
          .slice(0, min - matched.length);
  // Name the source only when every added song is from a language the matched songs don't cover.
  const chosen = new Set(matched.map((s) => s.language));
  const from = [...new Set(extra.map((s) => s.language))];
  const named = from.every((l) => l && !chosen.has(l)) ? (from as string[]) : [];
  return {
    songIds: [...matched, ...extra].map((s) => s.id),
    closeMatches: new Set(extra.map((s) => s.id)),
    note: paddedNote(matched.length, label, extra.length, named),
  };
}

/** Note for a set opened from a shared link such as `/?set=Diwali%20night`. */
export function linkNote(search: string): string | null {
  const name = new URLSearchParams(search).get("set")?.trim();
  return name ? `${name.slice(0, NAME_MAX)} is ready to play.` : null;
}

/** Reads a value another page left for this one and deletes it, so it is used once. */
export function takeOnce<T>(storage: Pick<Storage, "getItem" | "removeItem">, key: string): T | null {
  try {
    const raw = storage.getItem(key);
    storage.removeItem(key); // remove before parsing so a bad value can't come back
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null; // storage blocked or bad JSON: act as if nothing was left
  }
}
