// Puts what the player learned into the song files, so it reaches every device after the next build: kept finds
// move from finds.txt to songs.txt, skipped finds are commented out in finds.txt, and each drop and end you marked
// becomes that song's clip in the file (start, or start-end), and each tempo you tapped its BPM. Export your taste from the player (the board's Export button), then with Node 24:
//   node player/apply-taste.mjs ~/Downloads/party-room-taste.json
//   node --env-file=.env.local player/build-catalogue.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { DEFAULT_START, parseSongLine, setField } from "./build-catalogue.mjs";
import { learn } from "./taste.js";

const SONGS = new URL("songs.txt", import.meta.url);
const FINDS = new URL("finds.txt", import.meta.url);
const idOf = (line) => line.replace(/#.*/, "").split("|")[4]?.trim() || null;
const mmss = (seconds) => {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export function applyTaste(songsText, findsText, events, starts = {}) {
  const { kept, blocked, cues, ends, bpms } = learn(events);
  let cued = 0;
  // `starts` holds each song's start in the catalogue, for an end marked on a song whose start you didn't mark.
  const cue = (line) => {
    const id = idOf(line);
    if (!id || (!cues.has(id) && !ends.has(id) && !bpms.has(id))) return line;
    cued++;
    const song = parseSongLine(line);
    let out = line;
    if (cues.has(id) || ends.has(id)) {
      const start = cues.get(id) ?? song.start ?? starts[id] ?? DEFAULT_START;
      const end = ends.get(id) ?? song.end;
      out = setField(out, 5, end > start + 10 ? `${mmss(start)}-${mmss(end)}` : mmss(start));
    }
    return bpms.has(id) ? setField(out, 7, String(Math.round(bpms.get(id)))) : out;
  };
  const songs = songsText.split("\n").map(cue);
  const finds = [];
  const moved = [];
  let skipped = 0;
  for (const line of findsText.split("\n")) {
    const id = idOf(line);
    if (id && kept.has(id)) moved.push(cue(line));
    else if (id && blocked.has(id)) {
      finds.push(`# skipped: ${line}`);
      skipped++;
    } else finds.push(cue(line));
  }
  if (moved.length) {
    while (songs.at(-1) === "") songs.pop();
    songs.push("", "# Kept from new finds (Keep in the player)", ...moved, "");
  }
  return { songs: songs.join("\n"), finds: finds.join("\n"), kept: moved.length, skipped, cued };
}

if (import.meta.main) {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: node player/apply-taste.mjs <the taste file exported from the player>");
    process.exit(1);
  }
  const { events } = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(events)) throw new Error("That file has no events list. Export it again from the player.");
  const catalogue = JSON.parse(readFileSync(new URL("catalogue.json", import.meta.url), "utf8"));
  const starts = Object.fromEntries(catalogue.map((s) => [s.id, s.start]));
  const out = applyTaste(readFileSync(SONGS, "utf8"), readFileSync(FINDS, "utf8"), events, starts);
  writeFileSync(SONGS, out.songs);
  writeFileSync(FINDS, out.finds);
  console.log(`${out.kept} kept finds moved to songs.txt, ${out.skipped} skipped finds taken out, ${out.cued} clips marked. Now rebuild the catalogue.`);
}
