import { expect, test, type Request } from "@playwright/test";
import { box, chooseFile, downloadProgress, importAlert, makeProgress, savedText } from "./progress";

test.use({ serviceWorkers: "allow" });

const MARKER = "MARKER-7f3a9c";

/** Every request is recorded, the service worker's included. The HEAD requests come from the page router, which looks before it moves. */
test("no request carries the reader's data or leaves this origin", async ({ page, context, baseURL }) => {
  test.setTimeout(60_000);
  const { origin, pathname } = new URL(baseURL ?? "");
  const requests: Request[] = [];
  const sockets: string[] = [];
  context.on("request", (request) => requests.push(request));
  page.on("websocket", (socket) => sockets.push(socket.url()));

  await page.goto("./");
  await expect(page.getByText("Ready to use offline.")).toBeVisible({ timeout: 30_000 });
  await makeProgress(page);
  await page.getByRole("button", { name: "Trainer notes: off" }).click();
  const raw = (await savedText(page)) ?? "";
  const file = await downloadProgress(page);
  await chooseFile(page, `${MARKER}.md`, file.text);
  await page.getByRole("button", { name: "Replace my progress" }).click();
  await chooseFile(page, `${MARKER}-bad.md`, `${MARKER} is not a progress file`);
  await expect(importAlert(page)).toBeVisible();
  await page.goto("./find/");
  await page.locator(".finder-chip").nth(3).click();
  await page.locator(".finder-hit-lesson a").first().click();
  await expect(page.locator("li.step").first()).toBeVisible();
  await box(page, new URL(page.url()).pathname.split("/").at(-2) ?? "").check();

  expect(requests.length).toBeGreaterThan(50);
  expect(sockets).toEqual([]);
  const checksum = /sha256:([0-9a-f]{64})/.exec(file.text)?.[1] ?? "no checksum";
  const problems: string[] = [];
  for (const request of requests) {
    const url = new URL(request.url());
    if (url.protocol === "blob:") continue;
    if (!["GET", "HEAD"].includes(request.method())) problems.push(`${request.method()} ${url.href}`);
    if (url.origin !== origin || !url.pathname.startsWith(pathname)) problems.push(`outside the site: ${url.href}`);
    if (request.postData() !== null) problems.push(`has a body: ${url.href}`);
    if ([...url.searchParams.keys()].some((key) => key !== "_rsc")) problems.push(`unexpected query: ${url.href}`);
    const sent = `${url.href}\n${JSON.stringify(await request.allHeaders())}`;
    for (const marker of [MARKER, raw, encodeURIComponent(raw), checksum, "completedLessons", "m1-s1"]) if (sent.includes(marker)) problems.push(`"${marker.slice(0, 30)}" in a request to ${url.href}`);
  }
  expect(problems).toEqual([]);
  expect(await context.cookies()).toEqual([]);
});
