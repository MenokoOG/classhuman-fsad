// @vitest-environment jsdom
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { StageCount } from "@/components/progress/stage-count";
import { WITH_UNKNOWN } from "../../../fixtures/progress-samples";
import { makeStore, WithProgress } from "../../../helpers/progress";
import { cleanup, render } from "../../../helpers/render";

afterEach(cleanup);

describe("StageCount", () => {
  it('says "N of M done" for the lessons of 1 stage', () => {
    const store = makeStore();
    const page = render(
      <WithProgress store={store}>
        <StageCount stageId="build" />
        <StageCount stageId="ship" />
        <StageCount stageId="gone" />
      </WithProgress>,
    );
    const texts = (): (string | null)[] => [...page.querySelectorAll(".stage-count")].map((each) => each.textContent);
    expect(texts()).toEqual(["0 of 2 done", "0 of 1 done", "0 of 0 done"]);
    act(() => store.replace(WITH_UNKNOWN));
    expect(texts()).toEqual(["1 of 2 done", "1 of 1 done", "0 of 0 done"]);
  });
});
