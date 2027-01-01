# 5. App icons

Date: 2026-12-31

## Status

Accepted

## Context

Chromium browsers offer to install a site as an app only when its manifest names icons, at least 1 of 192 pixels and 1 of 512. Without a favicon, browser tabs show a blank icon.

The course page this site is built from has no logo and no favicon, so any icon is new art. Outpost 9, the site this one follows, solved the same problem with 1 character in its heading font (its ADR 0004). The owner hasn't ruled on this site's icon. The builder chose it (decision D18), and the owner can reverse it.

## Decision

The icon is an "F", for FSAD, set in Chakra Petch 700, the heading font. It's white, `#ffffff`, on `#0a5cff`. That blue is the first stage's light color in `src/styles/stages.css` (`.stage-wake-the-rookery`), where the site already puts white text on it. Their contrast is 5.27 to 1.

`scripts/make-icons.mjs` draws the files with the Chromium that Playwright installs for the end-to-end tests and the font file from `@fontsource/chakra-petch`. It makes no network request. It writes 5 PNG files to `public/icons/`:

| File | Size | Shape | Used by |
| --- | --- | --- | --- |
| `icon-192.png` | 192 | rounded square | manifest, purpose `any` |
| `icon-512.png` | 512 | rounded square | manifest, purpose `any` |
| `icon-maskable-512.png` | 512 | full square, letter inside the middle 80% | manifest, purpose `maskable` |
| `apple-touch-icon-180.png` | 180 | full square, no transparent pixel | the page's `apple-touch-icon` link |
| `favicon-32.png` | 32 | rounded square | the page's icon link |

The script is run by hand and its output is committed. It isn't a build step, so the build doesn't need a browser.

`public/manifest.webmanifest` lists the first 3 files. Its `theme_color` is the same blue, and its `background_color` is `#ffffff`, the light page background. `src/app/layout.tsx` links the favicon and the Apple touch icon through the Next.js metadata API. Every path sits under the base path, `/classhuman-fsad/`.

## Alternatives considered

- **A drawn logo.** Rejected. The course has none, and inventing a mark goes further than a letter does.
- **An SVG icon.** Rejected. Text in an SVG needs the font embedded or turned into outlines, and iOS wants a PNG for the home screen anyway.
- **Drawing the icons during the build.** Rejected. It would make every build, the one in CI included, start a browser to redraw 5 files that don't change.
- **A new image library to draw them.** Rejected. The Playwright browser is already installed, so no dependency is added.
- **A `favicon.ico` file.** Left out. A project site on GitHub Pages can't serve the origin's `/favicon.ico`, and every current browser reads the PNG link.

## Consequences

- The manifest meets the icon requirement for installing the site as an app. Install behavior on real devices still has to be checked by hand after the first deploy.
- The files are served from the site's own origin, so the Content Security Policy of ADR 0004 (`img-src 'self'`, `manifest-src 'self'`) needs no change.
- The service worker keeps every file in the build, so the 5 icons are stored for offline use. Together they're about 24 KB.
- If the heading font or the first stage's color changes, the icons don't follow. Someone has to run the script again and commit the result.
- A unit test checks the manifest's fields, its 6 paths under the base path, and that each icon file exists with the size the manifest states.
