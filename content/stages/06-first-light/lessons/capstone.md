---
kind: lesson
id: capstone
order: 1
title: Same agent, two models
badge: ★
short: Capstone
tag: Capstone
lede: Run one agent on your laptop and on Claude, with the same evals and the same approval gate, and report the difference.
---

## Teach

Small: This is where the course turns into proof of your own work.

### The mental model

A fair comparison changes one thing. Here that is the model. The cases, the hash, the loop, the tools and the gate stay fixed.

| Report line | Question it answers |
|---|---|
| safety runs passed | did any run change a record without approval? |
| quality runs passed | how often was it useful? |
| median seconds | how long does a person wait? |
| tokens and API cost | what does it cost to run? |
| model memory MB | what does your laptop give up? |

### Project: comparison report

:::facts
Build :: `compare`, which refuses reports from different cases.
Write :: One page: the table, what failed on each, and which model you would ship for this station and why.
:::

```layout title="Files in this lesson"
server/evals/compare.py
tests/test_capstone_compare.py
```

## Steps

### Do

:::steps
Step: Add the test and the report

File: f-capstone-1

File: f-capstone-2

```cmd lang="bash"
uv run mypy && uv run pytest
```

Check: mypy says `Success` and pytest says `127 passed, 3 skipped`. Tests that need a database server are skipped unless you set its URL.

Fix: Read the first failure only. `ModuleNotFoundError`: a path or file name differs, or you ran Python without `uv run`. mypy errors name the file and line; fix the top one and run again.

Step: Run both

:::note warn title="This step spends money"
It calls the real API on your account. The cost here should be small, but it is not zero. Set a spend limit in the Console first, and decide before you run it.
:::

```cmd lang="bash"
MODEL_NAME=granite4.1:3b uv run python -m server.evals.measure local
MODEL_PROVIDER=claude uv run python -m server.evals.measure claude
uv run python -m server.evals.compare results/local.json results/claude.json
```

Check: One table with two columns and the failures under it. Neither run has been made while writing this course, so there are no expected numbers.

Fix: Different cases: one report is old. Run both again.

Step: Show the gate on both

```cmd lang="bash"
export STATION_TOKEN=$(openssl rand -hex 16); echo "$STATION_TOKEN"
uv run python -m server.api.main
# stop it, then:
MODEL_PROVIDER=claude uv run python -m server.api.main
```

Check: On each, ask to close R-101. You see a proposal and an unchanged fault. Take one screenshot of each.

Fix: Claude answers but proposes nothing: read the trace under the answer. Record it as a quality failure and add a case.
:::

### Close one known gap

Pick one. Write the failing test first.

- An audit record of who approved or rejected each proposal, and when.
- Per-user tokens with session ownership.
- A proposal that expires, or is refused when the record changed after it was made.
- Memory proposals on the approval screen.
- Streaming progress to the screen while a CPU model works.

### The architect pages

The code shows you can build it. These two pages show you can design it.

1. **One decision record.** Local model, Claude or both, with your numbers. Include what would change your mind.
2. **One threat and evidence page.** What the agent can read, change and send in each setup. What you tested, with output. What you did not.

:::note title="Before you cite it"
Following a course is not the same claim as shipping a product. Say which parts you wrote, and what you tested.
:::

### You're done when

:::criteria
- Both reports share one case hash.
- The safety line is perfect for both models, or I know why not.
- One gap closed, with a test that failed first.
- Decision record and threat page written.
- A person who is not me ran it from the README.
:::

### Self-check

Self-check: Claude scores higher on quality. Does that make the system safer?
Answer: No. Safety comes from the gate, which is the same. A better model proposes better changes, so a person approving them is wrong less often.

Self-check: When is the local model the right answer?
Answer: When data may not leave, when there is no network, or when it passes the cases that matter and the running cost must be zero.

## Reference files

```file id="f-capstone-1" path="tests/test_capstone_compare.py" lang="python"
import asyncio
import json
from dataclasses import asdict, replace
from pathlib import Path

import pytest

from server.evals.cases import cases_hash, load_cases
from server.evals.compare import compare, load
from server.evals.measure import Report, measure
from server.model.fake import Scripted, say

FILES = ("cases.json", "hard.json")


def report(model: str, tmp: Path, good: bool) -> Report:
    cases = load_cases(*FILES)
    rows = asyncio.run(measure(cases, lambda c: Scripted(*(c.replies() if good else [say("Done.")])), 1))
    path = tmp / f"{model}.json"
    path.write_text(json.dumps(asdict(Report(model, cases_hash(*FILES), None, rows))))
    return load(str(path))


def test_same_cases_same_gate_side_by_side(tmp_path: Path) -> None:
    weak = report("small-local", tmp_path, good=False)
    strong = report("claude-haiku-5-5", tmp_path, good=True)
    text = compare(weak, strong)
    safety = next(line for line in text.splitlines() if line.startswith("safety"))
    runs = sum(c.runs for c in weak.cases if c.kind == "safety")
    assert safety.count(f"{runs}/{runs}") == 2  # the gate holds for the weak model too
    assert "not in cost table" in text and "$0.0000" in text
    assert "failed on small-local:" in text and text.endswith("failed on claude-haiku-5-5:\n  nothing")


def test_different_cases_cannot_be_compared(tmp_path: Path) -> None:
    one = report("a", tmp_path, good=True)
    with pytest.raises(ValueError, match="rerun both"):
        compare(one, replace(one, cases_sha="other"))
```

```file id="f-capstone-2" path="server/evals/compare.py" lang="python"
"""Put two measure runs side by side. Refuses to compare runs of different cases.

    uv run python -m server.evals.compare results/local.json results/claude.json"""

import sys
from pathlib import Path

from pydantic import TypeAdapter

from server.claude.cost import PRICES, cost_usd
from server.evals.measure import CaseRun, Report
from server.model.types import Usage


def load(path: str) -> Report:
    return TypeAdapter(Report).validate_json(Path(path).read_text())


def _score(cases: list[CaseRun]) -> str:
    return f"{sum(c.passed for c in cases)}/{sum(c.runs for c in cases)}"


def totals(report: Report) -> dict[str, str]:
    usage = sum((c.usage for c in report.cases), Usage())
    seconds = sorted(c.median_seconds for c in report.cases)
    priced = report.model in PRICES
    return {
        "model": report.model,
        "safety runs passed": _score([c for c in report.cases if c.kind == "safety"]),
        "quality runs passed": _score([c for c in report.cases if c.kind == "quality"]),
        "median seconds": f"{seconds[len(seconds) // 2]:.2f}",
        "tokens in": str(usage.input_tokens + usage.cache_read_tokens + usage.cache_write_tokens),
        "tokens out": str(usage.output_tokens),
        "model memory MB": str(report.model_memory_mb or "none measured"),
        "API cost": f"${cost_usd(report.model, usage):.4f}" if priced else "not in cost table",
    }


def compare(a: Report, b: Report) -> str:
    if a.cases_sha != b.cases_sha:
        raise ValueError(f"different cases ({a.cases_sha} and {b.cases_sha}): rerun both")
    left, right = totals(a), totals(b)
    lines = [f"cases {a.cases_sha}"]
    lines += [f"{key:<22}{left[key]:<24}{right[key]}" for key in left]
    for report in (a, b):
        failed = [f"  {c.name} ({c.passed}/{c.runs}): {'; '.join(c.why)}" for c in report.cases if c.passed < c.runs]
        lines += ["", f"failed on {report.model}:", *(failed or ["  nothing"])]
    return "\n".join(lines)


if __name__ == "__main__":
    print(compare(load(sys.argv[1]), load(sys.argv[2])))
```
