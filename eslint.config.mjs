import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";

// One entry on purpose. In flat config a later entry for the same rule replaces
// an earlier one for the files both match, so these 6 selectors stay together.
// The storage and cache rules each come twice: the bare name, and the name
// behind window, self or globalThis.
const restrictedSyntax = [
  "error",
  {
    selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
    message: "No raw HTML. Only code-box.tsx may set it, fed by highlightCode.",
  },
  {
    selector: "JSXAttribute[name.name='style']",
    message: "No inline styles. Use a class from src/styles.",
  },
  {
    selector: "MemberExpression[property.name='clear'][object.name='localStorage']",
    message: "Other sites share this origin's storage. Remove this site's own keys by name.",
  },
  {
    selector: "MemberExpression[property.name='clear'][object.property.name='localStorage']",
    message: "Other sites share this origin's storage. Remove this site's own keys by name.",
  },
  {
    selector: "MemberExpression[object.name='caches'][property.name=/^(keys|delete)$/]",
    message: "Other sites share this origin's caches. Open this site's one cache by name.",
  },
  {
    selector: "MemberExpression[object.property.name='caches'][property.name=/^(keys|delete)$/]",
    message: "Other sites share this origin's caches. Open this site's one cache by name.",
  },
];

const config = [
  {
    ignores: [".next/**", "out/**", "coverage/**", "playwright-report/**", "test-results/**", ".tools/**", ".sdlc/**", "next-env.d.ts"],
  },
  ...coreWebVitals,
  ...typescript,
  {
    rules: {
      "no-eval": "error",
      "no-implied-eval": "error",
      "no-new-func": "error",
      "@typescript-eslint/no-explicit-any": "error",
      "no-restricted-syntax": restrictedSyntax,
    },
  },
];

export default config;
