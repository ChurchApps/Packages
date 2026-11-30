import { defineConfig } from "tsup";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

export default defineConfig([
  {
    // "./starters" is its own entry so apps can load the twelve starter packs lazily (e.g. only in the editor
    // dialog). In ESM, code splitting puts starters in a shared chunk, so "." and "./starters" return the same
    // STARTER_PACKS and a bundler can drop the chunk from any app chunk that doesn't use it ("sideEffects": false).
    entry: { index: "src/index.ts", starters: "src/starters.ts" },
    format: ["esm", "cjs"],
    dts: true,
    clean: true,
    sourcemap: true,
    splitting: true,
    define: { __PACKAGE_VERSION__: JSON.stringify(pkg.version) }
  },
  {
    // Node-only CLI validator; kept out of the browser-safe main entry.
    entry: { cli: "src/cli.ts" },
    format: ["cjs"],
    platform: "node",
    sourcemap: true,
    banner: { js: "#!/usr/bin/env node" },
    define: { __PACKAGE_VERSION__: JSON.stringify(pkg.version) }
  }
]);
