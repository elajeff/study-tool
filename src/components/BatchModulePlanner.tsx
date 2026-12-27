"use client";

import { Fragment, useState } from "react";
import type { Course } from "@/lib/course";
import { modulePlanningCard } from "@/lib/module-request";
import { CourseLessonCard } from "./CourseLessonCard";
import { InboxImporter } from "./InboxImporter";

export function BatchModulePlanner({ courseId, course, plannedIds, chatUrl }: { courseId: string; course: Course; plannedIds: string[]; chatUrl: string | null }) {
  const [selected, setSelected] = useState<string[]>([]);
  const unplanned = course.modules.filter(module => !plannedIds.includes(module.id));
  const waiting = selected.filter(id => !plannedIds.includes(id));
  // Once the whole batch is saved, keep it here so the import result stays on screen.
  const batch = waiting.length ? waiting : selected;
  const requested = course.modules.filter(module => batch.includes(module.id));
  if (unplanned.length < 2 && !selected.length) return null;
  return <details className="course-disclosure" id="batch-plans">
    <summary>Plan several modules at once</summary>
    {unplanned.length > 1 && <><p>Choose 2 to 5 modules that need lessons. Copy one request into your course chat, then import the JSON it returns.</p>
    <fieldset className="batch-modules">
      <legend>{waiting.length} selected</legend>
      {unplanned.map(module => <label key={module.id}>
        <input type="checkbox" checked={waiting.includes(module.id)} disabled={waiting.length === 5 && !waiting.includes(module.id)}
          onChange={event => setSelected(event.target.checked ? [...waiting, module.id] : waiting.filter(id => id !== module.id))} />
        {" "}{module.id} · {module.title}
      </label>)}
    </fieldset></>}
    {!!waiting.length && <p><button type="button" className="text-link" onClick={() => setSelected([])}>Clear selection</button></p>}
    {requested.length >= 2 && <Fragment key={JSON.stringify(batch)}>
      {!!waiting.length && <CourseLessonCard chatUrl={chatUrl} label="Copy batch request" text={modulePlanningCard(courseId, course, requested)} />}
      <h3>Import the returned plans</h3>
      <p>Every selected plan must pass validation before the batch is saved. Existing progress stays attached to saved lessons.</p>
      <InboxImporter moduleScope={{ courseId, moduleIds: batch }} />
    </Fragment>}
  </details>;
}
