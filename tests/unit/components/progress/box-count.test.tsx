// @vitest-environment jsdom
import { act } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { BoxCount } from "@/components/progress/box-count";
import { TYPICAL, WITH_UNKNOWN } from "../../../fixtures/progress-samples";
import { makeStore, WithProgress } from "../../../helpers/progress";
import { cleanup, render } from "../../../helpers/render";

afterEach(cleanup);

function holding(state: typeof TYPICAL) {
  const store = makeStore();
  store.replace(state);
  return store;
}

describe("BoxCount", () => {
  it('says "N of M boxes ticked", where M is the lesson\'s steps plus its criteria', () => {
    const store = makeStore();
    const page = render(
      <WithProgress store={store}>
        <BoxCount lessonId="m1" />
      </WithProgress>,
    );
    expect(page.querySelector(".box-count")?.textContent).toBe("0 of 3 boxes ticked");
    act(() => {
      store.setItem("doneSteps", "m1-s2", true);
      store.setItem("metCriteria", "m1-c1", true);
      store.setItem("completedLessons", "m1", true);
      store.setItem("doneSteps", "m2-s1", true);
    });
    expect(page.textContent).toBe("2 of 3 boxes ticked");
  });

  it("counts steps only for a lesson with no criteria, and criteria only for one with no steps", () => {
    const page = render(
      <WithProgress store={holding(TYPICAL)}>
        <BoxCount lessonId="m2" />
        <BoxCount lessonId="cap" />
      </WithProgress>,
    );
    expect([...page.querySelectorAll("p")].map((each) => each.textContent)).toEqual(["1 of 1 boxes ticked", "1 of 2 boxes ticked"]);
  });

  it("doesn't count a saved id the course doesn't have, and says nothing for a lesson it doesn't have", () => {
    const page = render(
      <WithProgress store={holding(WITH_UNKNOWN)}>
        <BoxCount lessonId="m1" />
        <BoxCount lessonId="gone" />
      </WithProgress>,
    );
    expect([...page.querySelectorAll("p")].map((each) => each.textContent)).toEqual(["1 of 3 boxes ticked", ""]);
  });

  it("is 0 on the server, whatever storage holds", () => {
    const html = renderToStaticMarkup(
      <WithProgress store={makeStore()}>
        <BoxCount lessonId="m1" />
      </WithProgress>,
    );
    expect(html).toBe('<p class="box-count">0 of 3 boxes ticked</p>');
  });
});
