// The DJ brain. For each slot it scores every unplayed song and plays the lowest score:
//   energy    1 per level away from the scene's curve (moved by "More energy" / "Bring it down"),
//   scene     0 for the scene's core moods, 0.5 for ones that fit well, 1.25 for now-and-then, 3 for any other,
//   language  1 per pick a language is ahead of the least-picked chosen language,
//   mood      0 staying in a mood or crossing a strong bridge of your taste graph, 1 a weaker one, 2 none (MOOD_FLOW),
//   tempo     0.5 when the BPMs differ by over 6%, 1 by over 12% (half and double time count as a match).
// Mood and tempo only count when both songs have them. The same lead artist never plays twice in a row
// unless nothing else is left, and other languages stand in when the chosen ones run dry.
import { MAX_BOOST, MOOD_FLOW, SCENES } from "./rules.js";

const leadArtist = (song) => song.artist.split(/,|&|\bft\.?\s|\bfeat\.?\s/i)[0].trim().toLowerCase();
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export const targetEnergy = (scene, slot, boost = 0) =>
  clamp(SCENES[scene].target(slot) + clamp(boost, -MAX_BOOST, MAX_BOOST), 1, 10);

// How well a song's mood suits the scene; a song with no mood sits in the middle.
export function sceneCost(scene, song) {
  if (!song.mood) return 1.5;
  return { 3: 0, 2: 0.5, 1: 1.25 }[SCENES[scene].moods[song.mood]] ?? 3;
}

// Cost of moving from one song's mood to the next's along your taste graph; 0 when either has no mood.
export function moodCost(a, b) {
  if (!a?.mood || !b?.mood || a.mood === b.mood) return 0;
  return MOOD_FLOW[[a.mood, b.mood].sort().join("|")] ?? 2;
}

// How far apart two tempos are, as a fraction (0.05 = 5%); 0 when either has no BPM.
export function tempoGap(a, b) {
  if (!a?.bpm || !b?.bpm) return 0;
  return Math.min(...[0.5, 1, 2].map((k) => Math.abs(b.bpm / (a.bpm * k) - 1)));
}

function flowCost(prev, song) {
  if (!prev) return 0;
  const gap = tempoGap(prev, song);
  return moodCost(prev, song) + (gap > 0.12 ? 1 : gap > 0.06 ? 0.5 : 0);
}

// Plans `count` slots from `startSlot`. To re-plan mid-party, pass the song before the new part as
// `previous` and every song already played or loaded as `exclude`.
export function planSet(songs, { languages, scene, count, boost = 0, startSlot = 0, previous = null, exclude = [] }, random = Math.random) {
  const picksPer = Object.fromEntries(languages.map((l) => [l, 0]));
  const used = new Set(exclude);
  const set = [];
  for (let slot = startSlot; slot < startSlot + count; slot++) {
    const want = targetEnergy(scene, slot, boost);
    const prev = set.at(-1) ?? previous;
    const free = songs.filter((s) => !used.has(s.id));
    const fewest = Math.min(...Object.values(picksPer));
    const chosen = free.filter((s) => s.language in picksPer);
    const fit = (s) => Math.abs(s.energy - want) + sceneCost(scene, s) + flowCost(prev, s);
    let song = closest(chosen, (s) => fit(s) + picksPer[s.language] - fewest, prev, random);
    const standIn = !song;
    if (standIn) song = closest(free, fit, prev, random);
    if (!song) break; // catalogue used up
    used.add(song.id);
    if (!standIn) picksPer[song.language]++;
    set.push({ ...song, target: want, standIn, why: explain(song, prev, want) });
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

// The DJ's reason for a pick, shown under "Up next".
export function explain(song, prev, want) {
  const parts = [song.energy === want ? `energy ${want}, right on target` : `energy ${song.energy} for a target of ${want}`];
  if (prev?.mood && song.mood) parts.push(prev.mood === song.mood ? `stays ${song.mood}` : `${prev.mood} to ${song.mood}`);
  if (prev?.bpm && song.bpm) parts.push(`${prev.bpm} to ${song.bpm} BPM`);
  return parts.join(" · ");
}

// One line under the set when other languages had to fill in; null when they didn't.
export function setNote(set) {
  const n = set.filter((s) => s.standIn).length;
  if (!n) return null;
  return n === 1 ? "1 song from another language filled a gap." : `${n} songs from other languages filled gaps.`;
}
