// Where the 2 committed lock files say the lesson packages come from. A
// lock pins each file by hash, but it also names the place to fetch it, and
// an edited lock could name a git repo, a local path or another host. So
// before a finished-tree run installs from the locks, every entry must
// point at the public Python or npm registry and carry a strong hash.
//
// Both checks fail closed. TOML and npm each have more than 1 way to write
// the same thing, so the uv lock is read line by line against the forms uv
// itself writes, and a line in any other form is a fault. The npm lock must
// be in the 1 format whose package list this check reads.

const STRING = '"[^"\\\\]*"';
const LIST = `\\[${STRING}(?:, ${STRING})*\\]`;
const TIMED = `(?:, size = \\d+)?(?:, upload-time = ${STRING})?`;
const PYTHON_SOURCES = new Set(['source = { registry = "https://pypi.org/simple" }', 'source = { virtual = "." }']);
/** A file of a package: the source archive on a line of its own, or 1 wheel in the list. */
const FILE_LINE = new RegExp(`^(?:sdist = )?\\{ url = ${STRING}(?:, hash = ${STRING})?${TIMED} \\},?$`);
const PYPI_FILE = new RegExp(`^(?:sdist = )?\\{ url = "https://files\\.pythonhosted\\.org/packages/[^"\\\\]+", hash = "sha256:[0-9a-f]{64}"${TIMED} \\},?$`);
/** Every other line uv writes into a lock whose packages all come from 1 registry. */
const PLAIN_LINES = [
  /^\[\[package\]\]$/,
  /^\[package\.(?:optional-dependencies|dev-dependencies|metadata|metadata\.requires-dev)\]$/,
  /^(?:version|revision) = \d+$/,
  new RegExp(`^(?:name|version|requires-python) = ${STRING}$`),
  /^[A-Za-z0-9][A-Za-z0-9._-]* = \[$/,
  /^\]$/,
  new RegExp(`^${STRING},$`),
  new RegExp(`^\\{ name = ${STRING}(?:, extras? = ${LIST}|, (?:marker|specifier|version) = ${STRING})* \\},$`),
];
/** A key that says where something comes from. Only a source line and a file line may hold one. */
const SOURCE_KEY = /(?:^|[{,\s])(?:url|registry|path|git|editable|directory|virtual|source|sdist)\s*=/;
const NPM_FILE = /^https:\/\/registry\.npmjs\.org\//;

/** Faults in the text of a uv.lock file. */
function pythonFaults(text) {
  const faults = [];
  let packages = 0;
  let sources = 0;
  text.split("\n").forEach((raw, index) => {
    const line = raw.trim();
    const at = `uv.lock line ${index + 1}`;
    if (line === "") return;
    if (line === "[[package]]") packages += 1;
    if (line.startsWith("source = ")) {
      sources += 1;
      if (!PYTHON_SOURCES.has(line)) faults.push(`${at}: a package that isn't from pypi.org: ${line}`);
    } else if (FILE_LINE.test(line)) {
      if (!PYPI_FILE.test(line)) faults.push(`${at}: a file that isn't on files.pythonhosted.org with a SHA-256 hash`);
    } else if (SOURCE_KEY.test(line) || !PLAIN_LINES.some((form) => form.test(line))) faults.push(`${at}: a line that isn't in a form uv writes for a package from pypi.org: ${line}`);
  });
  if (packages !== sources) faults.push(`uv.lock: ${packages} packages and ${sources} source lines`);
  return faults;
}

/** The entry that holds a nested entry: `node_modules/a/node_modules/b` sits inside `node_modules/a`. Null at the top. */
function holderOf(path) {
  const at = path.lastIndexOf("/node_modules/");
  return at === -1 ? null : path.slice(0, at);
}

/**
 * True when one entry of an npm lock comes from the public registry with a
 * hash, or ships inside the archive of an entry that does.
 */
function fromRegistry(packages, path) {
  const entry = Object.hasOwn(packages, path) ? packages[path] : undefined;
  if (!path.startsWith("node_modules/") || entry === null || typeof entry !== "object" || entry.link !== undefined) return false;
  if (entry.inBundle === true && entry.resolved === undefined) {
    const holder = holderOf(path);
    return holder !== null && fromRegistry(packages, holder);
  }
  return typeof entry.resolved === "string" && NPM_FILE.test(entry.resolved) && typeof entry.integrity === "string" && entry.integrity.startsWith("sha512-");
}

/** Faults in the text of a package-lock.json file. */
function npmFaults(text) {
  let lock;
  try {
    lock = JSON.parse(text);
  } catch {
    lock = null;
  }
  if (lock === null || typeof lock !== "object" || Array.isArray(lock)) return ["package-lock.json: not JSON"];
  const { packages } = lock;
  // An older format lists packages under "dependencies", and npm installs from there. Only format 3 has the 1 list.
  const oneList = lock.lockfileVersion === 3 && lock.dependencies === undefined && packages !== null && typeof packages === "object" && !Array.isArray(packages) && Object.hasOwn(packages, "");
  if (!oneList) return ["package-lock.json: the lock isn't in format 3 with a packages list and nothing else that names packages"];
  return Object.keys(packages)
    .filter((path) => path !== "" && !fromRegistry(packages, path))
    .map((path) => `package-lock.json: ${path} isn't from registry.npmjs.org with a SHA-512 hash`);
}

/**
 * Check where the 2 committed lock files fetch from.
 *
 * @param {{ uvLock: string, packageLock: string }} committed The text of the 2 lock files.
 * @returns {string[]} One line per fault. Empty when every package comes from a public registry with a hash.
 */
export function sourceFaults(committed) {
  return [...pythonFaults(committed.uvLock), ...npmFaults(committed.packageLock)];
}
