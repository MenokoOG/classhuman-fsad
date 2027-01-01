import { describe, expect, it } from "vitest";
import { stageClass } from "@/design/stage-class";
import { STAGE_TABLE } from "./support/stage-table";

describe("stageClass", () => {
  it("returns stage-<id> for every stage of the course", () => {
    for (const { id } of STAGE_TABLE) expect(stageClass(id)).toBe(`stage-${id}`);
    expect(stageClass("west-relay")).toBe("stage-west-relay");
  });
});
