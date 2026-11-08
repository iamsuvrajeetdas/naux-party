# The naux.party set note: breakdown and build guide

The "notes feature" on https://www.naux.party/ is a one-line caption on the set review screen. This guide explains how it works and how to build the same thing with original code: [set-note.ts](set-note.ts), [SetSummary.tsx](SetSummary.tsx), [set-note.test.mjs](set-note.test.mjs).

## 1. Overview

When a set is ready, naux.party shows a review screen: a heading, a line like "10 songs · about 12 minutes with the cuts", then **the note in lime green**, then a line about YouTube playback and the song list. Users don't write the note. The app writes it to explain how the set on screen was made, and only when there's something to explain:

| When | What the note says (paraphrased) |
|---|---|
| The answers match fewer than 10 songs, so the app fills the set with similar songs | how many matched and how many were added; "slow" or "upbeat" if every added song is; their language if none is in a language the user picked |
| The set was opened from a link like `/?set=<name>&lang=…&kind=…`, which each `/songs/<list>` page makes | the set's name (first 60 characters) and a prompt to tap APPROVE & PLAY |
| A saved set was replayed | "Your saved set" |

The wizard has four steps: languages, an optional kind per language, the moment in the night, and crowd size. A set with enough songs has no note.

**Architecture.** It all happens in the browser. The review screen holds a *plan* object, `{cues, fillers, note}`. Whichever path builds the plan sets the note, and the review screen shows it if it isn't empty. The note is fixed at that moment: removing a song updates the count, not the note. It is never edited, stored or sent to the server.

**Stack (observed).** Next.js with a Turbopack build, React, Tailwind CSS, hosted on Vercel. All of the note logic is in one client chunk, `0yeca2llo2xci.js`.

## 2. Evidence

**Observed in the browser** (signed out, 2026-11-08):

| Run | Result |
|---|---|
| Tamil/Telugu → no kind → only bangers → 20+ | 10 songs; the note (colour `#c8ff00`) between the count and YouTube lines; one Hindi song tagged "close match". The user's run: same note, different songs. |
| Remove that song | count 10 → 9, note unchanged |
| Hindi → peak → 10–20 | 385 songs, no note |
| `/?set=Diwali%20night&lang=tamil-telugu,bogus` | URL reset to `/`, unknown language dropped, note shows the name |
| "Play this as a set" on `/songs/tamil-telugu-kuthu` | links to `/?set=<list title>&lang=tamil-telugu&kind=tamil-telugu:kuthu` |

**Observed in the JS** (`0yeca2llo2xci.js`, one of the 11 chunks `/` loads):
- `buildSetlist` pads sets under 10 songs with up to `10 − n` songs of similar energy, lists them in `fillers` and writes the note.
- The link effect reads `set`, `lang` and `kind`, calls `history.replaceState`, and stops if a signed-out user has used the 1 free set (`localStorage["naux.freeSetsUsed"]`).
- The replay effect reads `localStorage["naux.replay"]` once, then deletes it.
- `note` appears 5 times in all 11 chunks: 3 writes, 2 in the render. Saved sets (`/api/sets`) keep songs and a name, not the note.

**Not notes.** The only other free text is the one-field song request (`/api/requests`). The privacy page's "party feedback" is playback events (skips, jumps, full plays) sent to `POST /api/events`.

**Inferred.** `naux.replay` is probably written by `/sets`, which `robots.txt` disallows, so it wasn't fetched.

**Not covered:** signed-in screens, `/sets`, the player (APPROVE & PLAY would use the free set), server code.

## 3. Build it, step by step

1. **Copy** `set-note.ts` and `SetSummary.tsx` into your app, for example `components/sets/`. They need only React and Tailwind.
2. **Normal build path:** match songs to the user's choices, then let `padSet` fill a short set and write the note (`null` when the set is full):

   ```ts
   const plan = padSet(matched, catalog, "Tamil"); // songIds, closeMatches, note
   ```

   Give songs a `language` and the note also says where the added songs came from, when none of them is in a language already in the set. If people can remove songs on your review screen, recompute the note or hide it after an edit; naux.party leaves it as it was.

3. **Link and replay paths,** in the client component that owns the plan:

   ```tsx
   useEffect(() => {
     const known = new Set(catalog.map((s) => s.id));
     const saved = takeOnce<{ songIds?: string[] }>(localStorage, "myapp.replay");
     const ids = saved?.songIds?.filter((id) => known.has(id)) ?? [];
     if (ids.length) {
       setPlan({ songIds: ids, closeMatches: new Set(), note: "Replaying a saved set." });
       return;
     }
     const note = linkNote(location.search);
     if (note) {
       history.replaceState(null, "", location.pathname); // a reload won't rebuild it
       setPlan({ ...padSet(matchFromLink(catalog), catalog, "chosen"), note });
     }
   }, [catalog]);
   ```

   `matchFromLink` is yours to write: read `lang` from the URL and keep only values your app knows. The page that starts a replay does `localStorage.setItem("myapp.replay", JSON.stringify({ songIds }))` and then goes to the review page.
4. **Render:** `<SetSummary plan={plan} songs={songsById} />`. It shows the note only when there is one, and tags padded songs "close match".
5. **Test:** `node --test notes-component/set-note.test.mjs` (Node 24+).

## 4. Libraries

None are needed. Everything above uses React, Tailwind and browser APIs: `URLSearchParams`, `localStorage`, `history.replaceState`.

| Need | Option | License |
|---|---|---|
| Read query params the Next.js way | `useSearchParams` from `next/navigation` (needs a `<Suspense>` boundary) | MIT |
| Typed URL state, if links get more parameters | nuqs | MIT |
| Check the shape of the replay JSON or link params | zod or valibot | MIT |

## 5. Security, performance and licensing

**Security**
- Anyone can send a link with any `set` name. Render it as React text, never through `dangerouslySetInnerHTML`, and cap its length. naux.party does both. React escapes text, and rendering `SetSummary` with an `<img onerror>` name showed it as plain text. Escaping still lets a link show misleading words, so keep your own wording around the name, and allow only letters, digits and spaces if that matters to you.
- Check link params and stored song ids against your own catalog, and drop anything unknown.
- A usage limit kept in `localStorage` is a nudge, not a control. Count on the server if the limit matters.
- `takeOnce` deletes the key before parsing it, so a bad value is used at most once. It also catches the errors browsers throw when storage is blocked.

**Performance.** `padSet` sorts the candidate songs once (n log n), which is instant for a few thousand songs. Filter by language first if your catalog is bigger. `history.replaceState` changes the URL without a navigation, so nothing re-renders or refetches.

**Licensing.** All the code here is written from scratch from the behaviour described above. No naux.party code is copied, and its UI text is paraphrased. Use it under your project's license.
