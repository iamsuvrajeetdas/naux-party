-- Optional: per-user notes in Supabase. Run once in the SQL editor.
create table if not exists public.notes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null default '',
  body text not null default '' check (length(body) <= 100000),
  pinned boolean not null default false,
  created_at bigint not null, -- ms since epoch, same as Note.createdAt
  updated_at bigint not null
);

alter table public.notes enable row level security;

-- Each signed-in user can only read and write their own rows.
create policy "notes are private to their owner" on public.notes
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create index if not exists notes_user_updated on public.notes (user_id, updated_at desc);
