import { chatBridgeReference, type ChatReference } from "./chatbridge.ts";
import { cleanNotePath, shouldImportNote, vaultRoot } from "./notes.ts";
import { readImportFiles, matchImportFiles, type ImportFile } from "./import-files.ts";
import { inspectImportText } from "./import-privacy.ts";

export type Vault = { id: string; name: string; kind: "obsidian" | "legacy_notes" };
export type VaultState = {
  artifact_id: string;
  path: string | null;
  revision_id: string;
  baseline_hash: string | null;
  note_id: string | null;
  note_hash: string | null;
  note_body: string | null;
};
type ImportPreview = {
  file: ImportFile;
  previous: VaultState | undefined;
  status: string;
  decision: "keep" | "replace" | "";
  identityConflict: boolean;
};
export type NoteImportChoices = Record<string, ImportPreview["decision"]>;

export async function readMarkdownFiles(selected: File[]) {
  const chatReferences: ChatReference[] = [];
  const result = await readImportFiles(selected, shouldImportNote, vaultRoot, async (path, readPrefix) => {
    if (!cleanNotePath(path)) return;
    // Only the frontmatter identifies a ChatBridge conversation.
    let prefix: string | null;
    try { prefix = await readPrefix(8192); }
    catch (error) { if (error instanceof TypeError) return; throw error; }
    const reference = prefix && chatBridgeReference(prefix);
    if (reference) chatReferences.push({ path, ...reference });
  });
  const [unread] = result.problems;
  if (!result.files.length && !chatReferences.length)
    throw new Error(unread ? `${unread.path}: ${unread.reason}` : "No supported text files were found.");
  for (const file of result.files) {
    const reference = chatBridgeReference(file.body);
    if (reference) chatReferences.push({ path: file.path, ...reference });
  }
  const reviewed = result.files.map(file => ({ ...file, ...inspectImportText(file.body) }));
  const blocked = reviewed.flatMap(file => file.blocked ? [{ path: file.path, message: file.blocked }] : []);
  const files = reviewed.filter(file => !file.blocked);
  return { files, blocked, chatReferences, problems: result.problems, skipped: result.skipped.length - result.problems.length };
}

export function previewImport(files: ImportFile[], state: VaultState[], bindings: Record<string, string> = {}): ImportPreview[] {
  return matchImportFiles(files, state, bindings).map(({ file, previous, identityConflict }) => {
    if (identityConflict) return { file, previous, status: "Path conflict", decision: "", identityConflict: true };
    let status: string;
    let decision: ImportPreview["decision"];
    if (!previous) { status = "New"; decision = "replace"; }
    else if (previous.note_hash === file.hash) {
      status = previous.baseline_hash === file.hash ? "Unchanged" : "Matches current note";
      decision = "keep";
    } else if (previous.note_id === null) { status = "Deleted locally"; decision = ""; }
    else if (previous.baseline_hash === null) { status = "Needs review"; decision = ""; }
    else if (previous.baseline_hash === file.hash) { status = "Local edits kept"; decision = "keep"; }
    else if (previous.baseline_hash === previous.note_hash) { status = "Update"; decision = "replace"; }
    else { status = "Conflict"; decision = ""; }
    return { file, previous, status, decision, identityConflict: false };
  });
}

export function keepReviewedChoices(choices: NoteImportChoices, reviewed: ImportPreview[], refreshed: ImportPreview[]): NoteImportChoices {
  const reviewedByPath = new Map(reviewed.map(row => [row.file.path, row]));
  const next: NoteImportChoices = {};
  for (const row of refreshed) {
    const path = row.file.path;
    const before = reviewedByPath.get(path)?.previous;
    const after = row.previous;
    if (choices[path] && row.decision === "" && !row.identityConflict && before && after
      && before.artifact_id === after.artifact_id && before.path === after.path
      && before.revision_id === after.revision_id && before.baseline_hash === after.baseline_hash
      && before.note_id === after.note_id && before.note_hash === after.note_hash) {
      next[path] = choices[path];
    }
  }
  return next;
}
