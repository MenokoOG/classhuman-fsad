---
kind: lesson
id: z9
order: 2
title: Every block
badge: Z9
badgeSmall: true
short: Blocks
tag: Part 0 · Fixture
lede: Every block kind, with **bold**, *em*, `code` and a [link](lesson:m1).
---

## Teach

A paragraph with a [file link](file:f-z9-1) and a [page link](page:exam-maps#exam-aws).

Small: Versions checked by hand.

### A heading

- First item
- Second item with `code`

1. One
2. Two
3. Three

:::facts
Build :: One adapter behind your own types.
Test :: The adapter tests run offline.
Not tested :: A live model call.
Cost :: Nothing.
:::

:::docs
- [node:sqlite](https://nodejs.org/api/sqlite.html)
- [A course](https://example.com/course?id=1&x=2) (course)
:::

|  | Vertex | Bedrock |
|---|---|---|
|= Group row text |
| `a \| b` | one \| two |  |

:::note title="Pro tip"
One paragraph of inline text.
:::

:::note warn title="This step spends money"
One paragraph of inline text.
:::

:::weights
1. Plan and manage an Azure AI solution | 85 | 25 to 30%
3. Computer vision | 42 | 10 to 15%
:::

> One quoted line.

```cmd lang="python"
print("hi")
```

```layout title="Files in this lesson"
server/model/claude.py  factory.py
```

```flow
ask -> plan -> act
```

```flow title="Arrows" nonascii
ask → act
```

Self-check: Why does the check run before the fix?
Answer: One line of inline text.

Check\: this is a paragraph, and so is the next one.

\- not a list

## Steps

### Do

Small: Read each step whole.

- A list in the steps column

:::note pause title="Good place to stop"
One paragraph.

```cmd lang="bash"
git status
```
:::

Try first: What does it print?
Answer: It prints `1 passed`.

```cmd lang="bash"
uv run pytest -q
```

:::steps
Step: Make the file

Sub: On Linux

A paragraph inside a step.

File: f-z9-1

```cmd lang="bash"
uv add "anthropic>=2.19,<3"
```

Check: It prints `ok`.

An item after the check.

:::note title="Inside a step"
A note inside a step.
:::

Self-check: Still fine?
Answer: Yes.

Fix: Read the error.

Break: Break it on purpose

Check: The test fails.

Fix: Put it back.
:::

:::criteria
- I can swap models by changing configuration only.
- The adapter tests run with no network.
:::

## Reference files

```file id="f-z9-1" path="server/app.py" lang="python"
print("</script>", "<!--", "${x}", "&lt;")

```

````file id="f-z9-2" path="README.md" lang="markdown" label="README.md (add at the end)" append
```bash
echo `date`
```
````

```file id="f-z9-3" path="rookery-ts/src/a.ts" lang="typescript" repo="rookery-ts" nonascii
const dash = "a – b";
```
