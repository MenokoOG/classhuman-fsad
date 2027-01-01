import type { Lesson } from "@/content/types";
import { stageClass } from "@/design/stage-class";
import { CodeBox } from "./code-box";

/**
 * The lesson's reference files, whole, each under its file id so a link can
 * land on it. Nothing at all for a lesson with no files. The heading is the
 * course's own.
 */
export function ReferenceFiles({ lesson }: { readonly lesson: Pick<Lesson, "stageId" | "files"> }) {
  if (lesson.files.length === 0) return null;
  return (
    <section className={`reference-files ${stageClass(lesson.stageId)}`} aria-labelledby="reference-files-title">
      <h2 id="reference-files-title" className="reference-title">
        Reference code: read it whole, then type it
      </h2>
      {lesson.files.map((file) => (
        <CodeBox key={file.id} id={file.id} caption={file.label ?? file.path} code={file.code} lang={file.lang} />
      ))}
    </section>
  );
}
