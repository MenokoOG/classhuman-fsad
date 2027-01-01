---
kind: page
id: tested
title: What was tested, and what was not
---

All of this ran on December 31, 2026.

### Every Python lesson, in order

The project was rebuilt from this page's code one lesson at a time. After each lesson, the whole suite ran and strict mypy checked it. Each count in a lesson matched. The finished tree passes 342 tests, and 3 are skipped because they need a database server. Two of those three, the key-value store and Postgres, also passed against real servers. The key-value one ran on Redis 7, because Valkey wasn't at hand.

### TypeScript

39 tests and the type check pass. They ran on Node 22, and the lessons ask for Node 24.

### Local models, live

Four chat models and two embedding models ran in Ollama 0.40.26 on 2 processor cores with 8 GB of memory. Every number on the local line comes from those runs. Other work shared that machine at times, so treat the seconds as rough. The pass counts aren't affected.

### Break-it steps

All 31 break-it steps in the local, AWS, Microsoft and Google lessons were run. In each one, the named tests fail. The break-it steps in the Python core, data, TypeScript and Claude lessons were checked on December 9 on an earlier version of this project, and not again here.

### Not tested

No live call to Claude, AWS, Azure or Google Cloud. No deploy and no spend. MongoDB wasn't run on this version. Neither was the web screen in a browser, any container, or the Claude Code and MCP steps against a live client. The Cloud Run and SAM files were checked by lint and never applied. No graphics card was used.

Small: Exam facts: AIP-C01 was read on December 25, 2026. AI-103 and Professional Agentic Architect were read on December 31, 2026. Check each guide again before you book.
