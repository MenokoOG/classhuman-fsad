"use client";

import { useState } from "react";
import { useCourseIndex, useProgressStore } from "@/components/providers/progress-provider";
import { useSha256 } from "@/components/providers/use-sha256";
import { downloadText } from "@/lib/download-text";
import { errorCode, logBoundaryError } from "@/lib/log-boundary-error";
import { progressFileName, serializeProgress } from "@/progress-file/serialize-progress";
import { keepKnownItems } from "@/progress/find-unknown-items";
import { CryptoNotice } from "./crypto-notice";

/**
 * Writes the current progress to a Markdown file the reader keeps. It works
 * from memory, so it works when storage does not. Ids the course does not
 * have are left out, because a file that names one is refused on the way in.
 */
export function ProgressExport() {
  const store = useProgressStore();
  const { course, appVersion } = useCourseIndex();
  const hash = useSha256();
  const [message, setMessage] = useState("");

  const download = async (): Promise<void> => {
    if (!hash) return;
    const now = new Date();
    try {
      const text = await serializeProgress(keepKnownItems(store.snapshot().state, course), { appVersion, exportedAt: now, hash });
      downloadText(progressFileName(now), text, "text/markdown;charset=utf-8");
      setMessage(`Made ${progressFileName(now)}. Look in your downloads folder.`);
    } catch (error) {
      logBoundaryError("progress-file", `EXPORT_${errorCode(error)}`);
      setMessage("The progress file could not be made. Nothing was downloaded.");
    }
  };

  return (
    <>
      <p>
        <button type="button" className="progress-button" disabled={!hash} onClick={() => void download()}>
          Download progress file
        </button>
      </p>
      {hash ? null : <CryptoNotice />}
      <p role="status">{message}</p>
    </>
  );
}
