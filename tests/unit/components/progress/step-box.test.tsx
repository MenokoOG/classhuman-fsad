// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { StepBox } from "@/components/progress/step-box";
import { EMPTY } from "../../../fixtures/progress-samples";
import { makeStore, WithProgress } from "../../../helpers/progress";
import { cleanup, click, render } from "../../../helpers/render";

afterEach(cleanup);

describe("StepBox", () => {
  it('is labelled "Done, and the check matched" and ticks 1 step, and nothing else', () => {
    const store = makeStore();
    const page = render(
      <WithProgress store={store}>
        <StepBox stepId="m1-s1" />
        <StepBox stepId="m1-s2" />
      </WithProgress>,
    );
    expect([...page.querySelectorAll("label")].map((label) => label.textContent)).toEqual(Array(2).fill("Done, and the check matched"));
    expect(page.querySelector("label")?.className).toBe("box step-box");
    click(page.querySelector("#box-m1-s2"));
    expect(store.snapshot().state).toEqual({ ...EMPTY, doneSteps: ["m1-s2"] });
    expect(page.querySelector<HTMLInputElement>("#box-m1-s1")?.checked).toBe(false);
  });
});
