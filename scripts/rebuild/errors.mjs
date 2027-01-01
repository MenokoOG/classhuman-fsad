// The one error the rebuild throws on purpose. Its exit code is the run's.

/** Exit code 1: a count or a test differs. Exit code 2: the run itself can't be trusted or can't go on. */
export class RebuildError extends Error {
  /**
   * @param {string} message What failed, in words a person can act on.
   * @param {1 | 2} [exitCode]
   */
  constructor(message, exitCode = 2) {
    super(message);
    this.name = "RebuildError";
    this.exitCode = exitCode;
  }
}
