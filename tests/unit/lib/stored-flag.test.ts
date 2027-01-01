import { describe, expect, it, vi } from "vitest";
import { createStoredFlag } from "@/lib/stored-flag";
import { MemoryStorage, namedError } from "../../fixtures/memory-storage";

describe("createStoredFlag", () => {
  it("is off until set, saves as words, and tells subscribers once per change", () => {
    const storage = new MemoryStorage();
    const flag = createStoredFlag("k", () => storage);
    const listener = vi.fn();
    const unsubscribe = flag.subscribe(listener);
    expect(flag.get()).toBe(false);
    flag.set(true);
    flag.set(true);
    expect(flag.get()).toBe(true);
    expect(storage.items.get("k")).toBe("on");
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    flag.set(false);
    expect(storage.items.get("k")).toBe("off");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("loads a saved value and treats anything but \"on\" as off", () => {
    const storage = new MemoryStorage();
    const flag = createStoredFlag("k", () => storage);
    storage.items.set("k", "on");
    flag.load();
    expect(flag.get()).toBe(true);
    storage.items.set("k", "<script>");
    flag.load();
    expect(flag.get()).toBe(false);
  });

  it("holds the value in memory where storage fails or is missing", () => {
    const storage = new MemoryStorage();
    storage.failWith = namedError("SecurityError");
    const broken = createStoredFlag("k", () => storage);
    broken.set(true);
    broken.load();
    expect(broken.get()).toBe(true);
    const missing = createStoredFlag("k", () => null);
    missing.set(true);
    expect(missing.get()).toBe(true);
    missing.load();
    expect(missing.get()).toBe(false);
  });

  it("writes only its own key", () => {
    const storage = new MemoryStorage();
    storage.items.set("classhuman-outpost9:trainer-notes:v1", "on");
    const flag = createStoredFlag("classhuman-fsad:trainer-notes:v1", () => storage);
    flag.load();
    expect(flag.get()).toBe(false);
    flag.set(true);
    flag.set(false);
    expect([...storage.items]).toEqual([
      ["classhuman-outpost9:trainer-notes:v1", "on"],
      ["classhuman-fsad:trainer-notes:v1", "off"],
    ]);
  });
});
