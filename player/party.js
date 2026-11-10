// Party helpers for index.html: the part of each song that plays, share links, and resuming after a reload.
import { DEFAULT_SCENE, SCENES, SONG_LENGTHS } from "./rules.js";

const YOUTUBE_ID = /^[\w-]{11}$/;
const RESUME_HOURS = 12; // a saved party older than this isn't offered again

const sceneOr = (s) => (Object.hasOwn(SCENES, s ?? "") ? s : DEFAULT_SCENE);
const lengthOr = (n, scene) => (SONG_LENGTHS.includes(n) ? n : SCENES[scene].length);

// What the player loads: the song's clip start, for at most `length` seconds.
export const clipWindow = (song, length) =>
  ({ videoId: song.id, startSeconds: song.start, endSeconds: Math.min(song.end, song.start + length) });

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
  return { set, scene, length: lengthOr(Number(params.get("len")), scene) };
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
