import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { loadLibrarySources, loadLibraryArtifacts } from "../src/lib/library-queries.ts";

test("Library items stay scoped to the selected source", async () => {
  const client = createClient("http://example.test", "fixture", { auth: { persistSession: false }, global: { fetch: async input => {
    const url = new URL(String(input));
    assert.equal(url.pathname, "/rest/v1/source_artifacts");
    assert.equal(url.searchParams.get("source_id"), "eq.selected-source");
    return Response.json([]);
  } } });
  assert.deepEqual(await loadLibraryArtifacts(client, "selected-source"), []);
});

test("a failed source lookup is an error, not an empty Library", async () => {
  const client = createClient("http://example.test", "fixture", { auth: { persistSession: false }, global: {
    fetch: async () => Response.json({ message: "Unavailable" }, { status: 400 }) } });
  await assert.rejects(loadLibrarySources(client), /Could not load imported sources/);
});
