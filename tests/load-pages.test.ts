import test from "node:test";
import assert from "node:assert/strict";
import { loadPages } from "../src/lib/load-pages.ts";

const rows = Array.from({ length: 501 }, (_, index) => index);

test("loading continues past a full page", async () => {
  assert.deepEqual(await loadPages(async (from, to) => ({ data: rows.slice(from, to + 1), error: null }), "failed"), rows);
});

test("a later page failure does not return partial results", async () => {
  await assert.rejects(loadPages(async (from, to) => from ? { data: null, error: {} } : { data: rows.slice(from, to + 1), error: null }, "Could not load."), /Could not load/);
});
