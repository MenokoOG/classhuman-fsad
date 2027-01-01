/** App-relative route paths. next/link adds the base path. Every page path ends with a slash to match trailingSlash. */
export const homePath = (): string => "/";
export const stagePath = (stageId: string): string => `/stages/${stageId}/`;
/** Lesson routes are flat: a lesson id is unique across the course. */
export const lessonPath = (lessonId: string): string => `/lessons/${lessonId}/`;
/** A reference file on its lesson page. The file id is the whole anchor, for example `f-w0-1`. */
export const filePath = (lessonId: string, fileId: string): string => `${lessonPath(lessonId)}#${fileId}`;
export const examMapsPath = (): string => "/exam-maps/";
export const finderPath = (): string => "/find/";
export const testedPath = (): string => "/tested/";
export const aboutPath = (): string => "/about/";
export const progressPath = (): string => "/progress/";
export const howItWorksPath = (): string => "/how-it-works/";

/** The ID of the explainer section that documents the progress file. */
export const FILE_FORMAT_ANCHOR = "file-format";
export const fileFormatPath = (): string => `${howItWorksPath()}#${FILE_FORMAT_ANCHOR}`;
