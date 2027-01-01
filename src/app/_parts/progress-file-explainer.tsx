import Link from "next/link";
import { CodeBox } from "@/components/content/code-box";
import { FILE_FORMAT_ANCHOR, progressPath } from "@/lib/routes";
import type { ExampleProgressFile } from "@/progress-file/example-progress-file";
import { FILE_FORMAT_VERSION, FILE_NAME_PREFIX, HEADER_KEYS, MAX_FILE_BYTES, SECTIONS } from "@/progress-file/progress-file-format";

/** "a, b and c". */
const inOrder = (words: readonly string[]): string => `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`;

/**
 * The part of the explainer about the progress file: how to make one, how to
 * bring one back, why one is refused, and the format with a real example.
 * The key names, the section names, the size limit and the version come from
 * the format's own constants, so the page can't drift from the code.
 */
export function ProgressFileExplainer({ example }: { readonly example: ExampleProgressFile }) {
  const megabytes = MAX_FILE_BYTES / (1024 * 1024);
  const sections = SECTIONS.map((section) => section.heading.replace(/^## /, ""));
  return (
    <>
      <h2 id="progress-file">The progress file</h2>
      <p>
        You make and use the file on the <Link href={progressPath()}>Progress page</Link>.
      </p>
      <h3>Download it</h3>
      <p>
        Download progress file saves a text file named <code>{FILE_NAME_PREFIX}YYYY-MM-DD.md</code>. The date in the name is the day you made
        it, by your device&apos;s clock.
      </p>
      <h3>Bring it back</h3>
      <p>
        Choose the file. The course shows what it holds and the date it was made. That date is in UTC, taken from the exportedAt line, so it
        can be one day off from the date in the file name. Nothing changes until you press Replace my progress. The file then replaces the
        progress in the browser. The two aren&apos;t merged.
      </p>
      <h3>When a file is refused</h3>
      <p>A refused file changes nothing. The page gives the reason. A file is refused when:</p>
      <ul className="points">
        <li>It&apos;s larger than {megabytes} MB, or it isn&apos;t text.</li>
        <li>It&apos;s in another format, another format version or for another course. This course reads version {FILE_FORMAT_VERSION} only.</li>
        <li>The header is missing or damaged, a line isn&apos;t in the format, or a section is missing.</li>
        <li>Its data doesn&apos;t match its checksum. That means it was edited or damaged after the download.</li>
        <li>It names a lesson, step or criterion this course doesn&apos;t have. The message lists each one.</li>
      </ul>
      <h3>Start over</h3>
      <p>
        Reset progress removes all progress from this browser, after you confirm. It can&apos;t be undone, so download a progress file first.
        It removes this site&apos;s progress only, and nothing another site saved.
      </p>

      <h3 id={FILE_FORMAT_ANCHOR}>The file format</h3>
      <p>
        The file is Markdown in UTF-8. The text you read is the data, and there&apos;s no hidden copy. In this example the first lesson is
        ticked, and so is its first step.
      </p>
      <CodeBox caption={example.fileName} code={example.text} lang="text" />
      <ul className="points">
        <li>
          The header is {HEADER_KEYS.length} lines between two <code>---</code> lines, in this order: {inOrder(HEADER_KEYS)}.
        </li>
        <li>
          A note line starts with <code>&gt;</code> and a space, and sits between the title and the first section. Notes are for people. The
          course skips them.
        </li>
        <li>
          The {sections.length} sections come in this order: {inOrder(sections)}. Each is always written, even when it&apos;s empty.
        </li>
        <li>
          An item line is <code>-</code>, a space and an id, and nothing else. No lesson titles are written.
        </li>
        <li>Blank lines are skipped. Line endings may be LF or CRLF.</li>
        <li>
          The checksum is SHA-256 over the progress itself. It leaves out appVersion, exportedAt and the notes. It catches damage and hand
          edits. It doesn&apos;t prove who made the file, so a progress file is a self-report.
        </li>
      </ul>
    </>
  );
}
