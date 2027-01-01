import { describe, expect, it } from "vitest";
import { classNames, readSheet } from "./support/read-css";
import { STAGE_TABLE } from "./support/stage-table";

const sheet = readSheet("stages.css");

describe("stages.css", () => {
  it("defines exactly the 9 stage classes of spec 7.2", () => {
    const expected = STAGE_TABLE.map(({ id }) => `stage-${id}`).sort();
    expect(expected).toHaveLength(9);
    expect([...classNames(sheet)].sort()).toEqual(expected);
    expect([...sheet.base.keys()].sort()).toEqual(expected.map((name) => `.${name}`));
    expect([...sheet.dark.keys()].sort()).toEqual(expected.map((name) => `.${name}`));
    expect(sheet.other.size).toBe(0);
  });

  it("sets the source color as the fill and the light line, and nothing else", () => {
    for (const { id, fill } of STAGE_TABLE) {
      expect(Object.fromEntries(sheet.base.get(`.stage-${id}`) ?? []), id).toEqual({ "--c-fill": fill, "--c-line": fill });
    }
  });

  it("changes only the line color in the dark theme", () => {
    for (const { id, darkLine } of STAGE_TABLE) {
      expect(Object.fromEntries(sheet.dark.get(`.stage-${id}`) ?? []), id).toEqual({ "--c-line": darkLine });
    }
  });
});
