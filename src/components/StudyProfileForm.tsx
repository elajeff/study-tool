"use client";
import { useActionState } from "react";
import { saveStudyProfile } from "@/app/actions";
import type { StudyProfile } from "@/lib/curriculum";
import { submitWithoutReset } from "@/lib/submit-form";

export function StudyProfileForm({ profile }: { profile: StudyProfile | null }) {
  const [error, save, pending] = useActionState(saveStudyProfile, "");
  return <form onSubmit={submitWithoutReset(save)} className="stack">
    <label htmlFor="experience">Starting knowledge</label>
    <textarea id="experience" name="experience" className="input" rows={2} required maxLength={500} defaultValue={profile?.experience ?? ""} />
    <label htmlFor="goals">Goals</label>
    <textarea id="goals" name="goals" className="input" rows={3} required maxLength={2000} defaultValue={profile?.goals ?? ""} />
    <label htmlFor="focus">Topics or projects to prioritize (optional)</label>
    <input id="focus" name="focus" className="input" maxLength={500} defaultValue={profile?.focus ?? ""} />
    <label htmlFor="hours">Hours available per week</label>
    <input type="number" id="hours" name="hours" className="input" min={1} max={80} required defaultValue={profile?.hours_per_week ?? 5} />
    {error && <p role="alert">{error}</p>}
    <button type="submit" className="button button-dark" disabled={pending}>{pending ? "Saving…" : "Save learning goals"}</button>
  </form>;
}
