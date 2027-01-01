"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useCourseIndex, useProgress, useProgressStore } from "@/components/providers/progress-provider";
import { useSha256 } from "@/components/providers/use-sha256";
import { logBoundaryError } from "@/lib/log-boundary-error";
import { parseProgressFile } from "@/progress-file/parse-progress";
import { fileErrors, type ProgressFileError } from "@/progress-file/progress-file-errors";
import { MAX_FILE_BYTES } from "@/progress-file/progress-file-format";
import type { ProgressState } from "@/progress/progress-types";
import { CryptoNotice } from "./crypto-notice";
import { progressWords } from "./progress-words";

type Step =
  | { readonly kind: "idle" }
  | { readonly kind: "rejected"; readonly fileName: string; readonly error: ProgressFileError }
  | { readonly kind: "confirm"; readonly fileName: string; readonly state: ProgressState; readonly exportedAt: string }
  | { readonly kind: "done"; readonly saved: boolean };

/** The browser failed to hand over the bytes. Reported with the nearest code, NOT_TEXT. */
const UNREADABLE: ProgressFileError = { code: "NOT_TEXT", message: "The browser could not read this file. Choose it again." };

const RESTORED = "Progress restored from the file.";
const NOT_SAVED = "The file's progress is loaded for this visit, but it could not be saved in this browser.";

/**
 * Reads a progress file the reader picks. A bad file gets a message and
 * changes nothing. A good file is shown first, and replaces the progress in
 * this browser only after the reader confirms.
 */
export function ProgressImport() {
  const store = useProgressStore();
  const { course } = useCourseIndex();
  const current = useProgress().state;
  const hash = useSha256();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const panel = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  // A rejection or a question takes focus, so a keyboard user lands on it.
  useEffect(() => {
    if (step.kind === "rejected" || step.kind === "confirm") panel.current?.focus();
  }, [step]);

  // "Restored" is about the state the file left. Once progress changes again, the line goes.
  useEffect(() => store.subscribe(() => setStep((now) => (now.kind === "done" ? { kind: "idle" } : now))), [store]);

  const reject = (fileName: string, error: ProgressFileError): void => {
    logBoundaryError("progress-file", error.code);
    setStep({ kind: "rejected", fileName, error });
  };

  const choose = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const picker = event.target;
    const file = picker.files?.[0];
    if (!file || !hash) return;
    const fileName = file.name;
    // The size is judged from the file entry, before any byte is read.
    if (file.size > MAX_FILE_BYTES) {
      reject(fileName, fileErrors.tooLarge());
    } else {
      try {
        const result = await parseProgressFile(new Uint8Array(await file.arrayBuffer()), { hash, course });
        if (result.ok) setStep({ kind: "confirm", fileName, state: result.state, exportedAt: result.exportedAt });
        else reject(fileName, result.error);
      } catch {
        reject(fileName, UNREADABLE);
      }
    }
    picker.value = "";
  };

  /** Close the question and hand focus back to the file input it came from. */
  const close = (next: Step): void => {
    setStep(next);
    input.current?.focus();
  };

  const replace = (state: ProgressState): void => {
    store.replace(state);
    close({ kind: "done", saved: store.snapshot().saveFailure === null });
  };

  return (
    <>
      <p>
        <label className="file-pick">
          <span>Choose a progress file</span>
          <input ref={input} type="file" accept=".md,text/markdown,text/plain" disabled={!hash} onChange={(event) => void choose(event)} />
        </label>
      </p>
      {hash ? null : <CryptoNotice />}
      <div ref={panel} tabIndex={-1} className="import-panel">
        {step.kind === "rejected" ? (
          <div role="alert" className="notice">
            <p>
              <strong>{step.fileName} was not used.</strong> {step.error.message}
            </p>
            {step.error.items ? (
              <ul>
                {step.error.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ) : null}
            <p>Your progress in this browser is unchanged.</p>
          </div>
        ) : null}
        {step.kind === "confirm" ? (
          <div role="group" aria-labelledby="import-confirm" className="confirm">
            <h3 id="import-confirm">Replace the progress in this browser?</h3>
            <p>
              {step.fileName} holds {progressWords(step.state, course)}. It was made on{" "}
              <time dateTime={step.exportedAt}>{step.exportedAt.slice(0, 10)}</time>.
            </p>
            <p>This browser holds {progressWords(current, course)}. Replacing removes that and puts the file&apos;s progress in its place.</p>
            <p className="button-row">
              <button type="button" className="progress-button" onClick={() => replace(step.state)}>
                Replace my progress
              </button>
              <button type="button" className="progress-button quiet" onClick={() => close({ kind: "idle" })}>
                Cancel
              </button>
            </p>
          </div>
        ) : null}
        <p role="status" className={step.kind === "done" && !step.saved ? "notice" : undefined}>
          {step.kind === "done" ? (step.saved ? RESTORED : NOT_SAVED) : ""}
        </p>
      </div>
    </>
  );
}
