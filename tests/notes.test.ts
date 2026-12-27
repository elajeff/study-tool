import test from "node:test";
import assert from "node:assert/strict";
import { readMarkdownFiles } from "../src/lib/obsidian.ts";
import { cleanNotePath, noteRelationships, noteLinkResolver, titleFromPath, type SourceAlias } from "../src/lib/notes.ts";

test("note imports reject unsafe paths and non-Markdown files", () => {
  assert.equal(cleanNotePath("../notes.md"), null);
  assert.equal(cleanNotePath(".obsidian/config.md"), null);
  assert.equal(cleanNotePath("Concepts/Arrays.md"), "Concepts/Arrays.md");
  assert.equal(cleanNotePath("Secrets.txt"), null);
});

test("a shortened note title doesn't cut an emoji in half", () => {
  assert.equal(titleFromPath(`${"a".repeat(159)}😀b.md`), "a".repeat(159) + "😀");
});

test("aliased wikilinks inside tables keep their target", () => {
  const links = noteRelationships("# Prerequisites\n\n| Topic |\n| --- |\n| [[Arrays\\|arrays]] and [[Loops#For\\|loops]] |");
  assert.deepEqual(links.map(link => [link.target, link.kind]), [["Arrays", "prerequisite"], ["Loops", "prerequisite"]]);
});

test("wikilinks resolve a note by its path", () => {
  const result = noteLinkResolver([{ path: "Concepts/Java.md" }])("Java");
  assert.equal(result.state === "resolved" && result.note.path, "Concepts/Java.md");
});

test("the ChatBridge archive is excluded while ordinary folders are accepted", async () => {
  const { shouldImportNote } = await import("../src/lib/notes.ts");
  assert.equal(shouldImportNote("AI Chats/conversation.md"), false);
  assert.equal(shouldImportNote("Vault/AI Chats/conversation.md"), false);
  assert.equal(shouldImportNote("Progress/Dashboard.md"), true);
  assert.equal(shouldImportNote("Tools/README.md"), true);
  assert.equal(shouldImportNote("Lessons/Java/06 Methods.md"), true);
});

test("multiple marked vaults must be imported separately", async () => {
  const { vaultRoot } = await import("../src/lib/notes.ts");
  assert.throws(() => vaultRoot(["First/.obsidian", "Second/.obsidian"]), /multiple Obsidian vaults/);
});

test("relationships retain kind and line references while ignoring code and attachment examples", () => {
  const body = ["# Topic", "[[Overview|start]]", "## Prerequisites", "[[Basics#Methods]]", "### Practice", "[[Values]]",
    "## Recommended background", "[[Optional]]", "## Notes", "`[[Code]]` and ![[photo.png]]", "~~~md", "## Prerequisites", "[[Not required]]", "~~~still code", "[[Still code]]", "~~~"].join("\r\n");
  assert.deepEqual(noteRelationships(body), [
    { target: "Overview", kind: "link", line: 2 },
    { target: "Basics", kind: "prerequisite", line: 4 },
    { target: "Values", kind: "prerequisite", line: 6 },
    { target: "Optional", kind: "recommendation", line: 8 },
  ]);
});

test("accepted path history retains renamed targets but never guesses after path reuse or deletion", () => {
  const note = { path: "New.md", artifact_id: "same-file" };
  const alias: SourceAlias = { source_id: "vault", artifact_id: note.artifact_id, path: "Old.md", current_path: note.path, current_revision_id: "revision" };
  assert.deepEqual(noteLinkResolver([note], [alias])("Old"), { state: "resolved", note });
  assert.deepEqual(noteLinkResolver([note, { path: "Old.md", artifact_id: "other-file" }], [alias])("Old"), { state: "ambiguous" });
  assert.deepEqual(noteLinkResolver([], [alias])("Old"), { state: "missing" });
  assert.deepEqual(noteLinkResolver([note], [alias])("Absent"), { state: "missing" });
});

test("vault previews exclude likely keys and warn about ambiguous passwords", async () => {
  const { files, blocked } = await readMarkdownFiles([
    new File(["-----BEGIN PRIVATE KEY-----"], "Key.md"),
    new File(["password = example"], "Example.md"),
  ]);
  assert.deepEqual(files.map(file => file.path), ["Example.md"]);
  assert.match(files[0].review ?? "", /Possible credential/);
  assert.deepEqual(blocked.map(file => file.path), ["Key.md"]);
});
