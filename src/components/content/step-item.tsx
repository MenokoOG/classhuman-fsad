import { StepBox } from "@/components/progress/step-box";
import type { ReferenceFile, Step, StepItem as StepPart } from "@/content/types";
import { CodeBox } from "./code-box";
import { CourseLink } from "./course-link";
import { Disclosure } from "./disclosure";
import { InlineText } from "./inline-text";
import { NoteBox } from "./note-box";
import { Reveal } from "./reveal";

interface StepItemProps {
  readonly step: Step;
  readonly lessonId?: string;
  /** The lesson's reference files, which a `File:` line names. */
  readonly files: readonly ReferenceFile[];
}

/**
 * One step: its title, its items in the order they were written, the fix
 * folded under "If it fails", and the box that says the check matched.
 * The words "Check.", "Reference file:" and "If it fails" are the course's own.
 */
export function StepItem({ step, lessonId, files }: StepItemProps) {
  const part = (item: StepPart, key: number) => {
    switch (item.kind) {
      case "paragraph":
        return (
          <p key={key}>
            <InlineText text={item.text} lessonId={lessonId} />
          </p>
        );
      case "command":
        return <CodeBox key={key} caption={item.lang} code={item.code} lang={item.lang} command />;
      case "reveal":
        return <Reveal key={key} block={item} lessonId={lessonId} />;
      case "note":
        return <NoteBox key={key} block={item} lessonId={lessonId} />;
      case "sub-label":
        return (
          <p key={key} className="sub-label">
            <strong>{item.text}</strong>
          </p>
        );
      case "check":
        return (
          <div key={key} className="check-line">
            <p>
              <strong>Check.</strong> <InlineText text={item.text} lessonId={lessonId} />
            </p>
          </div>
        );
      case "file-ref": {
        const file = files.find((each) => each.id === item.fileId);
        // The validator checks this for the real course. A step rendered with the wrong lesson's files lands here.
        if (!file) throw new Error(`Step ${step.id} names the file ${item.fileId}, and its lesson has no such file.`);
        return (
          <p key={key} className="file-ref">
            Reference file:{" "}
            <CourseLink target={{ kind: "file", fileId: file.id }} lessonId={lessonId}>
              <code>{file.label ?? file.path}</code>
            </CourseLink>
          </p>
        );
      }
    }
  };

  return (
    <li id={step.id} className="step">
      <h3 className="step-title">{step.title}</h3>
      {step.items.map(part)}
      <Disclosure className="fix" summary="If it fails">
        <p>
          <InlineText text={step.fix} lessonId={lessonId} />
        </p>
      </Disclosure>
      <StepBox stepId={step.id} />
    </li>
  );
}
