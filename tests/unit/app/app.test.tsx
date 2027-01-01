// @vitest-environment jsdom
// Every test of the routes under src/app, run in 1 worker. Each set of cases reads the whole course and
// parses the pages it builds, and the test run starts a worker per test file. A worker each made the run
// slow enough to push other tests past their time limit. The cases sit in ./cases, 1 file per route or part.
import "./cases/heading-sections.cases";
import "./cases/page-title.cases";
import "./cases/layout.cases";
import "./cases/pager.cases";
import "./cases/home.cases";
import "./cases/lesson-page.cases";
import "./cases/stage-page.cases";
import "./cases/exam-maps-page.cases";
import "./cases/content-pages.cases";
import "./cases/offline-not-found.cases";
import "./cases/progress-page.cases";
import "./cases/how-it-works-page.cases";
