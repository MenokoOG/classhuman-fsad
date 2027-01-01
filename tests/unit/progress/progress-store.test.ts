import { describe, expect, it, vi } from "vitest";
import { createProgressStore, MAX_STORED_CHARACTERS } from "@/progress/progress-store";
import { PROGRESS_STORAGE_KEY, type ProgressState } from "@/progress/progress-types";
import { MAX_ID_LENGTH, MAX_LIST_ITEMS } from "@/progress/validate-progress-state";
import { MemoryStorage, namedError } from "../../fixtures/memory-storage";
import { EMPTY, TYPICAL, WITH_UNKNOWN } from "../../fixtures/progress-samples";

function setup(storage: MemoryStorage | null = new MemoryStorage()) {
  const store = createProgressStore({ courseId: "test-course", courseVersion: "1.0.0", getStorage: () => storage });
  const saved = () => JSON.parse(storage?.items.get(PROGRESS_STORAGE_KEY) ?? "null") as unknown;
  return { store, storage, saved };
}

/** Valid JSON of exactly `length` characters that is not valid progress. */
const paddedJson = (length: number): string => `{"pad":"${"x".repeat(length - 10)}"}`;

describe("progress store", () => {
  it("uses this site's versioned key", () => {
    expect(PROGRESS_STORAGE_KEY).toBe("classhuman-fsad:progress:v1");
  });

  it.each([
    ["a course id that is not a slug", "Test Course", "1.0.0"],
    ["a course id over 64 characters", "a".repeat(65), "1.0.0"],
    ["a version that is not like 1.2.3", "test-course", "latest"],
    ["a version over 32 characters", "test-course", `1.0.${"0".repeat(30)}`],
  ])("can't be made with %s, because it could never read its own saves back", (_name, courseId, courseVersion) => {
    expect(() => createProgressStore({ courseId, courseVersion, getStorage: () => new MemoryStorage() })).toThrow(RangeError);
  });

  it("starts empty, and stays empty when storage holds nothing", () => {
    const { store } = setup();
    expect(store.snapshot()).toEqual({ state: EMPTY, saveFailure: null, unreadable: false });
    store.load();
    expect(store.snapshot()).toEqual({ state: EMPTY, saveFailure: null, unreadable: false });
  });

  it("reads saved progress, ids the course does not have included", () => {
    const { store, storage } = setup();
    storage?.items.set(PROGRESS_STORAGE_KEY, JSON.stringify(TYPICAL));
    store.load();
    expect(store.snapshot()).toEqual({ state: TYPICAL, saveFailure: null, unreadable: false });
    storage?.items.set(PROGRESS_STORAGE_KEY, JSON.stringify(WITH_UNKNOWN));
    store.load();
    expect(store.snapshot().state).toEqual(WITH_UNKNOWN);
  });

  it("ticks and unticks boxes in all 3 lists, sorted, and saves each change at once", () => {
    const { store, saved } = setup();
    store.setItem("completedLessons", "m1", true);
    expect(saved()).toEqual({ ...EMPTY, completedLessons: ["m1"] });
    store.setItem("completedLessons", "cap", true);
    store.setItem("doneSteps", "m2-s1", true);
    store.setItem("doneSteps", "m1-s1", true);
    store.setItem("metCriteria", "cap-c2", true);
    expect(store.snapshot().state).toEqual(TYPICAL);
    expect(saved()).toEqual(TYPICAL);
    store.setItem("doneSteps", "m2-s1", false);
    expect(saved()).toEqual({ ...TYPICAL, doneSteps: ["m1-s1"] });
  });

  it("writes nothing and tells nobody when a call changes nothing", () => {
    const storage = new MemoryStorage();
    const setItem = vi.spyOn(storage, "setItem");
    const { store } = setup(storage);
    const listener = vi.fn();
    store.subscribe(listener);
    store.setItem("doneSteps", "m1-s1", false);
    expect(setItem).not.toHaveBeenCalled();
    store.setItem("doneSteps", "m1-s1", true);
    store.setItem("doneSteps", "m1-s1", true);
    expect(setItem).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.snapshot().state.doneSteps).toEqual(["m1-s1"]);
  });

  it("refuses an id it could not read back, and saves nothing", () => {
    const { store, storage } = setup();
    expect(() => store.setItem("doneSteps", "Not An Id", true)).toThrow(RangeError);
    expect(storage?.items.has(PROGRESS_STORAGE_KEY)).toBe(false);
    expect(store.snapshot().state).toEqual(EMPTY);
  });

  it("replaces the whole state, sorted, and stamps its own course and version", () => {
    const { store, saved } = setup();
    store.replace({ ...TYPICAL, courseVersion: "0.9.0", completedLessons: ["m1", "cap"] });
    expect(store.snapshot().state).toEqual(TYPICAL);
    expect(saved()).toEqual(TYPICAL);
  });

  it.each([
    ["a repeated id", { ...EMPTY, doneSteps: ["m1-s1", "m1-s1"] }],
    ["an id that is not a slug", { ...EMPTY, doneSteps: ["Bad Id"] }],
    ["a list that is not a list", { ...EMPTY, metCriteria: "m1-c1" }],
  ])("refuses to replace the state with one it could not read back: %s", (_name, state) => {
    const { store, storage, saved } = setup();
    store.replace(TYPICAL);
    const listener = vi.fn();
    store.subscribe(listener);
    expect(() => store.replace(state as unknown as ProgressState)).toThrow(RangeError);
    expect(listener).not.toHaveBeenCalled();
    expect(store.snapshot()).toEqual({ state: TYPICAL, saveFailure: null, unreadable: false });
    expect(saved()).toEqual(TYPICAL);
    store.load();
    expect(store.snapshot()).toEqual({ state: TYPICAL, saveFailure: null, unreadable: false });
    expect(storage?.items.size).toBe(1);
  });

  it("writes the 6 fields and nothing else, whatever else the object carries", () => {
    const { store, storage } = setup();
    store.replace({ ...TYPICAL, extra: 1 } as ProgressState);
    expect(storage?.items.get(PROGRESS_STORAGE_KEY)).toBe(JSON.stringify(TYPICAL));
    expect(store.snapshot().state).toEqual(TYPICAL);
    store.load();
    expect(store.snapshot()).toEqual({ state: TYPICAL, saveFailure: null, unreadable: false });
  });

  it("doesn't write a state too large to read back, and reports it as a failed save", () => {
    const longIds = (letter: string): string[] => Array.from({ length: MAX_LIST_ITEMS }, (_unused, position) => `${letter}${String(position).padStart(MAX_ID_LENGTH - 1, "0")}`);
    const huge: ProgressState = { ...EMPTY, completedLessons: longIds("a"), doneSteps: longIds("b"), metCriteria: longIds("c") };
    expect(JSON.stringify(huge).length).toBeGreaterThan(MAX_STORED_CHARACTERS);
    const { store, saved } = setup();
    store.replace(TYPICAL);
    store.replace(huge);
    expect(store.snapshot()).toEqual({ state: huge, saveFailure: "quota", unreadable: false });
    expect(saved()).toEqual(TYPICAL);
    store.load();
    expect(store.snapshot()).toEqual({ state: TYPICAL, saveFailure: null, unreadable: false });
  });

  it("resets to empty and removes only its own key", () => {
    const { store, storage } = setup();
    storage?.items.set("classhuman-outpost9:progress:v1", "theirs");
    store.replace(TYPICAL);
    store.reset();
    expect(store.snapshot().state).toEqual(EMPTY);
    expect([...(storage?.items.keys() ?? [])]).toEqual(["classhuman-outpost9:progress:v1"]);
  });

  it("tells subscribers about each change until they unsubscribe", () => {
    const { store } = setup();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    store.setItem("completedLessons", "m1", true);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    store.reset();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("tells subscribers when a load or a reset changes what they see", () => {
    const { store, storage } = setup();
    const listener = vi.fn();
    store.subscribe(listener);
    storage?.items.set(PROGRESS_STORAGE_KEY, JSON.stringify(TYPICAL));
    store.load();
    expect(listener).toHaveBeenCalledTimes(1);
    storage?.items.set(PROGRESS_STORAGE_KEY, "{oops");
    store.load();
    expect(listener).toHaveBeenCalledTimes(2);
    storage?.items.delete(PROGRESS_STORAGE_KEY);
    store.load();
    expect(listener).toHaveBeenCalledTimes(3);
    store.reset();
    expect(listener).toHaveBeenCalledTimes(4);
    if (storage) storage.failWith = namedError("SecurityError");
    store.load();
    expect(listener).toHaveBeenCalledTimes(5);
  });

  it("starts empty again when another tab removed the item while this one held progress", () => {
    const { store, storage } = setup();
    store.setItem("completedLessons", "m1", true);
    storage?.items.delete(PROGRESS_STORAGE_KEY);
    store.load();
    expect(store.snapshot()).toEqual({ state: EMPTY, saveFailure: null, unreadable: false });
  });

  it("starts empty and says unreadable when something else wrote over the item while this tab held progress", () => {
    const { store, storage } = setup();
    store.setItem("completedLessons", "m1", true);
    storage?.items.set(PROGRESS_STORAGE_KEY, JSON.stringify({ someone: "else" }));
    store.load();
    expect(store.snapshot()).toEqual({ state: EMPTY, saveFailure: null, unreadable: true });
  });

  it.each([
    ["not JSON", "{oops"],
    ["the wrong shape", JSON.stringify({ ...TYPICAL, labs: [] })],
    ["another course", JSON.stringify({ ...TYPICAL, courseId: "other-course" })],
    ["a script in an id", JSON.stringify({ ...TYPICAL, doneSteps: ["<img onerror=x>"] })],
    ["an Outpost 9 state", JSON.stringify({ formatVersion: 1, courseId: "test-course", courseVersion: "1.0.0", completedLessons: [], quizResults: [] })],
    ["more than 262,144 characters", paddedJson(MAX_STORED_CHARACTERS + 1)],
  ])("treats stored %s as unreadable, starts empty, and the next change writes over it", (_name, raw) => {
    const { store, storage, saved } = setup();
    storage?.items.set(PROGRESS_STORAGE_KEY, raw);
    store.load();
    expect(store.snapshot()).toEqual({ state: EMPTY, saveFailure: null, unreadable: true });
    expect(storage?.items.get(PROGRESS_STORAGE_KEY)).toBe(raw);
    store.setItem("completedLessons", "m1", true);
    expect(store.snapshot()).toEqual({ state: { ...EMPTY, completedLessons: ["m1"] }, saveFailure: null, unreadable: false });
    expect(saved()).toEqual({ ...EMPTY, completedLessons: ["m1"] });
  });

  it("checks the size before it parses", () => {
    expect(MAX_STORED_CHARACTERS).toBe(262144);
    const parse = vi.spyOn(JSON, "parse");
    try {
      const atCap = setup();
      atCap.storage?.items.set(PROGRESS_STORAGE_KEY, paddedJson(MAX_STORED_CHARACTERS));
      atCap.store.load();
      expect(parse).toHaveBeenCalledTimes(1);
      expect(atCap.store.snapshot().unreadable).toBe(true);
      parse.mockClear();
      const overCap = setup();
      overCap.storage?.items.set(PROGRESS_STORAGE_KEY, paddedJson(MAX_STORED_CHARACTERS + 1));
      overCap.store.load();
      expect(parse).not.toHaveBeenCalled();
      expect(overCap.store.snapshot().unreadable).toBe(true);
    } finally {
      parse.mockRestore();
    }
  });

  it("a reset clears the unreadable flag and removes the bad item", () => {
    const { store, storage } = setup();
    storage?.items.set(PROGRESS_STORAGE_KEY, "{oops");
    store.load();
    store.reset();
    expect(store.snapshot()).toEqual({ state: EMPTY, saveFailure: null, unreadable: false });
    expect(storage?.items.has(PROGRESS_STORAGE_KEY)).toBe(false);
  });

  it.each([
    ["QuotaExceededError", "quota"],
    ["NS_ERROR_DOM_QUOTA_REACHED", "quota"],
    ["SecurityError", "disabled"],
    ["SomethingElse", "unknown"],
  ])("reports a failed save (%s) and keeps the state in memory", (name, reason) => {
    const { store, storage } = setup();
    if (storage) storage.failWith = namedError(name);
    store.setItem("completedLessons", "m1", true);
    expect(store.snapshot()).toEqual({ state: { ...EMPTY, completedLessons: ["m1"] }, saveFailure: reason, unreadable: false });
    store.load();
    expect(store.snapshot().state.completedLessons).toEqual(["m1"]);
    expect(store.snapshot().saveFailure).toBe(reason);
    store.reset();
    expect(store.snapshot()).toEqual({ state: EMPTY, saveFailure: reason, unreadable: false });
  });

  it("keeps an unsaved tick in memory when only the write fails, as a full disk does", () => {
    const { store, storage, saved } = setup();
    store.setItem("completedLessons", "cap", true);
    if (storage) storage.failWrites = namedError("QuotaExceededError");
    store.setItem("completedLessons", "m1", true);
    expect(store.snapshot()).toEqual({ state: { ...EMPTY, completedLessons: ["cap", "m1"] }, saveFailure: "quota", unreadable: false });
    expect(saved()).toEqual({ ...EMPTY, completedLessons: ["cap"] });
  });

  it("the last write wins: a load after a failed write shows what storage holds, and the failure notice goes", () => {
    const { store, storage } = setup();
    store.setItem("completedLessons", "cap", true);
    if (storage) storage.failWrites = namedError("QuotaExceededError");
    store.setItem("completedLessons", "m1", true);
    store.load();
    expect(store.snapshot()).toEqual({ state: { ...EMPTY, completedLessons: ["cap"] }, saveFailure: null, unreadable: false });
  });

  it("clears the failure once a save works again", () => {
    const { store, storage } = setup();
    if (storage) storage.failWith = namedError("QuotaExceededError");
    store.setItem("completedLessons", "m1", true);
    if (storage) storage.failWith = null;
    store.setItem("completedLessons", "cap", true);
    expect(store.snapshot().saveFailure).toBeNull();
  });

  it("reports storage that is missing or throws a non-error", () => {
    const missing = setup(null).store;
    missing.load();
    expect(missing.snapshot().saveFailure).toBe("disabled");
    const odd = createProgressStore({
      courseId: "test-course", courseVersion: "1.0.0",
      getStorage: () => {
        throw "blocked";
      },
    });
    odd.setItem("doneSteps", "m1-s1", true);
    expect(odd.snapshot().saveFailure).toBe("unknown");
    expect(odd.snapshot().state.doneSteps).toEqual(["m1-s1"]);
  });
});
