// Turns a Spotify playlist export (Exportify CSV) into a taste graph with up to 8 mood cores.
// Run with Node 24:  node taste/graph.mjs imports/lets-go.csv imports/lets-go.moods.txt imports/lets-go.graph.json
//
// Each song has one mood core, from the moods file (set by ear and knowledge: Spotify no longer gives apps
// audio features). Songs branch to each other through shared artists, which on Spotify include the composers
// and lyricists of film songs. Inside a mood, the songs with the most branches are its core; across moods,
// the artists who appear in both are the bridges that carry a set from one mood to the next.
import { readFileSync, writeFileSync } from "node:fs";

// Colors are the dataviz skill's validated dark categorical steps. Eight hues can't all be told apart when any
// two touch, so the map places the mood hubs on a ring in RING order, where every pair of neighbors passes the
// colorblind and normal-vision checks (validate_palette.js, dark surface #1a1a19).
export const SEGMENTS = {
  A: { name: "Adrenaline", mood: "dark, aggressive, relentless", energy: 9, color: "#e66767" },
  S: { name: "Swagger", mood: "confident flex and head-nod bounce", energy: 7, color: "#d95926" },
  P: { name: "Party", mood: "euphoric dance-floor joy", energy: 9, color: "#c98500" },
  M: { name: "Midnight", mood: "smooth, late-night, sensual", energy: 5, color: "#9085e9" },
  R: { name: "Romance", mood: "warm, tender, in love", energy: 5, color: "#d55181" },
  H: { name: "Heartache", mood: "longing, sad, sufi soul", energy: 4, color: "#3987e5" },
  D: { name: "Dreamy", mood: "hazy, soft, inward", energy: 3, color: "#199e70" },
  T: { name: "Throwback", mood: "nostalgic and timeless", energy: 6, color: "#008300" },
};
export const RING = ["H", "S", "D", "P", "R", "T", "M", "A"];

// RFC 4180: quoted fields, doubled quotes, and commas or newlines inside quotes.
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') field += text[i++];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") row.push(field), (field = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field), rows.push(row), (row = []), (field = "");
    } else field += c;
  }
  if (field || row.length) row.push(field), rows.push(row);
  return rows.filter((r) => r.length > 1);
}

// "start: letters" lines give the mood letter of each row from `start` on.
export function readMoods(text) {
  const letters = [];
  for (const line of text.split("\n")) {
    const m = /^(\d+):\s*([A-Z-]+)$/.exec(line.trim());
    if (m) [...m[2]].forEach((c, k) => { letters[Number(m[1]) + k] = c; });
  }
  return letters;
}

export function songsFrom(rows, letters) {
  const [head, ...data] = rows;
  if (letters.length !== data.length) throw new Error(`The moods file covers ${letters.length} songs; the playlist has ${data.length}.`);
  const col = (name) => head.indexOf(name);
  const seen = new Set();
  return data.flatMap((r, i) => {
    // The same song can sit in a playlist twice, even as two releases: same title and lead artist counts once.
    const twin = `${r[col("Track Name")].toLowerCase()}|${r[col("Artist Name(s)")].split(", ")[0]}`;
    if (letters[i] === "-" || !r[col("Track Name")] || seen.has(r[col("Track URI")]) || seen.has(twin)) return [];
    if (!SEGMENTS[letters[i]]) throw new Error(`Row ${i}: unknown mood "${letters[i]}".`);
    seen.add(r[col("Track URI")]).add(twin);
    return [{
      title: r[col("Track Name")], artists: r[col("Artist Name(s)")].split(", "), album: r[col("Album Name")],
      year: Number(r[col("Album Release Date")].slice(0, 4)), pop: Number(r[col("Popularity")]), mood: letters[i],
    }];
  });
}

const tally = (items) => Object.entries(items.reduce((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]);

export function buildGraph(songs) {
  const byArtist = new Map();
  songs.forEach((s, i) => s.artists.forEach((a) => byArtist.set(a, [...(byArtist.get(a) ?? []), i])));
  const branches = songs.map(() => 0); // links to songs of the same mood
  const cross = {}; // "A|S" -> number of cross-mood song pairs, by artist
  for (const [artist, idx] of byArtist) {
    for (let x = 0; x < idx.length; x++) {
      for (let y = x + 1; y < idx.length; y++) {
        const [a, b] = [songs[idx[x]].mood, songs[idx[y]].mood];
        if (a === b) branches[idx[x]]++, branches[idx[y]]++;
        else {
          const pair = (cross[[a, b].sort().join("|")] ??= {});
          pair[artist] = (pair[artist] ?? 0) + 1;
        }
      }
    }
  }
  const segments = Object.entries(SEGMENTS).map(([code, meta]) => {
    const members = songs.map((s, i) => ({ s, i })).filter(({ s }) => s.mood === code);
    const core = [...members].sort((p, q) => branches[q.i] - branches[p.i] || q.s.pop - p.s.pop).slice(0, 5);
    const artists = tally(members.flatMap(({ s }) => s.artists));
    // Signature artists: frequent here and rarely elsewhere (songs here x share of all their songs).
    const seeds = artists.map(([a, n]) => [a, (n * n) / byArtist.get(a).length]).sort((p, q) => q[1] - p[1]).slice(0, 3).map(([a]) => a);
    return {
      code, ...meta, count: members.length, share: Math.round((100 * members.length) / songs.length),
      core: core.map(({ s }) => `${s.title} · ${s.artists[0]}`),
      topArtists: artists.slice(0, 6).map(([a, n]) => `${a} (${n})`), seeds,
    };
  });
  const bridges = Object.entries(cross)
    .map(([pair, byA]) => ({ between: pair.split("|"), weight: Object.values(byA).reduce((t, n) => t + n, 0), artists: tally(Object.entries(byA).flatMap(([a, n]) => Array(n).fill(a))).slice(0, 3).map(([a]) => a) }))
    .sort((p, q) => q.weight - p.weight);
  return { segments, bridges, ...forDrawing(songs, byArtist) };
}

// Nodes and links for the 3D view: mood hubs, songs, and the artists that branch between songs.
function forDrawing(songs, byArtist) {
  const nodes = Object.entries(SEGMENTS).map(([code, m]) => ({ id: `mood:${code}`, kind: "mood", label: m.name, mood: code }));
  const links = [];
  songs.forEach((s, i) => {
    nodes.push({ id: `song:${i}`, kind: "song", label: s.title, artist: s.artists.join(", "), mood: s.mood, year: s.year });
    links.push({ source: `song:${i}`, target: `mood:${s.mood}`, kind: "core" });
  });
  for (const [artist, idx] of byArtist) {
    if (idx.length < 2) continue; // an artist with one song adds no branch
    nodes.push({ id: `artist:${artist}`, kind: "artist", label: artist, songs: idx.length, moods: [...new Set(idx.map((i) => songs[i].mood))] });
    idx.forEach((i) => links.push({ source: `song:${i}`, target: `artist:${artist}`, kind: "artist" }));
  }
  return { nodes, links };
}

if (import.meta.main) {
  const [csv, moods, out] = process.argv.slice(2);
  const songs = songsFrom(parseCsv(readFileSync(csv, "utf8")), readMoods(readFileSync(moods, "utf8")));
  const graph = buildGraph(songs);
  writeFileSync(out, JSON.stringify(graph));
  console.log(`${songs.length} songs, ${graph.nodes.length} nodes, ${graph.links.length} links → ${out}\n`);
  for (const s of graph.segments) {
    console.log(`${s.code} ${s.name} (${s.count} songs, ${s.share}%): ${s.mood}`);
    console.log(`   core: ${s.core.join(" | ")}`);
    console.log(`   artists: ${s.topArtists.join(", ")}`);
  }
  console.log("\nStrongest bridges between moods:");
  for (const b of graph.bridges.slice(0, 10)) console.log(`   ${b.between.join(" ↔ ")}: ${b.weight} links, through ${b.artists.join(", ")}`);
}
