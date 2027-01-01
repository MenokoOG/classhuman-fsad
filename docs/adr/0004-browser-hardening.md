# 4. Browser hardening, offline use and the shared origin

Date: 2026-12-31

## Status

Accepted

## Context

The site is a static export on GitHub Pages. Pages can't send response headers, so every browser control has to live in the files themselves.

The site's address is `https://menokoog.github.io/classhuman-fsad/`. It shares the `menokoog.github.io` origin with every other project site of the same account, Outpost 9 among them. localStorage and Cache Storage belong to the origin, so those sites can read and change each other's saved data.

The course must work offline after 1 online visit, and a new release must not swap files under a reader who is in the middle of a lesson.

The site follows the pattern of classHuman AI's Outpost 9 course site. Its ADR 0003 made the same decisions for that site, and this record starts from it. 3 things are new here: the inline style check, the shape of the policy script, and the written rules for the shared origin.

## Decision

### Content Security Policy by hash, in a meta tag

`scripts/add-csp-hashes.mjs` runs after `next build` and the font preloads. For each HTML file in `out/` it hashes every inline script with SHA-256 and writes this policy right after the charset tag, ahead of every script:

```
default-src 'self';
script-src 'self' 'sha256-…' 'sha256-…';
style-src 'self';
img-src 'self';
font-src 'self';
connect-src 'self';
manifest-src 'self';
worker-src 'self';
object-src 'none';
base-uri 'self';
form-action 'none'
```

Next.js writes its page data as inline scripts, and a static export can't use nonces. Hashing them per page means the policy needs neither `'unsafe-inline'` nor `'unsafe-eval'`. The script stops the build and names the page if a page already has a policy, has no charset tag, or holds an inline style.

What the policy does: an injected inline script, an inline event handler, `eval`, and any request to another origin are refused. `e2e/hardening.spec.ts` checks each of these, and checks that every inline script on a built page matches a hash in that page's policy.

What a meta tag can't do: `frame-ancestors`, `report-uri` and `sandbox` are ignored in a meta policy. The site can't forbid being framed, and it can't report violations. The first is accepted because the site has no login and no action worth clickjacking beyond a reset the reader must confirm. The second matches the rule that nothing is sent anywhere.

A meta tag also can't carry a report-only policy. `Content-Security-Policy-Report-Only` exists as a response header only, so a policy change can't be tried in the field first. It is tried in the browser tests before it ships.

Every response header is GitHub's to set, because GitHub Pages serves the files. That includes `Strict-Transport-Security` (HSTS). This repo can't add or change one. So 2 items of ASVS 5.0.0 level 1 are met only in part: v5.0.0-3.2.1 and v5.0.0-3.4.1, which ask for response headers and for HSTS. Outpost 9 is served the same way, and the check of its live site found `strict-transport-security` present. The Pages setting "Enforce HTTPS" is turned on by hand when this site is set up. This is a known limit of hosting on a project site.

### No inline styles, and a check that can't be fooled by quotes

`style-src 'self'` has no `'unsafe-inline'`, so a `style` attribute or a `<style>` element would be blocked in the browser. The app has none. Stage colors are CSS classes, and bars are drawn with elements and classes. Fonts are self-hosted and code is highlighted at build time, so no other host is needed. ESLint refuses a `style` prop in JSX.

The build checks the finished pages too. Outpost 9's check is the pattern `<style[\s>]|\sstyle="`, and a single-quoted `style='...'` gets past it. Here the script works in 2 steps:

1. It removes every `<script>...</script>` element from its copy of the page. The hashes already cover that text. The page data inside holds lesson code, and lesson code may hold the text `style=`. The hashes and this step read a script element with 1 shared pattern: tag names in any letter case, a quoted attribute value that may hold `>`, and white space in the closing tag. So nothing is left out of the scan that doesn't get a hash or have a `src`.
2. It fails on `<style[\s>]` or `\sstyle\s*=\s*["']`, in any letter case.

Code samples in the visible HTML can't trip the check, because React and highlight.js escape quotes and angle brackets in text.

### A script made of tested functions

Outpost 9's policy script does its work when it's imported, so a test can't load it without a built `out/`. Here the file exports `policyFor(hashes)`, `inlineScriptHashes(html)`, `findInlineStyle(html)` and `addPolicy(html)`, plus a `main()` that walks `out/`. `main()` runs only when the file is the script Node was started with. `scripts/build-service-worker.mjs` has the same shape. Unit tests feed both hand-made pages and folders.

### Font preloads and fallback faces

The page used to draw in a system font and then move when the real fonts arrived. The browser tests measured a layout shift of up to 0.285 on lesson pages, and the limit is 0.1. 2 changes fix it:

- `src/styles/fonts.css` adds a fallback face for each text font: Arial, sized so a line of text takes the same width as in the real font.
- `scripts/add-font-preloads.mjs` runs right after `next build` and adds a preload link for 3 font files to each page: Figtree 400, Figtree 600 and Chakra Petch 700. The build fails if 1 of them has no file, or more than 1.

The links point at the site's own files, so the policy needs no change.

### A hand-written service worker

`scripts/build-service-worker.mjs` runs last. It lists every file in `out/` with a hash of its content and writes `out/sw.js` from `scripts/service-worker-template.js`. A file over 2 MiB stops the build, and so does a build with no home page or no `/offline/` page.

- **Install** fetches each listed file and stores it under its path plus its content hash (`path?__rev=hash`). A file whose hash is already stored isn't fetched again. If any fetch fails, the install fails and the old version stays.
- **Fetch** answers a GET or HEAD for a listed path from the stored copy, always. A page load for an unlisted path goes to the network. If that fails, the reader gets the saved `/offline/` page with status 503.
- **Activate** deletes stored entries the new list doesn't name, then takes control of open pages.
- **Update**. A new worker installs beside the old one and waits. The page shows a prompt with a "Reload to update" button. Only that button, or closing every tab, lets it take over. `SKIP_WAITING` is the only message the worker accepts. Files never change under an open page.

The worker is Outpost 9's with 2 lines changed: the cache name and the first comment line. No library is used. Outpost 9 tried `workbox-build` 7.4.1 first and dropped it over 3 moderate advisories and 179 added packages. The cost is that this project owns the cache versioning.

### Rules for the shared origin

1. The site reads and writes exactly 2 localStorage keys: `classhuman-fsad:progress:v1` and `classhuman-fsad:trainer-notes:v1`. It never calls `localStorage.clear()`, never lists keys, and never uses `sessionStorage`, IndexedDB, cookies or `BroadcastChannel`.
2. Reset removes only the progress key.
3. `storage` events for any other key are ignored.
4. The worker opens exactly 1 cache, `fsad-precache-v1`. It never calls `caches.keys()` or `caches.delete()`. Cleanup deletes entries inside its own cache only.
5. The worker is registered with the scope `/classhuman-fsad/` and ignores any request whose path is outside it.
6. Every value read from storage is validated as untrusted input (ADR 0003), because another site on the origin can write under this site's keys.

ESLint forbids `localStorage.clear`, `caches.keys` and `caches.delete` in every linted file, both as the bare name and behind `window`, `self` or `globalThis`. `tests/unit/lint/restricted-syntax.test.ts` runs the config over each form. A computed name such as `self["caches"]` gets past a syntax rule, so a source scan looks for the same 3 as text. `e2e/storage-isolation.spec.ts` seeds another site's keys and caches, uses this site, and checks that the seeded data holds the same bytes afterwards.

Full isolation needs a custom domain. The owner chose the project site address for Outpost 9, and this site follows it.

### Logging

`src/lib/log-boundary-error.ts` is the only place the app logs a failure. An entry holds the unit, the route path and an error code. It never holds progress, a file name, file contents or an error message. Entries go to the browser console with the tag `[fsad]` and nowhere else. Each unit's UI sits in a `UnitErrorBoundary`, so one unit failing leaves the others working and shows what stopped.

## Alternatives considered

- **`'unsafe-inline'` for scripts.** This is what the Next.js docs show for a static site. Rejected because it removes most of the policy's value.
- **`'unsafe-inline'` for styles.** Rejected. It would let an injected `style` attribute through, and the app doesn't need it.
- **No policy.** Rejected. The site renders text from an uploaded file and from shared storage, and the policy is the second line of defense behind React's escaping.
- **Keeping Outpost 9's style check as it is.** Rejected. It misses single quotes, and with lesson code in the page data it would have to be loosened or would fail on honest pages.
- **workbox-build.** See above.
- **Letting a new version take over at once (`skipWaiting` on install).** Rejected because the page would then run old scripts against new files.
- **Clearing old caches by listing them.** Rejected. `caches.keys()` lists every site's caches on the origin, and a cleanup built on it could delete another site's files.

## Consequences

- The build is 4 steps in a fixed order: `next build`, the font preloads, the policy, the service worker. `npm run build` runs all 4. The worker must be last, because it records the hash of each finished page.
- Any new inline style, or a library that needs `eval`, breaks the build or the hardening test. That's intended. Next.js's built-in 404 page has inline styles, so the app must ship its own `not-found` page.
- A change to how Next.js writes inline scripts or the charset tag could break the hash step. The build stops with the page's name when that happens, and the hardening test loads every page type.
- The first visit downloads the whole course in the background. After that the course opens with no network.
- A reader who never presses "Reload to update" gets the new version the next time they open the course with no other tab of it open.
- If the cache name ever changes, the old cache stays on readers' devices, because the worker may not list or delete caches. A rename needs its own cleanup plan and a new record.
- Other sites on the origin can still read or overwrite this site's 2 keys. The site treats what it reads as untrusted, and it can't stop the write.
