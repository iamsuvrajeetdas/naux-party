// Builds player/catalogue.json from player/songs.txt with the YouTube Data API v3.
// Run from the repo root with Node 24:   node --env-file=.env.local player/build-catalogue.mjs
// The key lives only in .env.local (git-ignored) and is never printed.
//
// For each song without a YouTube id it searches once (100 quota units of the free 10,000 a day) and
// writes the id back into songs.txt, so the next run doesn't pay again. Every id is then checked in
// one call per 50 songs (1 unit): songs that can't be embedded or are blocked in India are left out.
import { readFileSync, writeFileSync } from "node:fs";
import { MOODS } from "./rules.js";

const SONGS = new URL("songs.txt", import.meta.url);
const CATALOGUE = new URL("catalogue.json", import.meta.url);
const API = "https://www.googleapis.com/youtube/v3";
const NOT_ORIGINAL = /lyric|slowed|reverb|sped.?up|nightcore|bass.?boost|\b8d\b|cover|remix|karaoke|status|instrumental|jukebox|mashup/i;
export const DEFAULT_START = 30; // seconds into the video when songs.txt gives no clip
export const DEFAULT_LENGTH = 75; // seconds of each song that play

// songs.txt line: language | energy 1-10 | title | artist | YouTube id | start-end (m:ss) | mood | BPM
// Everything after the artist is optional.
export function parseSongLine(line) {
  const text = line.replace(/#.*/, "").trim(); // # starts a comment
  if (!text) return null;
  const [language = "", energy = "", title = "", artist = "", id = "", clip = "", mood = "", bpm = ""] =
    text.split("|").map((p) => p.trim());
  const level = Number(energy);
  const tempo = bpm ? Number(bpm) : null;
  const badMood = mood && !MOODS.includes(mood.toLowerCase());
  const badTempo = tempo !== null && !(Number.isInteger(tempo) && tempo >= 40 && tempo <= 220);
  if (!language || !title || !artist || !Number.isInteger(level) || level < 1 || level > 10 || badMood || badTempo) {
    return { error: `Bad line (want: language | energy 1-10 | title | artist | id | start-end | ${MOODS.join("/")} | BPM 40-220): ${text}` };
  }
  const [start = null, end = null] = clip ? clip.split("-").map(toSeconds) : [];
  return {
    language: language.toLowerCase(), energy: level, title, artist, id: id || null, start, end,
    mood: mood.toLowerCase() || null, bpm: tempo,
  };
}

const toSeconds = (t) => t.split(":").reduce((total, part) => total * 60 + Number(part), 0);

// "PT3M42S" → 222
export function isoSeconds(iso) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? "");
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : null;
}

// From search results, the first that doesn't look like a lyric video, remix or other re-upload.
export function pickResult(items = []) {
  return (items.find((it) => !NOT_ORIGINAL.test(it.snippet?.title ?? "")) ?? items[0])?.id?.videoId ?? null;
}

export function clipFor(duration, start = null, end = null) {
  const from = start ?? (duration > DEFAULT_START + DEFAULT_LENGTH + 10 ? DEFAULT_START : 0);
  const to = end ?? Math.min(from + DEFAULT_LENGTH, duration - 2);
  return to > from ? { start: from, end: to } : null;
}

export function playableInIndia(video) {
  const r = video?.contentDetails?.regionRestriction;
  const blocked = r?.blocked?.includes("IN") || (r?.allowed && !r.allowed.includes("IN"));
  return video?.status?.embeddable === true && !blocked;
}

// Puts a value into the nth "|" field of a songs.txt line, keeping the rest of the line as written.
export function setField(line, index, value) {
  const parts = line.split("|").map((p) => p.trim());
  while (parts.length <= index) parts.push("");
  parts[index] = value;
  return parts.join(" | ").replace(/(\s\|\s)+$/, "");
}

export async function api(path, params, key) {
  const res = await fetch(`${API}/${path}?${new URLSearchParams({ ...params, key })}`);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Only the status and YouTube's reason code, never the URL: it contains the key.
    throw new Error(`YouTube API ${path} failed: ${res.status} ${body.error?.errors?.[0]?.reason ?? ""}`.trim());
  }
  return body;
}

async function main() {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("No YOUTUBE_API_KEY. Put it in .env.local, then run: node --env-file=.env.local player/build-catalogue.mjs");

  const rows = readFileSync(SONGS, "utf8").split("\n");
  const songs = rows.map((row, i) => ({ ...parseSongLine(row), row: i })).filter((s) => s.title || s.error);
  const bad = songs.filter((s) => s.error);
  if (bad.length) throw new Error(bad.map((s) => s.error).join("\n"));

  try {
    for (const song of songs.filter((s) => !s.id)) {
      const found = await api("search", {
        part: "snippet", type: "video", videoCategoryId: "10", regionCode: "IN", maxResults: "5", videoEmbeddable: "true",
        q: `${song.title} ${song.artist} official`,
      }, key);
      song.id = pickResult(found.items);
      if (song.id) rows[song.row] = setField(rows[song.row], 4, song.id);
    }
  } finally {
    writeFileSync(SONGS, rows.join("\n")); // keep ids already found, even if the quota ran out mid-way
  }

  const videos = new Map();
  const ids = songs.filter((s) => s.id).map((s) => s.id);
  for (let i = 0; i < ids.length; i += 50) {
    const page = await api("videos", { part: "contentDetails,status", id: ids.slice(i, i + 50).join(",") }, key);
    for (const v of page.items ?? []) videos.set(v.id, v);
  }

  const catalogue = [];
  const left = [];
  for (const s of songs) {
    const video = s.id && videos.get(s.id);
    const clip = playableInIndia(video) && clipFor(isoSeconds(video.contentDetails.duration), s.start, s.end);
    if (clip) {
      catalogue.push({ id: s.id, title: s.title, artist: s.artist, language: s.language, energy: s.energy, mood: s.mood, bpm: s.bpm, ...clip });
    } else {
      left.push(s.title);
    }
  }
  writeFileSync(CATALOGUE, JSON.stringify(catalogue, null, 1) + "\n");
  console.log(`catalogue.json: ${catalogue.length} songs.`);
  if (left.length) console.log(`Left out (not found, not embeddable, or blocked in India): ${left.join(", ")}`);
}

if (import.meta.main) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
