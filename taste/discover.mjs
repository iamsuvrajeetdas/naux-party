// Finds new songs on YouTube for each mood core, by following the taste graph outward.
// Run with Node 24:  node --env-file=.env.local taste/discover.mjs imports/lets-go.csv imports/lets-go.graph.json imports/lets-go.discover.json
//
// Per mood: two searches for its signature artists (from graph.mjs) and one genre search, 100 quota units each
// (2,400 of the free 10,000 a day), then one check of all results (1 unit per 50). Search results are full of
// content farms and AI uploads, so a result counts only from a trusted source: the artist's own channel for an
// artist search, a real label for any search. Kept: released since June 2025 (any age for Throwback), 1.5 to 8
// minutes, playable in India, not in the playlist, not a lyric video, remix, medley or the like; 2 per channel.
import { readFileSync, writeFileSync } from "node:fs";
import { api, isoSeconds, playableInIndia } from "../player/build-catalogue.mjs";
import { parseCsv, SEGMENTS } from "./graph.mjs";

export const GENRE = {
  A: "desi drill official video",
  S: "punjabi rap official video",
  P: "punjabi dance song official video",
  M: "punjabi r&b official video",
  R: "hindi romantic song official video",
  H: "sad hindi song official video",
  D: "hindi indie song official video",
  T: "evergreen hindi song official video",
};
const PER_MOOD = 6;
const RECENT = "2025-06-01T00:00:00Z";
const NOT_A_SONG = /lyric|slowed|reverb|\b8d\b|cover|remix|karaoke|status|instrumental|jukebox|mashup|medley|type beat|non-?stop|playlist|\btop \d|best of|old is gold|\bhour\b|reaction|teaser|trailer|#shorts|inspired|vibes|motivational|\blive\b|audio song/i;
const PER_SEARCH = 3; // so no single artist fills a mood
const EMOJI = /\p{Extended_Pictographic}/u;
const LABELS = /t-series|sony music|speed records|tips official|tips music|saregama|zee music|white hill|times music|yrf|universal music|warner music|vyrl|desi melodies|geet mp3|jass records|5911 records|humble music|rehaan records|vip records|panj-aab|saga music|amar audio|sky digital|shemaroo|goldmines|ultra bollywood|venus|eros now|collab creations|brown boys|azadi records|mass appeal india|coke studio|vevo| - topic$/i;

// Lower-case words only, without bracketed or "feat." parts, so titles can be compared across sites.
export const plain = (title) => ` ${title.toLowerCase().replace(/\(.*?\)|\[.*?\]|\b(feat|ft)\..*/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim()} `;

// A search result worth keeping: looks like a song, and isn't one the playlist already has.
export function isNew(title, known) {
  if (NOT_A_SONG.test(title) || EMOJI.test(title)) return false;
  const t = plain(title);
  // A short known title ("295", "OG") only matches at the very start, so it doesn't catch every title with "og".
  return ![...known].some((k) => (k.trim().length > 3 ? t.includes(k) : t.startsWith(k)));
}

// Uploaded by a real label, or by the artist searched for (their channel name, give or take "official").
export function trusted(channel, artist = null) {
  if (LABELS.test(channel)) return true;
  if (!artist) return false;
  const c = plain(channel.replace(/official|music|vevo/gi, ""));
  const a = plain(artist);
  return c.trim().length > 2 && (c.includes(a) || a.includes(c));
}

const unescape = (s) => s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"');

async function main() {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("No YOUTUBE_API_KEY. Run with: node --env-file=.env.local taste/discover.mjs <csv> <graph> <out>");
  const [csv, graphFile, out] = process.argv.slice(2);
  const [head, ...rows] = parseCsv(readFileSync(csv, "utf8"));
  const known = new Set(rows.map((r) => plain(r[head.indexOf("Track Name")])));
  const graph = JSON.parse(readFileSync(graphFile, "utf8"));

  const found = {};
  const taken = new Set(); // one mood per video
  for (const seg of graph.segments) {
    found[seg.code] = [];
    const searches = [...seg.seeds.slice(0, 2).map((artist) => ({ q: `${artist} official video`, artist })), { q: GENRE[seg.code], artist: null }];
    for (const { q, artist } of searches) {
      const recent = seg.code === "T" ? {} : { publishedAfter: RECENT };
      const res = await api("search", { part: "snippet", type: "video", videoCategoryId: "10", regionCode: "IN", maxResults: "25", videoEmbeddable: "true", q, ...recent }, key);
      for (const item of res.items ?? []) {
        const title = unescape(item.snippet.title);
        const channel = unescape(item.snippet.channelTitle);
        if (taken.has(item.id.videoId) || !isNew(title, known) || !trusted(channel, artist)) continue;
        taken.add(item.id.videoId);
        found[seg.code].push({ id: item.id.videoId, title, channel, via: artist ?? "genre" });
      }
    }
  }

  const ids = Object.values(found).flat().map((f) => f.id);
  const videos = new Map();
  for (let i = 0; i < ids.length; i += 50) {
    const page = await api("videos", { part: "contentDetails,status", id: ids.slice(i, i + 50).join(",") }, key);
    for (const v of page.items ?? []) videos.set(v.id, v);
  }

  const picks = {};
  for (const [mood, list] of Object.entries(found)) {
    const perChannel = {};
    const perSearch = {};
    picks[mood] = list.filter((f) => {
      const v = videos.get(f.id);
      const seconds = isoSeconds(v?.contentDetails?.duration);
      if (!playableInIndia(v) || !(seconds >= 90 && seconds <= 480)) return false;
      perChannel[f.channel] = (perChannel[f.channel] ?? 0) + 1;
      perSearch[f.via] = (perSearch[f.via] ?? 0) + 1;
      return perChannel[f.channel] <= 2 && perSearch[f.via] <= PER_SEARCH;
    }).slice(0, PER_MOOD);
  }
  // The unfiltered candidates are kept too, so the picks can be re-run without spending quota.
  writeFileSync(out, JSON.stringify({ picks, candidates: found }, null, 1));
  for (const seg of graph.segments) {
    console.log(`${seg.code} ${SEGMENTS[seg.code].name} (seeds: ${seg.seeds.slice(0, 2).join(", ")}): ${picks[seg.code].length} new`);
    for (const p of picks[seg.code]) console.log(`   ${p.title}  ·  ${p.channel}  ·  https://youtu.be/${p.id}`);
  }
}

if (import.meta.main) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
