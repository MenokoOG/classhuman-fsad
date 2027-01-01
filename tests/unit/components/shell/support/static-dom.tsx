import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

/** What the server sends for a component, as a tree to query. Nothing is mounted, so no effect runs and storage isn't read. */
export function staticDom(node: ReactNode): HTMLElement {
  return new DOMParser().parseFromString(renderToStaticMarkup(node), "text/html").body;
}

/** The text of an element with runs of white space made 1 space. */
export const textOf = (element: Element | null | undefined): string => (element?.textContent ?? "").replace(/\s+/g, " ").trim();

/** What a screen reader says for a link here: its hidden name. The text a sighted reader sees is kept out of the name. */
export function spokenName(link: Element): string {
  return [...link.querySelectorAll(".visually-hidden")].map((part) => part.textContent ?? "").join("");
}

/** What a sighted reader sees in a link: every piece marked as hidden from a screen reader, joined by a space. */
export function seenText(link: Element): string {
  return [...link.querySelectorAll("[aria-hidden=true]:not(svg)")].map((part) => textOf(part)).join(" ");
}
