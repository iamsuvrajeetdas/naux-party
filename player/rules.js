// Your scenes, the moods behind them, and shared constants. Used by planner.js, party.js and the pages.

// Target energy per slot of a set: a ramp from one level to another over `over` songs, then holding there.
const ramp = (from, to, over) => (slot) => (slot >= over ? to : Math.round(from + ((to - from) * slot) / over));
const cycle = (values) => (slot) => values[slot % values.length];

// The scenes of your day, numbered in the order a day runs. Each has the feeling behind it, the moods of your
// taste graph that fit it (3 = its core, 2 = fits well, 1 = now and then), an energy curve, how long it usually
// lasts, how long each song plays, and a color for when no song artwork is showing yet.
export const SCENES = {
  silkBoard: {
    n: 1, name: "Silk Board", feel: "Heading out to work", minutes: 30, length: 75, color: "#e8553d",
    moods: { adrenaline: 3, swagger: 3, party: 1 }, target: cycle([8, 9, 8, 9]),
  },
  headsDown: {
    n: 2, name: "Heads Down", feel: "Sitting for work", minutes: 60, length: 75, color: "#8a7bf0",
    moods: { swagger: 3, midnight: 2, adrenaline: 1 }, target: cycle([6, 7, 6, 7]),
  },
  deepWork: { // your "instrumental saturday morning" playlist; `only`: nothing outside its moods, so no vocals
    n: 3, name: "Deep Work", feel: "On your own, no vocals", minutes: 90, length: 0, color: "#3fae8c",
    moods: { instrumental: 3 }, only: true, pomodoro: true, target: cycle([6, 6, 7, 6]), // whole tracks, with a focus timer
  },
  walkout: {
    n: 4, name: "Walkout", feel: "The ten minutes before a client call", minutes: 10, length: 45, color: "#f08a24",
    moods: { swagger: 3, adrenaline: 3 }, target: ramp(7, 9, 6),
  },
  laps: {
    n: 5, name: "Laps", feel: "In the pool", minutes: 40, length: 75, color: "#14b8c4",
    moods: { adrenaline: 3, swagger: 2, party: 1 }, target: cycle([9, 10, 9, 10]),
  },
  loggedOff: {
    n: 6, name: "Logged Off", feel: "Work's done", minutes: 30, length: 75, color: "#e6b800",
    moods: { adrenaline: 3, party: 2, swagger: 2 }, target: ramp(7, 9, 6),
  },
  bangerChill: { // your "banger chill" playlist
    n: 7, name: "Banger Chill", feel: "Off work, drinks, singing along", minutes: 60, length: 75, color: "#c9709a",
    moods: { chill: 3, romance: 2, throwback: 2, heartache: 1 }, target: cycle([6, 5, 6, 7]),
  },
  fullOn: {
    n: 8, name: "Full On", feel: "Going all out", minutes: 60, length: 45, color: "#e0408a",
    moods: { party: 3, adrenaline: 3, swagger: 2 }, target: cycle([8, 9, 10, 9]),
  },
  firstRound: {
    n: 9, name: "First Round", feel: "Drinks, the beat stays up", minutes: 60, length: 75, color: "#d99a2b",
    moods: { party: 3, swagger: 2, romance: 1, throwback: 1 }, target: cycle([7, 8, 9, 8]),
  },
  lastCall: {
    n: 10, name: "Last Call", feel: "Late drinks, in your feelings", minutes: 45, length: 75, color: "#3f6fd8",
    moods: { heartache: 3, romance: 2, midnight: 2, dreamy: 1, throwback: 1 }, target: ramp(6, 4, 8),
  },
};
export const DEFAULT_SCENE = "silkBoard";

export const LANGUAGES = {
  punjabi: "Punjabi", hindi: "Hindi", haryanvi: "Haryanvi", english: "English", assamese: "Assamese", instrumental: "Instrumental",
};

// The eight mood cores of your taste graph (taste/graph.mjs), from calm to wild, then one for each playlist you
// added for a scene: instrumental (Deep Work) and chill (Banger Chill).
export const MOODS = ["dreamy", "heartache", "romance", "midnight", "throwback", "swagger", "party", "adrenaline", "instrumental", "chill"];

// How easily one mood leads into the next, from your own playlist: the branches (artists shared by songs of the
// two moods) that taste/graph.mjs counted on 10 Nov 2026. 0 = a strong bridge (50+ branches), 1 = some (20-49).
// Any pair not listed has few or none and costs 2. Re-derive it when a new playlist export changes the graph.
export const MOOD_FLOW = {
  "romance|swagger": 0, "heartache|romance": 0, "party|swagger": 0, "heartache|swagger": 0,
  "midnight|swagger": 0, "party|romance": 0, "adrenaline|swagger": 0,
  "midnight|romance": 1, "dreamy|heartache": 1, "adrenaline|midnight": 1, "heartache|throwback": 1,
  "dreamy|romance": 1, "romance|throwback": 1, "heartache|party": 1, "midnight|party": 1,
  // Set by hand: Banger Chill shares KK, Mithoon, Arijit Singh and Pritam with your romance and heartache songs.
  "chill|romance": 0, "chill|heartache": 0, "chill|throwback": 1, "chill|midnight": 1, "chill|dreamy": 1,
};

export const SONG_LENGTHS = [25, 45, 75, 0]; // seconds of each song that play; 0 = the whole song
export const STALL_SECONDS = 30; // longer than a typical ad, so only a song that is really stuck gets skipped
export const NO_START_SECONDS = 6; // a song that hasn't started this long after its turn came is blocked: skip it
export const POMODORO = { focus: 25 * 60, rest: 5 * 60 }; // Deep Work's focus timer, in seconds

// How the DJ moves from one song to the next, in beats of the next song's tempo (fx.js has the shape; planner.js
// transitionFor picks the kind from the change in energy). strip: the playing song fades out over these beats.
// build: beats of drums and riser while the next song already runs silently just before its drop. breath: silence
// before the drop. from: the next song's volume as it starts (0 = silent until its drop). bloom: beats it takes
// to reach full volume after that. With 25-second songs the strip and build are halved.
export const TRANSITIONS = {
  drop: { strip: 8, build: 4, breath: 0.5, from: 0, bloom: 0.5 }, // energy goes up: strip, build, breath, drop
  blend: { strip: 4, build: 1, breath: 0, from: 0, bloom: 0.5 }, // about the same: a swap on the beat after a fill
  ease: { strip: 8, build: 0, breath: 0, from: 15, bloom: 8 }, // energy comes down: a long fall, a slow bloom
  cut: { strip: 1, build: 1, breath: 0, from: 0, bloom: 0.5 }, // moving fast: one beat out, a fill, in
};

// A song's tempo: its BPM in songs.txt, one you tapped in the player, or else a guess from its energy.
export const tempoOf = (song, tapped) => song.bpm ?? tapped ?? 72 + 6 * song.energy;

// New finds in a set: at least this many of your own songs between two finds (0 = none).
export const FIND_GAPS = { off: 0, some: 6, more: 3 };
export const MAX_BOOST = 3; // "More energy" and "Bring it down" move the energy curve by up to this much
