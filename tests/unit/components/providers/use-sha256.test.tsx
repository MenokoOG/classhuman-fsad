// @vitest-environment jsdom
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NO_CRYPTO_MESSAGE, useSha256 } from "@/components/providers/use-sha256";
import type { Sha256 } from "@/lib/sha256";
import { waitFor } from "../../../helpers/progress";
import { cleanup, render } from "../../../helpers/render";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const seen: (Sha256 | null)[] = [];

function Probe() {
  const sha256 = useSha256();
  seen.push(sha256);
  return <p>{sha256 ? "can hash" : NO_CRYPTO_MESSAGE}</p>;
}

describe("useSha256", () => {
  it("gives the browser's SHA-256, and the same function on every render", async () => {
    seen.length = 0;
    const page = render(<Probe />);
    expect(page.textContent).toBe("can hash");
    const sha256 = seen.at(-1);
    if (!sha256) throw new Error("no hash function");
    let digest = "";
    await waitFor(() => {
      void sha256("abc").then((hex) => (digest = hex));
      expect(digest).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    });
    expect(new Set(seen).size).toBe(1);
  });

  it("gives null where Web Crypto is missing, so the caller can say why", () => {
    vi.stubGlobal("crypto", undefined);
    const page = render(<Probe />);
    expect(page.textContent).toBe(NO_CRYPTO_MESSAGE);
  });

  it("renders on the server, where Web Crypto is there, with no warning", () => {
    expect(renderToStaticMarkup(<Probe />)).toBe("<p>can hash</p>");
  });

  it("says why download and upload are off, in plain words", () => {
    expect(NO_CRYPTO_MESSAGE).toMatch(/https/);
    expect(NO_CRYPTO_MESSAGE).toMatch(/Download and upload are off\.$/);
  });
});
