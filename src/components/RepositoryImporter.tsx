"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { readImportFiles, type ImportFile, type UnreadFile } from "@/lib/import-files";
import { inspectRepositoryText, repositoryArchiveRoot, previewRepository, shouldImportRepositoryFile, type RepositoryFile } from "@/lib/repository-import";
import { loadRepositoryFiles, loadRepositoryGitHubUrl } from "@/lib/source-queries";
import type { RepositoryOrigin } from "@/lib/repository-origin";
import type { GitHubPublicRepository } from "@/lib/github-import";
import { GitHubProfilePicker } from "@/components/GitHubProfilePicker";

type Repository = { id: string; name: string };
type ReviewedFile = ImportFile & ReturnType<typeof inspectRepositoryText>;
type GitHubSnapshot = { url: string; commit: string };
type Preview = {
  files: ReviewedFile[];
  skipped: string[];
  problems: UnreadFile[];
  savedFiles: RepositoryFile[];
  destinationId: string;
  snapshot?: GitHubSnapshot;
  selected: Set<string>;
  bindings: Record<string, string>;
};

async function downloadGitHub(url: string, ref = "") {
  const form = new FormData(); form.set("url", url); form.set("ref", ref);
  const response = await fetch("/api/repositories/github", { method: "POST", body: form });
  if (!response.ok) throw new Error(await response.text());
  const savedUrl = response.headers.get("X-Repository-URL"), commit = response.headers.get("X-Repository-Commit");
  if (!savedUrl || !commit) throw new Error("Download has no repository identity.");
  return { file: new File([await response.blob()], "github.zip", { type: "application/zip" }), snapshot: { url: savedUrl, commit } };
}

export function RepositoryImporter({ repositories, sourceId }: { repositories: Repository[]; sourceId: string }) {
  const router = useRouter();
  const [url, setUrl] = useState(""), [ref, setRef] = useState("");
  const [name, setName] = useState("");
  const [includeOtherText, setIncludeOtherText] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [renamePath, setRenamePath] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [queue, setQueue] = useState<GitHubPublicRepository[]>([]), [batchSize, setBatchSize] = useState(0);
  const rows = preview ? previewRepository(preview.files.filter(file => preview.selected.has(file.path)), preview.savedFiles, preview.bindings) : [];
  const rowsByPath = new Map(rows.map(row => [row.file.path, row]));
  const assigned = new Set(rows.map(row => row.previous?.artifact_id));

  async function createRepository(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error("Sign in again.");
      const { data, error } = await supabase.from("sources").insert({ user_id: user.id, kind: "repository", name: name.trim() }).select("id").single();
      if (error) throw new Error("Could not create repository. Enter a name between 1 and 160 characters.");
      router.push(`/repositories?source=${data.id}`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not create repository."); }
    finally { setBusy(false); }
  }

  async function prepare(load: () => Promise<{ file: File; snapshot?: GitHubSnapshot; destinationId: string }>) {
    setBusy(true);
    setPreview(null);
    setRenamePath("");
    setMessage("");
    try {
      const { file, snapshot, destinationId } = await load();
      setMessage(`Reading ${file.name}…`);
      if (!file.name.toLowerCase().endsWith(".zip")) throw new Error("Select a ZIP archive.");
      if (snapshot && destinationId) {
        const savedUrl = await loadRepositoryGitHubUrl(createClient(), destinationId);
        if (savedUrl && savedUrl.toLowerCase() !== snapshot.url.toLowerCase()) {
          throw new Error("This collection already belongs to another GitHub repository. Choose a different collection.");
        }
      }
      const parsed = await readImportFiles([file], path => shouldImportRepositoryFile(path, includeOtherText), snapshot ? repositoryArchiveRoot : undefined);
      setMessage("Comparing files with the saved repository…");
      const savedFiles = destinationId ? await loadRepositoryFiles(createClient(), destinationId) : [];
      const reviewed = parsed.files.map((file) => ({ ...file, ...inspectRepositoryText(file.body) }));
      const selected = new Set(reviewed.filter(file => !file.blocked && shouldImportRepositoryFile(file.path)).map(file => file.path));
      setPreview({ files: reviewed, skipped: parsed.skipped, problems: parsed.problems, savedFiles, destinationId, snapshot, selected, bindings: {} });
      setMessage(`${reviewed.length} files ready for review. Nothing has been saved yet.`);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not preview the repository."); }
    finally { setBusy(false); }
  }

  async function prepareGitHub(event: React.FormEvent) {
    event.preventDefault();
    await prepare(async () => ({ ...await downloadGitHub(url, ref), destinationId: sourceId }));
  }

  async function prepareNext(repository: GitHubPublicRepository) {
    await prepare(async () => {
      const download = await downloadGitHub(repository.url);
      const { data, error } = await createClient().from("source_imports").select("source_id")
        .ilike("repository_origin->>url", repository.url.replaceAll("_", "\\_")).order("accepted_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw new Error("Could not check previous imports of this repository.");
      return { ...download, destinationId: data?.source_id ?? "" };
    });
  }

  async function advanceQueue() {
    const remaining = queue.slice(1); setQueue(remaining);
    if (remaining.length) await prepareNext(remaining[0]);
    else { setPreview(null); setMessage("Repository queue finished. Saved repositories are in your Library."); router.refresh(); }
  }

  function toggle(path: string) {
    if (!preview) return;
    const next = new Set(preview.selected);
    if (next.has(path)) next.delete(path); else next.add(path);
    try {
      previewRepository(preview.files.filter(file => next.has(file.path)), preview.savedFiles, preview.bindings);
      setPreview({ ...preview, selected: next }); setMessage("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Review the file identities."); }
  }

  function bind(path: string, artifactId: string) {
    if (!preview) return;
    const next = { ...preview.bindings, [path]: artifactId };
    try {
      previewRepository(preview.files.filter(file => preview.selected.has(file.path)), preview.savedFiles, next);
      setPreview({ ...preview, bindings: next }); setMessage("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Review the rename choices."); }
  }

  async function accept() {
    if (!preview) return;
    const { destinationId, snapshot, skipped, files, selected } = preview;
    setBusy(true); setMessage("");
    try {
      if (!rows.length || rows.some((row) => row.identityConflict)) throw new Error("Select files and resolve conflicts before importing.");
      const entries = rows.map((row) => ({ artifact_id: row.previous?.artifact_id ?? null, path: row.file.path, content: row.file.body,
        expected_path: row.previous?.path ?? null, expected_revision_id: row.previous?.revision_id ?? null }));
      if (new Blob([JSON.stringify(entries)]).size > 35 * 1024 * 1024) throw new Error("The import exceeds 35 MiB of JSON. Select fewer files.");
      const origin: RepositoryOrigin = { format: "study-repository/1", kind: snapshot ? "github" : "archive", url: snapshot?.url ?? null, commit: snapshot?.commit ?? null,
        excluded: [...skipped, ...files.filter(file => !selected.has(file.path)).map(file => file.path)] };
      const client = createClient();
      const { error } = !destinationId && queue.length
        ? await client.rpc("create_profile_repository", { p_name: queue[0].name, p_entries: entries, p_origin: origin })
        : await client.rpc("accept_repository_import", { p_source_id: destinationId, p_entries: entries, p_origin: origin });
      if (error) throw new Error(error.message);
      if (queue.length) await advanceQueue();
      else { setPreview(null); setMessage("Import accepted."); router.refresh(); }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Import could not be confirmed. Select the ZIP again before retrying."); }
    finally { setBusy(false); }
  }

  return <section className="panel vault-import"><h2>Import repository</h2>
    <label><input type="checkbox" checked={includeOtherText} disabled={busy || !!preview}
      onChange={event => setIncludeOtherText(event.target.checked)} /> Show other text files in preview</label>
    {!queue.length && !preview && <GitHubProfilePicker disabled={busy} onSelect={items => {
      setQueue(items); setBatchSize(items.length); void prepareNext(items[0]);
    }} />}
    {!!queue.length && <div className="repository-queue"><h3>Repository {batchSize - queue.length + 1} of {batchSize}: {queue[0].name}</h3>
      <p>Review and save to continue to the next repository. Previous GitHub imports use their existing collection. New collections are named after the repository.</p>
      <div className="import-actions">{!preview && !busy && <button className="button button-light" onClick={() => void prepareNext(queue[0])}>Retry download</button>}
        <button className="button button-light" disabled={busy} onClick={() => void advanceQueue()}>Skip repository</button>
        <button className="button button-light" disabled={busy} onClick={() => { setQueue([]); setPreview(null); setMessage("Import stopped. Previously saved repositories are kept."); router.refresh(); }}>Stop import</button></div>
    </div>}
    <div hidden={!!queue.length}>
    <h3>Import one repository</h3>
    <p>Reuse the same repository when reimporting. ZIP paths are kept as stored, including enclosing folders. Files are never executed.</p>
    <div className="vault-controls"><div><label htmlFor="repository-source">Repository</label>
      <select id="repository-source" className="input" value={sourceId} disabled={busy} onChange={(event) => {
        setBusy(true); setPreview(null); router.push(`/repositories?source=${event.target.value}`);
      }}>
        {!sourceId && <option value="" disabled>{repositories.length ? "Choose a repository" : "Create a repository first"}</option>}
        {repositories.map((repository) => <option key={repository.id} value={repository.id}>{repository.name}{repositories.some((other) => other.id !== repository.id && other.name === repository.name) ? ` (${repository.id})` : ""}</option>)}
      </select></div>
      <form onSubmit={createRepository}><label htmlFor="repository-name">New repository name</label><div className="search-row">
        <input id="repository-name" className="input" value={name} onChange={(event) => setName(event.target.value)} required maxLength={160} disabled={busy} />
        <button className="button button-light" disabled={busy}>Create repository</button>
      </div></form></div>
    <form onSubmit={prepareGitHub} className="stack repository-github-form">
      <label htmlFor="github-url">Public GitHub repository URL</label>
      <input id="github-url" className="input" type="url" value={url} onChange={event => setUrl(event.target.value)} required disabled={busy || !sourceId} placeholder="https://github.com/owner/repository" />
      <label htmlFor="github-ref">Branch, tag or commit</label>
      <input id="github-ref" className="input" value={ref} onChange={event => setRef(event.target.value)} maxLength={200} disabled={busy || !sourceId} placeholder="Default branch" />
      <button className="button button-light" disabled={busy || !sourceId}>Preview GitHub repository</button>
    </form>
    <div className="import-actions"><label className={`button button-dark ${busy || !sourceId ? "disabled" : ""}`}>Preview ZIP
      <input className="import-file" type="file" accept=".zip,application/zip" disabled={busy || !sourceId}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void prepare(async () => ({ file, destinationId: sourceId }));
          event.target.value = "";
        }} /></label></div>
    </div>
    {preview?.snapshot && <p>Downloaded {preview.snapshot.url} at commit {preview.snapshot.commit}. Paths use the repository root. Existing ZIP imports may include an outer folder; compare paths before saving.</p>}
    {busy && !!queue.length && <p role="status">Working on {queue[0].name}…</p>}
    {message && <p role="status" className="import-message">{message}</p>}
    {preview && <div className="import-preview"><h3>Preview ({preview.files.length})</h3>
      <p>Review the selected files. Other text files start unselected and only fill space left in the preview. Possible credential values stay selected with a warning; private keys and known token patterns are blocked. This check can miss secrets. Missing files are kept. Confirm renames by selecting the saved file.</p>
      {preview.problems.length > 0 && <details open><summary>Files that could not be read ({preview.problems.length})</summary>
        <ul>{preview.problems.map((file, index) => <li key={index}><code>{file.path}</code>: {file.reason}</li>)}</ul>
      </details>}
      {preview.skipped.length > 0 && <details><summary>Skipped files ({preview.skipped.length})</summary><ul>{preview.skipped.map((path, index) => <li key={index}><code>{path}</code></li>)}</ul></details>}
      {preview.files.map((file) => {
        const row = rowsByPath.get(file.path);
        return <article className="import-row" key={file.path}>
          <label className="file-choice"><input type="checkbox" checked={preview.selected.has(file.path)} disabled={busy || !!file.blocked} onChange={() => toggle(file.path)} />
            {file.review ? "Include flagged file: " : "Include: "}{file.path}</label>
          <span>{row?.status ?? "Not selected"}{row?.previous?.path !== file.path && row?.previous ? ` · Rename ${row.previous.path}` : ""}</span>
          {(file.blocked || file.review) && <p role="note">{file.blocked ?? file.review}</p>}
          {row && (!row.previous || row.previous.path !== file.path) && preview.savedFiles.length > 0 && <>
            <button type="button" className="text-link" disabled={busy} aria-expanded={renamePath === file.path}
              onClick={() => setRenamePath(renamePath === file.path ? "" : file.path)}>Match a renamed file</button>
            {renamePath === file.path && <label>Saved file for {file.path}
              <select className="input" value={Object.hasOwn(preview.bindings, file.path) ? preview.bindings[file.path] : ""} disabled={busy} onChange={event => bind(file.path, event.target.value)}>
                <option value="">New file</option>
                {preview.savedFiles.map(saved => <option value={saved.artifact_id} key={saved.artifact_id}
                  disabled={assigned.has(saved.artifact_id) && row.previous?.artifact_id !== saved.artifact_id}>
                  {saved.path ?? saved.artifact_id}
                </option>)}
              </select>
            </label>}
          </>}
          {row?.identityConflict && <p role="alert">This path belongs to another saved file. Select it or rename the incoming file.</p>}
          {row?.previous?.revision_id && <Link className="small" href={`/sources/revisions/${row.previous.revision_id}`} target="_blank">Current saved text</Link>}
          <details><summary>Review text for {file.path}</summary><pre>{file.body}</pre></details>
        </article>;
      })}
      <div className="import-actions"><button className="button button-dark" disabled={busy || !rows.length || rows.some((row) => row.identityConflict)} onClick={() => void accept()}>
        {queue.length > 1 ? "Save repository and continue" : "Save selected files"} ({rows.length})
      </button>
        {!queue.length && <button className="button button-light" disabled={busy} onClick={() => { setPreview(null); setMessage(""); }}>Cancel preview</button>}</div>
    </div>}
  </section>;
}
