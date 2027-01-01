# 1. Record architecture decisions

Date: 2026-12-31

## Status

Accepted

## Context

This project makes choices that later readers will need to understand: a static export with no backend, a content format with its own parsers, a progress file format, how the browser is hardened without response headers, and a script that rebuilds the course's code from its own lessons. Decisions made in chat or in a pull request are hard to find a year later.

The site follows the pattern of classHuman AI's Outpost 9 course site, which records its decisions the same way.

## Decision

We record architecture decisions as Architecture Decision Records, in the format Michael Nygard described.

- Each record is one Markdown file in `docs/adr/`, named `NNNN-title.md`, numbered in order.
- Each record has a Status, Context, Decision and Consequences section.
- A record is never rewritten after it is accepted. A later record supersedes it and says so.

One decision is small enough to record here. `tsconfig.json` turns on `allowImportingTsExtensions`, `verbatimModuleSyntax` and `erasableSyntaxOnly`, because the build scripts load files from `src/lib` and `src/content` with plain Node, which strips types and refuses syntax it can't strip. Next.js 16.5.3 builds with all 3 flags on (checked on 2026-12-31), so the compiler enforces the rule and no extra test is needed for it.

## Consequences

- A reader can follow why the project is shaped the way it is, in order.
- Each decision that changes structure, a dependency, a file format or security posture costs one short file.
- Records can go stale. A superseded record keeps its file and gets a status line that points at its replacement.
- Files in `src/lib` and `src/content` use no enums, no parameter properties and no namespaces, and they import each other by relative path with the `.ts` suffix.
