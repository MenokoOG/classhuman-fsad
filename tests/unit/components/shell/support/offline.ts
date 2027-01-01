import { act } from "react";
import { vi } from "vitest";
import { createOfflineController, type OfflineController } from "@/offline/register-service-worker";
import { asContainer, type FakeContainer } from "../../../../helpers/fake-service-worker";

/** An offline controller over a fake `navigator.serviceWorker`. Pass undefined for a browser with no worker support. */
export function offline(container: FakeContainer | undefined, reload: () => void = vi.fn()): OfflineController {
  return createOfflineController({
    enabled: true,
    reload,
    onError: vi.fn(),
    getContainer: () => (container ? asContainer(container) : undefined),
    scriptUrl: "/classhuman-fsad/sw.js",
    scope: "/classhuman-fsad/",
  });
}

/** Let the registration promise finish. */
export const settle = (): Promise<void> => act(async () => void (await Promise.resolve()));
