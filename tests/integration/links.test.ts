import { describe, expect, it } from "vitest";
import { courseIndex } from "@/content/course-index";
import { loadCourse } from "@/content/load-course";
import { lessonIdOfFile, resolveLink } from "@/content/resolve-link";
import type { LinkTarget } from "@/content/types";
import { validateLinks } from "@/content/validate-links";
import { courseLessons, lessonSteps, placedTexts } from "@/content/walk-course";

const course = loadCourse();
const index = courseIndex(course);
const lessons = courseLessons(course);

/** Every inline link in the course, with the content file it sits in. */
const inline = placedTexts(course).flatMap((placed) => placed.text.flatMap((node) => (node.kind === "link" ? [{ file: placed.file, target: node.target }] : [])));
const ofKind = <Kind extends LinkTarget["kind"]>(kind: Kind) => inline.flatMap((link) => (link.target.kind === kind ? [{ file: link.file, target: link.target as Extract<LinkTarget, { kind: Kind }> }] : []));

/** Every "Reference file" line of a step, with its lesson. */
const fileRefs = lessons.flatMap((lesson) => lessonSteps(lesson).flatMap((step) => step.items.flatMap((item) => (item.kind === "file-ref" ? [{ lesson, fileId: item.fileId }] : []))));

describe("the real course's links", () => {
  it("holds 179 https links, 88 in-course links and 247 reference file lines, and no inline file link", () => {
    expect(ofKind("https")).toHaveLength(179);
    expect(ofKind("lesson").length + ofKind("page").length).toBe(88);
    expect(ofKind("file")).toHaveLength(0);
    expect(fileRefs).toHaveLength(247);
    expect(validateLinks(course)).toEqual([]);
  });

  it("parses every https link as a URL with a host, and nothing but https", () => {
    for (const { file, target } of ofKind("https")) {
      const url = new URL(target.url);
      expect(url.protocol, `${file}: ${target.url}`).toBe("https:");
      expect(url.hostname, `${file}: ${target.url}`).toMatch(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/);
      expect(url.username + url.password + url.port, `${file}: ${target.url}`).toBe("");
      expect(resolveLink(target)).toBe(target.url);
    }
  });

  it("resolves every lesson link to the page of a lesson that exists", () => {
    const links = ofKind("lesson");
    expect(links).toHaveLength(84);
    for (const { target } of links) {
      expect(index.getLesson(target.lessonId).id).toBe(target.lessonId);
      expect(resolveLink(target)).toBe(`/lessons/${target.lessonId}/`);
    }
  });

  it("resolves the 4 page links to the exam maps page and its 3 anchors", () => {
    expect(ofKind("page").map(({ target }) => resolveLink(target)).sort()).toEqual(["/exam-maps/", "/exam-maps/#exam-aws", "/exam-maps/#exam-google", "/exam-maps/#exam-ms"]);
    const anchors = course.pages["exam-maps"].blocks.flatMap((block) => (block.kind === "heading" && block.anchor !== null ? [block.anchor] : []));
    expect(anchors).toEqual(["exam-aws", "exam-ms", "exam-google"]);
  });

  it("points every reference file line at a file of its own lesson, and names each file once", () => {
    for (const lesson of lessons) {
      const refs = fileRefs.filter((ref) => ref.lesson === lesson).map((ref) => ref.fileId);
      expect([...refs].sort(), lesson.id).toEqual(lesson.files.map((file) => file.id).sort());
    }
    for (const { lesson, fileId } of fileRefs) {
      expect(index.getFile(fileId).id).toBe(fileId);
      expect(lessonIdOfFile(fileId)).toBe(lesson.id);
      expect(resolveLink({ kind: "file", fileId }, lesson.id)).toBe(`#${fileId}`);
      expect(resolveLink({ kind: "file", fileId })).toBe(`/lessons/${lesson.id}/#${fileId}`);
    }
  });
});
