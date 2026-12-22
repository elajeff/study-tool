import { SignOutForm } from "@/components/SignOutForm";
import Link from "next/link";
import { ShieldCheck, ExternalLink, BookOpen } from "lucide-react";
import { requireAccount } from "@/lib/auth";
import { loadStudyProfile } from "@/lib/study";
import { StudyProfileForm } from "@/components/StudyProfileForm";

export default async function SettingsPage() {
  const { supabase, user } = await requireAccount();
  const profile = await loadStudyProfile(supabase, user.id);
  return <><div className="page-heading"><h1>Settings</h1></div>
    <div className="settings-stack">
      <section className="panel">
        <h2>Learning goals</h2>
        <StudyProfileForm profile={profile} />
      </section>
      <section className="panel"><h2>Account</h2><p><strong>Email:</strong> {user.email}</p><p className="muted small">Your imported notes and progress are private to your account through database row-level security.</p><SignOutForm /></section>
      <section className="panel"><h2>AI tutors</h2><div className="setting-row"><div><strong>ChatGPT Web</strong><p>Default. Lesson context is prepared for you to paste.</p></div><a href="https://chatgpt.com/" target="_blank" rel="noreferrer" className="button button-light">Open <ExternalLink size={15} /></a></div></section>
      <section className="panel"><h2>Obsidian</h2><div className="setting-row"><div><strong>Import and export</strong><p>Import and export Markdown files. Changes are not synchronized with your vault.</p></div><Link href="/notes" className="button button-light">Notes <BookOpen size={15} /></Link></div><div className="setting-row"><div><strong>Privacy</strong><p>Study Tool does not send your private notes to AI automatically; you choose when to share lesson context.</p></div><ShieldCheck size={22} /></div></section></div>
  </>;
}
