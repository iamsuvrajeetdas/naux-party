// What the DJ learns from you, kept in this browser. Each Keep or Skip on a new find, each of your songs you skip
// early, each song you let play out, each drop or end you mark and each tempo you tap is an event; learn()
// turns the events into preferences that planner.js adds to every song's score, per scene. Export them from the
// player and apply-taste.mjs writes them into the song files.

// How far each event moves the song, its lead artist and its mood in that scene: below 0 = play it more,
// above 0 = play it less.
const WEIGHTS = {
  keep: { song: -1, artist: -0.5, mood: -0.3 }, // Keep on a new find: it joins your library
  skip: { song: 0, artist: 0.6, mood: 0.4 }, // Skip on a new find: it never comes back
  pass: { song: 0.8, artist: 0.2, mood: 0.2 }, // skipped one of your songs before half of it played
  done: { song: -0.15, artist: 0, mood: -0.05 }, // let a song play to its end
  whole: { song: -0.5, artist: -0.1, mood: -0.1 }, // asked to hear the whole song
  fit: { song: -0.2, artist: -0.05, mood: -0.1 }, // said a scene's songs sound right
};
const MOST = 3; // a song's total stays within these, so one bad night can't bury it for good
const LEAST = -1.5;

export const leadArtist = (artist) => artist.split(/,|&|\bft\.?\s|\bfeat\.?\s/i)[0].trim().toLowerCase();

export function learn(events = []) {
  const prefs = {
    kept: new Set(), blocked: new Set(), cues: new Map(), ends: new Map(), bpms: new Map(),
    song: new Map(), artist: new Map(), mood: new Map(), names: new Map(),
  };
  const add = (map, key, by) => by && map.set(key, (map.get(key) ?? 0) + by);
  for (const e of events) {
    if (e.t === "cue" || e.t === "end") {
      (e.t === "cue" ? prefs.cues : prefs.ends).set(e.id, e.sec); // where the song should start, or stop
      continue;
    }
    if (e.t === "bpm") {
      prefs.bpms.set(e.id, e.bpm); // its tempo, tapped
      continue;
    }
    const w = WEIGHTS[e.t];
    if (!w) continue;
    if (e.t === "keep") {
      prefs.kept.add(e.id);
      prefs.blocked.delete(e.id);
    }
    if (e.t === "skip") {
      prefs.blocked.add(e.id);
      prefs.kept.delete(e.id);
    }
    add(prefs.song, e.id, w.song);
    if (e.artist) {
      const lead = leadArtist(e.artist);
      prefs.names.set(lead, e.artist.split(/,|&/)[0].trim());
      add(prefs.artist, lead, w.artist);
    }
    if (e.scene && e.mood) add(prefs.mood, `${e.scene}|${e.mood}`, w.mood);
  }
  return prefs;
}

// What you've taught it about this song in this scene, added to its score: below 0 when you like it.
export function prefCost(prefs, scene, song) {
  if (!prefs) return 0;
  const total = (prefs.song.get(song.id) ?? 0) + (prefs.artist.get(leadArtist(song.artist)) ?? 0) + (prefs.mood.get(`${scene}|${song.mood}`) ?? 0);
  return Math.min(MOST, Math.max(LEAST, total));
}

const list = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0]);

// What it has learned for a scene, as one line for the page; null until there is something.
export function learnedNote(prefs, scene) {
  const moods = [...prefs.mood].filter(([k]) => k.startsWith(`${scene}|`)).map(([k, v]) => [k.split("|")[1], v]);
  const artists = [...prefs.artist].map(([k, v]) => [prefs.names.get(k) ?? k, v]);
  const top = (keep, order) => [...moods, ...artists].filter(([, v]) => keep(v)).sort((a, b) => order * (a[1] - b[1])).slice(0, 3).map(([n]) => n);
  const likes = top((v) => v <= -0.3, 1);
  const dislikes = top((v) => v >= 0.4, -1);
  if (!likes.length && !dislikes.length) return null;
  const line = [likes.length && `leaning into ${list(likes)}`, dislikes.length && `easing off ${list(dislikes)}`].filter(Boolean).join("; ");
  return `${line[0].toUpperCase()}${line.slice(1)}.`;
}
