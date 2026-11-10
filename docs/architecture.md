# How naux.party is built, how ours is planned, and what to add

_2026-11-10. **Observed** means seen on naux.party's public pages or in the JavaScript it ships; **inferred** means our reading of names and behaviour. Nothing behind sign-in or under a path `robots.txt` disallows was opened. Sources:_
- _our captures: `evidence/`, [HANDOFF.md](../HANDOFF.md), [SET_NOTE.md](../notes-component/SET_NOTE.md);_
- _a walk through the live site on 2026-11-08;_
- _the approved design and eng review: [party-room.md](designs/party-room.md);_
- _the YouTube test: [results-2026-11-09.md](../spikes/youtube-check/results-2026-11-09.md)._

**In short:**
- naux.party is a Next.js app on Vercel with a Neon Postgres database and Google sign-in. Sets are built in the browser from a curated catalogue, and each song plays its "best part" through YouTube's embedded player.
- Our build so far is research, an approved design and one passed risk test. **No app code exists yet.**
- The YouTube check page isn't the product. It was a one-hour test of whether YouTube can carry a party.
- §5 lists what to add, including options other than YouTube.

## Contents

1. [naux.party: how it's built](#1-nauxparty-how-its-built)
2. [Our build today: what's in this repo](#2-our-build-today-whats-in-this-repo)
3. [Our planned build: Party room](#3-our-planned-build-party-room)
4. [naux.party vs Party room](#4-nauxparty-vs-party-room)
5. [What we can add to improve it](#5-what-we-can-add-to-improve-it)
6. [Suggested next steps](#6-suggested-next-steps)

---

## 1. naux.party: how it's built

### 1.1 Stack and hosting

| Layer | What naux uses | Basis |
|---|---|---|
| Web framework | Next.js (Turbopack build) and React | observed (shipped chunks) |
| Styling | Tailwind CSS | observed |
| Hosting | Vercel, with Vercel Web Analytics | observed |
| Database | Neon Postgres, provisioned through Vercel | observed (privacy page) |
| Sign-in | Google, through its own API routes | observed |
| Playback | YouTube IFrame Player API with two embedded players | observed (two embeds and a "both players ready" log) |
| Location | city, region and country from Vercel's IP lookup, stored with feedback and saved sets | observed (privacy page) |

### 1.2 System diagram

```
            ┌──────────────── browser: the whole app runs here ───────────────┐
 host ────▶ │ 4-step wizard → build the set → review → approve & play         │
            │ two YouTube players (current clip + next clip)                  │
            │ localStorage: free-set counter, pending set, set to replay,     │
            │               random browser id, own skip/jump logs             │
            └──────────┬───────────────────────────────────┬──────────────────┘
                       │ fetch                              │ IFrame API
                       ▼                                    ▼
   Vercel: Next.js pages and API routes                   YouTube
     /api/auth/google · /api/auth/logout · /api/me
     /api/sets (save, rename) · /api/requests · /api/events
                       │
                       ▼
   Neon Postgres: accounts, saved sets, song requests,
                  playback feedback, rough location

   Public pages: /songs, /songs/<list>, /privacy, /terms, sitemap.xml
   Not visible:  /sets, /admin/cues, /tune, /review, /test, /preview
```

### 1.3 Pages and routes

| Route | What it is | Basis | Access |
|---|---|---|---|
| `/` | The whole app: wizard, review screen, player | observed | public |
| `/?set=…&lang=…&kind=…` | Opens a ready-made set; the URL is then cleaned | observed | public; a signed-out user stops after the free set |
| `/songs`, `/songs/<list>` | SEO song lists by language and mood, each song's best-part time, a "play this as a set" link | observed | public |
| `/privacy`, `/terms` | Legal pages | observed | public |
| `/sets` | Saved sets for signed-in users | inferred | robots-disallowed; not opened |
| `/admin/cues` | Tool for setting each song's cut points | string in the JS | robots-disallowed; not opened |
| `/tune` | Probably tuning cuts from feedback | string only | not opened |
| `/review`, `/test`, `/preview` | Unknown | robots.txt | robots-disallowed; not opened |

### 1.4 API endpoints

| Endpoint | Purpose | Basis |
|---|---|---|
| `GET /api/me` | Session check: who is signed in, plus a "use case" field | observed (JS) |
| `/api/auth/google`, `/api/auth/logout` | Google sign-in and sign-out | observed |
| `POST /api/sets` | Saves the set built before sign-in | observed (JS) |
| `PATCH /api/sets` (`{id, name}`) | Renames a saved set | observed (JS) |
| `/api/requests` | "Missing a song" requests to naux's catalogue | observed (form and string) |
| `POST /api/events` | Playback feedback: skips, jumps and full plays, with the browser id and traffic source, sent with `keepalive` | observed (JS) |

### 1.5 Data: what lives where

- **In the browser** (localStorage):
  - the free-set counter (limit 1 while signed out);
  - the set built before sign-in;
  - a set to replay, read once and deleted;
  - a random browser id;
  - the host's own skip and jump logs.
- **On the server** (Neon, per the privacy page): accounts (Google name, email, photo), saved sets, song requests, "party feedback" (the playback events) and rough location.
- **Catalogue:** each song has a language, mood tags ("kinds"), an energy level, a best-part cut (start and end), a year and an official YouTube video.
  - The lists say they're updated daily.
  - Counts on 8 Nov 2026: Hindi 718, Punjabi 515, English 127, Tamil/Telugu 11, Garba/Gujarati 25. Haryanvi and Bhojpuri had 8 songs, marked "coming soon".
  - Where the browser gets the catalogue from wasn't confirmed. Building a set made no API calls we saw.

### 1.6 How a set is built (in the browser)

1. **Wizard:**
   - languages (pick several);
   - an optional kind for each language;
   - the moment in the night (4 choices; picking one moves on);
   - crowd size (3 choices).
2. **Set builder** (`buildSetlist`, observed): returns the songs, the padded "fillers" and a note.
   - It filters the catalogue by language, kind and an energy band for the moment and crowd. How exactly energy maps to moments wasn't seen.
   - If fewer than 10 songs match, it adds up to `10 − n` songs of similar energy from other languages, tags them, and writes a one-line note. The note gives how many songs matched and how many were added. It also says "slow" or "upbeat" when all the added songs are, and names their language when none of them is in one you picked.
   - It reorders the list so the same lead artist never plays twice in a row.
   - There's no cap on set length: one set had 385 songs. The songs picked change from one build to the next.
3. **Review screen:**
   - the song count and running time "with the cuts", then the note;
   - numbered rows, each with a drag handle, an energy meter, the cut range and a remove button;
   - then approve and play.
4. **Shared links** default to the peak moment and a medium crowd, and silently drop unknown languages.

### 1.7 Playback engine

- Two YouTube players are created up front with controls, keyboard, fullscreen and related videos turned off. *Inferred:* one plays while the other loads the next clip, so the switch is near-gapless. A true crossfade wasn't confirmed, and how the players are shown on screen wasn't checked.
- Each song plays only its cut. On the review screen we saw, 10 cuts averaged about 75 s each, ranging from 33 s to 146 s.
- When the host skips, jumps or plays a song in full, that's logged and sent to `/api/events`. The privacy page says this is how naux learns where each song's best part is.

### 1.8 Accounts, limits and growth

- **Free limit:** the first set needs no account; after that comes a Google sign-in wall. The counter is only in the browser, so clearing site data resets it. No server-side check was seen.
- **Onboarding:** signed-in users seem to be asked for a "use case" (*inferred* from a field name).
- **Saved sets:** you can save, rename and replay sets.
- **Growth:** daily-updated SEO song lists link straight into the app, plus seasonal banners such as Diwali. The terms reserve the right to add paid plans.

### 1.9 Not seen

Signed-in screens, `/sets`, the admin tools, server code, the database schema, and how energy levels are assigned. They're most likely set by hand in the admin tool and then tuned from playback feedback.

---

## 2. Our build today: what's in this repo

### 2.1 Structure

```
naux-party/
├── CLAUDE.md                        rules for agents, skill routing
├── HANDOFF.md                       original prompt, findings, how the evidence was gathered
├── docs/
│   ├── architecture.md              this document
│   └── designs/party-room.md        approved design + eng review (decisions R1-R23, tasks T1-T15)
├── notes-component/                 first kit; reference only, the app won't import it (R13)
│   ├── SET_NOTE.md                  breakdown of naux's set note
│   ├── set-note.ts, SetSummary.tsx, set-note.test.mjs     note sentence + review card
│   └── notes-core.ts, Notes.tsx, useNotes.ts, supabase-notes.*  earlier notes-panel prototype
├── player/                          the core as a static page: pick a scene → tune it → full-screen show, DJ-style
│   ├── songs.txt                    song list you edit (language | energy | title | artist | id | clip | mood | BPM)
│   ├── finds.txt                    new finds the DJ mixes in with a heads-up, for you to Keep or Skip
│   ├── build-catalogue.mjs          finds YouTube ids and checks embedding with your API key
│   ├── catalogue.json               generated; what the page loads (83 songs in 5 languages, on the 8 moods of your taste graph)
│   ├── rules.js                     your 10 scenes, moods and bridges, and the transition shapes in beats
│   ├── planner.js                   the DJ brain: picks by scene, energy, mood and tempo, moves along your taste graph's bridges, says why
│   ├── party.js                     share links, resume, each song's window (marked drop and end, whole phrases)
│   ├── fx.js                        our transition sounds (Web Audio): strip, build, breath, drop
│   ├── taste.js                     what it learns from Keep, Skip, early skips, plays, marks and tapped tempos
│   ├── apply-taste.mjs              writes an exported taste file into songs.txt and finds.txt
│   ├── display.js                   the show's backdrop: colours read from each song's thumbnail, drifting at its energy and tempo
│   ├── index.html                   scene board → tune (languages, song length, running order) → show (small video screen,
│   │                                next song waiting out of frame, More energy / Bring it down, resume, share links)
│   ├── tagger.mjs, tag.html         local only: mark each song's best part, energy, mood and tapped tempo
│   └── *.test.mjs                   33 tests: node --test "player/*.test.mjs"
├── taste/                           your taste graph from a Spotify export (Exportify CSV)
│   ├── graph.mjs                    8 mood cores, core songs, artist bridges between moods
│   ├── discover.mjs                 new songs per mood from YouTube (artists' own channels and labels only)
│   ├── map.mjs                      writes the interactive 3D taste map page
│   └── *.test.mjs                   7 tests; the exports and results live in imports/, which git ignores
├── spikes/youtube-check/            task T1: the YouTube playback risk test
│   ├── index.html, parse.js, parse.test.mjs
│   ├── sample-punjabi-indian-pop.txt
│   └── results-2026-11-09.md        run 1: 20/20 played, all started on their own, no ads
└── evidence/                        naux's own files (git-ignored; for checking findings only)
```

### 2.2 Where it stands

- **A player, not yet an app.** So far there's research, a design that has been through a spec review and an eng review, one risk test, and `player/`: a static page that builds a set from the catalogue and plays it with the next song preloaded. Sign-in, guests and the database aren't built.
- **Live:** the player is at https://party-room-five.vercel.app (your personal Vercel account). To update it, run `npx vercel deploy --prod` from `player/` with Node 24. `player/.vercelignore` lets only the page, its scripts and the catalogue go online; the tagger, song list and tests stay on this Mac.
- **Transitions are built, not just faded.** YouTube allows one player playing at a time and no changes to its audio (no filters, no echo), so each transition follows the shape DJs use, with the song's volume and our own sound layer (fx.js), on a beat grid from the song's tempo: strip (the song dips, then goes, while noise rises), build (kicks and a snare roll that doubles in speed, while the next song already runs silently a run-up before its drop), half a beat of silence, then the drop: the next song comes in exactly at its drop point. A swap does the same with a one-beat fill; a fall strips slowly and blooms the next song in. Tempos come from songs.txt, a tap in the player (T), or a guess from energy; with a known tempo songs play whole 4-bar phrases. Real overlapping mixes would still need audio files you own.
- **It learns from you.** New finds (finds.txt) come in every few songs with a heads-up; Keep moves them into your library, Skip drops them for good and counts against their artist and mood in that scene. Early skips, songs played out, marked drops and ends, and tapped tempos feed the same model (taste.js), stored in the browser; Export plus apply-taste.mjs puts it into the song files. Sets keep going until you stop, and More energy / Bring it down act within seconds.
- **Scenes, not moods, on the page.** The player starts from 10 scenes of your day: Silk Board (heading out to work), Heads Down, Deep Work (your instrumental playlist), Walkout (the ten minutes before a client call), Laps, Logged Off, Banger Chill (your banger chill playlist), Full On, First Round and Last Call. The names are plain and specific, no filmy puns: Silk Board is Bengaluru's commute "final boss", a walkout is what fighters play on the way in, and last call is the 1 AM pub deadline. Each scene says which taste-graph moods fit it and how its energy runs; adrenaline leads the commute, call, pool and post-work scenes, and only Last Call leans sad. The video stays a small screen, because YouTube requires the player to stay visible (at least 200 x 200, nothing over it). No lyrics: there is no licence for them.
- **The YouTube check page isn't the product.** It answered one question: can YouTube's embedded player carry a party? For 20 official Punjabi and Indian pop uploads, in Chrome without Premium, the answer was yes. It has no catalogue, no planner and no guests, so as an app it really is useless. It was never meant to be one.
- **Open items:**
  - T2: naux's "close match" wording is still in the kit.
  - Haryanvi: 5 songs played embedded in `player/` on 10 Nov 2026 (8-second test clips, sound not checked). A bigger sample is still to test.
  - TODO T14: verify platform claims.
  - T15 done: on 10 Nov 2026, with the disk 98% full, iCloud offloaded the whole repo (.git included) and refused to bring it back until space was freed, so the repo moved to `~/Developer/naux-party`, which iCloud doesn't sync.

---

## 3. Our planned build: Party room

### 3.1 Stack

| Layer | Choice | Decision |
|---|---|---|
| Web app | Next.js (App Router), React, Tailwind | design |
| Database | Postgres (Neon or Supabase free tier, or local), Drizzle ORM | R4 |
| DB driver | node-postgres or Neon's WebSocket pool, which support transactions; not `neon-http` | O2 |
| Sign-in | Auth.js, Google, JWT sessions; hosts allowlisted by email (`HOST_EMAILS`, verified emails only) | R16, O13 |
| Playback | YouTube IFrame Player API, one visible player | design, R12 |
| Song matching and trends | YouTube Data API v3, server-side key | design, R9 |
| Hosting | Vercel; deploy from `main`; Vercel Cron for trends; no preview deploys | design, R19 |
| Tests | Vitest (unit and component), Playwright (guest request flow) | R14, R11 |

### 3.2 System diagram

```
 Host laptop: party room                       Guest phones: /r/<code>
 ┌──────────────────────────────┐             ┌──────────────────────────┐
 │ YouTube player (visible)     │             │ now playing, up next     │
 │ energy plan, note, up next   │             │ search your songs        │
 │ requests: play next/later/no │             │ request (3), +1 (free)   │
 │ switch moment, end party     │             │ suggest a song           │
 └──────┬───────────────────────┘             └───────────┬──────────────┘
        │ posts start/skip/end, polls every 5 s           │ polls every 5 s
        ▼                                                  ▼
 ┌──────────────────── Next.js server on Vercel ───────────────────────┐
 │ auth: allowlist   │ party state: only writer, under a row lock      │
 │ requests: intake  │ planner: pure function                          │
 │ import, match     │ trends: daily cron   │ events: skips, seeks     │
 │ rules: moments, curves, languages, statuses (shared by all)         │
 └──────────┬──────────────────────────────────────┬───────────────────┘
            ▼                                      ▼
      Postgres (Drizzle)               YouTube Data API (key stays on server)
```

### 3.3 Planned app structure (proposed)

The eng review chose one module per feature (D6) plus one shared rules module (R5):

```
party-room/
├── app/
│   ├── page.tsx                      set builder: languages → moment → end time → review → start
│   ├── curate/page.tsx               import, YouTube match, tag (language, energy 1-10, clip)
│   ├── room/[code]/page.tsx          host party room (the player lives here)
│   ├── r/[code]/page.tsx             guest page
│   └── api/
│       ├── auth/[...nextauth]/route.ts
│       ├── party/[code]/state/route.ts      polled by room and guests
│       ├── party/[code]/request/route.ts    guest requests, +1s, suggestions
│       ├── party/[code]/event/route.ts      start / skip / end from the room
│       └── cron/trends/route.ts             daily; needs CRON_SECRET
├── lib/
│   ├── rules.ts       moments and curves, languages, statuses, guest labels (as const)
│   ├── db/            Drizzle schema, client, migrations
│   ├── auth.ts        Auth.js config, HOST_EMAILS allowlist
│   ├── import.ts      Exportify CSV → to-tag rows, de-duplicated on Spotify URI
│   ├── match.ts       YouTube search, embeddable and India checks, quota message
│   ├── trends.ts      India music chart + daily Haryanvi search
│   ├── planner.ts     pure: language shares, relax steps 1-6, stand-ins, note
│   ├── party.ts       only writer of party_songs and request statuses; takeover; locks
│   ├── requests.ts    guest intake: 3-request limit, +1s, suggestions
│   ├── events.ts      skips, seeks, full plays; early-skip rule
│   └── note.ts        "N stand-ins from X were added" (written fresh, R13)
├── components/        Player, SetReview, RequestQueue, Scrubber, MomentPrompt
├── tests/             Vitest
└── e2e/               Playwright
```

### 3.4 Data model

| Table | Columns (first cut) |
|---|---|
| `hosts` | id, google_sub, email, name |
| `songs` | id, host_id, title, artists, language, youtube_id, energy 1-10, clip_start, clip_end, source (spotify, trend, request), status (to_tag, ready, hidden, needs_match), spotify_uri |
| `parties` | id, host_id, code (10 characters), lead_language, languages, moment, active_room_id, ends_at, started_at, ended_at |
| `party_songs` | party_id, position, song_id, origin (planned, stand_in, request), played_at, skipped_at_sec, skip_reason (manual, error) |
| `requests` | id, party_id, song_id or null, text, device_id, status (pending, approved, later, rejected, expired), created_at |
| `plus_ones` | party_id, song_id, device_id (unique) |
| `events` | party_id, song_id, kind (skip, seek, full), at_sec, created_at |

Indexes: `party_songs(party_id, position)` and `requests(party_id, device_id)`. Imports are unique on `(host_id, spotify_uri)`.

### 3.5 How a set is built

- **Moments**, each a target energy per slot:
  - Doors open rises from 3 to 6 over 20 slots, then holds at 6.
  - Full swing cycles 7, 8, 9, 8.
  - Cool down falls from 7 to 3 over 20 slots, then holds at 3.
  - Non-stop cycles 8, 9, 10, 9.

  You switch moments yourself. With an end time set, a one-tap prompt suggests one, but never switches on its own (R7).
- **Rolling plan:** the room always holds the next 10 slots. Clips last 60–120 s, about 40 songs an hour.
- **Language mix:** your lead language gets 60% of slots, and the other chosen languages split the rest equally.
- **Filling a slot:** the planner looks for an unplayed song within 1 of the target energy, with a different lead artist from the last song. If there isn't one, it relaxes the rules in this order:
  1. energy within 2;
  2. the same lead artist is allowed;
  3. other chosen languages;
  4. languages you didn't choose;
  5. replaying a song;
  6. the nearest-energy song, always.
- **Stand-ins** are songs from another language filling a lead-language slot. They're tagged, and the note counts them.
- **Approved requests** are extras: they don't use up a curve slot or count toward the language mix (R18).

### 3.6 Party write path (every change goes through here)

```
request / approve / start / skip / end
  └─▶ BEGIN; SELECT … FROM parties WHERE id = $1 FOR UPDATE
       ├─ stale room (active_room_id differs) → 409, that room stops
       ├─ change party_songs: delete unplayed slots after k, insert, re-plan
       ├─ change requests.status (party state is the only writer, R15)
       └─ COMMIT → room and guests see it on their next poll
```

### 3.7 Key decisions

| Area | Decision |
|---|---|
| Scope | TrendsMCP cut (D4). Step 5 kept, as allowlist-only (D5, R16). Steps 4–5 wait for 3 host conversations (R21). |
| Structure | 8 feature modules (D6) and one shared rules module (R5). |
| Integrity | One active room per party with takeover (R1, O3). Party state is the only writer, under a row lock (R2, R15, O2). Deploys fail while a party is open (R19). |
| Guests | 10-character party codes (R3). 3 requests per device; +1s are free, one per song (R6). |
| Planner | Early skip = a manual skip before half the clip and after 3 s (R8, O11). Requests sit outside the plan (R18). |
| Catalogue | Daily India music chart plus a Haryanvi search (R9). The app writes its own note and card instead of importing the kit (R13). |
| Tests | Vitest (R14). Playwright for the guest request flow (R11). A real 20-minute rehearsal before each party (R17). |

### 3.8 Build order

| Step | What | Status |
|---|---|---|
| −1 | YouTube playback check | **Passed** for 20 Punjabi and Indian pop songs; 5 Haryanvi songs also played in `player/` |
| 0 | Clean naux's wording out of the kit | to do (T2) |
| 1 | Sign-in, Exportify import, curation | to do |
| 2 | Set builder and host party room | to do |
| 3 | Guest link: search, request, approve | to do; **first real party after this step** |
| — | Gate: talk to 3 hosts | the assignment from office hours |
| 4 | Event logging, re-tag list, trends | after the gate |
| 5 | Host #2 via the allowlist | after the gate |

---

## 4. naux.party vs Party room

| | naux.party | Party room (planned) |
|---|---|---|
| Catalogue | One shared catalogue curated by naux; 8 Haryanvi songs | Yours: your Spotify likes plus trends, Haryanvi first |
| Building the set | In the browser; a fixed set once approved | On the server; a rolling plan you can switch mid-party |
| Energy | Per song, set by naux (method unseen) | Per song, tagged by you 1–10; early skips flag songs for re-tagging |
| Guests | No part in a live party; requests go to naux's catalogue | Party link or QR code: request, +1, suggest; you approve |
| Playback | YouTube, two players | YouTube, one visible player (step −1 passed) |
| Accounts | Google; 1 free set, then a sign-in wall | Google; allowlisted hosts only |
| Sharing | Deep links from the SEO song lists | The party link (`/r/<code>`) |
| Feedback | Skips and jumps sent to the server to tune cuts | Skips feed your re-tag list; seeks logged |
| Growth | SEO song lists, seasonal banners | None in v1, by design |

---

## 5. What we can add to improve it

### 5.1 If YouTube is the problem: playback options

| Option | How it works | What you gain | Costs and risks | Verdict |
|---|---|---|---|---|
| **Stay on YouTube** (current plan) | Embedded player plays each clip | Nearly every Indian song, including Haryanvi; guests need nothing; free; 20/20 in our test | Ads are possible; the player must stay visible; no access to the audio for analysis; two players can't play at once; search quota | **Keep as the default** |
| **YouTube with a preloaded second player** | Load the next clip in a second visible player and swap at the end (what naux appears to do) | Near-gapless transitions | Never autoplay both at once; more state to manage | **Built in `player/`**; carry into step 2 |
| Spotify Web Playback SDK | Your Premium account plays in the browser | No ads; plays your liked songs directly | Premium required; development mode caps the app at 5 users; Spotify's policy appears to forbid segueing, mixing or overlapping its tracks, and commercial use needs written approval, so best-part clips and DJ features are likely off-limits *(verify)* | Not recommended |
| Apple MusicKit JS | Apple Music plays in the browser | No ads; large catalogue | Paid Apple Developer membership; listeners apparently need an Apple Music subscription; whether the licence (DPLA 3.3.6(D)) allows shared listening is unclear *(verify)* | Not recommended |
| Your own audio files | Songs you legally own, played with the Web Audio API | Real crossfades, gapless, works offline, no ads; energy and BPM can be measured from the audio | You need the files, and Indian music is rarely sold as files; plays only on your laptop | Optional "offline mode", later |
| JioSaavn, Gaana, Wynk, YouTube Music | — | — | No public playback API; unofficial APIs break their terms | No |

### 5.2 Product additions, ranked

**Must: these make it beat shuffle and naux**
1. **Host remote on your phone.** Run the room (skip, approve, switch moment) from your phone while the laptop just plays. This needs a controller role that never plays music, which fits R1.
2. **Haryanvi starter pack.** 100 Haryanvi songs, matched, tagged and embed-checked. Run the check page on them first. This is the gap naux can't fill.
3. **Fast tagging.** Keyboard shortcuts: 1–0 for energy, H/I/E for language, `[` and `]` for clip in and out. That takes tagging from about a minute a song to about 20 seconds.
4. **Near-gapless transitions** with the preloaded second player (§5.1). Working in `player/`.

**Should**

5. **Vibe buttons for guests** ("more energy", "slow it down"). These feed the one-tap moment prompt.
6. **Family-safe mode.** Hide songs you've tagged explicit, for weddings and Diwali with elders.
7. **Occasion presets** (Diwali, sangeet, birthday, gym) that preset languages, moment and energy.
8. **A language-mix slider** instead of a fixed 60/40.
9. **A party recap for guests:** what played, the most-requested songs, and links to the official videos.
10. **AI-suggested tags.** An LLM pre-fills energy and language for imported songs, and you confirm them (open question 3).

**Could**

11. **A view-only second screen** for a TV (R1 option B, left out of v1).
12. **Co-host:** a second allowlisted host controls the same party.
13. **A printable QR poster** for the party link.
14. **Saved sets and replay**, as naux has.
15. **Offline mode** from your own files (§5.1).

### 5.3 Infrastructure additions

- **CI on GitHub:** Vitest and Playwright on every push.
- **Error tracking** for the party room: Vercel's logs, or a free-tier error tracker.
- **Server-sent events** instead of 5-second polling, if parties grow past about 20 guests.
- **Rate limiting** on guest endpoints, per device and IP. The 3-request cap alone relies on a cookie.
- **A matching queue** that spreads YouTube searches across days to stay under quota, caches matches and prefers pasted links.
- **Backups:** Neon point-in-time restore (check the free-tier window), or a nightly `pg_dump`.
- **Privacy-friendly analytics:** Vercel Web Analytics, as naux uses, or a self-hosted tool.
- **A pre-party health check:** one button that checks the database, the YouTube quota left, and that tonight's songs still embed.

### 5.4 Don't build

- Anything that downloads or separates YouTube audio (against YouTube's terms).
- Unofficial JioSaavn or Spotify APIs.
- Copies of naux's catalogue, cut points or wording.
- Open sign-up before a second host exists (R16).

---

## 6. Suggested next steps

1. Run the check page on 20 Haryanvi picks, the real gap.
2. Do T2: clean naux's wording out of the kit.
3. Build steps 1–3, then host your first party on it.
4. Talk to 3 hosts; that conversation is the gate for steps 4–5.
5. Choose which "Must" items from §5.2 go into steps 2–3.

_Platform sources:_
- _[Spotify Web Playback SDK](https://developer.spotify.com/documentation/web-playback-sdk) (Premium required; commercial use needs approval)_
- _[Spotify developer policy](https://developer.spotify.com/policy/), plus a [forum quote](https://community.spotify.com/t5/Spotify-for-Developers/Question-regarding-no-mixing-policy/td-p/5282821) of its no-mixing clause_
- _[MusicKit on the web](https://js-cdn.music.apple.com/musickit/v1/index.html) (developer token, Apple Developer Program)_
- _[Apple forum: MusicKit JS 403 without a subscription](https://developer.apple.com/forums/thread/770821)_
- _[Apple forum: MusicKit JS and DPLA 3.3.6(D)](https://developer.apple.com/forums/thread/838157)_
