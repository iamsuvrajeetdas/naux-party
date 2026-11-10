// Tags the songs in player/songs.txt: play each one, mark where its best part starts and ends, set its
// energy and mood, and tap its tempo. Saves straight into songs.txt and catalogue.json.
// Run from the repo root with Node 24:   node player/tagger.mjs   then open http://localhost:8792
// It only listens on this Mac and is never deployed (player/.vercelignore leaves it out).
import { readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { parseSongLine, setField } from "./build-catalogue.mjs";
import { MOODS } from "./rules.js";

const SONGS = new URL("songs.txt", import.meta.url);
const CATALOGUE = new URL("catalogue.json", import.meta.url);
const PORT = 8792;
const ORIGINS = [`http://localhost:${PORT}`, `http://127.0.0.1:${PORT}`];
const PAGES = { "/": ["tag.html", "text/html; charset=utf-8"], "/rules.js": ["rules.js", "text/javascript"] };

export function mmss(seconds) {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// Writes tags into a songs.txt line: energy (field 1), best part (5), mood (6) and BPM (7). Throws on bad values.
export function tagLine(line, { energy, mood, bpm, start, end }) {
  if (!Number.isInteger(energy) || energy < 1 || energy > 10) throw new Error("Energy must be 1-10.");
  if (mood && !MOODS.includes(mood)) throw new Error(`Mood must be one of: ${MOODS.join(", ")}.`);
  if (bpm && !(Number.isInteger(bpm) && bpm >= 40 && bpm <= 220)) throw new Error("BPM must be 40-220.");
  if (!(start >= 0 && end - start >= 5)) throw new Error("The best part must last at least 5 seconds.");
  return [[1, String(energy)], [5, `${mmss(start)}-${mmss(end)}`], [6, mood || ""], [7, bpm ? String(bpm) : ""]]
    .reduce((out, [field, value]) => setField(out, field, value), line);
}

// Songs that are in the catalogue, with the clip the player uses now.
function songList() {
  const byId = new Map(JSON.parse(readFileSync(CATALOGUE, "utf8")).map((s) => [s.id, s]));
  return readFileSync(SONGS, "utf8").split("\n")
    .map((line, row) => ({ ...parseSongLine(line), row }))
    .filter((s) => s.id && byId.has(s.id))
    .map((s) => ({ ...s, start: byId.get(s.id).start, end: byId.get(s.id).end }));
}

function saveTags(row, tags) {
  const rows = readFileSync(SONGS, "utf8").split("\n");
  const song = parseSongLine(rows[row] ?? "");
  if (!song?.id) throw new Error("There's no song on that line of songs.txt.");
  const catalogue = JSON.parse(readFileSync(CATALOGUE, "utf8"));
  const entry = catalogue.find((s) => s.id === song.id);
  if (!entry) throw new Error("That song isn't in catalogue.json yet: run build-catalogue.mjs first.");
  rows[row] = tagLine(rows[row], tags); // throws before anything is written if a value is bad
  Object.assign(entry, {
    energy: tags.energy, mood: tags.mood || null, bpm: tags.bpm || null, start: Math.round(tags.start), end: Math.round(tags.end),
  });
  writeFileSync(SONGS, rows.join("\n"));
  writeFileSync(CATALOGUE, JSON.stringify(catalogue, null, 1) + "\n");
  return rows[row];
}

function serve() {
  createServer((req, res) => {
    const json = (status, value) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(value));
    };
    // Only the tagger page itself may use this server, not some other site open in the browser.
    if (req.headers.origin && !ORIGINS.includes(req.headers.origin)) return json(403, { error: "Not from the tagger page." });
    const page = PAGES[req.url];
    if (req.method === "GET" && page) {
      res.writeHead(200, { "Content-Type": page[1] });
      return res.end(readFileSync(new URL(page[0], import.meta.url)));
    }
    if (req.method === "GET" && req.url === "/songs") return json(200, songList());
    const tag = /^\/songs\/(\d+)$/.exec(req.url);
    if (req.method === "POST" && tag && req.headers["content-type"] === "application/json") {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
        if (body.length > 10_000) req.destroy();
      });
      req.on("end", () => {
        try {
          json(200, { line: saveTags(Number(tag[1]), JSON.parse(body)) });
        } catch (e) {
          json(400, { error: e.message });
        }
      });
      return;
    }
    json(404, { error: "Not found." });
  }).listen(PORT, "127.0.0.1", () => console.log(`Tagger running: ${ORIGINS[0]}  (Ctrl-C to stop)`));
}

if (import.meta.main) serve();
