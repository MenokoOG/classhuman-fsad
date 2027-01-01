import { describe, expect, it } from "vitest";
import { ContentError, ContentErrors, NotFoundError } from "@/content/content-errors";

describe("ContentError", () => {
  it("writes file:line: field: detail, the form editors and CI logs link", () => {
    const error = new ContentError("content/course.md", 7, "lede", "the text is empty");
    expect(error.message).toBe("content/course.md:7: lede: the text is empty");
    expect(error).toMatchObject({ name: "ContentError", file: "content/course.md", line: 7, field: "lede", detail: "the text is empty" });
    expect(error).toBeInstanceOf(Error);
  });

  it("leaves the line out when the fault is the file as a whole", () => {
    expect(new ContentError("content/course.md", 0, "V29", "missing").message).toBe("content/course.md: V29: missing");
  });
});

describe("ContentErrors", () => {
  it("joins every message, one per line, and keeps the errors", () => {
    const errors = [new ContentError("a.md", 1, "x", "one"), new ContentError("b.md", 0, "y", "two")];
    const all = new ContentErrors(errors);
    expect(all.name).toBe("ContentErrors");
    expect(all.message).toBe("a.md:1: x: one\nb.md: y: two");
    expect(all.errors).toBe(errors);
  });
});

describe("NotFoundError", () => {
  it("names the kind and the id", () => {
    const error = new NotFoundError("lesson", "m99");
    expect(error).toMatchObject({ name: "NotFoundError", kind: "lesson", id: "m99", message: 'No lesson with id "m99"' });
  });
});
