// Read package requirements as uv and npm write them, and the lists that hold them.

/**
 * A Python requirement as a name, extras and a version clause. The name is
 * lower case with each run of `-`, `_` and `.` folded to one hyphen.
 *
 * @param {string} spec Such as `anthropic[bedrock]>=2.19,<3`.
 * @returns {{ name: string, extras: string[], specifier: string }}
 */
export function pythonRequirement(spec) {
  const end = spec.search(/[[<>=!~ ]/);
  const name = (end === -1 ? spec : spec.slice(0, end)).toLowerCase().replace(/[-_.]+/g, "-");
  const rest = end === -1 ? "" : spec.slice(end);
  const extras = /^\[([^\]]*)\]/.exec(rest);
  return { name, extras: extras ? (extras[1] ?? "").split(",").map((extra) => extra.trim()).filter(Boolean) : [], specifier: rest.slice(extras ? extras[0].length : 0).replace(/\s+/g, "") };
}

/** An npm spec's package name: the text before its last `@`, unless that `@` opens a scope. */
export function npmName(spec) {
  const at = spec.lastIndexOf("@");
  return at > 0 ? spec.slice(0, at) : spec;
}

/**
 * The strings of one array in a TOML file, such as `dependencies` under `[project]`.
 *
 * @returns {string[] | null} Null when the table or the key isn't there.
 */
export function tomlStrings(text, table, key) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.trim() === `[${table}]`);
  if (start === -1) return null;
  const end = lines.findIndex((line, index) => index > start && /^\[/.test(line.trim()));
  const body = lines.slice(start + 1, end === -1 ? lines.length : end).join("\n");
  const opener = new RegExp(`^${key}\\s*=\\s*\\[`, "m").exec(body);
  if (!opener) return null;
  const found = [];
  let string = null;
  for (const char of body.slice(opener.index + opener[0].length)) {
    if (string !== null) {
      if (char === '"') {
        found.push(string);
        string = null;
      } else string += char;
    } else if (char === '"') string = "";
    else if (char === "]") return found;
  }
  return null;
}

/**
 * A TOML file's lines with 1 array emptied, and without blank lines. What is
 * left is everything the file says besides that list.
 */
export function withoutList(text, table, key) {
  const strings = `(?:\\s*"[^"]*"\\s*,?)*\\s*`;
  const list = new RegExp(`(^\\[${table.replaceAll(".", "\\.")}\\]\\n(?:(?!\\[).*\\n)*?${key}\\s*=\\s*)\\[${strings}\\]`, "m");
  return text.replace(list, "$1[]").split("\n").filter((line) => line.trim() !== "").join("\n");
}
