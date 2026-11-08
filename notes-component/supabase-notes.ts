import type { SupabaseClient } from "@supabase/supabase-js";
import type { Note, NotesStorage } from "./notes-core";

type Row = { id: string; title: string; body: string; pinned: boolean; created_at: number; updated_at: number };

// Use with the browser client (anon key + signed-in session). Row-level security does the access control.
export function supabaseNotes(db: SupabaseClient): NotesStorage {
  return {
    async list() {
      const { data, error } = await db
        .from("notes")
        .select("id,title,body,pinned,created_at,updated_at")
        .returns<Row[]>();
      if (error) throw error;
      return data.map((r) => ({
        id: r.id,
        title: r.title,
        body: r.body,
        pinned: r.pinned,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }));
    },
    async put(n: Note) {
      const { error } = await db.from("notes").upsert({
        id: n.id,
        title: n.title,
        body: n.body,
        pinned: n.pinned,
        created_at: n.createdAt,
        updated_at: n.updatedAt,
      });
      if (error) throw error;
    },
    async remove(id: string) {
      const { error } = await db.from("notes").delete().eq("id", id);
      if (error) throw error;
    },
  };
}
