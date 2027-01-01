import type { Metadata } from "next";
import { SiteHeader } from "@/components/shell/site-header";
import { courseCounts } from "@/content/course-counts";
import { loadCourse } from "@/content/load-course";
import { toProgressIndex } from "@/content/to-progress-index";
import { buildExampleProgressFile } from "@/progress-file/example-progress-file";
import { PROGRESS_STORAGE_KEY } from "@/progress/progress-types";
import packageJson from "../../../package.json";
import { ProgressFileExplainer } from "../_parts/progress-file-explainer";

const PAGE_TITLE = "How it works";
/**
 * The name the trainer notes switch is stored under. The provider that owns it is browser code, and a page
 * built on the server can't read a value out of such a file. So it's written again here, and a test holds the 2 equal.
 */
const TRAINER_NOTES_KEY = "classhuman-fsad:trainer-notes:v1";

export const metadata: Metadata = {
  title: PAGE_TITLE,
  description: "What the course holds, where your progress is kept, the progress file, and how the site works offline.",
};

/**
 * The explainer: what the course holds, where progress lives, the progress
 * file and its format, offline use, trainer notes and what the site never
 * sends. It also says why the course asks for so much code. Every count comes from the content, and the example file is a real
 * one, made at build time by the code that writes a download.
 */
export default async function HowItWorksPage() {
  const course = loadCourse();
  const counts = courseCounts(course);
  const example = await buildExampleProgressFile(toProgressIndex(course), packageJson.version);

  return (
    <>
      <SiteHeader current="how-it-works" />
      <main id="main">
        <section className="band" aria-labelledby="page-title">
          <div className="wrap prose">
            <h1 id="page-title">{PAGE_TITLE}</h1>
            <p>What the course holds, where your progress is kept, and how the site works with no connection.</p>
          </div>
        </section>

        <section className="band band-alt" aria-labelledby="course">
          <div className="wrap prose">
            <h2 id="course">What the course holds</h2>
            <p>
              The course has {counts.stages} stages and {counts.lessons} lessons. Each lesson teaches one thing, then gives you numbered
              steps. Every step ends with a check, and with a fix to try if the check fails. The lessons hold {counts.steps} steps in all, and{" "}
              {counts.breakSteps} of them break something on purpose.
            </p>
            <p>
              The lessons end with {counts.criteria} boxes under &quot;You&apos;re done when&quot;. They fold {counts.reveals} answers under
              their questions, so you can try first. {counts.files} reference files hold the code, whole. {counts.notTested} &quot;Not
              tested&quot; lines say what a lesson didn&apos;t check.
            </p>
            <p>The site doesn&apos;t run code. You type and run it on your own computer.</p>
            <h3 id="why-code">Why so much code?</h3>
            <p>Because software is code. It&apos;s that simple.</p>
            <p>
              Our founder&apos;s father was a mainframe programmer and analyst. Our founder is a full stack agentic developer. The machines
              changed between them, and the work is still code.
            </p>
            <p>
              Every system ever created is code, and so is every system that will be. That includes artificial intelligence: code trains the
              model, and code runs it. An agent can write code for you. A person still has to read it, test it and sign for it.
            </p>
            <p>We believe in awesome, trustworthy, safe and secure code.</p>
          </div>
        </section>

        <section className="band" aria-labelledby="saving">
          <div className="wrap prose">
            <h2 id="saving">How your progress is saved</h2>
            <p>Your progress is kept in this browser only, in its local storage. There&apos;s no account, and nothing is sent anywhere.</p>
            <ul className="points">
              <li>Saved: each lesson&apos;s Done box.</li>
              <li>Saved: each step&apos;s box, &quot;Done, and the check matched&quot;.</li>
              <li>Saved: each box under &quot;You&apos;re done when&quot;.</li>
              <li>Not saved: which folded answers you opened.</li>
            </ul>
            <p>The 3 kinds of box are separate. Ticking every step of a lesson doesn&apos;t tick the lesson.</p>
            <p>
              Whether trainer notes are on is kept in the same storage, apart from your progress. The site uses 2 storage names and no
              others: <code>{PROGRESS_STORAGE_KEY}</code> and <code>{TRAINER_NOTES_KEY}</code>.
            </p>
            <p>
              Other sites published under the same github.io address by the same account share this storage. A script on one of them could
              read or change the progress saved here. The course checks saved progress each time it reads it. If it can&apos;t be read, the
              course starts fresh and says so.
            </p>
            <p>
              Clearing the browser&apos;s site data removes your progress. If the browser can&apos;t save, a message at the top says so, and
              your progress lasts until you close the tab. A progress file is how you keep your progress or move it to another browser.
            </p>
          </div>
        </section>

        <section className="band band-alt" aria-labelledby="progress-file">
          <div className="wrap prose">
            <ProgressFileExplainer example={example} />
          </div>
        </section>

        <section className="band" aria-labelledby="offline">
          <div className="wrap prose">
            <h2 id="offline">Working offline</h2>
            <p>
              On your first visit the site saves a copy of every page on this device. That first visit must finish online. The line at the
              bottom of the page reads &quot;Ready to use offline.&quot; when the copy is complete.
            </p>
            <p>After that, every lesson opens with no connection, and your progress still saves.</p>
            <p>
              This needs a browser with service worker support. Without it the course works only while you&apos;re online, and the line at
              the bottom says so.
            </p>
            <p>
              Some browsers offer to install the site as an app, from the address bar or the browser menu. Installing is optional. The course
              works the same in a browser tab.
            </p>
            <h3>Updates</h3>
            <p>
              When a new version is published, the site fetches it in the background on your next online visit. A message then offers a
              Reload to update button. The new version waits until you press the button, or until every tab of the course is closed. If the
              course is open in more than one tab, close the others before you press the button. Pressing it moves every open tab to the new
              version, and only the tab you pressed it in reloads. Your saved progress stays.
            </p>
          </div>
        </section>

        <section className="band band-alt" aria-labelledby="trainer-notes">
          <div className="wrap prose">
            <h2 id="trainer-notes">Trainer notes</h2>
            <p>
              The Trainer notes switch is at the bottom of every page. When it&apos;s on, every folded answer and every &quot;If it
              fails&quot; is open when a page loads. You can still close each one. Nothing is hidden when it&apos;s off.
            </p>
          </div>
        </section>

        <section className="band" aria-labelledby="privacy">
          <div className="wrap prose">
            <h2 id="privacy">What the site never sends</h2>
            <p>The site has no tracking, no analytics, no ads and no cookies.</p>
            <p>
              Your browser asks only for the site&apos;s own files: pages, styles, scripts, fonts and icons. Nothing loads from another
              address. Your progress is never part of a request.
            </p>
            <p>Links in the lessons lead to other sites, such as vendor docs. Nothing is asked of them until you follow one.</p>
            <p>The site is served by GitHub Pages. Like any web host, GitHub receives the requests that load those files.</p>
          </div>
        </section>
      </main>
    </>
  );
}
