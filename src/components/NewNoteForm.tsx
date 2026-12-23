"use client";
import { useState } from "react";
import { createNote } from "@/app/actions";

export function NewNoteForm() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true); setMessage("");
    try {
      const error = await createNote(data);
      if (!error) form.reset();
      setMessage(error || "Note created.");
    } catch {
      setMessage("Could not confirm the new note. Your text is kept here. Check the list before trying again.");
    } finally { setBusy(false); }
  }
  return <form onSubmit={create} className="stack">
    <label htmlFor="path">File path</label><input className="input" required id="path" name="path" placeholder="Concepts/Arrays.md" maxLength={240} disabled={busy} />
    <label htmlFor="body">Content</label><textarea className="input" id="body" name="body" rows={8} placeholder={"# Arrays\n\nNotes and examples."} disabled={busy} />
    <button className="button button-dark" type="submit" disabled={busy}>{busy ? "Creating…" : "Create note"}</button>
    {message && <p role="status">{message}</p>}
  </form>;
}
