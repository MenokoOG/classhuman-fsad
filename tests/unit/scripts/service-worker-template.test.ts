import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createContext, runInContext } from "node:vm";
import { describe, expect, it } from "vitest";
import { BASE_PATH } from "@/lib/site-config";

const TEMPLATE = readFileSync(fileURLToPath(new URL("../../../scripts/service-worker-template.js", import.meta.url)), "utf8");
const ORIGIN = "https://example.test";
const SCOPE = `${BASE_PATH}/`;
const CACHE = "fsad-precache-v1";
const PRECACHE: Array<[string, string]> = [
  [SCOPE, "h-home"],
  [`${SCOPE}offline/`, "h-offline"],
  [`${SCOPE}lessons/m1/`, "h-m1"],
];
const KEYS = PRECACHE.map(([path, hash]) => `${path}?__rev=${hash}`);

interface FakeResponse {
  readonly body: unknown;
  readonly status: number;
  readonly statusText?: string;
  readonly headers: unknown;
  readonly ok?: boolean;
  readonly redirected?: boolean;
  blob?: () => Promise<string>;
}

interface FakeRequest {
  readonly url: string;
  readonly method: string;
  readonly mode?: string;
}

type Listener = (event: Record<string, unknown>) => void;

/** One cache: keys are path plus query, as the worker writes them. */
class FakeCache {
  readonly entries = new Map<string, FakeResponse>();
  readonly deleted: string[] = [];
  async keys(): Promise<Array<{ url: string }>> {
    return [...this.entries.keys()].map((key) => ({ url: `${ORIGIN}${key}` }));
  }
  async put(key: string, response: FakeResponse): Promise<void> {
    this.entries.set(key, response);
  }
  async match(key: string): Promise<FakeResponse | undefined> {
    return this.entries.get(key);
  }
  async delete(request: { url: string }): Promise<boolean> {
    const key = request.url.slice(ORIGIN.length);
    this.deleted.push(key);
    return this.entries.delete(key);
  }
}

/** Run the worker in a bare context with fake browser objects, and hand back what it touched. */
function startWorker(fetchImpl: (request: FakeRequest) => Promise<FakeResponse>, precache: Array<[string, string]> = PRECACHE) {
  const listeners = new Map<string, Listener>();
  const opened: string[] = [];
  const cache = new FakeCache();
  const fetched: string[] = [];
  const calls = { claim: 0, skipWaiting: 0 };
  class Response implements FakeResponse {
    readonly body: unknown;
    readonly status: number;
    readonly statusText?: string;
    readonly headers: unknown;
    constructor(body: unknown, init: { status: number; statusText?: string; headers?: unknown }) {
      this.body = body;
      this.status = init.status;
      this.statusText = init.statusText;
      this.headers = init.headers;
    }
    static redirect(url: string, status: number): Response {
      return new Response(null, { status, headers: { location: url } });
    }
  }
  class Request implements FakeRequest {
    readonly url: string;
    readonly method = "GET";
    constructor(url: string) {
      this.url = url;
    }
  }
  const context = createContext({
    URL,
    Map,
    Set,
    Promise,
    Error,
    Response,
    Request,
    caches: {
      open: async (name: string) => {
        opened.push(name);
        return cache;
      },
    },
    fetch: async (request: FakeRequest) => {
      fetched.push(request.url);
      return fetchImpl(request);
    },
    self: {
      location: { origin: ORIGIN },
      clients: { claim: async () => void (calls.claim += 1) },
      skipWaiting: () => void (calls.skipWaiting += 1),
      addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    },
  });
  const worker = TEMPLATE.replace('"__VERSION__"', '"test"').replace('"__SCOPE__"', JSON.stringify(SCOPE)).replace("__PRECACHE__", () => JSON.stringify(precache));
  runInContext(worker, context);

  /** Fire an install or activate event and wait for the work it hands to waitUntil. */
  async function lifecycle(type: "install" | "activate"): Promise<void> {
    let work: Promise<unknown> = Promise.resolve();
    listeners.get(type)?.({ waitUntil: (promise: Promise<unknown>) => void (work = promise) });
    await work;
  }
  /** Fire a fetch event. Gives null when the worker leaves the request to the browser. */
  function request(path: string, init: { method?: string; mode?: string; origin?: string } = {}): Promise<FakeResponse> | null {
    let answer: Promise<FakeResponse> | null = null;
    const event = {
      request: { url: `${init.origin ?? ORIGIN}${path}`, method: init.method ?? "GET", mode: init.mode ?? "no-cors" },
      respondWith: (promise: Promise<FakeResponse>) => void (answer = promise),
    };
    listeners.get("fetch")?.(event);
    return answer;
  }
  const message = (data: unknown): void => listeners.get("message")?.({ data });
  return { cache, opened, fetched, calls, lifecycle, request, message };
}

const online = async (request: FakeRequest): Promise<FakeResponse> => ({ ok: true, status: 200, redirected: false, body: `fresh ${request.url}`, headers: {} });
const offline = async (): Promise<FakeResponse> => {
  throw new TypeError("Failed to fetch");
};

describe("the template text", () => {
  it("names this site and its 1 cache", () => {
    expect(TEMPLATE.split("\n")[0]).toBe("// The classHuman AI FSAD service worker. scripts/build-service-worker.mjs fills in the");
    expect(TEMPLATE).toContain(`const CACHE = "${CACHE}";`);
    expect(TEMPLATE.match(/caches\.open\(/g)).toHaveLength(3);
  });

  it("never lists or deletes caches, which other sites on the origin share", () => {
    expect(TEMPLATE).not.toMatch(/caches\s*\.\s*(keys|delete|has|match)/);
    expect(TEMPLATE).not.toMatch(/localStorage|indexedDB|BroadcastChannel/);
  });

  it("accepts 1 message", () => {
    expect(TEMPLATE.match(/event\.data\.type === "[A-Z_]+"/g)).toEqual(['event.data.type === "SKIP_WAITING"']);
  });
});

describe("install", () => {
  it("stores every listed file under its path plus its revision, in this site's cache only", async () => {
    const worker = startWorker(online);
    await worker.lifecycle("install");
    expect([...worker.cache.entries.keys()]).toEqual(KEYS);
    expect(worker.fetched).toEqual(PRECACHE.map(([path]) => path));
    expect(new Set(worker.opened)).toEqual(new Set([CACHE]));
  });

  it("fetches only the files whose revision isn't stored yet", async () => {
    const worker = startWorker(online);
    worker.cache.entries.set(KEYS[0] ?? "", { body: "kept", status: 200, headers: {} });
    worker.cache.entries.set(`${SCOPE}lessons/m1/?__rev=h-old`, { body: "old", status: 200, headers: {} });
    await worker.lifecycle("install");
    expect(worker.fetched).toEqual([`${SCOPE}offline/`, `${SCOPE}lessons/m1/`]);
    expect(worker.cache.entries.get(KEYS[0] ?? "")?.body).toBe("kept");
    expect(worker.calls.skipWaiting).toBe(0);
  });

  it("fails when a file does not answer 200", async () => {
    const worker = startWorker(async (request) => (request.url.endsWith("offline/") ? { ok: false, status: 404, body: null, headers: {} } : online(request)));
    await expect(worker.lifecycle("install")).rejects.toThrow(`${SCOPE}offline/ answered 404`);
  });

  it("keeps the body of a redirected answer under a plain response", async () => {
    const worker = startWorker(async () => ({ ok: true, status: 200, redirected: true, body: null, headers: { h: 1 }, blob: async () => "moved body" }));
    await worker.lifecycle("install");
    expect(worker.cache.entries.get(KEYS[0] ?? "")).toMatchObject({ body: "moved body", status: 200, headers: { h: 1 } });
  });
});

describe("activate", () => {
  it("deletes stale entries inside its own cache and takes control", async () => {
    const worker = startWorker(online);
    await worker.lifecycle("install");
    const stale = `${SCOPE}lessons/m1/?__rev=h-old`;
    worker.cache.entries.set(stale, { body: "old", status: 200, headers: {} });
    await worker.lifecycle("activate");
    expect(worker.cache.deleted).toEqual([stale]);
    expect([...worker.cache.entries.keys()]).toEqual(KEYS);
    expect(worker.calls.claim).toBe(1);
    expect(new Set(worker.opened)).toEqual(new Set([CACHE]));
  });
});

describe("fetch", () => {
  async function ready(fetchImpl = online) {
    const worker = startWorker(online);
    await worker.lifecycle("install");
    const live = startWorker(fetchImpl);
    for (const [key, value] of worker.cache.entries) live.cache.entries.set(key, value);
    return live;
  }

  it("answers a listed path from the stored copy, with no network", async () => {
    const worker = await ready(offline);
    await expect(worker.request(`${SCOPE}lessons/m1/`, { mode: "navigate" })).resolves.toMatchObject({ body: `fresh ${SCOPE}lessons/m1/` });
    expect(worker.fetched).toEqual([]);
  });

  it("answers a lesson's data file, whose name holds a dollar sign, from the stored copy", async () => {
    const data = `${SCOPE}lessons/m1/__next.lessons.$d$lessonId.__PAGE__.txt`;
    const listed: Array<[string, string]> = [...PRECACHE, [data, "h-data"]];
    const installer = startWorker(online, listed);
    await installer.lifecycle("install");
    const worker = startWorker(offline, listed);
    for (const [key, value] of installer.cache.entries) worker.cache.entries.set(key, value);
    // The path as a browser sends it: the dollar signs aren't escaped.
    expect(new URL(data, ORIGIN).pathname).toBe(data);
    await expect(worker.request(`${data}?_rsc=abc`)).resolves.toMatchObject({ body: `fresh ${data}` });
    expect(worker.fetched).toEqual([]);
  });

  it("answers HEAD for a listed path with 200 and no body", async () => {
    const worker = await ready(offline);
    await expect(worker.request(SCOPE, { method: "HEAD" })).resolves.toMatchObject({ body: null, status: 200 });
  });

  it("ignores the query of a listed path", async () => {
    const worker = await ready(offline);
    await expect(worker.request(`${SCOPE}?_rsc=abc`)).resolves.toMatchObject({ body: `fresh ${SCOPE}` });
  });

  it.each([
    ["a path outside the base path", "/classhuman-outpost9/", {}],
    ["the origin root", "/", {}],
    ["a path that only starts like the base path", `${BASE_PATH}-2/`, {}],
    ["another origin", SCOPE, { origin: "https://other.test" }],
    ["a POST", SCOPE, { method: "POST" }],
  ])("leaves %s to the browser", async (_name, path, init) => {
    const worker = await ready(online);
    expect(worker.request(path, init)).toBeNull();
    expect(worker.fetched).toEqual([]);
  });

  it("sends a page load without its trailing slash to the listed page", async () => {
    const worker = await ready(offline);
    await expect(worker.request(`${SCOPE}lessons/m1?x=1`, { mode: "navigate" })).resolves.toMatchObject({ status: 302, headers: { location: `${SCOPE}lessons/m1/?x=1` } });
  });

  it("goes to the network for an unlisted path", async () => {
    const worker = await ready(online);
    await expect(worker.request(`${SCOPE}new-page/`, { mode: "navigate" })).resolves.toMatchObject({ body: `fresh ${ORIGIN}${SCOPE}new-page/` });
  });

  it("shows the offline page with 503 when an unlisted page load fails", async () => {
    const worker = await ready(offline);
    await expect(worker.request(`${SCOPE}new-page/`, { mode: "navigate" })).resolves.toMatchObject({ status: 503, statusText: "Offline", body: `fresh ${SCOPE}offline/` });
  });

  it("passes the failure on for an unlisted file that isn't a page load", async () => {
    const worker = await ready(offline);
    await expect(worker.request(`${SCOPE}missing.png`)).rejects.toThrow("Failed to fetch");
  });

  it("falls back to the network when a listed file is missing from the cache", async () => {
    const worker = startWorker(online);
    await expect(worker.request(SCOPE)).resolves.toMatchObject({ body: `fresh ${ORIGIN}${SCOPE}` });
  });
});

describe("message", () => {
  it("skips waiting only for SKIP_WAITING", () => {
    const worker = startWorker(online);
    for (const data of [null, undefined, "SKIP_WAITING", { type: "OTHER" }, { type: "skip_waiting" }]) worker.message(data);
    expect(worker.calls.skipWaiting).toBe(0);
    worker.message({ type: "SKIP_WAITING" });
    expect(worker.calls.skipWaiting).toBe(1);
  });
});
