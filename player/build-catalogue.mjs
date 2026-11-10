// Builds player/catalogue.json from player/songs.txt with the YouTube Data API v3.
// Run from the repo root with Node 24:   node --env-file=.env.local player/build-catalogue.mjs
// The key lives only in .env.local (git-ignored) and is never printed.
//
// Reads songs.txt (your songs) and finds.txt (new finds the player mixes in, marked "find" in the catalogue).
// For each song without a YouTube id it searches once (100 quota units of the free 10,000 a day) and
// writes the id back into its file, so the next run doesn't pay again. Every id is then checked in
// one call per 50 songs (1 unit): songs that can't be embedded or are blocked in India are left out.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { MOODS } from "./rules.js";

const SONGS = new URL("songs.txt", import.meta.url);
const FINDS = new URL("finds.txt", import.meta.url);
const CATALOGUE = new URL("catalogue.json", import.meta.url);
const API = "https://www.googleapis.com/youtube/v3";
const NOT_ORIGINAL = /lyric|slowed|reverb|sped.?up|nightcore|bass.?boost|\b8d\b|cover|remix|karaoke|status|instrumental|jukebox|mashup/i;
export const DEFAULT_START = 30; // with no clip in songs.txt, a song starts a fifth of the way in, but not before this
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

// From search results, the first that doesn't look like a lyric video, remix or other re-upload, unless that is
// what you asked for (a slowed version, a remix, an instrumental).
export function pickResult(items = [], wanted = "") {
  const avoid = NOT_ORIGINAL.test(wanted) ? () => false : (title) => NOT_ORIGINAL.test(title);
  return (items.find((it) => !avoid(it.snippet?.title ?? "")) ?? items[0])?.id?.videoId ?? null;
}

// Without a marked start, a fifth of the way in (0:30 to 1:15): it can't hear the hook, but long videos with
// intros start later this way. Short videos start at 0.
export function clipFor(duration, start = null, end = null) {
  const fifth = Math.min(DEFAULT_LENGTH, Math.max(DEFAULT_START, Math.round(duration / 5)));
  const from = start ?? (duration > DEFAULT_START + DEFAULT_LENGTH + 10 ? fifth : 0);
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

async function searchOnce(song, key, tries = 3) {
  await new Promise((resolve) => setTimeout(resolve, 1000)); // one search a second, so bursts don't trip the rate limit
  try {
    return await api("search", {
      part: "snippet", type: "video", videoCategoryId: "10", regionCode: "IN", maxResults: "5", videoEmbeddable: "true",
      q: `${song.title} ${song.artist} official`,
    }, key);
  } catch (e) {
    if (tries <= 1 || !/rateLimitExceeded|\b429\b/.test(e.message)) throw e;
    await new Promise((resolve) => setTimeout(resolve, 5000));
    return searchOnce(song, key, tries - 1);
  }
}

async function main() {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("No YOUTUBE_API_KEY. Put it in .env.local, then run: node --env-file=.env.local player/build-catalogue.mjs");

  // Your songs first: a find that is also in songs.txt counts as yours.
  const files = [{ url: SONGS, find: false }, { url: FINDS, find: true }].filter((f) => existsSync(f.url));
  for (const file of files) {
    file.rows = readFileSync(file.url, "utf8").split("\n");
    file.songs = file.rows.map((row, i) => ({ ...parseSongLine(row), row: i, find: file.find })).filter((s) => s.title || s.error);
  }
  const songs = files.flatMap((f) => f.songs);
  const bad = songs.filter((s) => s.error);
  if (bad.length) throw new Error(bad.map((s) => s.error).join("\n"));

  // When YouTube takes no more searches (out of today's quota, or a rate limit that doesn't lift), the build keeps
  // the ids found so far and makes the catalogue from them; a later run finds the rest.
  let outOfQuota = false;
  for (const file of files) {
    try {
      for (const song of file.songs.filter((s) => !s.id)) {
        const found = await searchOnce(song, key).catch((e) => {
          if (!/quotaExceeded|dailyLimitExceeded|rateLimitExceeded|\b429\b/.test(e.message)) throw e;
          outOfQuota = true;
          return null;
        });
        if (outOfQuota) break;
        song.id = pickResult(found.items, song.title);
        if (song.id) file.rows[song.row] = setField(file.rows[song.row], 4, song.id);
      }
    } finally {
      writeFileSync(file.url, file.rows.join("\n")); // keep ids already found, even if the quota ran out mid-way
    }
    if (outOfQuota) break;
  }
  if (outOfQuota) {
    console.log(`YouTube is taking no more searches for now: ${songs.filter((s) => !s.id).length} songs still have no id. Run again later (the daily quota resets at midnight Pacific).`);
  }

  const videos = new Map();
  const ids = [...new Set(songs.filter((s) => s.id).map((s) => s.id))];
  for (let i = 0; i < ids.length; i += 50) {
    const page = await api("videos", { part: "contentDetails,status", id: ids.slice(i, i + 50).join(",") }, key);
    for (const v of page.items ?? []) videos.set(v.id, v);
  }

  const catalogue = [];
  const left = [];
  const added = new Set();
  for (const s of songs) {
    if (added.has(s.id)) continue;
    const video = s.id && videos.get(s.id);
    const duration = video ? isoSeconds(video.contentDetails.duration) : null;
    const clip = playableInIndia(video) && clipFor(duration, s.start, s.end);
    if (clip) {
      added.add(s.id);
      catalogue.push({
        id: s.id, title: s.title, artist: s.artist, language: s.language, energy: s.energy, mood: s.mood, bpm: s.bpm, ...clip,
        duration, ...(s.end !== null ? { fixed: true } : {}), ...(s.find ? { find: true } : {}),
      });
    } else {
      left.push(s.title);
    }
  }
  writeFileSync(CATALOGUE, JSON.stringify(catalogue, null, 1) + "\n");
  console.log(`catalogue.json: ${catalogue.length} songs, ${catalogue.filter((s) => s.find).length} of them new finds.`);
  if (left.length) console.log(`Left out (not found, not embeddable, or blocked in India): ${left.join(", ")}`);
}

if (import.meta.main) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
