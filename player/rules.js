// Moments of the night, as a target energy (1-10) for each slot of the set, plus shared constants.
// Used by planner.js and index.html.

const RAMP_SLOTS = 20; // Doors open and Cool down move between their ends over this many songs

const ramp = (from, to) => (slot) =>
  slot >= RAMP_SLOTS ? to : Math.round(from + ((to - from) * slot) / RAMP_SLOTS);

const cycle = (values) => (slot) => values[slot % values.length];

export const MOMENTS = {
  doorsOpen: { label: "Doors open", hint: "guests trickling in, ease into it", target: ramp(3, 6) },
  fullSwing: { label: "Full swing", hint: "the floor is busy, keep it up", target: cycle([7, 8, 9, 8]) },
  coolDown: { label: "Cool down", hint: "last stretch, bring it down", target: ramp(7, 3) },
  nonStop: { label: "Non-stop", hint: "peak after peak", target: cycle([8, 9, 10, 9]) },
};

export const LANGUAGES = { punjabi: "Punjabi", hindi: "Hindi", haryanvi: "Haryanvi", english: "English" };

export const FADE_SECONDS = 1.5; // the playing song fades out over its last seconds before the next one starts
