// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { CriterionBox } from "@/components/progress/criterion-box";
import { EMPTY } from "../../../fixtures/progress-samples";
import { makeStore, WithProgress } from "../../../helpers/progress";
import { cleanup, click, render } from "../../../helpers/render";

afterEach(cleanup);

describe("CriterionBox", () => {
  it("takes its label as children, already rendered, and ticks 1 criterion", () => {
    const store = makeStore();
    const page = render(
      <WithProgress store={store}>
        <CriterionBox criterionId="m1-c1">
          The tests run with <code>no network</code>.
        </CriterionBox>
      </WithProgress>,
    );
    const label = page.querySelector("label");
    expect(label?.className).toBe("box criterion-box");
    expect(label?.getAttribute("for")).toBe("box-m1-c1");
    expect(label?.querySelector("span")?.innerHTML).toBe("The tests run with <code>no network</code>.");
    click(page.querySelector("#box-m1-c1"));
    expect(store.snapshot().state).toEqual({ ...EMPTY, metCriteria: ["m1-c1"] });
  });
});
