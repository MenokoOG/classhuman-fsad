// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { ProgressSummary } from "@/components/progress/progress-summary";
import { EMPTY, TYPICAL, WITH_UNKNOWN } from "../../../fixtures/progress-samples";
import { makeStore, WithProgress } from "../../../helpers/progress";
import { cleanup, render } from "../../../helpers/render";

afterEach(cleanup);

const summary = (state = EMPTY) => {
  const store = makeStore();
  store.replace(state);
  return render(
    <WithProgress store={store}>
      <ProgressSummary />
    </WithProgress>,
  );
};
const rows = (page: HTMLElement): (string | null)[] => [...page.querySelectorAll(".progress-summary li")].map((each) => each.textContent);

describe("ProgressSummary", () => {
  it("shows the 3 counts, each against the course's total", () => {
    expect(rows(summary())).toEqual(["0 of 3 lessons done", "0 of 3 steps done", "0 of 3 criteria met"]);
    expect(rows(summary(TYPICAL))).toEqual(["2 of 3 lessons done", "2 of 3 steps done", "1 of 3 criteria met"]);
  });

  it("leaves saved ids the course doesn't have out of every count, and says how many there are", () => {
    const page = summary(WITH_UNKNOWN);
    expect(rows(page)).toEqual(["2 of 3 lessons done", "2 of 3 steps done", "1 of 3 criteria met"]);
    expect(page.querySelector(".progress-unknown")?.textContent).toBe("4 saved items are from another version of the course, so they are not counted.");
  });

  it("says nothing more when every saved id is known", () => {
    expect(summary(TYPICAL).querySelector(".progress-unknown")).toBeNull();
  });

  it("uses the singular for 1 unknown item", () => {
    const page = summary({ ...EMPTY, doneSteps: ["old-s1"] });
    expect(page.querySelector(".progress-unknown")?.textContent).toBe("1 saved item is from another version of the course, so it is not counted.");
  });
});
