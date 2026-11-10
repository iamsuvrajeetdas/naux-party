// Party helpers for index.html: the part of each song that plays, share links, and resuming after a reload.
import { DEFAULT_SCENE, SCENES, SONG_LENGTHS } from "./rules.js";

const YOUTUBE_ID = /^[\w-]{11}$/;
const RESUME_HOURS = 12; // a saved party older than this isn't offered again

const sceneOr = (s) => (Object.hasOwn(SCENES, s ?? "") ? s : DEFAULT_SCENE);
const lengthOr = (n, scene) => (SONG_LENGTHS.includes(n) ? n : SCENES[scene].length);

// What the player loads. A song plays from its start (or the drop you marked) for about `length` seconds; an end
// you marked, or one fixed in songs.txt, is kept as it is, so a song can play longer or shorter than that. With a
// known tempo it plays whole 4-bar phrases (at least 8 bars), so it ends where a phrase ends. `preroll` starts it
// that many seconds early, for a transition that runs it silently up to its drop.
export function clipWindow(song, length, marks = {}) {
  const last = song.duration ? song.duration - 2 : song.end;
  if (!length) return { videoId: song.id, startSeconds: 0, endSeconds: last }; // the whole song, start to end
  const start = marks.start ?? song.start;
  const end = marks.end ?? (song.fixed ? song.end : undefined);
  const bpm = marks.bpm ?? song.bpm;
  const want = bpm ? phrase(length, bpm) : length;
  const endSeconds = end !== undefined && end > start + 10 ? Math.min(end, last) : Math.min(last, start + want);
  return { videoId: song.id, startSeconds: Math.max(0, start - (marks.preroll ?? 0)), endSeconds };
}

// The length in whole 4-bar phrases (at least 8 bars of 4 beats) closest to `length` seconds.
const phrase = (length, bpm) => (Math.max(8, Math.round((length * bpm) / 240 / 4) * 4) * 240) / bpm;

export const shareHash = ({ ids, scene, length }) =>
  `#${new URLSearchParams({ set: ids.join("."), m: scene, len: String(length) })}`;

// The set in a shared link, as catalogue songs; null when the link holds none we know.
export function readShare(hash, catalogue) {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const byId = new Map(catalogue.map((s) => [s.id, s]));
  const set = (params.get("set") ?? "").split(".")
    .filter((id) => YOUTUBE_ID.test(id) && byId.has(id))
    .map((id) => ({ ...byId.get(id), standIn: false }));
  if (!set.length) return null;
  const scene = sceneOr(params.get("m"));
  return { set, scene, length: lengthOr(Number(params.get("len") || NaN), scene) }; // no len: the scene's own
}

export const saveParty = ({ set, at, scene, length, boost, languages }, now = Date.now()) => JSON.stringify({
  v: 1, savedAt: now, ids: set.map((s) => s.id), standIns: set.filter((s) => s.standIn).map((s) => s.id),
  at, scene, length, boost, languages,
});

// A saved party to offer for resuming, or null when there is none, it's too old or it doesn't fit the catalogue.
// shortcut: songs removed from the catalogue since the save shift the position; fine for a same-night reload.
export function restoreParty(text, catalogue, now = Date.now()) {
  let saved;
  try {
    saved = JSON.parse(text);
  } catch {
    return null;
  }
  if (saved?.v !== 1 || !(now - saved.savedAt < RESUME_HOURS * 3600e3)) return null;
  const byId = new Map(catalogue.map((s) => [s.id, s]));
  const standIns = new Set(saved.standIns);
  const set = (saved.ids ?? []).filter((id) => byId.has(id)).map((id) => ({ ...byId.get(id), standIn: standIns.has(id) }));
  if (!(Number.isInteger(saved.at) && saved.at >= 0 && saved.at < set.length)) return null;
  const scene = sceneOr(saved.scene);
  return {
    set, at: saved.at, scene, length: lengthOr(saved.length, scene),
    boost: Number(saved.boost) || 0, languages: Array.isArray(saved.languages) ? saved.languages : [],
  };
}
