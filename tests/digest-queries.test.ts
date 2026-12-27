import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { loadLibraryDigests } from "../src/lib/digest-queries.ts";

test("digest revision filters stay within request-line limits across UUID batches", async () => {
  const sizes: number[] = [];
  const ids = Array.from({ length: 101 }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`);
  const client = createClient("http://example.test", "fixture", { auth: { persistSession: false }, global: { fetch: async input => {
    const url = new URL(String(input));
    sizes.push(url.searchParams.get("revision_id")!.slice(4, -1).split(",").length);
    assert.ok(url.href.length < 5000);
    return Response.json([]);
  } } });
  assert.deepEqual(await loadLibraryDigests(client, ids), []);
  assert.deepEqual(sizes, [100, 1]);
});
