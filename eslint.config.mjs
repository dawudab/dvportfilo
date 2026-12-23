import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // three.js objects (cameras, materials, uniforms) are mutable by design and
    // are updated in effects and per-frame callbacks, outside React's render.
    files: ["src/flight/**"],
    rules: { "react-hooks/immutability": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // three.js's KTX2 decoder, copied in by scripts/build-assets.mjs.
    "public/basis/**",
  ]),
]);

export default eslintConfig;
