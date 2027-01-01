import { SITE_NAME } from "@/lib/site-config";

// A placeholder so the config can be checked with a real build. The real home page replaces it when the pages are built.
export default function HomePage() {
  return (
    <main>
      <h1>{SITE_NAME}</h1>
      <p>The course is being built.</p>
    </main>
  );
}
