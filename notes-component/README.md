# Notes component

A notes panel for React 19 / Next.js 15 / Tailwind 4: search, create, pin and delete notes, with autosave. It stores notes in the browser by default and can optionally sync to Supabase. Written from scratch. naux.party, the requested reference, has no notes panel. Its "note" is a one-line caption the app writes on the set review screen (§1). [SET_NOTE.md](SET_NOTE.md) covers that caption, and `set-note.ts` with `SetSummary.tsx` build it. Nothing here comes from naux.party's code.

| File | What it is |
|---|---|
| [SET_NOTE.md](SET_NOTE.md) | Breakdown and build guide for the naux.party set note |
| [set-note.ts](set-note.ts), [SetSummary.tsx](SetSummary.tsx) | The set note: padding note, link note, read-once replay, and the summary UI |
| [set-note.test.mjs](set-note.test.mjs) | Unit tests for `set-note.ts` |
| [notes-core.ts](notes-core.ts) | Note type, sort/search, storage interface, localStorage adapter. No React. |
| [notes-core.test.mjs](notes-core.test.mjs) | Unit tests (`node --test`, Node 24+) |
| [useNotes.ts](useNotes.ts) | React hook: state, debounced autosave, save on tab close, retry on failure |
| [Notes.tsx](Notes.tsx) | The UI component |
| [supabase-notes.sql](supabase-notes.sql), [supabase-notes.ts](supabase-notes.ts) | Optional per-user sync |

## 1. What naux.party actually is

naux.party is a party-music "aux" app, not a notes app. It is a Next.js site (Turbopack build) on Vercel, styled with Tailwind, and it plays songs through two YouTube IFrame players. Signed-in features are saved sets, song requests and an events feed.

| Evidence | Found in | Shows |
|---|---|---|
| `/_next/static/chunks/turbopack-0yz_jtdpki98k.js` + 10 more chunks; `/_vercel/insights/script.js` | page load | Next.js, Turbopack, Vercel |
| `youtube.com/iframe_api`, two `youtube.com/embed` frames, console `[NAUX] Both players ready.` | page load | playback via YouTube IFrame API |
| `GET /api/me` → 200; strings `/api/sets`, `/api/requests`, `/api/events`, `/api/auth/google` | page load, app chunks | session check, back-end routes |
| class strings such as `mt-3 text-xl text-lime` | chunk `0yeca2llo2xci.js` | Tailwind CSS |
| `/notes`, `/note`, `/notepad`, `/app`, `/api/notes` all 404 | direct requests | no notes route |
| `plan.note` shown in lime under the song count on the set review screen | chunk `0yeca2llo2xci.js` | **the "notes feature"**, a caption the app writes ([SET_NOTE.md](SET_NOTE.md)) |
| keys `naux.replay`, `naux.pendingSet`, `naux.freeSetsUsed` in code; none present on a signed-out load | chunk, REA storage inventory | storage is written only after user actions |

REA evidence: `ev_330cb1a3…` (2026-11-07), `ev_848125fe…` (2026-11-08); chunks fetched again on 2026-11-08. **Not covered:** signed-in screens, and the paths `robots.txt` disallows (`/admin`, `/review`, `/test`, `/preview`, `/sets`).

**How the real feature differs from the panel built here.**
- The app writes the note; users can't type or edit it.
- There's one line per set, not a list of notes.
- It's never saved or synced; it's rebuilt with each set.
- It has no search, pin, delete or autosave.

`set-note.ts` and `SetSummary.tsx` match the real feature. `Notes.tsx` is a different, larger feature; keep it only if you want user-written notes.

## 2. Architecture

Three layers, each replaceable on its own:

```
keystroke → update() → React state (UI updates instantly)
                     → pending edits → 500 ms quiet → storage.put(note)
tab hidden / closed  → save pending edits immediately
```

- **Core (`notes-core.ts`)** is plain TypeScript, so a Vue or Svelte version can reuse it unchanged. Storage sits behind a three-method interface (`list`, `put`, `remove`).
- **Hook (`useNotes.ts`)** holds the list in memory and debounces saves. If a save fails, the edit stays queued and is retried on the next change; the text never disappears from the screen.
- **UI (`Notes.tsx`)** shows search and the list on the left and a title/body editor on the right, with pin, delete (with confirmation) and a `Saving… / Saved` status announced to screen readers. On phones the two panes stack.

Two design choices worth keeping:

- **Local-first.** The UI never waits for the network, so it works offline and when signed out.
- **One storage key per note** (`notes:v1:<id>`). If all notes were saved as one JSON array, two open tabs would overwrite each other's notes. With one key per note they can't. The tests cover this.

## 3. Build it, step by step

1. **Copy** `notes-core.ts`, `useNotes.ts` and `Notes.tsx` into your app, for example `components/notes/`. You only need React 18+ and Tailwind.
2. **Render it** on a page:

   ```tsx
   // app/notes/page.tsx
   import { Notes } from "@/components/notes/Notes";

   export default function NotesPage() {
     return (
       <main className="mx-auto max-w-4xl p-4">
         <Notes />
       </main>
     );
   }
   ```

   `Notes.tsx` is a client component (`"use client"`), and the adapter only touches `localStorage` inside effects, so server rendering is safe; the server sends "Loading notes…".
3. **Run the tests:** `node --test notes-component/notes-core.test.mjs` (Node 24+ runs the `.ts` import directly).
4. **Optional: sync per user with Supabase.** Apply [supabase-notes.sql](supabase-notes.sql). If your project keeps numbered migrations, add it as a new one. Then pass the adapter:

   ```tsx
   "use client";
   import { useState } from "react";
   import { createClient } from "@supabase/supabase-js";
   import { Notes } from "@/components/notes/Notes";
   import { supabaseNotes } from "@/components/notes/supabase-notes";

   export function SyncedNotes() {
     const [storage] = useState(() =>
       supabaseNotes(createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)),
     );
     return <Notes storage={storage} />;
   }
   ```

   This relies on users being signed in with **Supabase Auth**, because the row-level security policy checks `auth.uid()`. If your app signs users in another way, implement `NotesStorage` with `fetch` calls to your own API route that checks the user. Only `notes-core.ts` defines the interface; nothing else changes.
5. **Customize:** change the save delay with `useNotes(storage, 1000)`, restyle with the Tailwind classes, or add fields such as tags by extending `Note` and `NotePatch`.

## 4. Stack options and libraries

| Need | Used here | When to switch |
|---|---|---|
| UI | React 19 (Next.js 15 or Vite) | Vue/Svelte: keep `notes-core.ts` and rewrite the hook and view |
| Browser storage | `localStorage` (about 5 MB per site) | Large notebooks or attachments: IndexedDB via `idb-keyval` or Dexie (both Apache-2.0) |
| Sync | none, or Supabase (`supabase-notes.*`) | Your own API route; Yjs (MIT) for real-time co-editing |
| Rich text | plain `<textarea>` | Tiptap core or Lexical (both MIT) |
| Markdown preview | none | `react-markdown` + `rehype-sanitize` (both MIT) |
| Search | substring match | MiniSearch (MIT) for ranked or fuzzy search; Postgres full-text search once synced |

Everything listed is open source with no paid tier required. Supabase has a free tier and can be self-hosted.

## 5. Security, performance and licensing

**Security**
- React renders note text as plain text, so a note can't inject HTML. If you add Markdown or rich text, sanitize the rendered output (`rehype-sanitize` or DOMPurify), and never pass raw note text to `dangerouslySetInnerHTML`.
- `localStorage` is readable by any script on your domain and persists on shared computers. Don't keep secrets in notes, and if notes are per-user, clear the `notes:v1:*` keys on sign-out.
- With Supabase, row-level security is the access control: the policy limits every row to its owner. Use the anon key in the browser, never the service-role key.
- The SQL caps note bodies at 100,000 characters. Add the same limit in any API you put in front of it.

**Performance**
- Saves are debounced (500 ms) and write only the note that changed.
- Sorting and search run in memory over all notes, which is fine up to a few thousand. Beyond that, use IndexedDB with MiniSearch, or query Postgres; the SQL already creates an index on `(user_id, updated_at)`.
- `localStorage` writes are synchronous, so very long notes (100 KB or more) can make typing stutter. IndexedDB avoids that.

**Licensing.** This code was written from scratch and copies nothing from naux.party; use it under your project's license. All the libraries listed above are MIT or Apache-2.0.

## 6. What was verified

- `node --test`: 6 of 6 pass (sorting, search, title fallback, adapter round-trip, corrupted entries skipped, two tabs saving different notes).
- Set note: 5 of 5 `set-note.test.mjs` tests pass. `set-note.ts` and `SetSummary.tsx` type-check under `strict` (TypeScript 5.9, React 19). `SetSummary` was rendered with `react-dom/server` for three cases: padded set, link note with an HTML payload (escaped), and a missing song id (skipped, not counted). It has not been rendered in a browser.
- All `.ts`/`.tsx` files type-check under `strict` with React 19.3, TypeScript 5.9 and supabase-js 2.119.
- In Chrome, in a Vite 8 + React 19 (StrictMode) + Tailwind 4.3 app, the following worked: create a note; autosave reaching "Saved"; pinned notes moving to the top; case-insensitive search with an empty state; notes persisting after a reload; an edit typed less than 500 ms before a reload still saved; with storage made to fail, the error message showed, the text stayed, and the next keystroke saved everything; delete with confirmation; the stacked layout at 375 px width.
- **Not run:** the Supabase adapter and SQL against a real database, and the component inside Next.js itself (it has only run under Vite).
