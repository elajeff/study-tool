import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { loadCourseSteps } from "../src/lib/course-queries.ts";

test("lesson loading reads one course and attaches the module key", async () => {
  const client = createClient("http://example.test", "synthetic-key", { auth: { persistSession: false }, global: { fetch: async input => {
    const url = new URL(String(input));
    assert.equal(url.pathname, "/rest/v1/course_steps");
    assert.equal(url.searchParams.get("module.course_id"), "eq.course-a");
    return Response.json([{ row_id: "lesson", id: "M01.S1", module: { key: "M01" }, completed_at: null }]);
  } } });
  assert.deepEqual(await loadCourseSteps(client, "course-a"), [{ row_id: "lesson", id: "M01.S1", module_key: "M01", completed_at: null }]);
});
