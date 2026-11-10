// Scenes anyone can make: up to eight moments of their day, each with how its energy should move and the moods
// that fit, guessed from its name. They live in the visitor's browser and travel as a link (#scenes=...), so
// there is no server to run. Also the ways to take a set somewhere else: a YouTube playlist link, "Artist -
// Title" lines for playlist import tools, and a Markdown list.
import { MOODS } from "./rules.js";

export const MAX_SCENES = 8;

// How a scene's energy moves slot by slot; `loop` repeats the values, otherwise the last one holds.
export const FEELS = {
  calm: { label: "Calm", values: [3, 4, 3, 4], loop: true },
  steady: { label: "Steady", values: [5, 6, 5, 6], loop: true },
  building: { label: "Building up", values: [5, 6, 7, 8, 8, 9], loop: false },
  allOut: { label: "All out", values: [8, 9, 10, 9], loop: true },
  windingDown: { label: "Winding down", values: [7, 6, 5, 5, 4, 4, 3], loop: false },
};

// Words in a scene's name, the moods they point to (3 = its core, 2 = fits well, 1 = now and then) and its feel.
const HINTS = [
  [/\b(gym|work ?out|lift|lifting|run|running|jog|sprint|swim|swimming|pool|laps|cardio|cycling|match|game day)\b/, { adrenaline: 3, swagger: 2 }, "allOut"],
  [/\b(drive|driving|commute|road|car|traffic|metro|ride|cab|walk)\b/, { swagger: 3, adrenaline: 2, party: 1 }, "steady"],
  [/\b(focus|work|study|studying|code|coding|read|reading|deep|desk|office|exam|write|writing)\b/, { instrumental: 3, midnight: 1 }, "steady"],
  [/\b(party|club|dance|dancing|pregame|night out|drinks|bar|wedding|sangeet)\b/, { party: 3, adrenaline: 2, swagger: 1 }, "building"],
  [/\b(chill|relax|sunday|lazy|beach|coffee|brunch|tea|balcony|hang|hangout)\b/, { chill: 3, dreamy: 2, romance: 1 }, "calm"],
  [/\b(love|date|romantic|romance|crush|partner)\b/, { romance: 3, heartache: 1, dreamy: 1 }, "calm"],
  [/\b(sad|heartbreak|break ?up|rain|rainy|alone|feels|feelings|miss)\b/, { heartache: 3, midnight: 2, dreamy: 1 }, "windingDown"],
  [/\b(sleep|bed|bedtime|wind ?down|late night|night|midnight)\b/, { dreamy: 3, midnight: 2, chill: 1 }, "windingDown"],
  [/\b(old|throwback|nostalgia|nostalgic|90s|2000s|school|college|retro)\b/, { throwback: 3, romance: 1, party: 1 }, "steady"],
  [/\b(cook|cooking|clean|cleaning|chores|morning|shower|getting ready)\b/, { party: 2, throwback: 2, swagger: 2 }, "building"],
];

// The moods and feel a scene's name suggests: its first two matching hints, the first one setting the feel.
export function guessScene(name) {
  const hits = HINTS.filter(([words]) => words.test(name.toLowerCase()));
  if (!hits.length) return { moods: { swagger: 2, party: 2, romance: 1 }, feel: "steady" };
  const moods = {};
  for (const [, m] of hits.slice(0, 2)) for (const [mood, w] of Object.entries(m)) moods[mood] = Math.max(moods[mood] ?? 0, w);
  return { moods, feel: hits[0][2] };
}

// The feel closest to an energy curve (a SCENES target): falling, rising, or by how high it sits.
export function feelOf(target) {
  const e = Array.from({ length: 8 }, (_, slot) => target(slot));
  const average = e.reduce((a, b) => a + b, 0) / e.length;
  if (e[7] <= e[0] - 2) return "windingDown";
  if (e[7] >= e[0] + 2) return "building";
  return average < 4.5 ? "calm" : average < 7.5 ? "steady" : "allOut";
}

const COLORS = ["#d9653b", "#8a7bf0", "#3fae8c", "#f08a24", "#14b8c4", "#c9a227", "#c9709a", "#3f6fd8"];
const top = (moods) => Object.entries(moods).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([m]) => m);

// A scene in the shape SCENES uses, from what someone made: { name, feel, moods }. A scene of only instrumental
// music plays nothing else.
export function toScene(def, i) {
  const { label, values, loop } = FEELS[def.feel] ?? FEELS.steady;
  return {
    n: i + 1, name: def.name, feel: [label, ...top(def.moods)].join(" · "), minutes: 45, length: 75,
    color: COLORS[i % COLORS.length], moods: def.moods, only: Object.keys(def.moods).join() === "instrumental" || undefined,
    target: (slot) => values[loop ? slot % values.length : Math.min(slot, values.length - 1)],
  };
}

// A link's #part that carries scenes: base64url JSON of [name, feel, "mood:weight ..."] per scene.
export function setupHash(defs) {
  const s = defs.map((d) => [d.name, d.feel, Object.entries(d.moods).map(([m, w]) => `${m}:${w}`).join(" ")]);
  const bytes = new TextEncoder().encode(JSON.stringify({ v: 1, s }));
  return `#scenes=${btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
}

// The scenes in a link, checked like any input from outside: null unless it holds 1 to 8 named scenes, each with
// at least one known mood. Unknown feels become Steady; names are trimmed to 40 characters.
export function readSetup(hash) {
  const m = /^#scenes=([\w-]+)$/.exec(hash);
  if (!m) return null;
  try {
    const bin = atob(m[1].replace(/-/g, "+").replace(/_/g, "/"));
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    if (data?.v !== 1 || !Array.isArray(data.s) || !data.s.length || data.s.length > MAX_SCENES) return null;
    const defs = data.s.map(([name, feel, moods]) => ({
      name: String(name ?? "").trim().slice(0, 40),
      feel: Object.hasOwn(FEELS, feel) ? feel : "steady",
      moods: Object.fromEntries(String(moods ?? "").split(" ").map((p) => p.split(":"))
        .filter(([mood, w]) => MOODS.includes(mood) && ["1", "2", "3"].includes(w)).map(([mood, w]) => [mood, Number(w)])),
    }));
    return defs.every((d) => d.name && Object.keys(d.moods).length) ? defs : null;
  } catch {
    return null; // not base64 or not JSON: not a link we made
  }
}

// A YouTube link that opens up to 50 songs as one playlist, to play or save in YouTube or YouTube Music.
export const youtubeListUrl = (songs) => `https://www.youtube.com/watch_videos?video_ids=${songs.slice(0, 50).map((s) => s.id).join(",")}`;

// "Artist - Title" lines, the form playlist import tools read to build a Spotify (or any other) playlist.
export const songLines = (songs) => songs.map((s) => `${s.artist} - ${s.title}`).join("\n");

// The songs as a Markdown list with their YouTube links.
export const songsMarkdown = (title, songs) =>
  [`# ${title}`, "", ...songs.map((s, i) => `${i + 1}. ${s.title} — ${s.artist} · https://youtu.be/${s.id}`), ""].join("\n");
