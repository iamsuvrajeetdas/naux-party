// Builds a set from the catalogue: for each slot, the unplayed song in a chosen language that is closest to
// the moment's target energy, nudged toward languages with fewer picks so far, never the same lead artist
// twice in a row unless nothing else is left. When the chosen languages run dry, other languages stand in.
import { MOMENTS } from "./rules.js";

const leadArtist = (song) => song.artist.split(/,|&|\bft\.?\s|\bfeat\.?\s/i)[0].trim().toLowerCase();

export function planSet(songs, { languages, moment, count }, random = Math.random) {
  const target = MOMENTS[moment].target;
  const picksPer = Object.fromEntries(languages.map((l) => [l, 0]));
  const used = new Set();
  const set = [];
  for (let slot = 0; slot < count; slot++) {
    const want = target(slot);
    const free = songs.filter((s) => !used.has(s.id));
    const fewest = Math.min(...Object.values(picksPer));
    const chosen = free.filter((s) => s.language in picksPer);
    // Energy distance, plus 1 for every pick a language is ahead of the least-picked one.
    let song = closest(chosen, (s) => Math.abs(s.energy - want) + picksPer[s.language] - fewest, set.at(-1), random);
    const standIn = !song;
    if (standIn) song = closest(free, (s) => Math.abs(s.energy - want), set.at(-1), random);
    if (!song) break; // catalogue used up
    used.add(song.id);
    if (!standIn) picksPer[song.language]++;
    set.push({ ...song, target: want, standIn });
  }
  return set;
}

function closest(candidates, score, previous, random) {
  if (!candidates.length) return null;
  const spaced = previous ? candidates.filter((s) => leadArtist(s) !== leadArtist(previous)) : candidates;
  const pool = spaced.length ? spaced : candidates;
  const best = Math.min(...pool.map(score));
  const ties = pool.filter((s) => score(s) === best);
  return ties[Math.floor(random() * ties.length)]; // ties vary, so the same answers don't always give the same set
}

// One line under the set when other languages had to fill in; null when they didn't.
export function setNote(set) {
  const n = set.filter((s) => s.standIn).length;
  if (!n) return null;
  return n === 1 ? "1 song from another language filled a gap." : `${n} songs from other languages filled gaps.`;
}
