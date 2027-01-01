import "@fontsource/chakra-petch/latin-600.css";
import "@fontsource/chakra-petch/latin-700.css";
import "@fontsource/figtree/latin-400.css";
import "@fontsource/figtree/latin-600.css";
import "@fontsource/figtree/latin-800.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/jetbrains-mono/latin-600.css";
import "@/styles/fonts.css";
import "@/styles/tokens.css";
import "@/styles/stages.css";
import "@/styles/base.css";
import "@/styles/layout.css";
import "@/styles/hero.css";
import "@/styles/shell.css";
import "@/styles/map.css";
import "@/styles/lesson.css";
import "@/styles/blocks.css";
import "@/styles/code.css";
import "@/styles/progress.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { StorageBanner } from "@/components/progress/storage-banner";
import { OfflineProvider } from "@/components/providers/offline-provider";
import { ProgressProvider } from "@/components/providers/progress-provider";
import { TrainerNotesProvider } from "@/components/providers/trainer-notes-provider";
import { SiteFooter } from "@/components/shell/site-footer";
import { UnitErrorBoundary } from "@/components/shell/unit-error-boundary";
import { UpdatePrompt } from "@/components/shell/update-prompt";
import { loadCourse } from "@/content/load-course";
import { toProgressIndex } from "@/content/to-progress-index";
import { SITE_NAME, withBasePath } from "@/lib/site-config";
import packageJson from "../../package.json";

export const metadata: Metadata = {
  title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  // The course's own description. The web app manifest carries the same words.
  description: loadCourse().description,
  manifest: withBasePath("/manifest.webmanifest"),
  icons: {
    icon: [
      { url: withBasePath("/icons/favicon-32.png"), sizes: "32x32", type: "image/png" },
      { url: withBasePath("/icons/icon-192.png"), sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: withBasePath("/icons/apple-touch-icon-180.png"), sizes: "180x180", type: "image/png" }],
  },
};

/**
 * The frame of every page: the skip link, the providers, a place for the
 * update prompt and the storage banner, the page itself and the footer.
 * Each page draws its own header and `main`.
 *
 * The progress provider gets the course's ids and the app version, and no
 * lesson text. A unit that fails shows a short message in its own place.
 */
export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">
          Skip to the content
        </a>
        <ProgressProvider course={toProgressIndex(loadCourse())} appVersion={packageJson.version}>
          <OfflineProvider>
            <TrainerNotesProvider>
              <UnitErrorBoundary unit="offline">
                <UpdatePrompt />
              </UnitErrorBoundary>
              <UnitErrorBoundary unit="progress">
                <StorageBanner />
              </UnitErrorBoundary>
              <UnitErrorBoundary unit="content">{children}</UnitErrorBoundary>
              <SiteFooter />
            </TrainerNotesProvider>
          </OfflineProvider>
        </ProgressProvider>
      </body>
    </html>
  );
}
