import type { Metadata } from "next";
import Link from "next/link";
import { ProgressExport } from "@/components/progress/progress-export";
import { ProgressImport } from "@/components/progress/progress-import";
import { ProgressReset } from "@/components/progress/progress-reset";
import { ProgressSummary } from "@/components/progress/progress-summary";
import { SiteHeader } from "@/components/shell/site-header";
import { UnitErrorBoundary } from "@/components/shell/unit-error-boundary";
import { fileFormatPath } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Progress",
  description: "See your progress, download it as a file, and bring it back in another browser.",
};

/** What is saved in this browser, and the 3 things a reader can do with it: download it, bring it back, start over. */
export default function ProgressPage() {
  return (
    <>
      <SiteHeader current="progress" />
      <main id="main">
        <section className="band" aria-labelledby="progress-title">
          <div className="wrap prose">
            <h1 id="progress-title">Progress</h1>
            <p>Your progress lives in this browser only. No account, and nothing is sent anywhere.</p>
            <UnitErrorBoundary unit="progress">
              <ProgressSummary />
            </UnitErrorBoundary>
          </div>
        </section>
        <section className="band band-alt" aria-labelledby="export">
          <div className="wrap prose">
            <h2 id="export">Download it</h2>
            <p>The file is plain text you can read. Keep it as a backup, or use it to move to another browser or computer.</p>
            <p>
              <Link href={fileFormatPath()}>See what the file holds</Link>
            </p>
            <UnitErrorBoundary unit="progress-file">
              <ProgressExport />
            </UnitErrorBoundary>
          </div>
        </section>
        <section className="band" aria-labelledby="import">
          <div className="wrap prose">
            <h2 id="import">Bring it back</h2>
            <p>Choose a progress file from this course. You see what it holds before anything changes.</p>
            <UnitErrorBoundary unit="progress-file">
              <ProgressImport />
            </UnitErrorBoundary>
          </div>
        </section>
        <section className="band band-alt" aria-labelledby="reset">
          <div className="wrap prose">
            <h2 id="reset">Start over</h2>
            <UnitErrorBoundary unit="progress">
              <ProgressReset />
            </UnitErrorBoundary>
          </div>
        </section>
      </main>
    </>
  );
}
