import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WeightsBar } from "@/design/weights-bar";

describe("WeightsBar", () => {
  it("draws the bar as svg geometry, with no style attribute", () => {
    expect(renderToStaticMarkup(<WeightsBar bar={42} />)).toBe(
      '<svg viewBox="0 0 100 8" preserveAspectRatio="none" class="bar" aria-hidden="true"><rect width="42" height="8"></rect></svg>',
    );
  });

  it("draws the 2 ends of the range", () => {
    expect(renderToStaticMarkup(<WeightsBar bar={0} />)).toContain('<rect width="0" height="8">');
    expect(renderToStaticMarkup(<WeightsBar bar={100} />)).toContain('<rect width="100" height="8">');
  });
});
