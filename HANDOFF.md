# naux.party "notes" feature: handoff and replication kit

_Updated 2026-11-08. Standalone project. Everything is in this `naux-party/` folder: this file, `CLAUDE.md` (rules for agents), `notes-component/` (code and guides) and `evidence/` (what was captured from the site). It is not part of, and doesn't depend on, any other project in this folder._

## 1. The original prompt (verbatim)

Pasted by the user on 2026-11-07. Copy it as-is to rerun the original task.

```text
Reverse engineer the notes feature of https://www.naux.party/ and outline how to build a similar component for my project.

**Role & stance**  
You are a software analyst and development guide who provides clear, ethical explanations and step‑by‑step implementation advice.

**Task**  
1. Analyze the linked website to determine how its notes feature is implemented.  
2. Summarize the underlying technologies, architecture, and user‑interface patterns.  
3. Present any observable evidence (e.g., network requests, HTML structure, script behavior) that supports your analysis.  
4. Provide a detailed plan, including design considerations, technology stack options, and code snippets, to create a comparable notes feature for my project.

**Context**  
The target is the notes app component on https://www.naux.party/. I need a complete understanding of its operation to replicate the functionality in my own application.

**Inputs available**  
- URL: https://www.naux.party/

**Output requirements**  
- A concise overview of the feature’s architecture and tech stack.  
- Evidence points (e.g., API endpoints, DOM elements, script files) with brief descriptions.  
- A step‑by‑step implementation guide, including sample code (HTML/CSS/JavaScript or framework‑specific snippets) and recommended libraries.  
- Any security, performance, or licensing considerations to keep in mind.  
- Use a clear, instructional tone; keep each section under 300 words.

**Constraints / Do-nots**  
- Do not copy proprietary source code or violate copyright.  
- Do not provide instructions for illegal scraping or bypassing security measures.  
- Avoid recommending unlicensed or paid third‑party services unless explicitly requested.  
- Keep all advice within the bounds of open‑source or publicly documented techniques.

**Examples / References**  
- None provided.

**Execution checklist**  
- [ ] Identify front‑end technologies (HTML, CSS, JS framework).  
- [ ] Detect back‑end interactions (API calls, data storage).  
- [ ] List observable evidence with URLs or file names.  
- [ ] Draft a modular implementation plan with code snippets.  
- [ ] Highlight security and licensing considerations.

**Conflict resolution**  
If any requirement conflicts with the constraints (e.g., requesting exact source code), prioritize the constraints and provide a high‑level description instead.
```

## 2. Status

**Feature confirmed (2026-11-08)** from the user's screenshot and a signed-out walk through the public site in Chrome: the naux.party "note" is a one-line, read-only caption (`plan.note`, lime `#c8ff00` text) on the set review screen. It sits between the song count and the YouTube line, above the song list and APPROVE & PLAY. No other public page has user-written notes. The app writes it in three cases:
- a short set padded with "close match" songs;
- a set opened from a shared `/?set=<name>&lang=…` link;
- a saved set replayed once from browser storage ("Your saved set").

It is never saved or synced. The breakdown, in the prompt's required format, is in `notes-component/SET_NOTE.md`: each section is under 300 words.

**Browser check (2026-11-08):** `SetSummary.tsx` was bundled with esbuild and rendered in Chrome in five cases: padded, full (no note), shared link, replay with an unknown id, and a hostile `<img onerror>` link name. All five came out as expected, with no console errors and no injected element. The check found one bug, now fixed: the heading id was hard-coded, so two summaries on one page clashed. It now comes from `useId`. The test harness was a throwaway and was not kept.

**Site walk (2026-11-08):** results are in `SET_NOTE.md` §2. They led to one code change: `padSet` now names where the added songs came from, like the site's note (12 tests pass).

**Still open:**
- Signed-in screens and `/sets` (blocked by `robots.txt`) were never seen.
- The player screen was never opened: APPROVE & PLAY would use the one free set in the user's Chrome. The JS shows it doesn't use the note.
- Nothing in `notes-component/` is committed.

## 3. What naux.party is (product spec)

"Observed" means seen on the public site or in its shipped JS. "Inferred" means guessed from code or names.

| Area | What it does | Basis |
|---|---|---|
| Purpose | Party-music "aux" app: the user builds a set of songs and plays it | observed |
| Set builder | A 4-step wizard: 1. languages, multi-select, with song counts (on 2026-11-08: Hindi 718, Punjabi 515, English 127, Tamil/Telugu 11, Garba/Gujarati 25; Haryanvi/Bhojpuri "coming soon"); 2. an optional kind per language (e.g. Kuthu, Mass); 3. the moment in the night (warming up, peak, winding down, only bangers), where picking one moves on; 4. crowd size (4–6, 10–20, 20+) | observed |
| Review screen | Heading, "N songs · about M minutes with the cuts", the note, a YouTube line, then numbered rows, each with a drag handle, title and artists, an energy meter, the clip it plays (e.g. 0:12–0:54) and a remove button, then APPROVE & PLAY. Set size isn't capped (385 songs seen), and song picks vary from build to build. | observed |
| Short sets | Under 10 matching songs → padded with up to `10 − n` songs of similar energy, tagged "close match" | observed |
| Sharing | `/?set=<name>&lang=…&kind=…` opens a set; the URL is cleaned with `history.replaceState`. The "play this as a set" button on each `/songs/<list>` page makes these links. | observed |
| Song lists | `/songs`: SEO lists by language and mood, with each song's "best part" time | observed |
| Playback | YouTube IFrame API with two embedded players (`[NAUX] Both players ready.`) | observed; that two players are for gapless or crossfade play is inferred |
| Accounts | Google sign-in (`/api/auth/google`, `/api/auth/logout`), session check `GET /api/me` | observed |
| Free limit | Signed-out users get 1 free set, counted in `localStorage["naux.freeSetsUsed"]` | observed (JS) |
| Saved sets | A set built before sign-in is kept as `naux.pendingSet`, then `POST /api/sets`; rename via `PATCH /api/sets {id, name}`; replay via `naux.replay` | observed (JS); `/sets` page itself not seen |
| Song requests | "Missing a song? Request it" opens a one-field form → `/api/requests` (not submitted) | observed |
| Playback events | Skips, jumps and full plays are logged locally and sent to `POST /api/events` (keepalive) to tune each song's cut; the privacy page calls this "party feedback" | observed (JS + privacy page) |
| Other | Route `/tune` | string only; not opened |
| Stack | Next.js (Turbopack build), React, Tailwind CSS, Vercel hosting + Web Analytics | observed |

## 4. How the evidence was gathered (so it can be repeated)

1. **Scripted signed-out load** with REA `capture_browser_scenario` in a throwaway Chrome profile. It recorded network, storage, the accessibility tree and a screenshot. Evidence `ev_330cb1a374e6…` (2026-11-07); REA no longer retains it.
2. **First-party JS:** downloaded and searched for `/`, `/songs`, `/sets` and `/tune`. On 2026-11-08 the 11 chunks `/` loads were fetched again. The note logic is all in `/_next/static/chunks/0yeca2llo2xci.js`. Local copies of all 11 chunks are in `evidence/naux-site-files/`.
3. **Routes:** read `robots.txt` and `sitemap.xml`. `/notes`, `/note`, `/notepad`, `/app` and `/api/notes` all return **404**. `robots.txt` disallows `/api/`, `/admin/`, `/review`, `/test`, `/preview` and `/sets`; those were deliberately **not** crawled.
4. **Signed-in attempt:** a separate debug Chrome was opened for the user to sign in, then inspected passively with REA `inspect_web_page` (evidence `ev_848125fe2229…`, saved in `evidence/rea-evidence-bundle.json`). It was still signed out, so no signed-in screen has been observed.

**To observe a signed-in screen:**
- Chrome 136+ ignores `--remote-debugging-port` on the default profile, so launch a separate instance:
  ```bash
  open -na "Google Chrome" --args --user-data-dir=<new empty folder> --remote-debugging-port=9222 --no-first-run https://www.naux.party/
  ```
- The **user** signs in themselves; never enter their credentials. Google may refuse sign-in in a debugging-enabled browser; if so, use screenshots.
- Then observe passively, without clicking or navigating in their session:
  - REA `list_browser_targets` (`cdp_endpoint: http://127.0.0.1:9222`);
  - then `inspect_web_page` (with `include_accessibility_text`, `include_storage_keys`, `include_json_body_shapes`, `include_script_sources`), or `observe_web_session` while the user acts.
- Afterwards close that Chrome and delete its profile folder.

**REA call shapes that worked:**
- `capture_browser_scenario`:
  - `browser: {mode: "launch", executable_path: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"}`
  - `start_url: {url: …}`
  - `actions: [{step_id, action: "wait_for", timeout_ms, locator: {kind: "css", selector}, state: "visible"}]`
  - `capture: {at_end: ["url","accessibility","storage","screenshot"], events: ["network","console","page-errors"]}`
  - To keep script bodies, add `capture.network.response_body: true` and raise `capture.limits.max_network_body_bytes`. Then run `rea export-web-scripts <capture.json> <new dir>`.
- Large results overflow the chat. Run the CLI to a file instead: `npx -y rea-agents@6.8.0 <command> <input.json> --format json > out.json` (with Node 24 first on `PATH`, see §7).

## 5. What's in the kit

| File (in `notes-component/`) | What it is | Matches naux.party? |
|---|---|---|
| `SET_NOTE.md` | Breakdown and build guide in the prompt's format | yes |
| `set-note.ts` | `padSet` (pad a short set and write the note), `linkNote` (note from a shared link), `takeOnce` (read-once storage) | yes |
| `SetSummary.tsx` | Review card that shows the note and tags "close match" songs | yes |
| `set-note.test.mjs` | 6 tests: `node --test notes-component/set-note.test.mjs` (Node 24+) | — |
| `notes-core.ts`, `useNotes.ts`, `Notes.tsx`, `supabase-notes.sql`, `supabase-notes.ts`, `notes-core.test.mjs` | A full notes panel with search, pin and autosave, plus optional Supabase sync. Built before the real feature was identified. | **no**; keep only if you want notes people write themselves |
| `README.md` | Guide for the notes panel; §1 compares it with naux.party | — |
| `../evidence/` | naux.party's own files and the REA records. Use them only to check findings; see `evidence/README.md`. | — |

All code was written from scratch from observed behaviour. Nothing was copied from naux.party.

## 6. Replicate it with your own twist

1. **Start a new folder or repo** and copy `notes-component/` and this file into it. Leave `evidence/` behind: it is naux.party's code. For Next.js: `npx create-next-app@latest` (React and Tailwind are its defaults). Copy `set-note.ts` and `SetSummary.tsx` into `components/sets/` and follow `SET_NOTE.md` §3.
2. **Decide where your twist goes.** Each row of §3 is a separate part you can keep, change or drop:
   - **Catalog:** naux groups YouTube songs by language.
   - **Matching:** the padding threshold of 10 and "similar energy" are arguments to `padSet`.
   - **Note:** add your own note cases where the plan is built.
   - **Sharing:** the link format is yours.
   - **Playback:** use any player you're allowed to embed. The YouTube IFrame API comes with YouTube's API terms.
   - **Accounts and free limit:** enforce limits on the server, not only in `localStorage`.
3. **Run the prompt below** in a fresh thread to get a plan for your version. Point it at this file so it doesn't redo the research.

**Reusable prompt template** (fill in the brackets):

```text
Reverse engineer the [FEATURE] of [TARGET URL] and outline how to build my own version for [MY PROJECT, one line].

My twist: [what I want different: audience, content, platform, rules, business model].

Start from: [this handoff file / existing code, if any]. Don't redo research it already covers.

Role: you are a software analyst and development guide who gives clear, ethical explanations and step-by-step implementation advice.

Task
1. Analyze the site to find how the feature works. If it's behind sign-in, I'll sign in myself or send screenshots.
2. Summarize the technologies, architecture and UI patterns.
3. Show the evidence (network requests, HTML structure, script behaviour) and mark what was observed versus inferred.
4. Give a plan with design choices, stack options and original code for my version, including my twist.

Output, each section under 300 words
- Architecture and tech stack overview
- Evidence points (API endpoints, DOM elements, script files) with brief descriptions
- Step-by-step build guide with sample code and recommended libraries
- Security, performance and licensing considerations
- What my twist changes, and what stays the same

Constraints
- Don't copy proprietary source code or UI text; write original code.
- No illegal scraping, nothing robots.txt disallows, and no bypassing sign-in or other security.
- Only open-source or publicly documented techniques; no paid or unlicensed services unless I ask.
- If a requirement conflicts with these constraints, follow the constraints and give a high-level description instead.
```

## 7. Environment gotchas

- **REA 6.8.0 needs Node ≥ 24.22.1.**
  - Node v24.22.2 is at `~/.local/node-v24.22.2-darwin-arm64/bin`, and every agent's REA MCP entry already puts it first on `PATH`.
  - The default `node` on `PATH` is 22.22.0, so for CLI use prefix `PATH="$HOME/.local/node-v24.22.2-darwin-arm64/bin:$PATH"`.
- **iCloud offloading:** `~/Documents` syncs with iCloud and the disk is nearly full.
  - Some files are offloaded until opened (currently `useNotes.ts`, `supabase-notes.sql` and `supabase-notes.ts`), and reads can be slow or time out.
  - Do heavy work in a scratch folder.

## 8. Next steps

1. ~~Get the user's screenshot.~~ Done 2026-11-08: it shows the set caption.
2. ~~Render `SetSummary.tsx` in a browser.~~ Done 2026-11-08 (see §2).
3. If signed-in behaviour matters (`/sets`, replay), observe it with the user signed in (§4). Share links are now covered.
4. Optional: the note's "slow"/"upbeat" word isn't in the kit; add it to `paddedNote` if wanted.
5. Keep facts and guesses separate, cite evidence, and say what wasn't covered.
