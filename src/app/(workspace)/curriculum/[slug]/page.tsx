import Link from "next/link";
import { notFound } from "next/navigation";
import { NoteMarkdown } from "@/components/NoteMarkdown";
import { ArrowLeft, BookOpen } from "lucide-react";
import { requireAccount } from "@/lib/auth";
import { loadNoteTopic, loadStudyProfile } from "@/lib/study";
import { TutorHandoff } from "@/components/TutorHandoff";

export default async function LessonPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { supabase, user } = await requireAccount();
  const [topic, profile] = await Promise.all([loadNoteTopic(supabase, slug), loadStudyProfile(supabase, user.id)]);
  if (!topic) notFound();
  const { lesson, lessons, tracks } = topic;
  const track = tracks.find((item) => item.id === lesson.track);
  const titleOf = (id: string) => lessons.find(item => item.id === id)!.title;
  const related = (id: string) => <li key={id}><Link href={`/curriculum/${id}`}>{titleOf(id)}</Link></li>;

  return <div className="lesson-page">
    <Link href="/curriculum" className="back-link"><ArrowLeft size={16} /> Back to note topics</Link>
    <div className="page-heading"><span className="eyebrow">{track?.title}</span>
      <h1>{lesson.title}</h1><p>{lesson.summary}</p><small>Source: {lesson.sourceName} · {lesson.sourcePath}</small>
      {lesson.prerequisiteWarning && <p role="alert">{lesson.prerequisiteWarning}</p>}
    </div>
    <div className="lesson-layout">
      <article className="lesson-body">
        <section className="panel lesson-section">
          <div className="panel-kicker"><BookOpen size={17} /> Source note</div>
          <div className="markdown-body"><NoteMarkdown body={lesson.sourceBody} /></div>
        </section>
        {profile ? <TutorHandoff lesson={lesson} profile={profile}
          prerequisiteNames={lesson.prerequisites.map(titleOf)} />
          : <section className="panel tutor-panel"><h2>Tutor</h2>
            <p>Add your learning goals to prepare a tutor request for this note.</p>
            <Link href="/settings" className="button button-light">Set learning goals</Link>
          </section>}
      </article>
      <aside className="lesson-aside">
        <section className="panel prerequisites"><h3>Prerequisites</h3>
          {lesson.prerequisites.length ? <ul>{lesson.prerequisites.map(related)}</ul> : <p>No linked prerequisites recorded.</p>}
          {lesson.recommendations.length > 0 && <><h3>Useful background</h3><ul>{lesson.recommendations.map(related)}</ul></>}
        </section>
      </aside>
    </div>
  </div>;
}
