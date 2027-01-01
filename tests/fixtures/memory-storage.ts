/**
 * A Storage stand-in backed by a Map. Set `failWith` to make every call throw,
 * as storage that is turned off does. Set `failWrites` to make only `setItem`
 * throw, as a full disk does: reads and removes still work.
 */
export class MemoryStorage {
  readonly items = new Map<string, string>();
  failWith: Error | null = null;
  failWrites: Error | null = null;
  private guard(): void {
    if (this.failWith) throw this.failWith;
  }
  getItem(key: string): string | null {
    this.guard();
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.guard();
    if (this.failWrites) throw this.failWrites;
    this.items.set(key, value);
  }
  removeItem(key: string): void {
    this.guard();
    this.items.delete(key);
  }
}

/** An Error whose name is set, the way the browser names storage failures. */
export function namedError(name: string): Error {
  const error = new Error(name);
  error.name = name;
  return error;
}
