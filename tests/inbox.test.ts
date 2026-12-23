import test from "node:test";
import assert from "node:assert/strict";
import { parseInbox } from "../src/lib/inbox.ts";
import { prepareInboxImport } from "../src/lib/inbox-import.ts";
import { createClient } from "@supabase/supabase-js";

const exportId = "X" + "a".repeat(64);
const course = { format: "study-course/1", export_id: exportId, title: "Seeds", goal: "Grow", target: "Grow independently", assumed_level: "Beginner",
 modules: [{ id: "M01", title: "First", outcome: "Sow", proof: "Sow alone", needs: [], sources: ["V1/N001"], steps_estimate: 3 }], not_covered: [], open_questions: [] };
const digest = { format: "study-digest/1", export_id: exportId, items: [{ id: "V1/N001", summary: 'Keep the exact punctuation ,} and \"quotes\".' }] };

test("a course start validates its first plan against the enclosed outline without a saved course ID", async () => {
 const manifest = { export_id: exportId, items: [{ id: "V1/N001" }] };
 const client = createClient("http://example.test", "fixture", { auth: { persistSession: false }, global: { fetch: async (input, init) => {
  assert.equal(new URL(String(input)).pathname, "/rest/v1/library_exports");
  assert.equal(init?.method, "GET");
  return Response.json({ manifest });
 } } });
 const step = { id: "M01.S1", kind: "example", goal: "Compare two seed depths", sources: ["V1/N001"], done_when: "Explain the difference" };
 const start = { format: "study-course-start/1", course, first_steps: [step] };
 const prepare = (value: unknown) => prepareInboxImport(client, parseInbox(JSON.stringify(value)).blocks);
 assert.deepEqual(await prepare(start), [{ kind: "course", course, first_steps: [step] }]);
 await assert.rejects(prepare({ ...start, first_steps: [{ ...step, sources: ["V1/N999"] }] }), /unknown Library item/);
});

test("module intake accepts its own plan and summaries while rejecting a different workflow or identity", () => {
 const expected = { courseId: "saved-course", moduleId: "M01" };
 const plan = { format: "study-module/1", course_id: expected.courseId, module: "M01", export_id: exportId };
 const fence = (value: unknown) => `\`\`\`json\n${JSON.stringify(value)}\n\`\`\``;
 assert.deepEqual(parseInbox(fence(plan) + "\n" + fence(digest), expected).blocks.map(block => block.kind), ["module", "digest"]);
 for (const wrong of [course, { ...plan, course_id: "other-course" }, { ...plan, module: "M02" }])
  assert.throws(() => parseInbox(fence(wrong), expected), /Nothing was saved/);
 assert.throws(() => parseInbox(fence(plan) + "\n" + fence({ ...digest, export_id: "other" }), expected), /Nothing was saved/);
});

test("lesson-plan batches accept raw or fenced arrays and name missing or duplicate modules", () => {
 const scope = { courseId: "saved-course", moduleIds: ["M01", "M02"] };
 const first = { format: "study-module/1", course_id: scope.courseId, export_id: exportId, module: "M01" };
 const second = { ...first, module: "M02" };
 const raw = JSON.stringify([first, second]);
 assert.equal(parseInbox(raw, scope).blocks.length, 2);
 assert.equal(parseInbox("[Download]\n```json\n" + raw + "\n```", scope).blocks.length, 2);
 assert.throws(() => parseInbox(JSON.stringify([first]), scope), /Missing plans for M02/);
 assert.throws(() => parseInbox(JSON.stringify([first, first]), scope), /more than one plan for M01/);
 assert.throws(() => parseInbox(JSON.stringify([first, { ...second, course_id: "other" }]), scope), /different course/);
 assert.throws(() => parseInbox(JSON.stringify([first, course]), scope), /only study-module objects/);
});

test("Inbox finds multiple supported fences and removes trailing commas without altering quoted text", () => {
 const raw = `Prose\n\`\`\`json\n${JSON.stringify(course)}\n\`\`\`\n\`\`\`study-digest\n${JSON.stringify(digest).replace(/}$/, ',}')}\n\`\`\`\n\`\`\`json\n{"ordinary":1}\n\`\`\``;
 const parsed = parseInbox(raw);
 assert.deepEqual(parsed.blocks.map(block => block.kind), ["course", "digest"]);
 assert.equal(parsed.blocks[1].value.items && JSON.stringify(parsed.blocks[1].value), JSON.stringify(digest));
 assert.equal(parsed.ignored, 1);
 assert.equal(parseInbox(JSON.stringify(course)).blocks[0].kind, "course");
});

test("course JSON imports from an unlabelled fence or a differently written JSON label", () => {
 for (const label of ["", "JSON", "json title=course"])
  assert.equal(parseInbox(`Here it is:\n\`\`\`${label}\n${JSON.stringify(course)}\n\`\`\``).blocks[0].kind, "course");
 assert.throws(() => parseInbox("```\nclass Main {}\n```"), /No supported/);
});

test("truncated or mislabeled blocks cannot be silently skipped; nested code examples are not imports", () => {
 for (const text of [`\`\`\`study-course\n${JSON.stringify(course)}`, `\`\`\`study-course\n{\n\`\`\``, `\`\`\`study-digest\n${JSON.stringify(course)}\n\`\`\``])
  assert.throws(() => parseInbox(text), /closed|JSON|disagrees/);
 const nested = `\`\`\`\`markdown\n\`\`\`json\n${JSON.stringify(course)}\n\`\`\`\n\`\`\`\`\n`;
 assert.throws(() => parseInbox(nested), /No supported/);
 assert.throws(() => parseInbox(`\`\`\`json\n${JSON.stringify(course)}\n\`\`\`\n\`\`\`study-course\n[]\n\`\`\``), /JSON object/);
 assert.throws(() => parseInbox(`\`\`\`json\n${JSON.stringify(course)}\n\`\`\`\n\`\`\`json\n{"format":"study-future/1"}\n\`\`\``), /Unsupported/);
 assert.throws(() => parseInbox("\0".repeat(1024*1024+1)), /at most 1 MiB/);
 assert.throws(() => parseInbox(Array(21).fill(`\`\`\`json\n${JSON.stringify(course)}\n\`\`\``).join("\n")), /at most 20/);
});

test("mixed imports reuse existing validators and one exact saved manifest; no writes happen during preparation", async () => {
 const requests: URL[] = [];
 const manifest = { format: "study-export/3", export_id: exportId, sources: [], maps: [], items: [{ id: "V1/N001" }] };
 const client = createClient("http://example.test", "fixture", { auth: { persistSession: false }, global: { fetch: async (input, init) => {
  const url = new URL(String(input)); requests.push(url); assert.equal(init?.method, "GET");
  return new Response(JSON.stringify({ manifest }), { headers: { "Content-Type": "application/json" } });
 } } });
 const parsed = [{ kind: "course" as const, value: course }, { kind: "digest" as const, value: digest }];
 const prepared = await prepareInboxImport(client, parsed);
 assert.deepEqual(prepared.map(block => block.kind), ["course", "digest"]);
 assert.equal(requests.length, 1);
 await assert.rejects(prepareInboxImport(client, [{ kind: "digest", value: { ...digest, items: [{ id: "V1/N999", summary: "Unknown" }] } }]), /IDs/);
});

test("module preparation requires owned saved identities and rejects a missing snapshot", async () => {
 const courseId = "00000000-0000-4000-8000-000000000001";
 const plan = { format: "study-module/1", course_id: courseId, export_id: exportId, module: "M01", steps: [{ id: "M01.S1", kind: "exercise", goal: "Sow seeds", sources: ["general"], done_when: "Explain without hints" }] };
 let available = true;
 const client = createClient("http://example.test", "fixture", { auth: { persistSession: false }, global: { fetch: async (input, init) => {
  assert.equal(init?.method, "GET");
  const path = new URL(String(input)).pathname;
  return Response.json(path.endsWith("courses") ? { raw_block: course, export_id: exportId }
   : available ? { manifest: { format: "study-export/3", export_id: exportId, sources: [], maps: [], items: [{ id: "V1/N001" }] } } : null);
 } } });
 const prepared = await prepareInboxImport(client, [{ kind: "module", value: plan }]);
 assert.deepEqual(prepared.map(item => item.kind), ["module"]);
 available = false;
 await assert.rejects(prepareInboxImport(client, [{ kind: "course", value: course }]), /snapshot not found/);
});

test("an old receipt cannot block a valid course response", () => {
 const reply = [
  '~~~study-course', JSON.stringify(course), '~~~',
  '~~~study-evidence', '{"level":2}', '~~~',
  '~~~json', '{"format":"study-evidence/1"}', '~~~',
 ].join("\n");
 const result = parseInbox(reply);
 assert.deepEqual(result.blocks, [{ kind: "course", value: course }]);
 assert.equal(result.ignored, 2);
 assert.throws(() => parseInbox('{"format":"study-evidence/1"}'), /No supported blocks/);
});
