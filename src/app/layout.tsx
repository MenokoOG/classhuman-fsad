import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SITE_NAME } from "@/lib/site-config";

// A placeholder so the config can be checked with a real build. Plan step 5.1 replaces it.
export const metadata: Metadata = { title: SITE_NAME };

export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
