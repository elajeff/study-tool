import type { SupabaseClient } from "@supabase/supabase-js";
import { loadPages } from "./load-pages.ts";
import type { LibraryDigest } from "./library-digest.ts";

export async function loadLibraryDigests(client: SupabaseClient, revisionIds: string[]): Promise<LibraryDigest[]> {
  const records: LibraryDigest[] = [];
  for (let start = 0; start < revisionIds.length; start += 100) {
    records.push(...await loadPages<LibraryDigest>((from, to) => client.from("source_digests").select("id,revision_id,path,context,summary")
      .in("revision_id", revisionIds.slice(start, start + 100)).order("created_at", { ascending: false }).order("id").range(from, to),
      "Could not load saved digests. Check migration 015."));
  }
  return records;
}
