// The words the rebuild prints: one line per action as it happens, then
// the counts table and the totals.

const where = (action) => `[${action.lessonId} ${action.stepId}]`;

/**
 * One log line for an action.
 *
 * @param {import("./plan.mjs").Action} action
 * @param {"replay" | "record"} [how] For a command: carried out, or only recorded because this mode installs from the lock files.
 */
export function describe(action, how = "replay") {
  if (action.type === "write") return `${action.append ? "append" : "write "} ${where(action)} ${action.repo}/${action.path} (${action.fileId})`;
  if (action.type === "skip") return `skip   ${where(action)} ${action.text} (${action.reason})`;
  return `${how} ${where(action)} (${action.repo}) ${action.text}`;
}

/** Count items by a key, as `key: n` pairs in first-seen order. */
function countBy(items, key) {
  const counts = new Map();
  for (const item of items) counts.set(key(item), (counts.get(key(item)) ?? 0) + 1);
  return [...counts].map(([name, count]) => `${name}: ${count}`).join(", ");
}

/**
 * What the plan holds, in totals.
 *
 * @param {ReturnType<typeof import("./plan.mjs").buildPlan>} plan
 * @returns {string[]}
 */
export function planTotals(plan) {
  const of = (type) => plan.actions.filter((action) => action.type === type);
  const runs = of("run");
  const skips = of("skip");
  const never = plan.neverRead;
  return [
    `files written: ${of("write").length} (${of("write").filter((write) => write.append).length} append)`,
    `command lines on the allowlist: ${runs.length} (${countBy(runs, (run) => run.action.kind)})`,
    `command lines skipped: ${skips.length} (${countBy(skips, (skip) => skip.reason.replace(/^(inside cd|the end of cd) .*/, "$1 a folder").replace(/ over \d+ lines$/, ""))})`,
    `command fences never read: ${never.breakSteps + never.notes + never.outsideSteps + never.python} (break-it steps: ${never.breakSteps}, notes: ${never.notes}, outside the steps: ${never.outsideSteps}, Python snippets: ${never.python})`,
    `stated counts: ${of("count").length}`,
  ];
}

/**
 * The stated counts against the real ones, as a text table.
 *
 * @param {readonly { lesson: string, what: string, stated: string, real: string, ok: boolean | null, seconds: number | null }[]} rows `ok` is null for a row that was left out on purpose.
 * @returns {string[]}
 */
export function countsTable(rows) {
  const cells = rows.map((row) => [row.lesson, row.what, row.stated, row.real, row.ok === null ? "not run" : row.ok ? "ok" : "DIFFERS", row.seconds === null ? "" : `${row.seconds.toFixed(1)} s`]);
  const head = ["lesson", "test run", "stated", "real", "result", "time"];
  const widths = head.map((title, column) => Math.max(title.length, ...cells.map((row) => (row[column] ?? "").length)));
  const line = (row) => row.map((cell, column) => cell.padEnd(widths[column] ?? 0)).join("  ").trimEnd();
  return [line(head), line(widths.map((width) => "-".repeat(width))), ...cells.map(line)];
}
