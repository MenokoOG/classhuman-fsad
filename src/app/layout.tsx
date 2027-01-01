import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SITE_NAME } from "@/lib/site-config";

// A placeholder so the config can be checked with a real build. The real layout replaces it when the pages are built.
export const metadata: Metadata = { title: SITE_NAME };

export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
