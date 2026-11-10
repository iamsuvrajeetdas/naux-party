// Your scenes, the moods behind them, and shared constants. Used by planner.js, party.js and the pages.

// Target energy per slot of a set: a ramp from one level to another over `over` songs, then holding there.
const ramp = (from, to, over) => (slot) => (slot >= over ? to : Math.round(from + ((to - from) * slot) / over));
const cycle = (values) => (slot) => values[slot % values.length];

// The scenes of your day, numbered in the order a day runs. Each has the feeling behind it, the moods of your
// taste graph that fit it (3 = its core, 2 = fits well, 1 = now and then), an energy curve, how long it usually
// lasts, how long each song plays, and a color for when no song artwork is showing yet.
export const SCENES = {
  officeNikal: {
    n: 1, name: "Office Nikal", feel: "Heading out to work", minutes: 30, length: 75, color: "#e8553d",
    moods: { adrenaline: 3, swagger: 3, party: 1 }, target: cycle([8, 9, 8, 9]),
  },
  kaamChalu: {
    n: 2, name: "Kaam Chalu", feel: "Sitting for work", minutes: 60, length: 75, color: "#8a7bf0",
    moods: { swagger: 3, midnight: 2, adrenaline: 1 }, target: cycle([6, 7, 6, 7]),
  },
  callSePehle: {
    n: 3, name: "Call Se Pehle", feel: "The ten minutes before a client call", minutes: 10, length: 45, color: "#f08a24",
    moods: { swagger: 3, adrenaline: 3 }, target: ramp(7, 9, 6),
  },
  paaniMeinAag: {
    n: 4, name: "Paani Mein Aag", feel: "In the pool", minutes: 40, length: 75, color: "#14b8c4",
    moods: { adrenaline: 3, swagger: 2, party: 1 }, target: cycle([9, 10, 9, 10]),
  },
  kaamKhatam: {
    n: 5, name: "Kaam Khatam", feel: "Work's done", minutes: 30, length: 75, color: "#e6b800",
    moods: { adrenaline: 3, party: 2, swagger: 2 }, target: ramp(7, 9, 6),
  },
  fullOn: {
    n: 6, name: "Full On", feel: "Going all out", minutes: 60, length: 45, color: "#e0408a",
    moods: { party: 3, adrenaline: 3, swagger: 2 }, target: cycle([8, 9, 10, 9]),
  },
  glassUp: {
    n: 7, name: "Glass Up", feel: "Drinks, beat up", minutes: 60, length: 75, color: "#d99a2b",
    moods: { party: 3, swagger: 2, romance: 1, throwback: 1 }, target: cycle([7, 8, 9, 8]),
  },
  dilPeMatLe: {
    n: 8, name: "Dil Pe Mat Le", feel: "Late drinks, in your feelings", minutes: 45, length: 75, color: "#3f6fd8",
    moods: { heartache: 3, romance: 2, midnight: 2, dreamy: 1, throwback: 1 }, target: ramp(6, 4, 8),
  },
};
export const DEFAULT_SCENE = "officeNikal";

export const LANGUAGES = { punjabi: "Punjabi", hindi: "Hindi", haryanvi: "Haryanvi", english: "English", assamese: "Assamese" };

// The eight mood cores of your taste graph (taste/graph.mjs), from calm to wild.
export const MOODS = ["dreamy", "heartache", "romance", "midnight", "throwback", "swagger", "party", "adrenaline"];

// How easily one mood leads into the next, from your own playlist: the branches (artists shared by songs of the
// two moods) that taste/graph.mjs counted on 10 Nov 2026. 0 = a strong bridge (50+ branches), 1 = some (20-49).
// Any pair not listed has few or none and costs 2. Re-derive it when a new playlist export changes the graph.
export const MOOD_FLOW = {
  "romance|swagger": 0, "heartache|romance": 0, "party|swagger": 0, "heartache|swagger": 0,
  "midnight|swagger": 0, "party|romance": 0, "adrenaline|swagger": 0,
  "midnight|romance": 1, "dreamy|heartache": 1, "adrenaline|midnight": 1, "heartache|throwback": 1,
  "dreamy|romance": 1, "romance|throwback": 1, "heartache|party": 1, "midnight|party": 1,
};

export const SONG_LENGTHS = [25, 45, 75]; // seconds of each song that play; the page offers these
export const FADE_SECONDS = 2; // the playing song fades out over its last seconds
export const STALL_SECONDS = 30; // longer than a typical ad, so only a song that is really stuck gets skipped
export const MAX_BOOST = 3; // "More energy" and "Bring it down" move the energy curve by up to this much
