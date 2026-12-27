import type { SupabaseClient } from "@supabase/supabase-js";
import { loadPages } from "./load-pages.ts";

export type LibrarySource = { id: string; name: string; kind: string; short_code: string };
export type LibraryArtifact = {
  id: string; short_code: string; path: string | null; external_id: string | null;
  current_revision_id: string | null;
  exclude_from_library?: boolean;
};

export function loadLibrarySources(client: SupabaseClient): Promise<LibrarySource[]> {
  return loadPages((from, to) => client.from("sources")
    .select("id,name,kind,short_code").order("id").range(from, to), "Could not load imported sources.");
}

export function loadLibraryArtifacts(client: SupabaseClient, sourceId: string): Promise<LibraryArtifact[]> {
  return loadPages((from, to) => client.from("source_artifacts")
    .select("id,short_code,path,external_id,current_revision_id,exclude_from_library").eq("source_id", sourceId)
    .order("id").range(from, to), "Could not load saved source items.");
}

export async function loadLatestRepositoryItems(client: SupabaseClient, sourceId: string) {
  const { data: run, error } = await client.from("source_imports").select("id,commit:repository_origin->>commit").eq("source_id", sourceId)
    .not("repository_origin", "is", null).order("accepted_at", { ascending: false }).order("id").limit(1).maybeSingle();
  if (error) throw new Error("Could not load the latest repository import.");
  if (!run) return null;

  const rows = await loadPages((from, to) => client.from("source_import_items").select("artifact_id,revision_id,path")
    .eq("import_id", run.id).order("artifact_id").range(from, to), "Could not load files from the latest repository import.");
  const items = new Map<string, { revision_id: string; path: string }>(rows.map(({ artifact_id, revision_id, path }) => [artifact_id, { revision_id, path }]));
  return { items, commit: typeof run.commit === "string" ? run.commit : null };
}

export function selectLibraryArtifacts(artifacts: LibraryArtifact[], latest: ReadonlyMap<string, { revision_id: string; path: string }> | null) {
  return artifacts.flatMap(artifact => {
    if (artifact.exclude_from_library) return [];
    if (!latest) return [artifact];
    const accepted = latest.get(artifact.id);
    return accepted ? [{ ...artifact, path: accepted.path, current_revision_id: accepted.revision_id }] : [];
  });
}
