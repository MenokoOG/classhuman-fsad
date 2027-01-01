// Serve 2 built sites from 1 origin, each under its own base path, the way
// the live origin does. Read only. Used by the storage isolation test that
// runs against the other course's build.
// Usage: node e2e/support/serve-shared-origin.mjs <port> <base path>=<folder> ...
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";

const [port, ...pairs] = process.argv.slice(2);
const sites = pairs.map((pair) => {
  const at = pair.indexOf("=");
  return { base: pair.slice(0, at), root: resolve(pair.slice(at + 1)) };
});
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".txt": "text/plain", ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

async function find(pathname) {
  const site = sites.find(({ base }) => pathname.startsWith(`${base}/`));
  if (!site) return null;
  const target = resolve(site.root, `.${decodeURIComponent(pathname.slice(site.base.length))}`);
  if (target !== site.root && !target.startsWith(site.root + sep)) return null;
  for (const file of [target, join(target, "index.html")]) if ((await stat(file).catch(() => null))?.isFile()) return file;
  return null;
}

createServer(async (request, response) => {
  const file = await find(new URL(request.url ?? "/", "http://localhost").pathname).catch(() => null);
  if (!file) return response.writeHead(404).end("Not found");
  response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
  createReadStream(file).pipe(response);
}).listen(Number(port), "127.0.0.1", () => console.log("serve-shared-origin: ready"));
