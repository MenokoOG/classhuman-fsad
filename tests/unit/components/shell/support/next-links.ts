import nextConfig from "../../../../../next.config";

/**
 * next/link ends an href with a slash when the site's `trailingSlash` setting
 * is on, and it reads that setting from a value the Next build puts in the
 * environment. Vitest runs no Next build, so a test that reads an href imports
 * this file, which sets the value from next.config.ts. Then a link in a test
 * has the path the built site has, before the base path.
 */
if (nextConfig.trailingSlash) process.env.__NEXT_TRAILING_SLASH = "true";
