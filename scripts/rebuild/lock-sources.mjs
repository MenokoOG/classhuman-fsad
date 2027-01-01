// Where the 2 committed lock files say the lesson packages come from. A
// lock pins each file by hash, but it also names the place to fetch it, and
// an edited lock could name a git repo, a local path or another host. So
// before a finished-tree run installs from the locks, every entry must
// point at the public Python or npm registry and carry a strong hash.

const PYTHON_SOURCES = new Set(['source = { registry = "https://pypi.org/simple" }', 'source = { virtual = "." }']);
const PYTHON_FILE = /^\{ url = "https:\/\/files\.pythonhosted\.org\/packages\/[^"]+", hash = "sha256:[0-9a-f]{64}"[,} ]/;
const NPM_FILE = /^https:\/\/registry\.npmjs\.org\//;

/** Faults in the text of a uv.lock file. */
function pythonFaults(text) {
  const faults = [];
  let packages = 0;
  let sources = 0;
  text.split("\n").forEach((raw, index) => {
    const line = raw.trim();
    if (line === "[[package]]") packages += 1;
    if (line.startsWith("source = ")) {
      sources += 1;
      if (!PYTHON_SOURCES.has(line)) faults.push(`uv.lock line ${index + 1}: a package that isn't from pypi.org: ${line}`);
    }
    const file = line.indexOf('{ url = "');
    if (file !== -1 && !line.startsWith("source = ") && !PYTHON_FILE.test(line.slice(file))) faults.push(`uv.lock line ${index + 1}: a file that isn't on files.pythonhosted.org with a SHA-256 hash`);
  });
  if (packages !== sources) faults.push(`uv.lock: ${packages} packages and ${sources} source lines`);
  return faults;
}

/** True when one entry of an npm lock comes from the public registry with a hash, or ships inside its parent's archive. */
function fromRegistry(entry) {
  if (entry === null || typeof entry !== "object") return false;
  if (entry.inBundle === true && entry.resolved === undefined && entry.link === undefined) return true;
  return entry.link === undefined && typeof entry.resolved === "string" && NPM_FILE.test(entry.resolved) && typeof entry.integrity === "string" && entry.integrity.startsWith("sha512-");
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
  return Object.entries(lock.packages ?? {})
    .filter(([path, entry]) => path !== "" && !fromRegistry(entry))
    .map(([path]) => `package-lock.json: ${path} isn't from registry.npmjs.org with a SHA-512 hash`);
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
